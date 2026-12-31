"""UC-14901 (US-149) — una pasada al principio sobre la spec: los casos límite de cada UC en el plan.

- AC-01: al terminar /plan, cada UC muestra los casos límite propuestos agrupados por clase (las siete).
- AC-02: los aceptados quedan como escenarios de prueba de la UC (fichero y nombre) y los rechazados,
  con su motivo. check_plan_contract los devuelve; el hook contract-first-guard los comprueba antes de
  la primera línea de código (tests/hooks/contract-first-guard.test.mjs).
- AC-05: la lista de clases (`.claude/skills/plan/reference/casos-limite.md`) trae, para cada clase, al
  menos una devolución real de la que sale.

Un plan sin tabla sigue valiendo lo mismo que antes: `ok` y `contract_version` no cambian.
"""

from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

import pytest

from server.plan_contract import EDGE_CASE_CLASSES, _decision, edge_case_report, parse_edge_case_tables
from server.tools.plan_contract import check_plan_contract
from tests._skill_text import skill_text

ROOT = Path(__file__).resolve().parent.parent
REFERENCE = ROOT / ".claude/skills/plan/reference/casos-limite.md"
PLAN_SKILL = ROOT / ".claude/skills/plan/SKILL.md"
IMPLEMENT_SKILL = ROOT / ".claude/skills/implement/SKILL.md"

LABELS = [
    "Dobles clics y peticiones simultáneas",
    "Vacíos y límites",
    "Fechas y periodos",
    "Formatos reales de entrada",
    "Acentos y rutas",
    "Roles sin permiso o sin módulo",
    "Navegador",
]

TABLE_801 = """#### Casos límite · UC-801

| Caso | Clase | Decisión | Motivo | Escenario |
|---|---|---|---|---|
| Lista de deudores vacía | Vacíos y límites | Aceptado | Sin deudores no se envía nada | `tests/acceptance/UC-801.feature` · sin deudores no sale ningún aviso |
| Dos confirmaciones del mismo aviso a la vez | Dobles clics y peticiones simultáneas | **Aceptado** | El cliente recibiría dos avisos | `tests/acceptance/UC-801.feature` · dos confirmaciones a la vez mandan un aviso |
| Un impago del último día del mes | Fechas y periodos | Rechazado | El cobro es mensual y se cierra el día 1 | |
| Ninguno | Formatos reales de entrada | — | No hay entrada de texto | |
| Nombre con tilde en el asunto | Acentos y rutas | Aceptado | Los nombres llevan tildes | tests/acceptance/UC-801.feature::el asunto conserva la tilde |
| Un técnico sin el módulo de cobros | Roles sin permiso o sin módulo | Rechazado | Solo el propietario envía avisos | |
| Ninguno | Navegador | — | Sin pantalla: es un proceso nocturno | |
"""

PLAN = f"""# Plan: Avisos de impago
## Fases
### Fase 1: UC-801 · Aviso de impago
**Criterios:** UC-801 AC-01, AC-02
**Ficheros:** server/avisos.py

{TABLE_801}
## Dependencias nuevas
Ninguna
"""


def _report(plan: str, ucs: list[str] | None = None, default_uc: str | None = None) -> dict:
    return edge_case_report(plan, uc_ids=ucs, default_uc=default_uc)


# ── AC-01: los casos de cada UC, agrupados por las siete clases ─────


def test_ac01_the_seven_classes_in_order():
    assert [label for _key, label in EDGE_CASE_CLASSES] == LABELS


def test_ac01_each_uc_shows_its_cases_grouped_by_class():
    report = _report(PLAN, ["UC-801"])
    assert report["ok"] is True, report
    uc = report["ucs"]["UC-801"]
    assert [group["label"] for group in uc["by_class"]] == LABELS
    by_label = {group["label"]: [c["case"] for c in group["cases"]] for group in uc["by_class"]}
    assert by_label["Dobles clics y peticiones simultáneas"] == ["Dos confirmaciones del mismo aviso a la vez"]
    assert by_label["Vacíos y límites"] == ["Lista de deudores vacía"]
    assert by_label["Formatos reales de entrada"] == ["Ninguno"]
    assert uc["classes_missing"] == []


def test_ac01_a_class_the_pass_did_not_consider_is_reported():
    plan = PLAN.replace("| Ninguno | Navegador | — | Sin pantalla: es un proceso nocturno | |\n", "")
    report = _report(plan, ["UC-801"])
    assert report["ok"] is False
    assert report["ucs"]["UC-801"]["classes_missing"] == ["Navegador"]


def test_ac01_a_uc_without_its_table_is_reported():
    report = _report(PLAN, ["UC-801", "UC-802"])
    assert report["missing"] == ["UC-802"]
    assert report["ok"] is False


# ── AC-02: aceptados con su escenario, rechazados con su motivo ─────


def test_ac02_accepted_cases_carry_their_scenario_file_and_name():
    report = _report(PLAN, ["UC-801"])
    assert report["accepted"] == [
        {"uc_id": "UC-801", "case": "Lista de deudores vacía", "class": "Vacíos y límites",
         "file": "tests/acceptance/UC-801.feature", "name": "sin deudores no sale ningún aviso"},
        {"uc_id": "UC-801", "case": "Dos confirmaciones del mismo aviso a la vez",
         "class": "Dobles clics y peticiones simultáneas",
         "file": "tests/acceptance/UC-801.feature", "name": "dos confirmaciones a la vez mandan un aviso"},
        {"uc_id": "UC-801", "case": "Nombre con tilde en el asunto", "class": "Acentos y rutas",
         "file": "tests/acceptance/UC-801.feature", "name": "el asunto conserva la tilde"},
    ]


def test_ac02_rejected_cases_stay_with_their_reason():
    report = _report(PLAN, ["UC-801"])
    assert report["rejected"] == [
        {"uc_id": "UC-801", "case": "Un impago del último día del mes", "class": "Fechas y periodos",
         "reason": "El cobro es mensual y se cierra el día 1"},
        {"uc_id": "UC-801", "case": "Un técnico sin el módulo de cobros", "class": "Roles sin permiso o sin módulo",
         "reason": "Solo el propietario envía avisos"},
    ]


@pytest.mark.parametrize(
    ("row", "problem"),
    [
        ("| Doble envío | Dobles clics y peticiones simultáneas | Aceptado | Se cobra dos veces | |", "aceptado sin escenario"),
        ("| Doble envío | Dobles clics y peticiones simultáneas | Aceptado | Se cobra dos veces | `tests/a.feature` |", "aceptado sin escenario"),
        ("| Doble envío | Dobles clics y peticiones simultáneas | Rechazado | | |", "rechazado sin motivo"),
        ("| Doble envío | Dobles clics y peticiones simultáneas | Por decidir | | |", "sin decidir"),
        ("| Doble envío | Concurrencia | Aceptado | x | `t.feature` · uno |", "clase desconocida"),
    ],
)
def test_ac02_an_incomplete_row_is_reported(row, problem):
    plan = PLAN.replace("| Ninguno | Navegador |", f"{row}\n| Ninguno | Navegador |")
    report = _report(plan, ["UC-801"])
    assert report["ok"] is False
    assert any(problem in item["problem"] and item["case"] == "Doble envío" for item in report["incomplete"]), report


def test_ac02_the_agent_never_decides_an_empty_decision_is_undecided():
    plan = PLAN.replace("| Lista de deudores vacía | Vacíos y límites | Aceptado |", "| Lista de deudores vacía | Vacíos y límites | |")
    report = _report(plan, ["UC-801"])
    assert {"uc_id": "UC-801", "case": "Lista de deudores vacía", "problem": "sin decidir"} in report["incomplete"]
    assert all(c["case"] != "Lista de deudores vacía" for c in report["accepted"])


# ── Dónde está la tabla y de qué UC es ──────────────────────────────


def test_a_table_inside_a_code_block_is_an_example_and_does_not_count():
    plan = f"# Plan\n### Fase 1: UC-801 · x\n**Criterios:** UC-801 AC-01\n**Ficheros:** a.py\n\n```markdown\n{TABLE_801}```\n"
    report = _report(plan, ["UC-801"])
    assert report["missing"] == ["UC-801"]
    assert report["accepted"] == []


def test_the_uc_comes_from_the_heading_of_its_section():
    table = TABLE_801.replace("#### Casos límite · UC-801", "#### Casos límite")
    plan = (
        "# Plan\n### Fase 1: UC-801 · Avisos\n**Criterios:** UC-801 AC-01\n**Ficheros:** a.py\n\n"
        f"{table}\n### Fase 2: UC-802 · Recibos\n**Criterios:** UC-802 AC-01\n**Ficheros:** b.py\n\n"
        f"{table.replace('UC-801.feature', 'UC-802.feature')}"
    )
    report = _report(plan, ["UC-801", "UC-802"])
    assert report["missing"] == []
    assert {c["uc_id"] for c in report["accepted"]} == {"UC-801", "UC-802"}
    assert report["unattributed"] == []


def test_a_table_without_its_uc_in_a_plan_of_several_is_reported_not_guessed():
    table = TABLE_801.replace("#### Casos límite · UC-801", "### Casos límite")
    plan = (
        "# Plan\n### Fase 1: UC-801 · Avisos\n**Criterios:** UC-801 AC-01\n**Ficheros:** a.py\n"
        "### Fase 2: UC-802 · Recibos\n**Criterios:** UC-802 AC-01\n**Ficheros:** b.py\n"
        f"## Comandos finales\n\n{table}"
    )
    report = _report(plan, ["UC-801", "UC-802"])
    assert report["accepted"] == []
    assert len(report["unattributed"]) == 7
    assert report["missing"] == ["UC-801", "UC-802"]
    assert report["ok"] is False


def test_with_a_single_uc_a_table_without_it_is_that_uc():
    table = TABLE_801.replace("#### Casos límite · UC-801", "## Casos límite")
    plan = f"# Plan\n### Fase 1: Avisos\n**Criterios:** AC-01\n**Ficheros:** a.py\n\n{table}"
    report = _report(plan, ["UC-801"], default_uc="UC-801")
    assert report["missing"] == []
    assert {c["uc_id"] for c in report["accepted"]} == {"UC-801"}


# ── La CLI lee los mismos casos (UC-17801) ────────────────────────────


def _rows_in_the_cli(plans: list[str]) -> list[list[list[str | None]]]:
    """``tablasDeLimites`` de ``specbox bloque``: de cada plan, [UC, caso, decisión, motivo] de cada fila."""
    script = f"""
      import {{ readFileSync }} from "node:fs";
      const {{ tablasDeLimites, decisionDe }} = await import({json.dumps((ROOT / "packages/specbox-cli/lib/bloque-datos.mjs").as_uri())});
      const filas = (texto) => tablasDeLimites(texto).flatMap((t) => t.filas.map((f) => [t.uc ?? null, f.caso, decisionDe(f.decision), f.motivo]));
      console.log(JSON.stringify(JSON.parse(readFileSync(0, "utf8")).map(filas)));
    """
    out = subprocess.run(["node", "--input-type=module", "-e", script], input=json.dumps(plans), capture_output=True, text=True,
                         check=True, timeout=60)
    return json.loads(out.stdout)


def test_the_block_page_reads_the_same_edge_cases_as_the_plan_gate():
    """La página de un bloque enseña lo que lee ``check_plan_contract``: dos lectores con reglas distintas aprobarían otra cosa."""
    names = {"accepted": "aceptado", "rejected": "rechazado", "undecided": "sin_decidir"}
    row = "| {} | Vacíos y límites | {} | {} | |\n"
    head = "| Caso | Clase | Decisión | Motivo | Escenario |\n|---|:---:|---|---|---|\n"
    odd = (
        "# Plan\n## Fase 1: UC-801 · x\n### Casos límite\nAntes de la tabla.\n\n" + head
        + row.format("Llega «a \\| b»", "**Acept\u0301ado**", "Entra `a \\| b`") + row.format("Uno", "¿?", "") + row.format("Dos", "Sí", "Va")
        + row.format("Tres", "NO", "No va") + "| Fila corta | Navegador | Propuesto |\n\n| Otra | tabla | que | no | cuenta |\n"
        + "~~~\n" + head + row.format("De ejemplo", "Aceptado", "x") + "~~~\n#### Casos límite · uc-802a\n" + head.replace("Motivo", "MOTIVO")
        + row.format("Cuatro", "accepted", "Va") + "## Notas\n" + head + row.format("Fuera de sitio", "Aceptado", "x")
        + "### Edge cases (UC-803)\n| Decisión | Caso | Motivo |\n|---|---|---|\n| Rechazado | Al revés | No |\n"
    )
    plans = [PLAN, odd, odd.replace("\n", "\r\n"), PLAN.replace(TABLE_801, f"```markdown\n{TABLE_801}```\n"), "", "# Plan sin tabla\n"]
    in_python = [
        [[t.uc, r.get("case", ""), names[_decision(r.get("decision", ""))], r.get("reason", "")] for t in parse_edge_case_tables(plan) for r in t.rows]
        for plan in plans
    ]
    assert len(in_python[0]) == 7 and len(in_python[1]) == 7  # las dos primeras traen algo que comparar
    assert _rows_in_the_cli(plans) == in_python


# ── check_plan_contract: un campo más, sin cambiar lo de antes ───────


@pytest.mark.asyncio
async def test_check_plan_contract_returns_the_edge_cases():
    out = await check_plan_contract(PLAN, {"UC-801": ["AC-01", "AC-02"]}, default_uc="UC-801")
    assert out["ok"] is True
    assert out["edge_cases"]["ok"] is True
    assert len(out["edge_cases"]["accepted"]) == 3
    assert not any("casos límite" in w for w in out.get("warnings", []))


@pytest.mark.asyncio
async def test_a_plan_without_the_table_answers_as_before_and_the_notice_goes_apart():
    plan = PLAN.split("#### Casos límite")[0] + "## Dependencias nuevas\nNinguna\n"
    out = await check_plan_contract(plan, {"UC-801": ["AC-01", "AC-02"]}, default_uc="UC-801")
    assert out["ok"] is True  # lo de antes no cambia
    assert out["contract_version"] == 1
    assert "warnings" not in out
    assert out["edge_cases"]["missing"] == ["UC-801"]
    assert out["edge_cases"]["ok"] is False
    assert "Paso 4.8" in out["edge_cases"]["notice"]


@pytest.mark.asyncio
async def test_a_pass_started_but_incomplete_gets_its_warnings():
    out = await check_plan_contract(PLAN, {"UC-801": ["AC-01", "AC-02"], "UC-802": ["AC-01"]})
    assert out["edge_cases"]["missing"] == ["UC-802"]
    assert any("casos límite" in w and "UC-802" in w for w in out["warnings"])


@pytest.mark.asyncio
async def test_an_old_plan_still_answers_as_before_with_the_edge_cases_apart():
    old = "# Plan viejo\n## Fases\n### Fase 1: Todo\n- [ ] hacer cosas\n"
    out = await check_plan_contract(old, {"UC-801": ["AC-01"]})
    assert out["contract_version"] == 0
    assert out["ok"] is False
    assert "notice" in out
    assert out["edge_cases"]["missing"] == ["UC-801"]


# ── AC-05: la lista de clases, cada una con su devolución real ──────


def _sections(text: str) -> dict[str, str]:
    out: dict[str, str] = {}
    current = None
    for line in text.splitlines():
        heading = re.match(r"^##\s+\d+\.\s+(.+?)\s*$", line)
        if heading:
            current = heading.group(1)
            out[current] = ""
        elif current:
            out[current] += line + "\n"
    return out


def test_ac05_the_reference_has_the_seven_classes_in_order():
    sections = _sections(REFERENCE.read_text(encoding="utf-8"))
    assert list(sections) == LABELS


def test_ac05_each_class_cites_at_least_one_real_return_it_comes_from():
    sections = _sections(REFERENCE.read_text(encoding="utf-8"))
    for label, body in sections.items():
        origin = body.split("**De dónde sale", 1)
        assert len(origin) == 2, f"{label}: sin «De dónde sale»"
        assert re.search(r"\bUC-\d{3,5}\b", origin[1]), f"{label}: sin devolución citada"


# ── El paso de /plan y el de /implement ─────────────────────────────


def test_plan_skill_runs_the_pass_in_the_same_session_and_the_person_decides():
    text = skill_text("plan")  # UC-15803: el SKILL.md y sus referencias
    step = text.split("## Paso 4.8: Pasada de casos límite", 1)
    assert len(step) == 2, "falta el paso de la pasada en /plan"
    body = step[1].split("\n## Paso ", 1)[0]
    assert "reference/casos-limite.md" in body
    assert "sin subagentes" in body
    assert "edge_case_review" in body
    for label in LABELS:
        assert label in body
    assert "| Caso | Clase | Decisión | Motivo | Escenario |" in body


def test_implement_skill_writes_the_scenarios_before_the_code():
    text = skill_text("implement")
    assert "edge_cases.accepted" in text
    assert "contract-first-guard" in text
