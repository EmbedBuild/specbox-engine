"""UC-14903 (EP-23 · US-149): se retiran las revisiones en cadena.

- AC-01 (medida): una UC recorrida con /implement queda con 0 subagentes de revisión. Se mide con
  `specbox ritmo` sobre la UC siguiente; aquí, que /implement, /fix y /plan ya no lanzan ninguno.
- AC-02: la medida de revisión independiente desaparece de la política de todos los tableros (también
  de los que la guardaron con un modo) y cerrar una UC sin veredicto no muestra ningún aviso.
- AC-03 (revisión): el contrato de cada criterio lo escribe la misma sesión que implementa.
- AC-04: /design-review verify termina sin revisor aislado; el veredicto medido lo prueba
  tests/design-review/verdict.test.mjs.
- AC-05: el registro de cambios cuenta qué se retira, por qué y las cifras del 2026-12-05.

La compatibilidad con los clientes anteriores (record_review_verdict sigue aceptándose) la prueban
tests/test_independent_review.py y tests/hooks/merge-guard.test.mjs.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from server.coordination import enforcement as pol
from server.tools.enforcement import get_enforcement_policy, set_enforcement_mode
from server.tools.spec_driven import complete_uc
from tests.test_closing_evidence import GOOD, UC as UC_IN_REVIEW, _state
from tests.test_spec_gate_start_uc import AT, CTX, US
from tests._skill_text import skill_text

ROOT = Path(__file__).resolve().parent.parent
SKILLS = ROOT / ".claude" / "skills"
OLD_BLOCK = {"origin": "existing", "measures": {"independent_review": {"mode": "block", "block_since": AT}}, "skips": []}


def _read(rel: str) -> str:
    return (ROOT / rel).read_text(encoding="utf-8")


def _section(text: str, start: str, end: str) -> str:
    i = text.index(start)
    return text[i : text.index(end, i)]


def _flat(text: str) -> str:
    """El texto sin saltos de línea ni marcas de cita: una frase partida en dos líneas sigue siendo ella."""
    return " ".join(text.replace("\n>", "\n").split())


# ── AC-02: la medida sale de la política ───────────────────────────


@pytest.mark.parametrize("raw", [None, pol.new_policy(), OLD_BLOCK])
@pytest.mark.parametrize("backend", ["native", "freeform", "trello"])
def test_ac02_no_board_lists_the_retired_measure(raw, backend):
    measures = pol.effective_policy(raw, backend_type=backend)["measures"]
    assert "independent_review" not in measures
    assert "human_acceptance" in measures
    assert "independent_review" not in pol.MEASURES


def test_ac02_a_mode_stored_with_the_old_key_carries_over_without_rewriting_it():
    policy = pol.effective_policy(OLD_BLOCK, backend_type="native")
    assert policy["measures"]["human_acceptance"]["mode"] == "block"
    assert policy["measures"]["human_acceptance"]["block_since"] == AT
    assert pol.started_before_block(OLD_BLOCK, "human_acceptance", "2026-11-17T10:00:00+00:00")
    assert OLD_BLOCK["measures"] == {"independent_review": {"mode": "block", "block_since": AT}}  # lo leído no cambia
    # La clave nueva, si tiene modo propio, manda.
    both = {"origin": "existing", "measures": {**OLD_BLOCK["measures"], "human_acceptance": {"mode": "off"}}}
    assert pol.effective_policy(both, backend_type="native")["measures"]["human_acceptance"]["mode"] == "off"
    # Un salto pendiente de la medida antigua se gasta como de la nueva.
    with_skip = {**OLD_BLOCK, "skips": [{"measure": "independent_review", "uc_id": "UC-1", "reason": "x" * 12}]}
    _, skip = pol.take_skip(with_skip, "human_acceptance", "UC-1")
    assert skip is not None and skip["measure"] == "human_acceptance"


def test_ac02_the_retired_measure_cannot_be_set_and_says_what_replaces_it():
    with pytest.raises(pol.PolicyError) as err:
        pol.with_mode(None, "independent_review", "block", by="Ana", at=AT, backend_type="freeform")
    assert err.value.code == "RETIRED_MEASURE"
    assert "6.53.0" in str(err.value) and "human_acceptance" in str(err.value)


async def test_ac02_the_tools_show_and_set_only_the_new_measure():
    shown = await get_enforcement_policy(None, policy_content=json.dumps(OLD_BLOCK))
    assert shown["success"] and "independent_review" not in shown["policy"]["measures"]
    assert shown["policy"]["measures"]["human_acceptance"]["mode"] == "block"
    out = await set_enforcement_mode(None, "independent_review", "warn", policy_content=json.dumps(pol.new_policy()))
    assert out["success"] is False and out["code"] == "RETIRED_MEASURE"


async def test_ac02_closing_a_uc_without_a_verdict_shows_no_warning():
    """Con todas las medidas en «block», también la antigua, una UC demostrada cierra sin avisos."""
    stored = {"origin": "new", "skips": [], "measures": {
        key: {"mode": "block", "block_since": AT} for key in (*pol.MEASURES, "independent_review")}}
    items = json.dumps([US, UC_IN_REVIEW, GOOD])  # sin review_verdicts
    out = await complete_uc("ff", "UC-701", CTX, items_content=items, policy_content=json.dumps(stored))
    assert _state(out["items_content"]) == "done"
    # machine_receipt (UC-17404) en «block» sin tablero native lo dice; las demás no avisan de nada.
    assert [w["measure"] for w in out["enforcement_warnings"]] == ["machine_receipt"]
    assert not re.search(r"independ|veredicto|verdict", json.dumps({k: v for k, v in out.items() if k != "items_content"}))


# ── AC-01 y AC-03: /implement, /fix y /plan no lanzan revisores ─────


IMPLEMENT = skill_text("implement")
FIX = _read(".claude/skills/fix/SKILL.md")
PLAN = skill_text("plan")


def test_ac01_implement_launches_no_review_subagent():
    for gone in ("Task(AG-08)", "Task(AG-09a)", "Task(AG-09b)", "Delegar a AG-09", "record_review_verdict(",
                 "reviewer-brief.md", "Revisar en un subagente aislado", "evaluador aislado** (herramienta Agent"):
        assert gone not in IMPLEMENT, gone
    accept = _section(IMPLEMENT, "### 8.5.1c Aceptación de la persona antes de fusionar (UC-14903)", "### 8.5.2 Merge")
    assert "No lances ningún subagente de revisión" in accept
    assert "«Aceptar UC»" in accept and "no fusiones antes" in accept
    # Lo que hacía AG-08 lo hace el CI local; lo de AG-09b, el recibo de cada criterio.
    assert "bash scripts/ci-local.sh" in _section(IMPLEMENT, "## Paso 7.6", "## Paso 7.7")
    assert "el resultado de su prueba" in _flat(_section(IMPLEMENT, "## Paso 7.7", "### 7.7a"))


def test_ac03_the_same_session_writes_the_contract_and_its_tests():
    paso = _flat(_section(IMPLEMENT, "## Paso 7.5", "### 7.5.1"))
    assert "la misma sesión que implementa" in paso
    assert "esta misma sesión escribe" in paso and "no se lanza AG-09a" in paso


def test_ac01_fix_and_plan_launch_no_reviewer_either():
    assert "record_review_verdict(" not in FIX and "evaluador aislado (" not in FIX
    critica = _section(PLAN, "### 6.4b", "### 6.5 Registrar prompts usados")
    assert "herramienta Agent" not in critica and "reviewer-brief.md" not in critica
    assert "--solo-medidas" in critica


# ── AC-04: /design-review verify, solo con lo medido ───────────────


def test_ac04_design_review_verify_has_no_isolated_reviewer():
    skill = _read(".claude/skills/design-review/SKILL.md")
    verify = _section(skill, "## `/design-review verify <pantalla>`", "## `/design-review import")
    assert "--solo-medidas" in verify and "Nunca «sin veredicto»" in verify
    assert "subagente" not in verify
    reference = _read(".claude/skills/design-review/reference/verify.md")
    assert "## 2. El veredicto, solo con lo medido" in reference
    gate = _read(".claude/hooks/design-review-gate.mjs")
    assert "/^block$/i.test(v.verdict" in gate and "sin veredicto)$/i" not in gate


# ── AC-05: el registro de cambios ──────────────────────────────────


def _next_entry() -> str:
    text = _read("CHANGELOG.md")
    # Antes de la release, la entrada es [Unreleased]; después, [6.53.0] (y [Unreleased] queda vacía).
    m = re.search(r"^## \[6\.53\.0\].*?(?=^## \[)", text, re.S | re.M) or re.search(
        r"^## \[Unreleased\].*?(?=^## \[)", text, re.S | re.M
    )
    assert m, "falta la entrada de la próxima versión en CHANGELOG.md"
    return m.group(0)


def test_ac05_the_changelog_says_what_goes_why_and_the_figures():
    entry = _next_entry()
    for word in ("AG-08", "AG-09a", "AG-09b", "independent_review", "human_acceptance", "--solo-medidas"):
        assert word in entry, word
    assert re.search(r"\b110\b", entry) and re.search(r"\b356\b", entry), "las cifras medidas el 2026-12-05"
    assert "2026-12-05" in entry
    existing = re.search(r"^### Para los proyectos que ya existían\n(.*?)(?=^### |\Z)", entry, re.S | re.M)
    assert existing and "human_acceptance" in existing.group(1) and "block" in existing.group(1)
