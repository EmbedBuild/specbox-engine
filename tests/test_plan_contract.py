"""UC-12604 (US-126) — cada criterio enlaza con su fase del plan, sus ficheros y su prueba.

- AC-01: el plan de /plan dice en cada fase los criterios que cubre, y check_plan_contract avisa del
  criterio que ninguna fase cubre.
- AC-02: al marcar un criterio, el recibo guarda los ficheros que lo implementan y la prueba.
- AC-03: get_uc devuelve, por criterio, su fase, sus ficheros y su prueba.
- AC-04: con un plan anterior (sin esas líneas) todo sigue funcionando y el informe dice que falta
  la relación.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from unittest.mock import AsyncMock

import pytest

from server.ac_evidence import EvidenceError, evidence_comment_text, evidence_from_comments, normalize_evidence
from server.backends.plane_backend import PlaneBackend
from server.plan_contract import (
    CONTRACT_NOTICE_OLD_PLAN,
    incomplete_phases,
    parse_plan_contract,
    phase_named,
    phase_of,
    uncovered_criteria,
)
from server.tools.plan_contract import check_plan_contract
from server.tools.spec_driven import _batch_comment_chunks, _criterion_links, get_uc, mark_ac
from tests.test_spec_gate_start_uc import CTX, US, _cleanup, _native_board, pg
from tests._skill_text import skill_text

ROOT = Path(__file__).resolve().parent.parent
PLAN = """# Plan: Cobros
## 5. Fases
### Fase 1: Registro del cobro
**Criterios:** UC-701 AC-01, AC-02
**Ficheros:** `server/cobros.py`, server/recibos.py

- [ ] tarea
### Fase 2: Historial
**Criterios:** AC-03
**Ficheros:** server/historial.py
## Dependencias nuevas
- pypi: rapidfuzz
- npm: zod
"""
OLD_PLAN = "# Plan viejo\n## Fases\n### Fase 1: Todo\n- [ ] hacer cosas\n## Archivos a Crear/Modificar\n```\nserver/x.py\n```\n"
UC = {"id": "uc701", "name": "UC-701: Cobrar", "description": "Cobrar con tarjeta", "state": "in_progress",
      "labels": ["UC"], "parent_id": "us7", "meta": {"uc_id": "UC-701", "us_id": "US-07"}}
ACS = [{"id": f"ac{i}", "name": f"[AC-0{i}] Criterio {i} queda registrado", "state": "backlog", "labels": ["AC"],
        "parent_id": "uc701", "meta": {"ac_id": f"AC-0{i}"}} for i in (1, 2, 3)]


# ── El contrato del plan (AC-01, AC-04) ─────────────────────────────


def test_a_plan_declares_criteria_files_and_dependencies_per_phase():
    contract = parse_plan_contract(PLAN, default_uc="UC-701")
    assert contract.contract_version == 1
    assert [p.title for p in contract.phases] == ["Fase 1: Registro del cobro", "Fase 2: Historial"]
    assert contract.phases[0].criteria == [("UC-701", "AC-01"), ("UC-701", "AC-02")]
    assert contract.phases[0].files == ["server/cobros.py", "server/recibos.py"]
    assert contract.phases[1].criteria == [("UC-701", "AC-03")]  # sin UC: la del plan
    assert contract.dependencies == [{"ecosystem": "pypi", "name": "rapidfuzz"}, {"ecosystem": "npm", "name": "zod"}]
    assert phase_of(contract, "UC-701", "AC-03").title == "Fase 2: Historial"
    assert uncovered_criteria(contract, {"UC-701": ["AC-01", "AC-02", "AC-03", "AC-04"]}) == {"UC-701": ["AC-04"]}


async def test_check_plan_contract_names_what_no_phase_covers():
    out = await check_plan_contract(PLAN, {"UC-701": ["AC-01", "AC-02", "AC-03", "AC-04"]}, "UC-701")
    assert out["contract_version"] == 1 and out["ok"] is False and out["uncovered"] == {"UC-701": ["AC-04"]}
    assert "AC-04" in out["warnings"][0]
    full = await check_plan_contract(PLAN, {"UC-701": ["AC-01", "AC-02", "AC-03"]}, "UC-701")
    assert full["ok"] is True and "warnings" not in full
    no_deps = await check_plan_contract(PLAN.split("## Dependencias")[0], {"UC-701": ["AC-01"]}, "UC-701")
    assert "Dependencias nuevas" in no_deps["warnings"][0]


async def test_an_older_plan_is_not_guessed_and_says_what_is_missing():
    """AC-04: contrato 0, con el aviso que /implement copia en su informe."""
    out = await check_plan_contract(OLD_PLAN, {"UC-701": ["AC-01"]}, "UC-701")
    assert out["contract_version"] == 0 and out["ok"] is False and out["notice"] == CONTRACT_NOTICE_OLD_PLAN
    assert out["phases"] == [] and out["dependencies"] is None


API_PLAN = """# Plan: Pedidos
### Fase 1: Contrato de pedidos
**Criterios:** UC-702 AC-01
**Ficheros:** docs/openapi.yaml, web/src/api/pedidos.ts
### Fase 2: Cliente de pedidos
**Criterios:** UC-702 AC-02
**Ficheros:** web/src/api/pedidos.ts, web/src/pages/Pedidos.tsx
### Fase 3: Esquema con su prueba
**Criterios:** UC-702 AC-03
**Ficheros:** schema.graphql, web/e2e/contrato-pedidos.spec.ts
## Dependencias nuevas
Ninguna
"""


async def test_a_phase_that_touches_an_api_contract_carries_its_contract_test():
    """UC-14804 AC-03: check_plan_contract avisa de la fase de contrato de API sin su prueba de contrato."""
    out = await check_plan_contract(API_PLAN, {"UC-702": ["AC-01", "AC-02", "AC-03"]}, "UC-702")
    assert out["contract_tests_missing"] == [{"phase": "Fase 1: Contrato de pedidos", "files": ["docs/openapi.yaml"]}]
    assert out["ok"] is True, "es un aviso: no cambia ok"
    assert "prueba de contrato" in out["warnings"][0] and "Fase 1: Contrato de pedidos" in out["warnings"][0]
    # Con los globs del proyecto, el cliente de la API también es contrato: la fase 2 también avisa.
    with_globs = await check_plan_contract(
        API_PLAN, {"UC-702": ["AC-01", "AC-02", "AC-03"]}, "UC-702", impact={"api_globs": ["web/src/api/**"]}
    )
    assert [p["phase"] for p in with_globs["contract_tests_missing"]] == ["Fase 1: Contrato de pedidos", "Fase 2: Cliente de pedidos"]
    bad = await check_plan_contract(API_PLAN, {"UC-702": ["AC-01"]}, "UC-702", impact={"api_globs": "web"})
    assert any("impact no vale" in w for w in bad["warnings"]) and len(bad["contract_tests_missing"]) == 1
    # Un plan anterior (contrato 0) sigue igual.
    old = await check_plan_contract(OLD_PLAN, {"UC-701": ["AC-01"]}, "UC-701")
    assert "contract_tests_missing" not in old


def test_a_contract_test_is_a_test_file_named_after_the_contract():
    from server.tools.plan_contract import is_contract_test

    for path in ("web/e2e/contrato-pedidos.spec.ts", "tests/test_contract_api.py", "`api/contract_test.go`", "e2e/contrato/pedidos.mjs"):
        assert is_contract_test(path), path
    for path in ("docs/contrato.md", "web/src/api/contrato.ts", "web/e2e/pedidos.spec.ts"):
        assert not is_contract_test(path), path


def test_the_plan_template_follows_the_contract():
    """AC-01: la plantilla de /plan lleva criterios y ficheros en cada fase y la sección de dependencias."""
    skill = (ROOT / ".claude/skills/plan/SKILL.md").read_text()
    template = skill[skill.index("## Fases de Implementación"):skill.index("## Comandos Finales")]
    template += skill[skill.index("## Dependencias nuevas"):skill.index("## Alternativas y Tradeoffs")]
    contract = parse_plan_contract(template, default_uc="UC-XXX")
    assert contract.contract_version == 1 and len(contract.phases) == 5
    assert all(p.criteria and p.files for p in contract.phases) and incomplete_phases(contract) == []
    assert contract.dependencies == []
    assert "check_plan_contract(" in skill
    implement = skill_text("implement")
    assert "check_plan_contract(" in implement and re.search(r'"test": "\{fichero de la prueba\}', implement)


# ── Lo que un plan real escribe (revisión de la PR #397) ────────────


EXAMPLE_IN_CODE = """# Plan anterior que enseña el formato nuevo
## Fases
### Fase 1: Todo
- [ ] hacer cosas

```markdown
### Fase 2: Retirar sin renumerar
**Criterios:** UC-12501 AC-01, AC-03
**Ficheros:** server/tools/spec_mutations.py
```
"""


async def test_lines_inside_a_code_block_are_an_example_and_do_not_make_a_new_plan():
    out = await check_plan_contract(EXAMPLE_IN_CODE, {"UC-12604": ["AC-01", "AC-02"]}, "UC-12604")
    assert out["contract_version"] == 0 and out["notice"] == CONTRACT_NOTICE_OLD_PLAN and out["phases"] == []
    assert phase_of(parse_plan_contract(EXAMPLE_IN_CODE), "UC-12501", "AC-01") is None  # sin fase fantasma
    loose = "# Plan\n### Fase 1: Esquema\n**Ficheros**: `server/db/0012.sql` + espejo\n"
    assert parse_plan_contract(loose, default_uc="UC-1").contract_version == 0  # sin criterios no hay contrato


async def test_a_phase_without_its_lines_is_reported_and_the_plan_is_not_ok():
    plan = PLAN.replace("## Dependencias", "### Fase 3: Pulido\n- [ ] tarea\n### Fase 4: Pruebas\n**Criterios:** AC-01\n## Dependencias")
    out = await check_plan_contract(plan, {"UC-701": ["AC-01", "AC-02", "AC-03"]}, "UC-701")
    assert out["ok"] is False and out["uncovered"] == {}
    assert out["incomplete_phases"] == [{"phase": "Fase 3: Pulido", "missing": ["Criterios", "Ficheros"]},
                                        {"phase": "Fase 4: Pruebas", "missing": ["Ficheros"]}]
    assert "Fase 3: Pulido" in " ".join(out["warnings"])


def test_files_are_read_however_the_line_writes_them():
    plan = """### Fase 1: Base
**Criterios:** AC-01
**Ficheros:** `a.py` y `b.py`
### Fase 2: Otra
**Criterios:** AC-02
**Ficheros:** server/x.py (nuevo), doc/mi fichero.md
### Fase 3: Lista
**Criterios:** AC-03
**Ficheros:**
- server/y.py
- `server/z.py` (modificado)

Texto que ya no es de la lista.
"""
    phases = parse_plan_contract(plan, default_uc="UC-1").phases
    assert [p.files for p in phases] == [["a.py", "b.py"], ["server/x.py", "doc/mi fichero.md"], ["server/y.py", "server/z.py"]]


def test_criteria_ranges_short_ids_and_several_ucs():
    one = parse_plan_contract("### Fase 1: X\n**Criterios:** AC-1, AC-02 a AC-04\n**Ficheros:** a.py\n", default_uc="UC-9")
    assert one.phases[0].criteria == [("UC-9", f"AC-0{i}") for i in (1, 2, 3, 4)]
    assert uncovered_criteria(one, {"UC-9": ["AC-1", "AC-04", "AC-05"]}) == {"UC-9": ["AC-05"]}
    several = parse_plan_contract(
        "### Fase 1: X\n**Criterios:** UC-1 AC-01; UC-2 AC-02\n**Ficheros:** a.py\n"
        "### Fase 2: Y\n**Criterios:** AC-03\n**Ficheros:** b.py\n"
        "### Fase 3 (UC-2): Z\n**Criterios:** AC-04\n**Ficheros:** c.py\n",
        default_uc="UC-1",
    )
    assert several.phases[0].criteria == [("UC-1", "AC-01"), ("UC-2", "AC-02")]
    assert several.phases[2].criteria == [("UC-2", "AC-04")]  # la UC del encabezado de la fase
    assert several.unattributed() == [{"phase": "Fase 2: Y", "ac_id": "AC-03"}]  # ni de UC-1 ni de UC-2
    assert phase_of(several, "UC-1", "AC-03") is None
    assert uncovered_criteria(several, {"UC-1": ["AC-01", "AC-03"]}) == {"UC-1": ["AC-03"]}


def test_only_package_managers_count_as_new_dependencies():
    plan = PLAN.replace("- npm: zod", "- npm: `zod`\n- Nota: nada que añadir\n- `pypi`: `httpx>=0.27`, anyio")
    deps = parse_plan_contract(plan, default_uc="UC-701").dependencies
    assert deps == [{"ecosystem": "pypi", "name": "rapidfuzz"}, {"ecosystem": "npm", "name": "zod"},
                    {"ecosystem": "pypi", "name": "httpx>=0.27"}, {"ecosystem": "pypi", "name": "anyio"}]


def test_criteria_written_as_checkboxes_are_part_of_the_list():
    plan = """### Fase 1. Base
**Criterios:**
- [ ] UC-1 AC-01
- [x] **AC-02**: queda registrado
- [ ] Revisar con el equipo
**Ficheros:** a.py
### Fase 2: Igual que en [UC-12501]
**Criterios:** AC-03
**Ficheros:** b.py
"""
    contract = parse_plan_contract(plan, default_uc="UC-1")
    assert contract.contract_version == 1 and [p.title for p in contract.phases] == ["Fase 1. Base", "Fase 2: Igual que en [UC-12501]"]
    assert contract.phases[0].criteria == [("UC-1", "AC-01"), ("UC-1", "AC-02")]
    assert contract.phases[1].criteria == [("UC-1", "AC-03")]  # citar [UC-12501] no la hace suya


def test_the_phase_a_receipt_names_is_the_one_of_its_uc_and_criterion():
    plan = """## UC-1
### Fase 1: Preparación
**Criterios:** UC-1 AC-01
**Ficheros:** uc1/a.py
## UC-2
### Fase 1: Preparación
**Criterios:** UC-2 AC-01
**Ficheros:** uc2/a.py
### Fase 2: Cobro
**Criterios:** UC-2 AC-02
**Ficheros:** uc2/cobro.py
"""
    contract = parse_plan_contract(plan)
    assert phase_named(contract, "Fase 1: Preparación", "UC-2", "AC-01").files == ["uc2/a.py"]
    assert _criterion_links([{"phase": "Fase 1: Preparación"}], contract, "UC-2", "AC-01")["plan_files"] == ["uc2/a.py"]
    # Renumerado: «Fase 1: Cobro» no está; la fase 1 no cubre el criterio, así que no se toma por ella.
    assert phase_named(contract, "Fase 1: Cobro", "UC-2", "AC-02") is None
    links = _criterion_links([{"phase": "Fase 1: Cobro"}], contract, "UC-2", "AC-02")
    assert (links["phase"], links["plan_files"]) == ("Fase 1: Cobro", ["uc2/cobro.py"])


def test_a_list_ends_at_the_first_blank_line_or_task():
    plan = """### Fase 1: Base
**Criterios:**
- AC-01

- [ ] Revisar AC-04 con el equipo
**Ficheros:**
- a.py

- [ ] Verificar tablas
- [ ] Tiempo estimado: X min
### Fase 2: Otra
**Criterios:** AC-02
**Ficheros:**
- b.py
- [ ] Tarea pegada a la lista
"""
    contract = parse_plan_contract(plan, default_uc="UC-1")
    assert [p.criteria for p in contract.phases] == [[("UC-1", "AC-01")], [("UC-1", "AC-02")]]
    assert [p.files for p in contract.phases] == [["a.py"], ["b.py"]]


def test_headings_that_only_mention_a_phase_or_a_uc_do_not_take_it():
    plan = """### Fase 1: Reusar el patrón de UC-11702
**Criterios:** AC-01
**Ficheros:** a.py
### Fase 2 · UC-9: Lo de la otra
**Criterios:** AC-02
**Ficheros:** b.py
## Riesgos
### Fase 2 bloqueada si falta la migración
#### Fase 2.1
````markdown
```
### Fase 9: Ejemplo dentro de otro ejemplo
**Criterios:** AC-09
```
````
"""
    contract = parse_plan_contract(plan, default_uc="UC-1")
    assert [p.title for p in contract.phases] == ["Fase 1: Reusar el patrón de UC-11702", "Fase 2 · UC-9: Lo de la otra"]
    assert contract.phases[0].criteria == [(None, "AC-01")]  # citar UC-11702 no la hace suya
    assert contract.phases[1].criteria == [("UC-9", "AC-02")]
    assert incomplete_phases(contract) == []


def test_plan_files_come_from_the_phase_the_receipt_names():
    """Revisión: un criterio en dos fases (la suya y la de QA) toma los ficheros previstos de la del recibo."""
    plan = PLAN.replace("## Dependencias", "### Fase 3: QA\n**Criterios:** AC-01, AC-03\n**Ficheros:** tests/test_cobros.py\n## Dependencias")
    contract = parse_plan_contract(plan, default_uc="UC-701")
    qa = _criterion_links([{"passed": True, "phase": "Fase 3"}], contract, "UC-701", "AC-01")
    assert (qa["phase"], qa["plan_files"]) == ("Fase 3", ["tests/test_cobros.py"])
    own = _criterion_links([], contract, "UC-701", "AC-01")
    assert (own["phase"], own["plan_files"]) == ("Fase 1: Registro del cobro", ["server/cobros.py", "server/recibos.py"])


# ── El recibo (AC-02) ───────────────────────────────────────────────


def test_a_receipt_keeps_files_test_and_phase_only_when_given():
    receipt = normalize_evidence({"type": "test", "label": "tests/test_cobros.py::test_registra",
                                  "files": ["server/cobros.py", "server/cobros.py", "server\\recibos.py"],
                                  "test": "tests/test_cobros.py::test_registra", "phase": "Fase 1: Registro"})
    assert receipt["files"] == ["server/cobros.py", "server/recibos.py"]
    assert receipt["test"] == "tests/test_cobros.py::test_registra" and receipt["phase"] == "Fase 1: Registro"
    plain = normalize_evidence({"type": "url", "label": "x"})
    assert set(plain) == {"type", "label", "link", "detail", "commit", "repo"}  # los de siempre, sin cambios
    for bad in (["../etc/passwd"], ["/abs/path"], "server/x.py", [f"f{i}.py" for i in range(51)], ["d/" + "x" * 200]):
        with pytest.raises(EvidenceError):
            normalize_evidence({"type": "test", "label": "x", "files": bad})


def test_trello_and_plane_keep_files_test_and_phase_in_the_comment():
    """AC-02 en los backends que guardan el recibo como comentario: se escribe y se vuelve a leer entero."""
    receipt = normalize_evidence({"type": "test", "label": "tests/t.py::x", "files": ["a.py", "b/c.py"],
                                  "test": "tests/t.py::x", "phase": "Fase 1: Base", "commit": "abcdef1", "repo": "o/r"})
    text = evidence_comment_text(receipt)
    assert text.endswith(" · commit o/r@abcdef1") and ' · recibo {"phase": "Fase 1: Base"' in text
    single = evidence_from_comments([{"text": f"AC-01: PASSED — {text} [2026-11-19 01:00 UTC]"}])["AC-01"][0]
    batch = evidence_from_comments([{"text": f"Validacion AG-09b [2026-11-19 01:00 UTC]:\n  AC-02: PASSED — {text}"}])["AC-02"][0]
    for read in (single, batch):
        assert (read["files"], read["test"], read["phase"]) == (["a.py", "b/c.py"], "tests/t.py::x", "Fase 1: Base")
        assert (read["label"], read["commit"], read["repo"]) == ("tests/t.py::x", "abcdef1", "o/r")
    only_phase = evidence_comment_text(normalize_evidence({"type": "url", "label": "nota", "phase": "Fase 2"}))
    assert only_phase == '[url] nota · recibo {"phase": "Fase 2"}'  # un texto libre con fase deja de ser texto libre
    old = evidence_from_comments([{"text": "AC-01: PASSED — [test] t.py — 8/8 [2026-11-19 01:00 UTC]"}])["AC-01"][0]
    assert "files" not in old and "test" not in old and "phase" not in old  # los de siempre, igual


def test_a_receipt_that_only_mentions_a_phase_in_its_text_reads_as_before():
    """Revisión: «· fase …» o «· prueba …» dentro de la etiqueta o del detalle no es el bloque del recibo."""
    shot = "AC-01: PASSED — [screenshot] Pantalla de cobro · fase final del flujo <https://x.y/a.png> [2026-11-19 01:00 UTC]"
    [read] = evidence_from_comments([{"text": shot}])["AC-01"]
    assert (read["label"], read["link"]) == ("Pantalla de cobro · fase final del flujo", "https://x.y/a.png")
    assert "phase" not in read
    receipt = normalize_evidence({"type": "test", "label": "Cobro · prueba de humo", "link": "https://ci/1",
                                  "detail": "PASS · 3 pasos", "test": "t.py::x", "phase": "Fase 1", "files": ["a.py"]})
    [again] = evidence_from_comments([{"text": f"AC-02: PASSED — {evidence_comment_text(receipt)} [2026-11-19 01:00 UTC]"}])["AC-02"]
    assert (again["label"], again["link"], again["detail"]) == ("Cobro · prueba de humo", "https://ci/1", "PASS · 3 pasos")
    assert (again["test"], again["phase"], again["files"]) == ("t.py::x", "Fase 1", ["a.py"])
    fake = "AC-03: PASSED — [test] t.py · recibo {\"otra\": 1} [2026-11-19 01:00 UTC]"
    [kept] = evidence_from_comments([{"text": fake}])["AC-03"]
    assert kept["label"] == 't.py · recibo {"otra": 1}' and "phase" not in kept  # un JSON que no es el recibo


async def test_plane_gives_back_the_receipt_it_was_given():
    """AC-02 en Plane: el comentario se guarda escapado como HTML y se lee sin el escape."""
    stored: list[dict] = []
    client = AsyncMock()

    async def create(board, item, comment_html):
        stored.append({"id": f"c{len(stored)}", "comment_html": comment_html, "created_at": "", "actor_detail": {}})
        return stored[-1]

    client.create_comment.side_effect = create
    client.list_comments.side_effect = lambda board, item: stored
    plane = PlaneBackend(base_url="https://plane.example.com", api_key="k", workspace_slug="ws")
    plane.client = client
    receipt = normalize_evidence({"type": "test", "label": "tests/a.feature: Cobro", "link": "https://ci/1?a=1&b=2",
                                  "detail": "PASS", "test": "t.py::x", "phase": "Fase 1: Cobro", "files": ["a b.py", "c&d.py"]})
    await plane.add_comment("b", "i", f"AC-01: PASSED — {evidence_comment_text(receipt)} [2026-11-19 01:00 UTC]")
    assert "&quot;" in stored[0]["comment_html"]  # Plane lo guarda escapado
    [read] = evidence_from_comments(await plane.get_comments("b", "i"))["AC-01"]
    assert (read["label"], read["link"], read["detail"]) == ("tests/a.feature: Cobro", "https://ci/1?a=1&b=2", "PASS")
    assert (read["test"], read["phase"], read["files"]) == ("t.py::x", "Fase 1: Cobro", ["a b.py", "c&d.py"])


def test_a_batch_line_keeps_the_receipt_block_as_written():
    receipt = normalize_evidence({"type": "test", "label": "Cobro\n  de   humo", "files": ["dir/a  b.py"], "phase": "Fase\u00a01"})
    line = evidence_comment_text(receipt, single_line=True)
    assert "\n" not in line and line.startswith("[test] Cobro de humo · recibo ")
    [read] = evidence_from_comments([{"text": f"Validacion AG-09b [2026-11-19 01:00 UTC]:\n  AC-01: PASSED — {line}"}])["AC-01"]
    assert read["files"] == ["dir/a  b.py"] and read["phase"] == receipt["phase"]


def test_a_long_batch_comment_goes_in_several_comments_that_read_the_same():
    lines = [f"  AC-{i:02d}: PASSED — [test] t.py · " + "x" * 3000 for i in range(1, 11)]
    chunks = _batch_comment_chunks("Validacion AG-09b [2026-11-19 01:00 UTC]:", lines)
    assert len(chunks) > 1 and all(len(c) <= 15_000 for c in chunks)
    read = evidence_from_comments([{"text": c} for c in chunks])
    assert sorted(read) == [f"AC-{i:02d}" for i in range(1, 11)]
    assert _batch_comment_chunks("H:", []) == ["H:"]


# ── get_uc (AC-03) ──────────────────────────────────────────────────


async def test_freeform_get_uc_returns_phase_files_and_test_per_criterion():
    board = json.dumps([US, UC, *ACS])
    marked = await mark_ac("ff", "UC-701", "AC-01", True, CTX, items_content=board, evidence={
        "type": "test", "label": "tests/test_cobros.py::test_registra", "files": ["server/cobros.py"],
        "test": "tests/test_cobros.py::test_registra", "phase": "Fase 1: Registro del cobro"})
    detail = await get_uc("ff", "UC-701", CTX, items_content=marked["items_content"], plan_content=PLAN)
    by_id = {a["id"]: a for a in detail["acceptance_criteria"]}
    assert by_id["AC-01"]["phase"] == "Fase 1: Registro del cobro"
    assert by_id["AC-01"]["files"] == ["server/cobros.py"]
    assert by_id["AC-01"]["test"] == "tests/test_cobros.py::test_registra"
    assert by_id["AC-01"]["plan_files"] == ["server/cobros.py", "server/recibos.py"]
    # Sin recibo, la fase sale del plan; sus ficheros van aparte (lo previsto no es lo hecho); la prueba, no.
    assert by_id["AC-03"]["phase"] == "Fase 2: Historial" and by_id["AC-03"]["files"] == []
    assert by_id["AC-03"]["plan_files"] == ["server/historial.py"] and by_id["AC-03"]["test"] is None
    # Con un plan anterior, nada se rompe y no hay fase (AC-04).
    old = await get_uc("ff", "UC-701", CTX, items_content=marked["items_content"], plan_content=OLD_PLAN)
    assert {a["id"]: a["phase"] for a in old["acceptance_criteria"]}["AC-02"] is None


@pg
async def test_native_keeps_files_and_test_with_the_receipt(monkeypatch, tmp_path):
    pool, pid, dev, token, ctx = await _native_board(monkeypatch, tmp_path, criteria={"UC-01": ["El cobro queda registrado"]})
    try:
        out = await mark_ac(pid, "UC-01", "AC-01", True, ctx, evidence={
            "type": "test", "label": "tests/test_cobros.py::test_registra", "files": ["server/cobros.py"],
            "test": "tests/test_cobros.py::test_registra", "phase": "Fase 1",
            "commit": "185231f5828d64db74c5fedfc0be80da72a91983", "repo": "EmbedBuild/specbox-engine"})
        assert "error" not in out, out
        [ac] = (await get_uc(pid, "UC-01", ctx))["acceptance_criteria"]
        assert (ac["phase"], ac["files"], ac["test"]) == ("Fase 1", ["server/cobros.py"], "tests/test_cobros.py::test_registra")
    finally:
        await _cleanup(pool, pid, dev)
