"""US-122 / UC-12212 — cada medida de EP-20 tiene un modo por proyecto.

- **AC-01**: el tablero guarda el modo (off/warn/block) de cada medida; una tool lo muestra y lo cambia.
- **AC-02**: un tablero nuevo toma el modo de proyecto nuevo; uno que ya existía queda en «warn».
- **AC-03**: en «warn» hay aviso y la operación sigue; en «off» la respuesta queda igual.
- **AC-04**: hooks y servidor leen el mismo modo, también en FreeForm; Trello y Plane, «warn» como máximo.
- **AC-05**: saltar un bloqueo exige motivo; queda quién, cuándo y por qué; la tool pide confirmación.
- **AC-06**: los errores nuevos llevan en su texto la medida, el motivo y cómo seguir.
- **AC-07**: el changelog de una versión que activa una medida cuenta qué cambia para los existentes.

Las de Postgres están en ``tests/test_enforcement_native.py``.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from server.coordination import enforcement as pol
from server.tools.enforcement import (
    get_enforcement_impact,
    get_enforcement_policy,
    record_enforcement_event,
    set_enforcement_mode,
    skip_enforcement,
)

ENGINE = Path(__file__).resolve().parent.parent
AT = "2026-11-18T10:00:00+00:00"


class _Ctx:
    """Contexto de FastMCP con la configuración de backend de la sesión."""

    def __init__(self, config: dict | None) -> None:
        self._config = config

    async def get_state(self, key: str):
        return self._config


# ── Lo puro ─────────────────────────────────────────────────────────


#: Las 11 medidas de EP-20 anteriores a US-157, escritas a mano: un tablero «existing» las tiene en «warn».
LEGACY_MEASURES = [
    "context_budget", "spec_in_pr", "spec_quality", "pending_decisions", "closing_evidence", "human_acceptance",
    "ac_approval", "drift_gate", "impact_radius", "contract_first", "commit_on_main",
]
#: US-157: las cuatro que nacen en «block» también en un tablero «existing» (decisión de Jesús, 2026-12-11).
BORN_BLOCKING = ["subagent_budget", "subagent_commands", "subagent_launch", "ci_rounds"]


def test_a_board_without_policy_is_an_existing_one_with_everything_in_warn():
    """AC-02: un tablero que ya existía no amanece bloqueado, salvo las cuatro de US-157."""
    policy = pol.effective_policy(None, backend_type="native")
    assert policy["origin"] == "existing"
    assert set(policy["measures"]) == set(pol.MEASURES)
    assert {k for k, m in policy["measures"].items() if m["mode"] == "block"} == set(BORN_BLOCKING)
    assert {k for k, m in policy["measures"].items() if m["mode"] == "warn"} == set(pol.MEASURES) - set(BORN_BLOCKING)
    assert all(m["source"] == "default" for m in policy["measures"].values())
    assert "ninguna otra pasa a «block» sin que una persona lo cambie" in policy["notice"]
    for key in BORN_BLOCKING:
        assert key in policy["notice"]


def test_a_new_board_takes_the_new_project_mode_of_each_measure(monkeypatch):
    """AC-02: «block» solo si la medida superó la prueba (su new_default) o lo decidió una persona (US-157)."""
    assert {k for k, m in pol.MEASURES.items() if m.new_default == "block"} == set(BORN_BLOCKING)
    policy = pol.effective_policy(pol.new_policy(), backend_type="native")
    assert policy["origin"] == "new"
    assert {k for k, m in policy["measures"].items() if m["mode"] == "block"} == set(BORN_BLOCKING)

    hardened = dict(pol.MEASURES)
    hardened["spec_quality"] = pol.Measure("spec_quality", "calidad", "US-123", new_default="block")
    monkeypatch.setattr(pol, "MEASURES", hardened)
    nuevo = pol.effective_policy(pol.new_policy(), backend_type="native")
    existente = pol.effective_policy(None, backend_type="native")
    assert nuevo["measures"]["spec_quality"]["mode"] == "block"
    assert existente["measures"]["spec_quality"]["mode"] == "warn"


# ── US-157: las medidas de los subagentes y del CI local (UC-15701..15704) ──


def test_the_five_measures_of_us157_are_in_the_catalog_with_their_defaults():
    """UC-15703 AC-06 (Fase 1): clave, etiqueta, UC, versión y modo de partida de cada medida nueva."""
    expected = {
        "subagent_budget": ("tope de vida de cada subagente", "UC-15703", "block", "block"),
        "subagent_commands": ("órdenes del CI local en subagentes", "UC-15702", "block", "block"),
        "subagent_launch": ("subagente y encargo con una UC activa", "UC-15701", "block", "block"),
        "ci_rounds": ("CI completos por UC", "UC-15704", "block", "block"),
        "orchestrator_code": ("código de la sesión principal en /implement", "UC-15704", "warn", "warn"),
    }
    for key, (label, uc, new, existing) in expected.items():
        m = pol.MEASURES[key]
        assert (m.label, m.uc, m.new_default, m.existing_default, m.since) == (label, uc, new, existing, "6.58.0")
    # Después llegaron sealed_exam (UC-17303), machine_receipt (UC-17404) y stop_reason (UC-17701): cada una tiene
    # sus propias pruebas.
    assert list(pol.MEASURES) == LEGACY_MEASURES + list(expected) + ["sealed_exam", "machine_receipt", "stop_reason"]
    assert all(pol.MEASURES[k].existing_default == "warn" for k in LEGACY_MEASURES)


@pytest.mark.parametrize("origin", ["existing", "new"])
def test_in_an_existing_board_only_the_four_new_ones_block_and_a_person_wins(origin):
    """Regresión de US-157: las 11 de siempre en «warn»; las cuatro nuevas en «block»; lo puesto por una persona manda."""
    raw = None if origin == "existing" else pol.new_policy()
    policy = pol.effective_policy(raw, backend_type="native")
    assert policy["origin"] == origin
    for key in LEGACY_MEASURES:
        assert policy["measures"][key]["mode"] == "warn", key
    for key in BORN_BLOCKING:
        assert policy["measures"][key] == {**policy["measures"][key], "mode": "block", "source": "default"}
    assert policy["measures"]["orchestrator_code"]["mode"] == "warn"

    # Una persona baja una nueva y sube una antigua: gana a los dos valores por defecto.
    stored, previous = pol.with_mode(raw, "subagent_budget", "off", by="ana", at=AT, backend_type="native")
    assert previous == "block"
    stored, _ = pol.with_mode(stored, "ci_rounds", "warn", by="ana", at=AT, backend_type="native")
    stored, previous = pol.with_mode(stored, "spec_quality", "block", by="ana", at=AT, backend_type="native")
    assert previous == "warn"
    after = pol.effective_policy(stored, backend_type="native")
    assert after["origin"] == origin
    assert (after["measures"]["subagent_budget"]["mode"], after["measures"]["subagent_budget"]["source"]) == ("off", "set")
    assert after["measures"]["ci_rounds"]["mode"] == "warn"
    assert (after["measures"]["spec_quality"]["mode"], after["measures"]["spec_quality"]["source"]) == ("block", "set")
    assert after["measures"]["subagent_commands"]["mode"] == "block"  # las demás, sin tocar


@pytest.mark.parametrize("backend", ["trello", "plane"])
def test_the_new_measures_stay_in_warn_at_most_with_trello_and_plane(backend):
    policy = pol.effective_policy(None, backend_type=backend)
    for key in BORN_BLOCKING:
        assert policy["measures"][key]["mode"] == "warn" and policy["measures"][key]["capped"] is True


def test_ci_rounds_is_skipped_only_by_a_person_and_the_new_ones_cannot_be_measured_from_the_board():
    """UC-15704: el salto de ci_rounds es de una persona y lo gasta un hook; las cinco dependen de la sesión."""
    assert {"impact_radius", "ci_rounds"} <= pol.PERSON_ONLY_SKIPS
    assert {"impact_radius", "ci_rounds"} <= pol.CLIENT_SPENT_SKIPS
    new = BORN_BLOCKING + ["orchestrator_code"]
    for key in new:
        assert key not in pol.IMPACT_EVALUATORS and pol.NOT_MEASURABLE[key].endswith("no del tablero.")
    report = pol.impact_report(None, [_uc("UC-1")], backend_type="native", now=NOW)
    for key in new:
        item = report["measures"][key]
        assert item["measurable"] is False and item["why_not"] == pol.NOT_MEASURABLE[key]


async def test_a_subagent_cannot_skip_ci_rounds():
    motivo = "Tres rojos por un servicio caído ajeno."
    out = await skip_enforcement(None, "ci_rounds", "UC-15704", motivo, policy_content="",
                                 client_session_id="s-1", client_agent_id="a-1", client_agent_type="specbox-fase")
    assert out["code"] == "SUBAGENT_CANNOT_APPROVE"
    sin_contexto = await skip_enforcement(None, "ci_rounds", "UC-15704", motivo, policy_content="")
    assert sin_contexto["code"] == "PERSON_REQUIRED"
    persona = await skip_enforcement(None, "ci_rounds", "UC-15704", motivo, policy_content="", client_session_id="s-1")
    assert persona["success"] and persona["skip"]["session_id"] == "s-1"  # en «block» por defecto: hay qué saltar


async def test_a_hook_spends_the_ci_rounds_skip_once_per_attempt():
    """UC-15704 (Fase 7): ci-rounds-guard gasta el permiso con use_enforcement_skip en un intento concreto."""
    from server.tools.enforcement import use_enforcement_skip

    motivo = "Tres rojos por un servicio caído ajeno."
    skipped = await skip_enforcement(None, "ci_rounds", "UC-15704", motivo, policy_content="", client_session_id="s-1")
    head, fingerprint = "a" * 40, "b" * 64
    used = await use_enforcement_skip(None, "ci_rounds", "UC-15704", head, fingerprint,
                                      policy_content=skipped["policy_content"])
    assert used["success"] and used["used"] is True and used["reused"] is False and used["skip"]["reason"] == motivo
    again = await use_enforcement_skip(None, "ci_rounds", "UC-15704", head, fingerprint,
                                       policy_content=used["policy_content"])
    assert again["used"] is True and again["reused"] is True
    other = await use_enforcement_skip(None, "ci_rounds", "UC-15704", head, "c" * 64,
                                       policy_content=used["policy_content"])
    assert other["used"] is False  # otro intento necesita otro permiso
    nope = await use_enforcement_skip(None, "subagent_budget", "UC-15703", head, fingerprint, policy_content="")
    assert nope["code"] == "NOT_CLIENT_SPENT"


def test_a_person_changes_a_mode_and_it_is_recorded():
    """AC-01: queda el modo, quién, cuándo y desde cuándo bloquea."""
    stored, previous = pol.with_mode(None, "spec_quality", "block", by="ana", at=AT, backend_type="native")
    assert previous == "warn"
    entry = stored["measures"]["spec_quality"]
    assert entry == {"mode": "block", "set_by": "ana", "set_at": AT, "block_since": AT, "grandfathered": {}}
    later, _ = pol.with_mode(stored, "spec_quality", "block", by="luis", at="2026-11-19T00:00:00+00:00",
                             backend_type="native")
    assert later["measures"]["spec_quality"]["block_since"] == AT  # sigue bloqueando desde entonces
    policy = pol.effective_policy(later, backend_type="native")
    assert policy["measures"]["spec_quality"]["source"] == "set"
    assert policy["origin"] == "existing"  # cambiar un modo no convierte el tablero en nuevo


@pytest.mark.parametrize("measure,mode,code", [
    ("no_existe", "warn", "UNKNOWN_MEASURE"),
    ("spec_quality", "estricto", "INVALID_MODE"),
])
def test_what_cannot_be_set(measure, mode, code):
    with pytest.raises(pol.PolicyError) as e:
        pol.with_mode(None, measure, mode, by="ana", at=AT, backend_type="native")
    assert e.value.code == code


@pytest.mark.parametrize("backend", ["trello", "plane"])
def test_trello_and_plane_stay_in_warn_at_most_and_say_so(backend):
    """AC-04 (D20)."""
    stored = {"origin": "new", "measures": {"spec_quality": {"mode": "block"}}}
    policy = pol.effective_policy(stored, backend_type=backend)
    assert policy["max_mode"] == "warn"
    assert policy["measures"]["spec_quality"] == {**policy["measures"]["spec_quality"], "mode": "warn", "capped": True}
    assert "avisa pero no detiene" in policy["notice"]
    with pytest.raises(pol.PolicyError) as e:
        pol.with_mode(None, "spec_quality", "block", by="ana", at=AT, backend_type=backend)
    assert e.value.code == "NOT_SUPPORTED"


def test_warn_tells_and_goes_on_off_leaves_the_answer_as_before():
    """AC-03."""
    answer = {"uc_id": "UC-1", "status": "in_progress"}
    for mode, outcome in (("off", "off"), ("warn", "warned"), ("block", "blocked")):
        stored, _ = pol.with_mode(None, "spec_quality", mode, by="ana", at=AT, backend_type="native")
        policy = pol.effective_policy(stored, backend_type="native")
        verdict = pol.check(policy, "spec_quality", failed=True, reason="Hay 2 criterios vagos.",
                            how_to_continue="Reescríbelos con validate_ac_quality.")
        assert verdict["outcome"] == outcome
        warnings = [verdict["warning"]] if "warning" in verdict else []
        out = pol.attach_warnings(answer, warnings)
        if mode == "off":
            assert out == answer and out is answer
        if mode == "warn":
            assert out == {**answer, "enforcement_warnings": [verdict["warning"]]}
            assert "Hay 2 criterios vagos." in verdict["warning"]["message"]
    passed = pol.check(pol.effective_policy(None, backend_type="native"), "spec_quality", failed=False)
    assert passed == {"outcome": "pass"}


def test_a_blocking_error_explains_itself_to_an_old_client():
    """AC-06: medida, motivo y cómo seguir están en el texto, no solo en campos nuevos."""
    stored, _ = pol.with_mode(None, "closing_evidence", "block", by="ana", at=AT, backend_type="native")
    verdict = pol.check(
        pol.effective_policy(stored, backend_type="native"), "closing_evidence", failed=True,
        reason="AC-02 no tiene evidencia que pase.", how_to_continue="Adjunta la prueba con mark_ac.",
    )
    error = verdict["error"]
    assert error["success"] is False and error["code"] == "ENFORCEMENT_BLOCKED"
    for part in ("closing_evidence", "AC-02 no tiene evidencia que pase.", "Adjunta la prueba con mark_ac."):
        assert part in error["error"]
    assert (error["measure"], error["reason"], error["how_to_continue"]) == (
        "closing_evidence", "AC-02 no tiene evidencia que pase.", "Adjunta la prueba con mark_ac."
    )


def test_a_skip_needs_a_reason_and_passes_once():
    """AC-05."""
    stored, _ = pol.with_mode(None, "spec_quality", "block", by="ana", at=AT, backend_type="native")
    for reason, code in (("", "REASON_REQUIRED"), ("porque sí", "REASON_REQUIRED"),
                         ("x" * 501, "REASON_TOO_LONG"),
                         ("La contraseña de la cuenta de revisión es hunter2", "SENSITIVE_DATA")):
        with pytest.raises(pol.PolicyError) as e:
            pol.with_skip(stored, "spec_quality", "UC-12212", reason, by="luis", at=AT, backend_type="native")
        assert e.value.code == code
    with pytest.raises(pol.PolicyError) as e:
        pol.with_skip(stored, "spec_quality", "12212", "Motivo con detalle suficiente", by="luis", at=AT,
                      backend_type="native")
    assert e.value.code == "INVALID_UC_ID"

    motivo = "El cliente aprobó estos criterios en la reunión del martes."
    stored, skip = pol.with_skip(stored, "spec_quality", "UC-12212", motivo, by="luis", at=AT, backend_type="native")
    assert skip == {"measure": "spec_quality", "uc_id": "UC-12212", "reason": motivo, "by": "luis", "at": AT}
    assert pol.effective_policy(stored, backend_type="native")["pending_skips"] == 1

    policy = pol.effective_policy(stored, backend_type="native")
    stored, used = pol.take_skip(stored, "spec_quality", "UC-12212")
    verdict = pol.check(policy, "spec_quality", failed=True, reason="Criterios vagos.", how_to_continue="x", skip=used)
    assert verdict["outcome"] == "skipped" and motivo in verdict["warning"]["message"]
    _, again = pol.take_skip(stored, "spec_quality", "UC-12212")
    assert again is None  # una sola vez


def test_nothing_to_skip_when_the_measure_does_not_block():
    with pytest.raises(pol.PolicyError) as e:
        pol.with_skip(None, "spec_quality", "UC-1", "Un motivo suficientemente largo", by="a", at=AT,
                      backend_type="native")
    assert e.value.code == "NOTHING_TO_SKIP" and "«warn»" in str(e.value)


def test_a_damaged_policy_reads_as_an_existing_board():
    raw = {"origin": "nuevo", "measures": {"spec_quality": {"mode": "estricto"}, "otra": {"mode": "block"}},
           "skips": "x"}
    policy = pol.effective_policy(raw, backend_type="native")
    assert policy["origin"] == "existing" and policy["measures"]["spec_quality"]["mode"] == "warn"
    assert "otra" not in policy["measures"] and policy["pending_skips"] == 0


# ── Hooks y servidor, el mismo catálogo ─────────────────────────────


def test_the_hooks_know_the_same_measures_with_the_same_new_project_mode():
    """AC-04: el catálogo de los hooks es el del servidor: claves, orden, etiquetas y modos de partida (US-157)."""
    source = (ENGINE / ".claude" / "hooks" / "lib" / "enforcement-policy.mjs").read_text(encoding="utf-8")
    block = re.search(r"export const CATALOG = \{\n(.*?)\n\};", source, re.S).group(1)
    rows = re.findall(r"^  (\w+): \{ label: '([^']*)', nuevo: '(\w+)', existente: '(\w+)' \},$", block, re.M)
    assert len(rows) == len(block.splitlines())  # una entrada por línea, ninguna sin leer
    assert [r[0] for r in rows] == list(pol.MEASURES)
    assert {k: (label, new, existing) for k, label, new, existing in rows} == {
        k: (m.label, m.new_default, m.existing_default) for k, m in pol.MEASURES.items()
    }


# ── FreeForm ────────────────────────────────────────────────────────


async def test_freeform_content_round_trip_shows_and_changes_the_mode():
    """AC-01 y AC-04: el fichero que leen los hooks es el que recibe y devuelve el servidor."""
    out = await get_enforcement_policy(None, policy_content="")
    assert out["success"] and out["policy"]["origin"] == "existing"

    content = json.dumps(pol.new_policy())
    # Pasar a «block» va en dos pasos (UC-12213): el informe y su código, y luego la confirmación.
    ask = await set_enforcement_mode(None, "spec_quality", "block", policy_content=content, board_content="[]")
    changed = await set_enforcement_mode(None, "spec_quality", "block", confirm=ask["confirm"],
                                         policy_content=content, board_content="[]", actor="Ana")
    assert changed["success"] and changed["previous"] == "warn" and changed["mode"] == "block"
    saved = json.loads(changed["policy_content"])
    assert saved["origin"] == "new"
    assert saved["measures"]["spec_quality"]["mode"] == "block"
    assert saved["measures"]["spec_quality"]["set_by"] == "Ana"

    shown = await get_enforcement_policy(None, policy_content=changed["policy_content"])
    assert shown["policy"]["measures"]["spec_quality"]["mode"] == "block"

    skipped = await skip_enforcement(
        None, "spec_quality", "UC-7", "Criterios revisados con el cliente ayer.",
        policy_content=changed["policy_content"], actor="Luis",
    )
    assert skipped["success"] and skipped["skip"]["by"] == "Luis"
    assert json.loads(skipped["policy_content"])["skips"][0]["reason"] == "Criterios revisados con el cliente ayer."


async def test_freeform_errors_carry_the_measure():
    out = await set_enforcement_mode(None, "spec_quality", "duro", policy_content="")
    assert out == {"success": False, "code": "INVALID_MODE", "measure": "spec_quality",
                   "error": out["error"]} and "off, warn, block" in out["error"]
    bad = await get_enforcement_policy(None, policy_content="[1, 2]")
    assert bad["code"] == "INVALID_POLICY_CONTENT"


async def test_freeform_disk_mode_reads_and_writes_policy_json(tmp_path):
    ctx = _Ctx({"backend_type": "freeform", "root_path": str(tmp_path)})
    out = await get_enforcement_policy(ctx)
    assert out["policy"]["origin"] == "existing"
    changed = await set_enforcement_mode(ctx, "drift_gate", "off", actor="Ana")
    assert changed["success"] and "policy_content" not in changed
    saved = json.loads((tmp_path / "policy.json").read_text())
    assert saved["measures"]["drift_gate"]["mode"] == "off"


async def test_freeform_remote_without_content_asks_for_it(monkeypatch):
    monkeypatch.setenv("SPECBOX_TRANSPORT", "http")
    ctx = _Ctx({"backend_type": "freeform", "content_only": True})
    out = await get_enforcement_policy(ctx)
    assert out["code"] == "POLICY_CONTENT_REQUIRED" and "policy_content" in out["error"]


async def test_a_new_freeform_board_is_born_with_its_policy(tmp_path):
    """AC-02 en FreeForm: setup_board en disco escribe policy.json con origin «new», sin pisar uno previo."""
    from server.backends.freeform_backend import FreeformBackend

    backend = FreeformBackend(str(tmp_path / "tracking"))
    await backend.setup_board("Nuevo")
    saved = json.loads((tmp_path / "tracking" / "policy.json").read_text())
    assert saved["origin"] == "new"

    (tmp_path / "tracking" / "policy.json").write_text(json.dumps({"origin": "existing", "measures": {}}))
    await backend.setup_board("Otra vez")
    assert json.loads((tmp_path / "tracking" / "policy.json").read_text())["origin"] == "existing"


async def test_setup_board_in_content_mode_returns_the_new_policy(monkeypatch):
    """AC-02 con el MCP remoto: un tablero vacío vuelve con su política; uno con trabajo, sin ella."""
    from server.tools.spec_driven import setup_board

    ctx = _Ctx({"backend_type": "freeform", "content_only": True})
    nuevo = await setup_board("Nuevo", ctx, items_content="[]")
    assert json.loads(nuevo["policy_content"])["origin"] == "new"
    item = {"id": "ff-1", "name": "US-01: Algo", "labels": ["US"], "status": "backlog", "meta": {"us_id": "US-01"}}
    con_trabajo = await setup_board("Viejo", ctx, items_content=json.dumps([item]))
    assert "policy_content" not in con_trabajo


def test_onboarding_a_freeform_project_hands_its_policy(tmp_path):
    from server.tools.onboarding import _generate_onboarding_files  # noqa: F401 — firma estable

    source = (ENGINE / "server" / "tools" / "onboarding.py").read_text(encoding="utf-8")
    assert 'files[f"doc/tracking/{POLICY_FILE}"]' in source


@pytest.mark.parametrize("backend", ["trello", "plane"])
async def test_trello_and_plane_tools_say_warn_at_most(backend):
    ctx = _Ctx({"backend_type": backend})
    out = await get_enforcement_policy(ctx)
    assert out["success"] and out["policy"]["max_mode"] == "warn"
    changed = await set_enforcement_mode(ctx, "spec_quality", "block")
    assert changed["code"] == "NOT_SUPPORTED" and "native o en FreeForm" in changed["error"]
    skipped = await skip_enforcement(ctx, "spec_quality", "UC-1", "Un motivo suficientemente largo")
    assert skipped["code"] == "NOTHING_TO_SKIP"


# ── Confirmación de una persona (AC-05) ─────────────────────────────


def test_changing_a_mode_and_skipping_ask_a_person_in_claude_code():
    template = json.loads((ENGINE / "templates" / "settings.json.template").read_text(encoding="utf-8"))
    perms = template["permissions"]
    assert {"mcp__SpecBox-MCP__set_enforcement_mode", "mcp__SpecBox-MCP__skip_enforcement"} <= set(perms["ask"])
    assert "mcp__SpecBox-MCP__get_enforcement_policy" in perms["allow"]
    for name in ("set_enforcement_mode", "skip_enforcement"):
        assert f"mcp__SpecBox-MCP__{name}" not in perms["allow"]


# ── El changelog de cada medida (AC-07) ─────────────────────────────


def _changelog_entry(version: str) -> str:
    text = (ENGINE / "CHANGELOG.md").read_text(encoding="utf-8")
    m = re.search(rf"^## \[{re.escape(version)}\].*?(?=^## \[)", text, re.S | re.M)
    return m.group(0) if m else ""


def _engine_version() -> tuple[int, ...]:
    text = (ENGINE / "ENGINE_VERSION.yaml").read_text(encoding="utf-8")
    return tuple(int(x) for x in re.search(r"^version:\s*([\d.]+)", text, re.M).group(1).split("."))


def measures_missing_from_changelog(measures=None, entry=_changelog_entry, current=None) -> list[str]:
    """Las medidas activas cuya versión no cuenta qué cambia para los proyectos que ya existían.

    Una medida que se activa en una versión aún no publicada (``since`` mayor que la del engine) se
    comprueba en su release, cuando su entrada del CHANGELOG ya existe.
    """
    current = current or _engine_version()
    missing = []
    for key, measure in (measures or pol.MEASURES).items():
        if not measure.since or tuple(int(x) for x in measure.since.split(".")) > current:
            continue
        body = entry(measure.since)
        section = re.search(r"^### Para los proyectos que ya existían\n(.*?)(?=^### |\Z)", body, re.S | re.M)
        if not section or key not in section.group(1) or "block" not in section.group(1):
            missing.append(key)
    return missing


def test_every_active_measure_has_its_note_for_existing_projects():
    """AC-07: la versión que activa una medida dice qué cambia para los existentes y cómo pasarla a «block»."""
    assert measures_missing_from_changelog() == []


def test_the_changelog_check_catches_a_missing_note():
    fake = {"spec_quality": pol.Measure("spec_quality", "calidad", "US-123", since="9.9.0")}
    sin_nota = lambda v: "## [9.9.0]\n\n### Added\n\n- spec_quality\n"  # noqa: E731
    con_nota = lambda v: (  # noqa: E731
        "## [9.9.0]\n\n### Para los proyectos que ya existían\n\n- `spec_quality` queda en «warn»; "
        "para que bloquee: set_enforcement_mode(measure=\"spec_quality\", mode=\"block\").\n"
    )
    assert measures_missing_from_changelog(fake, sin_nota, current=(9, 9, 0)) == ["spec_quality"]
    assert measures_missing_from_changelog(fake, con_nota, current=(9, 9, 0)) == []
    # Una medida de una versión aún no publicada se comprueba en su release.
    assert measures_missing_from_changelog(fake, sin_nota, current=(9, 8, 0)) == []


# ══ UC-12213 — antes de endurecer, un informe; lo anterior queda a salvo ══

from datetime import datetime, timedelta, timezone  # noqa: E402

NOW = datetime(2026, 11, 18, 10, 0, tzinfo=timezone.utc)
GOOD_AC = "El informe muestra 3 UC abiertas con su motivo"


def _uc(uc_id, *, state="backlog", description="", acs=None):
    return {"uc_id": uc_id, "name": f"{uc_id}: Algo", "description": description, "state": state,
            "acs": acs if acs is not None else [{"ac_id": "AC-01", "text": GOOD_AC, "done": False, "evidence": []}]}


VAGO = {"ac_id": "AC-02", "text": "Funciona bien", "done": False, "evidence": []}


def test_the_report_counts_what_each_measure_would_stop_and_why_without_changing_anything():
    """AC-01."""
    ucs = [
        _uc("UC-1"),
        _uc("UC-2", acs=[{"ac_id": "AC-01", "text": GOOD_AC, "done": False}, VAGO]),
        _uc("UC-3", description="[POR DECIDIR: el proveedor]"),
        _uc("UC-4", state="review", acs=[{"ac_id": "AC-01", "text": GOOD_AC, "done": True, "evidence": []}]),
        _uc("UC-5", state="done", acs=[VAGO]),
    ]
    raw = {"origin": "existing", "measures": {}}
    snapshot = json.dumps(raw)
    report = pol.impact_report(raw, ucs, backend_type="native", now=NOW)
    assert json.dumps(raw) == snapshot  # no cambia nada
    assert report["open_ucs"] == 4
    quality = report["measures"]["spec_quality"]
    assert quality["measurable"] and quality["would_block"] == 1
    assert quality["ucs"][0]["uc_id"] == "UC-2" and "AC-02" in quality["ucs"][0]["reason"]
    assert report["measures"]["pending_decisions"]["ucs"][0]["uc_id"] == "UC-3"
    closing = report["measures"]["closing_evidence"]
    assert [u["uc_id"] for u in closing["ucs"]] == ["UC-4"] and "evidencia" in closing["ucs"][0]["reason"]
    # En «warn», todas las que detendría quedarían anteriores a la regla si pasara a «block» ahora.
    assert quality["predates_rule"] == quality["would_block"] and quality["blocks_now"] == 0
    # UC-12502: desde la 6.44.0 la aprobación de criterios se mide desde el tablero.
    assert report["measures"]["ac_approval"]["measurable"] is True


def test_ucs_open_when_a_measure_blocks_are_safe_until_they_change():
    """AC-03: anteriores a la regla mientras su texto o sus criterios no cambien."""
    vieja = _uc("UC-2", acs=[VAGO])
    stored, _ = pol.with_mode(None, "spec_quality", "block", by="ana", at=AT, backend_type="native",
                              open_ucs=pol.open_uc_fingerprints([vieja, _uc("UC-9", state="done")]))
    assert set(stored["measures"]["spec_quality"]["grandfathered"]) == {"UC-2"}  # solo las abiertas
    assert pol.predates_rule(stored, "spec_quality", vieja)
    movida = {**vieja, "state": "in_progress", "acs": [{**VAGO, "done": True, "evidence": [{"type": "test"}]}]}
    assert pol.predates_rule(stored, "spec_quality", movida)  # empezarla o marcarla no la saca
    reescrita = {**vieja, "acs": [{**VAGO, "text": "Funciona muy bien"}]}
    assert not pol.predates_rule(stored, "spec_quality", reescrita)
    nueva = _uc("UC-10", acs=[VAGO])
    assert not pol.predates_rule(stored, "spec_quality", nueva)

    policy = pol.effective_policy(stored, backend_type="native")
    assert policy["measures"]["spec_quality"]["predating_ucs"] == 1
    v = pol.check(policy, "spec_quality", failed=True, reason="AC-02 vago.", how_to_continue="Reescríbelo.",
                  predates=pol.predates_rule(stored, "spec_quality", vieja))
    assert v["outcome"] == "predates_rule" and "anterior a la regla" in v["warning"]["message"]
    v2 = pol.check(policy, "spec_quality", failed=True, reason="AC-02 vago.", how_to_continue="Reescríbelo.",
                   predates=pol.predates_rule(stored, "spec_quality", reescrita))
    assert v2["outcome"] == "blocked"

    report = pol.impact_report(stored, [vieja, reescrita | {"uc_id": "UC-3"}], backend_type="native", now=NOW)
    q = report["measures"]["spec_quality"]
    assert (q["would_block"], q["predates_rule"], q["blocks_now"]) == (2, 1, 1)

    # Seguir en «block» no amplía la lista: lo que se abre después ya cumple la regla.
    again, _ = pol.with_mode(stored, "spec_quality", "block", by="luis", at=AT, backend_type="native",
                             open_ucs={"UC-10": "x"})
    assert set(again["measures"]["spec_quality"]["grandfathered"]) == {"UC-2"}


def _ev(outcome, uc, hours, measure="spec_quality", reason=""):
    return {"measure": measure, "uc_id": uc, "outcome": outcome, "at": (NOW - timedelta(hours=hours)).isoformat(),
            "reason": reason}


def test_each_block_ends_corrected_or_skipped_and_the_skip_rate_shows():
    """AC-04."""
    events = [
        _ev("blocked", "UC-1", 50), _ev("passed", "UC-1", 40),          # corregido en 10 h
        _ev("blocked", "UC-2", 50), _ev("skipped", "UC-2", 49, reason="El cliente lo aprobó"),
        _ev("blocked", "UC-3", 100), _ev("passed", "UC-3", 20),         # pasó tarde: sigue abierto
        _ev("blocked", "UC-4", 24 * 20),                                 # fuera de la ventana de 14 días
        _ev("blocked", "UC-5", 5, measure="drift_gate"),
    ]
    stats = pol.event_stats(events, "spec_quality", now=NOW)
    assert (stats["blocks"], stats["corrected"], stats["skipped"], stats["open"]) == (3, 1, 1, 1)
    assert stats["skips"] == 1 and stats["skip_rate"] == round(1 / 3, 4)
    report = pol.impact_report({"measures": {}}, [], backend_type="native", events=events, now=NOW)
    assert report["measures"]["spec_quality"]["events"]["skip_rate"] == round(1 / 3, 4)
    assert report["measures"]["drift_gate"]["events"]["blocks"] == 1


def test_a_measure_is_a_block_by_default_candidate_only_with_14_days_20_blocks_and_10_percent_skips():
    """AC-05."""
    def series(blocks, skips, first_days_ago):
        evs = [_ev("blocked", f"UC-{i}", 24 * first_days_ago if i == 0 else i) for i in range(blocks)]
        return evs + [_ev("skipped", f"UC-{i}", 1) for i in range(skips)]

    # 15 días bloqueando, 24 bloqueos en la ventana y 2 saltos (8 %): candidata.
    ready = pol.readiness(series(25, 2, 15), now=NOW)["spec_quality"]
    assert ready["candidate"] is True and "Candidata" in ready["verdict"]
    assert (ready["blocks"], ready["skips"]) == (24, 2)
    assert "Sin dato" in pol.readiness(series(12, 0, 15), now=NOW)["spec_quality"]["verdict"]
    many = pol.readiness(series(25, 5, 15), now=NOW)["spec_quality"]  # 5 de 24: 21 %
    assert many["candidate"] is False and "Demasiados saltos" in many["verdict"]
    assert pol.readiness(series(25, 2, 15), now=NOW)["drift_gate"]["candidate"] is False  # otra medida, sin dato
    short = pol.readiness(series(25, 0, 3), now=NOW)["spec_quality"]
    assert short["candidate"] is False and "14 días" in short["verdict"]


def test_no_measure_is_born_in_block_without_its_14_day_proof():
    """AC-05: un «block» de partida exige el fichero de doc/enforcement/readiness con la regla cumplida, salvo
    decisión de una persona escrita en BLOCK_BY_DECISION (US-157: solo sus cuatro medidas)."""
    assert set(pol.BLOCK_BY_DECISION) == set(BORN_BLOCKING)
    assert all("2026-12-11" in why and "US-157" in why for why in pol.BLOCK_BY_DECISION.values())
    folder = ENGINE / "doc" / "enforcement" / "readiness"
    for key, measure in pol.MEASURES.items():
        if "block" not in (measure.new_default, measure.existing_default) or key in pol.BLOCK_BY_DECISION:
            continue
        proof = folder / f"{key}.json"
        assert proof.exists(), f"{key} nace en «block» sin {proof.relative_to(ENGINE)}"
        data = json.loads(proof.read_text())
        assert data["candidate"] is True and data["blocks"] >= pol.READINESS_MIN_BLOCKS
        assert data["skip_rate"] <= pol.READINESS_MAX_SKIP_RATE
        checked, first = datetime.fromisoformat(data["checked_at"]), datetime.fromisoformat(data["first_block_at"])
        assert checked - first >= timedelta(days=pol.WINDOW_DAYS)


async def test_going_to_block_shows_the_report_first_and_asks_for_confirmation():
    """AC-02 en FreeForm: la primera llamada no cambia nada; con el código, se aplica."""
    item_us = {"id": "ff-us", "name": "US-01: H", "labels": ["US"], "state": "backlog", "meta": {"us_id": "US-01"}}
    item_uc = {"id": "ff-uc", "name": "UC-001: C", "description": "", "labels": ["UC"], "state": "backlog",
               "parent_id": "ff-us", "meta": {"uc_id": "UC-001", "us_id": "US-01"}}
    item_ac = {"id": "ff-ac", "name": "[AC-01] Funciona bien", "labels": ["AC"], "state": "backlog",
               "parent_id": "ff-uc", "meta": {"ac_id": "AC-01"}}
    board = json.dumps([item_us, item_uc, item_ac])
    policy = json.dumps(pol.new_policy())

    first = await set_enforcement_mode(None, "spec_quality", "block", policy_content=policy, board_content=board)
    assert first["success"] is False and first["code"] == "CONFIRMATION_REQUIRED"
    assert first["impact"]["would_block"] == 1 and first["impact"]["ucs"][0]["uc_id"] == "UC-001"
    assert "policy_content" not in first and first["confirm"] in first["error"]

    wrong = await set_enforcement_mode(None, "spec_quality", "block", confirm="x", policy_content=policy,
                                       board_content=board)
    assert wrong["code"] == "CONFIRMATION_REQUIRED"
    done = await set_enforcement_mode(None, "spec_quality", "block", confirm=first["confirm"], policy_content=policy,
                                      board_content=board)
    assert done["success"] and done["mode"] == "block"
    saved = json.loads(done["policy_content"])
    assert list(saved["measures"]["spec_quality"]["grandfathered"]) == ["UC-001"]

    # Bajar a «warn» u «off» no pide confirmación ni el tablero.
    down = await set_enforcement_mode(None, "spec_quality", "warn", policy_content=done["policy_content"])
    assert down["success"] and down["mode"] == "warn"
    sin_tablero = await set_enforcement_mode(None, "spec_quality", "block", policy_content=policy)
    assert sin_tablero["code"] == "BOARD_CONTENT_REQUIRED"


async def test_freeform_impact_and_events_travel_as_content(tmp_path):
    """AC-01 y AC-04 en FreeForm, por contenido y en disco."""
    out = await get_enforcement_impact(None, policy_content="", board_content="[]", events_content="")
    assert out["success"] and out["report"]["open_ucs"] == 0
    rec = await record_enforcement_event(None, "spec_quality", "UC-7", "blocked", policy_content="", actor="Ana")
    assert rec["success"] and json.loads(rec["event_line"])["outcome"] == "blocked"
    bad = await record_enforcement_event(None, "spec_quality", "UC-7", "skipped", policy_content="")
    assert bad["code"] == "INVALID_OUTCOME"

    ctx = _Ctx({"backend_type": "freeform", "root_path": str(tmp_path)})
    await record_enforcement_event(ctx, "spec_quality", "UC-7", "blocked")
    await record_enforcement_event(ctx, "spec_quality", "UC-7", "passed")
    lines = (tmp_path / "enforcement_events.jsonl").read_text().splitlines()
    assert [json.loads(x)["outcome"] for x in lines] == ["blocked", "passed"]
    report = await get_enforcement_impact(ctx)
    assert report["report"]["measures"]["spec_quality"]["events"]["corrected"] == 1


async def test_trello_has_no_impact_to_measure():
    out = await get_enforcement_impact(_Ctx({"backend_type": "trello"}))
    assert out["success"] and out["report"] is None and "warn" in out["notice"]


# ══ US-157 · UC-15703 AC-06 — avisos y detalles de los eventos ══

DETAILS = {"agent_type": "specbox-fase", "step": "aviso", "calls": 80, "minutes": 30.5, "context_tokens": 120000}


async def test_a_warning_is_recorded_with_its_details_and_without_them_the_line_is_as_before():
    out = await record_enforcement_event(None, "subagent_budget", "UC-15703", "warned", policy_content="",
                                         actor="Ana", details=DETAILS)
    assert out["success"] and out["recorded"]
    line = json.loads(out["event_line"])
    assert line == out["event"] and line["outcome"] == "warned"
    assert {k: line[k] for k in DETAILS} == DETAILS
    plain = await record_enforcement_event(None, "spec_quality", "UC-7", "blocked", policy_content="", actor="Ana")
    assert set(json.loads(plain["event_line"])) == {"measure", "uc_id", "outcome", "at", "by"}
    command = await record_enforcement_event(None, "subagent_commands", "UC-15702", "blocked", policy_content="",
                                             details={"agent_type": "specbox-fase", "command_class": "mutacion"})
    assert json.loads(command["event_line"])["command_class"] == "mutacion"


@pytest.mark.parametrize("details", [
    {"nota": "el subagente dijo que lo lanzaba"},
    {"agent_type": "specbox fase con espacios"},
    {"agent_type": "a" * 65},
    {"agent_type": ""},
    {"agent_type": "specbox-fase\n"},
    {"step": "pausa"},
    {"step": ["aviso"]},
    {"command_class": "lint"},
    {"calls": -1},
    {"calls": True},
    {"calls": 3.5},
    {"calls": "80"},
    {"calls": 10**400},
    {"context_tokens": 10**9},
    {"minutes": float("nan")},
    {"minutes": float("inf")},
    {"minutes": -0.1},
    ["agent_type", "specbox-fase"],
    "agent_type=specbox-fase",
])
async def test_details_with_an_unknown_key_free_text_or_out_of_range_record_nothing(tmp_path, details):
    ctx = _Ctx({"backend_type": "freeform", "root_path": str(tmp_path)})
    out = await record_enforcement_event(ctx, "subagent_budget", "UC-15703", "warned", details=details)
    assert out["success"] is False and out["code"] == "INVALID_DETAILS"
    assert "No se registró nada" in out["error"]
    assert not (tmp_path / "enforcement_events.jsonl").exists()
    trello = await record_enforcement_event(_Ctx({"backend_type": "trello"}), "subagent_budget", "UC-15703",
                                            "warned", details=details)
    assert trello["code"] == "INVALID_DETAILS"  # se rechaza antes de mirar el tablero


def test_the_details_error_never_repeats_the_value():
    with pytest.raises(pol.PolicyError) as e:
        pol.validate_event_details({"agent_type": "frase secreta del usuario"})
    assert "frase secreta" not in str(e.value)
    with pytest.raises(pol.PolicyError) as e:
        pol.validate_event_details({"frase secreta del usuario": 1})
    assert "frase secreta" not in str(e.value) and "(1)" in str(e.value)
    assert pol.validate_event_details(None) == {} and pol.validate_event_details({}) == {}
    zeros = {"minutes": 0, "calls": 0, "context_tokens": 0}
    assert pol.validate_event_details(zeros) == zeros


def test_the_written_reason_of_a_skip_is_not_replaced_by_the_key_of_a_detail():
    """UC-17701: la línea de FreeForm tiene un solo ``reason``: la frase del salto o la clave del motivo."""
    from server.tools.enforcement import _event_line

    detalle = {"reason": "no_reason"}
    salto = _event_line("stop_reason", "UC-1", "skipped", AT, "ana", "Lo pidió el cliente el martes.", detalle)
    assert json.loads(salto)["reason"] == "Lo pidió el cliente el martes."
    assert json.loads(_event_line("stop_reason", "UC-1", "warned", AT, "ana", details=detalle))["reason"] == "no_reason"


def test_a_warning_counts_neither_as_a_block_nor_as_its_correction():
    """event_stats: blocked → warned → passed corrige; blocked → warned queda abierto; solo warned, nada."""
    corrected = [_ev("blocked", "UC-1", 10, "subagent_budget"), _ev("warned", "UC-1", 9, "subagent_budget"),
                 _ev("passed", "UC-1", 5, "subagent_budget")]
    stats = pol.event_stats(corrected, "subagent_budget", now=NOW)
    assert (stats["blocks"], stats["corrected"], stats["open"]) == (1, 1, 0)
    pending = pol.event_stats(corrected[:2], "subagent_budget", now=NOW)
    assert (pending["blocks"], pending["corrected"], pending["open"]) == (1, 0, 1)
    only = pol.event_stats([_ev("warned", "UC-1", 3, "subagent_budget")], "subagent_budget", now=NOW)
    assert (only["blocks"], only["corrected"], only["skips"], only["first_block_at"]) == (0, 0, 0, None)
    ready = pol.readiness([_ev("warned", f"UC-{i}", i) for i in range(30)], now=NOW)["spec_quality"]
    assert (ready["blocks"], ready["candidate"]) == (0, False)


async def test_freeform_on_disk_reads_warnings_but_does_not_count_them(tmp_path):
    ctx = _Ctx({"backend_type": "freeform", "root_path": str(tmp_path)})
    await record_enforcement_event(ctx, "subagent_budget", "UC-15703", "blocked", details={**DETAILS, "step": "corte"})
    await record_enforcement_event(ctx, "subagent_budget", "UC-15703", "warned", details=DETAILS)
    lines = [json.loads(x) for x in (tmp_path / "enforcement_events.jsonl").read_text().splitlines()]
    assert [x["outcome"] for x in lines] == ["blocked", "warned"] and lines[1]["calls"] == 80
    events = (await get_enforcement_impact(ctx))["report"]["measures"]["subagent_budget"]["events"]
    assert (events["blocks"], events["corrected"], events["open"]) == (1, 0, 1)
    await record_enforcement_event(ctx, "subagent_budget", "UC-15703", "passed")
    events = (await get_enforcement_impact(ctx))["report"]["measures"]["subagent_budget"]["events"]
    assert (events["blocks"], events["corrected"], events["open"]) == (1, 1, 0)
