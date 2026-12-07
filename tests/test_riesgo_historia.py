"""UC-14902 (US-149) — una pasada por riesgo al fusionar la historia: el tablero.

La regla determinista tiene sus pruebas en tests/hooks/riesgo-historia.test.mjs; aquí:

- la regla del servidor (server/riesgo_historia.py) decide lo mismo que la del hook, con el mismo
  fichero de patrones;
- AC-01 / AC-04: «sin riesgo» queda en el tablero con la versión de la regla y los ficheros; el
  servidor rechaza un «sin riesgo» con un fichero que es riesgo por su ruta;
- AC-02: la revisión única por historia: un segundo intento responde «ya se hizo», también con dos
  intentos a la vez en native; los hallazgos se guardan una vez;
- story_risk_status dice si la fusión cierra la historia;
- la migración 0041 y su copia; /implement lleva el paso y el encargo limitado a seguridad y datos.
"""

from __future__ import annotations

import asyncio
import json
import shutil
import subprocess
from pathlib import Path

import pytest

from server.riesgo_historia import evaluate_changes, load_patterns, parse_patterns, path_triggers
from server.tools.riesgo_historia import record_story_risk, story_risk_status
from tests.test_spec_gate_start_uc import CTX, _cleanup, _native_board, pg

ROOT = Path(__file__).resolve().parent.parent
VERSION = load_patterns()["version"]

US = {"id": "us7", "name": "US-07: Cobros", "description": "", "state": "in_progress", "labels": ["US"],
      "meta": {"us_id": "US-07"}}


def _uc(n: int, state: str, **meta) -> dict:
    return {"id": f"uc70{n}", "name": f"UC-70{n}: Caso {n}", "description": "", "state": state, "labels": ["UC"],
            "parent_id": "us7", "meta": {"uc_id": f"UC-70{n}", "us_id": "US-07", **meta}}


def _board(*ucs: dict) -> str:
    return json.dumps([US, *ucs])


# ── La regla: la misma en el hook y en el servidor ─────────────────

CASES = [
    {"path": "web/src/pages/project/TabMembers.tsx", "added": ["const isAdmin = project_members.length > 0;"]},
    {"path": "server/db/migrations/0041_story_risk.sql", "added": ["CREATE TABLE x ();"]},
    {"path": "server/db/setup.py", "added": ['conn.execute("GRANT SELECT ON items TO authenticated")']},
    {"path": "server/auth.py", "added": ["def require_role(user, role):"]},
    {"path": "src/lib/pay.ts", "added": ["await stripe.paymentIntents.create({ amount })"]},
    {"path": "api/routes.py", "added": ['@router.delete("/items/{item_id}")']},
    {"path": "web/src/pages/Plan.tsx", "added": ["import { loadStripe } from '@stripe/stripe-js';"]},
    {"path": "server/purge.py", "added": ["    TRUNCATE items;", "closed_files_truncated = True"]},
    {"path": "tests/test_borrado.py", "added": ['conn.execute("DELETE FROM items")']},
    {"path": "doc/acceso.md", "added": ["GRANT SELECT ON items TO anon;"]},
    {"path": "apps/test/migrations/0001.sql", "added": ["DROP TABLE x;"]},
    {"path": "openapi.yaml", "added": ["paths: {}"]},
    {"path": "server/rbac/rules.py", "added": None},
    {"path": "web/src/checkout/Pay.tsx", "added": ["<button>Pagar</button>"]},
    # Hallazgos 1 y 3 de la revisión única de US-149: una línea quitada y la clave de servicio en una pantalla.
    {"path": "server/backends/native_backend.py", "added": [], "removed": ["        await self._require_membership_cached(board_id)"]},
    {"path": "web/src/lib/admin.tsx", "added": ["const db = createClient(url, import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY)"]},
    # UC-15303: Laravel. Borrados y permisos, lo que solo lee, sembradores, factorías y una migración.
    {"path": "routes/api.php", "added": ["Route::delete('/facturas/{factura}', [FacturaController::class, 'destroy']);"]},
    {"path": "app/Models/Factura.php", "added": [], "removed": ["        $this->forceDeleteQuietly();"]},
    {"path": "app/Services/Limpieza.php", "added": ["        DB::table('facturas')->where('anulada', true)->delete();", "        Factura::destroy($ids);"]},
    {"path": "app/Jobs/LimpiarAdjuntos.php", "added": ["        Storage::disk('s3')->delete($adjunto->ruta);"]},
    {"path": "app/Policies/FacturaPolicy.php", "added": ["    public function view(User $user, Factura $factura): bool"]},
    {"path": "app/Providers/AuthServiceProvider.php", "added": ["        Gate::define('emitir-factura', fn (User $user) => $user->esAdministrador());"]},
    {"path": "app/Http/Controllers/FacturaController.php", "added": ["        $this->authorize('update', $factura);", "        $facturas = Factura::where('cliente_id', $id)->get();"]},
    {"path": "routes/web.php", "added": ["Route::get('/facturas', [FacturaController::class, 'index']);"]},
    {"path": "src/cache.ts", "added": ["  cache.delete(clave);"]},
    {"path": "database/seeders/FacturaSeeder.php", "added": ["        DB::table('facturas')->truncate();"]},
    {"path": "database/factories/FacturaFactory.php", "added": ["            $factura->delete();"]},
    {"path": "modules/Facturas/FacturaTest.php", "added": ["        $factura->forceDelete();"]},
    {"path": "database/migrations/2026_12_07_000000_create_facturas_table.php", "added": ["        Schema::dropIfExists('facturas');"]},
    # Hallazgos 1 a 3 de la revisión única de US-153: factorías fuera de database/, borrados estáticos, Blade.
    {"path": "src/factories/adminClient.ts", "added": ["const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY)"]},
    {"path": "app/Console/Commands/Purgar.php", "added": ["        User::truncate();", "        Storage::delete($ruta);"]},
    {"path": "app/Services/Sql.php", "added": ["        DB::delete($sql, [$id]);"]},
    {"path": "resources/views/empleados/show.blade.php", "added": [], "removed": ["@can('ver-salarios')"]},
    {"path": "resources/views/facturas/borrar.blade.php", "added": ["<form method=\"POST\">@method('DELETE')"]},
]


def test_the_server_reads_the_same_patterns_file_and_rejects_a_broken_one():
    text = (ROOT / ".claude/hooks/lib/riesgo-patrones.mjs").read_text(encoding="utf-8")
    assert parse_patterns(text)["version"] == VERSION
    assert {r["id"] for r in load_patterns()["reglas"]} == {
        "politica_de_acceso", "clave_de_servicio", "permisos", "pagos", "borrado"}
    with pytest.raises(ValueError):
        parse_patterns("export default {\"reglas\": []};")


def test_the_server_rule_decides_the_same_as_the_hook():
    if not shutil.which("node"):
        pytest.skip("sin node")
    script = (
        "import { evaluarCambios } from './.claude/hooks/lib/riesgo-historia.mjs';"
        f"const cases = {json.dumps(CASES)};"
        "process.stdout.write(JSON.stringify(evaluarCambios(cases, { sinComprobar: ['UC-9'] })));"
    )
    out = subprocess.run(["node", "--input-type=module", "-e", script], check=False, cwd=ROOT, capture_output=True,
                         text=True, timeout=60)
    assert out.returncode == 0, out.stderr
    hook = json.loads(out.stdout)
    server = evaluate_changes(CASES, unchecked=["UC-9"])
    assert server == hook
    rules = sorted(f"{t['path']} {t['rule']}" for t in server["triggers"])
    assert rules == [
        "api/routes.py borrado",
        "app/Console/Commands/Purgar.php borrado",
        "app/Http/Controllers/FacturaController.php permisos",
        "app/Jobs/LimpiarAdjuntos.php borrado",
        "app/Models/Factura.php borrado",
        "app/Policies/FacturaPolicy.php permisos",
        "app/Providers/AuthServiceProvider.php permisos",
        "app/Services/Limpieza.php borrado",
        "app/Services/Sql.php borrado",
        "apps/test/migrations/0001.sql borrado",
        "apps/test/migrations/0001.sql migracion",
        "database/migrations/2026_12_07_000000_create_facturas_table.php borrado",
        "database/migrations/2026_12_07_000000_create_facturas_table.php migracion",
        "openapi.yaml contrato_de_api",
        "resources/views/empleados/show.blade.php permisos",
        "routes/api.php borrado",
        "server/auth.py permisos",
        "server/backends/native_backend.py permisos",
        "server/db/migrations/0041_story_risk.sql migracion",
        "server/db/setup.py politica_de_acceso",
        "server/purge.py borrado",
        "server/rbac/rules.py permisos",
        "src/factories/adminClient.ts clave_de_servicio",
        "src/lib/pay.ts pagos",
        "web/src/checkout/Pay.tsx pagos",
        "web/src/lib/admin.tsx clave_de_servicio",
        "web/src/pages/Plan.tsx pagos",
    ]
    assert sorted(server["excluded"]) == [
        "database/factories/FacturaFactory.php", "database/seeders/FacturaSeeder.php", "doc/acceso.md",
        "modules/Facturas/FacturaTest.php", "tests/test_borrado.py",
    ]
    # UC-15303 AC-04: la regla sube de versión y el veredicto la lleva (2026-12-07.2 tras la revisión por riesgo).
    assert VERSION == "2026-12-07.2"
    assert server["rule_version"] == hook["rule_version"] == "2026-12-07.2"


def test_screens_only_are_no_risk_and_path_triggers_only_see_paths():
    screens = evaluate_changes([CASES[0], {"path": "web/src/components/Badge.css", "added": [".a{}"]}])
    assert screens["verdict"] == "sin_riesgo" and screens["triggers"] == []
    assert [t["rule"] for t in path_triggers(["server/auth.py", "web/src/x.tsx"])] == []
    assert [t["rule"] for t in path_triggers(["supabase/migrations/x.sql"])] == ["migracion"]


# ── El tablero en FreeForm ──────────────────────────────────────────


async def test_status_says_whether_this_merge_closes_the_story():
    open_ = await story_risk_status("ff", "UC-702", CTX, items_content=_board(_uc(1, "done"), _uc(2, "in_progress"),
                                                                             _uc(3, "backlog")))
    assert open_["success"] and open_["us_id"] == "US-07" and open_["closes_story"] is False
    closes = await story_risk_status("ff", "UC-702", CTX, items_content=_board(
        _uc(1, "done", closed_files=["a.sql"], closed_files_by_repo={"Org/b": ["b.sql"]}),
        _uc(2, "in_progress"), _uc(3, "archived")))
    assert closes["closes_story"] is True
    assert closes["latest"] is None and closes["review"] is None and closes["rule_version"] == VERSION
    [first] = [u for u in closes["ucs"] if u["uc_id"] == "UC-701"]
    assert first["closed_files"] == ["a.sql"]
    by_repo = await story_risk_status("ff", "UC-702", CTX, repo="Org/b", items_content=_board(
        _uc(1, "done", closed_files=["a.sql"], closed_files_by_repo={"Org/b": ["b.sql"]}), _uc(2, "review")))
    assert [u["closed_files"] for u in by_repo["ucs"] if u["uc_id"] == "UC-701"] == [["b.sql"]]
    missing = await story_risk_status("ff", "UC-799", CTX, items_content=_board(_uc(1, "done")))
    assert missing["code"] == "UC_NOT_FOUND"


async def test_ac04_no_risk_is_recorded_with_the_rule_and_its_files():
    board = _board(_uc(1, "done"), _uc(2, "review"))
    out = await record_story_risk("ff", "US-07", "sin_riesgo", VERSION, CTX, files=["web/src/pages/Home.tsx"],
                                  recorded_by="ana", client_session_id="sess-1", items_content=board)
    assert out["status"] == "recorded", out
    us = next(i for i in json.loads(out["items_content"]) if i["id"] == "us7")
    latest = us["meta"]["story_risk_latest"]
    assert latest["verdict"] == "sin_riesgo" and latest["rule_version"] == VERSION
    assert latest["files"] == ["web/src/pages/Home.tsx"] and latest["by"] == "ana" and latest["session_id"] == "sess-1"
    status = await story_risk_status("ff", "UC-702", CTX, items_content=out["items_content"])
    assert status["latest"]["files"] == ["web/src/pages/Home.tsx"]


async def test_no_risk_with_a_file_that_is_a_risk_by_its_path_is_rejected():
    out = await record_story_risk("ff", "US-07", "sin_riesgo", VERSION, CTX,
                                  files=["web/src/pages/Home.tsx", "db/migrations/0002_borrar.sql"],
                                  items_content=_board(_uc(1, "done")))
    assert out["code"] == "STORY_HAS_RISK"
    assert [t["path"] for t in out["triggers"]] == ["db/migrations/0002_borrar.sql"]


async def test_ac02_one_review_per_story_and_its_findings_once():
    board = _board(_uc(1, "done"), _uc(2, "review"))
    first = await record_story_risk("ff", "US-07", "riesgo", VERSION, CTX, files=["db/migrations/1.sql"],
                                    triggers=[{"path": "db/migrations/1.sql", "rule": "migracion"}],
                                    recorded_by="ana", items_content=board)
    assert first["status"] == "reserved", first
    second = await record_story_risk("ff", "US-07", "riesgo", VERSION, CTX, recorded_by="eva",
                                     items_content=first["items_content"])
    assert second["status"] == "review_pending"  # hallazgo 4: reservada y sin terminar no es «hecha»
    assert second["record"]["by"] == "ana" and "do not launch another" in second["note"]
    finding = {"summary": "El borrado no comprueba el proyecto", "ac_id": "AC-02", "uc_id": "UC-701",
               "test": "tests/test_borrado.py::test_solo_su_proyecto"}
    done = await record_story_risk("ff", "US-07", "riesgo", VERSION, CTX, findings=[finding],
                                   items_content=second["items_content"])
    assert done["status"] == "findings_recorded"
    assert done["record"]["findings"] == [finding] and done["record"]["reviewed_at"]
    again = await record_story_risk("ff", "US-07", "riesgo", VERSION, CTX, findings=[],
                                    items_content=done["items_content"])
    assert again["status"] == "already_recorded" and again["record"]["findings"] == [finding]
    third = await record_story_risk("ff", "US-07", "riesgo", VERSION, CTX, items_content=again["items_content"])
    assert third["status"] == "already_reviewed" and "do not launch another" in third["note"]
    no_risk = await record_story_risk("ff", "US-07", "sin_riesgo", VERSION, CTX, files=["a.tsx"],
                                      items_content=again["items_content"])
    assert no_risk["status"] == "already_reviewed"


async def test_finding4_the_same_session_resumes_its_unfinished_review():
    """Hallazgo 4 de la revisión única de US-149: la sesión que reservó y se cortó la retoma."""
    board = _board(_uc(1, "done"), _uc(2, "review"))
    first = await record_story_risk("ff", "US-07", "riesgo", VERSION, CTX, client_session_id="sess-1", items_content=board)
    again = await record_story_risk("ff", "US-07", "riesgo", VERSION, CTX, client_session_id="sess-1",
                                    items_content=first["items_content"])
    assert again["status"] == "reserved" and again["resumed"] is True
    other = await record_story_risk("ff", "US-07", "riesgo", VERSION, CTX, client_session_id="sess-2",
                                    items_content=first["items_content"])
    assert other["status"] == "review_pending"


async def test_finding5_a_risk_the_single_review_did_not_read_is_named():
    """Hallazgo 5: la revisión única no tapa un riesgo que entra después en la historia."""
    board = _board(_uc(1, "done"), _uc(2, "review"))
    first = await record_story_risk("ff", "US-07", "riesgo", VERSION, CTX, files=["db/migrations/0001_cobros.sql"],
                                    items_content=board)
    done = await record_story_risk("ff", "US-07", "riesgo", VERSION, CTX, findings=[],
                                   items_content=first["items_content"])
    later = await record_story_risk("ff", "US-07", "riesgo", VERSION, CTX,
                                    files=["db/migrations/0001_cobros.sql", "db/migrations/0002_permisos.sql"],
                                    triggers=[{"path": "db/migrations/0001_cobros.sql", "rule": "migracion"},
                                              {"path": "db/migrations/0002_permisos.sql", "rule": "migracion"}],
                                    items_content=done["items_content"])
    assert later["status"] == "already_reviewed"
    assert later["uncovered"] == ["db/migrations/0002_permisos.sql"]
    assert "did not read" in later["note"]


async def test_finding6_no_risk_also_checks_the_files_the_story_already_closed():
    """Hallazgo 6: «sin riesgo» con files=[] no tapa una migración de una UC cerrada de la historia."""
    board = _board(_uc(1, "done", closed_files=["db/migrations/0001_cobros.sql"]), _uc(2, "review"))
    out = await record_story_risk("ff", "US-07", "sin_riesgo", VERSION, CTX, files=[], items_content=board)
    assert out["code"] == "STORY_HAS_RISK"
    assert [t["path"] for t in out["triggers"]] == ["db/migrations/0001_cobros.sql"]


async def test_bad_input_is_rejected_with_a_code():
    board = _board(_uc(1, "done"))
    assert (await record_story_risk("ff", "US-07", "quizá", VERSION, CTX, items_content=board))["code"] == "INVALID_VERDICT"
    assert (await record_story_risk("ff", "US-07", "riesgo", "", CTX, items_content=board))["code"] == "INVALID_RULE_VERSION"
    bad = await record_story_risk("ff", "US-07", "riesgo", VERSION, CTX, findings=[{"ac_id": "AC-01"}], items_content=board)
    assert bad["code"] == "INVALID_INPUT"
    mixed = await record_story_risk("ff", "US-07", "sin_riesgo", VERSION, CTX, findings=[], items_content=board)
    assert mixed["code"] == "INVALID_INPUT"
    assert (await record_story_risk("ff", "US-99", "riesgo", VERSION, CTX, items_content=board))["code"] == "US_NOT_FOUND"


# ── Native ──────────────────────────────────────────────────────────


@pg
async def test_native_keeps_one_review_even_with_two_attempts_at_once(monkeypatch, tmp_path):
    pool, pid, dev, _token, ctx = await _native_board(
        monkeypatch, tmp_path, criteria={"UC-01": ["El cobro queda registrado"], "UC-02": ["La pantalla muestra el cobro"]})
    try:
        status = await story_risk_status(pid, "UC-02", ctx)
        assert status["us_id"] == "US-01" and status["closes_story"] is False  # UC-01 sigue en backlog
        from server.tools.spec_driven import get_session_backend

        backend = await get_session_backend(ctx)
        try:
            uc1 = await backend.find_item_by_field(pid, "uc_id", "UC-01")
            await backend.update_item(pid, uc1.id, state="done")
        finally:
            await backend.close()
        assert (await story_risk_status(pid, "UC-02", ctx))["closes_story"] is True

        ok = await record_story_risk(pid, "US-01", "sin_riesgo", VERSION, ctx, files=["web/a.tsx"],
                                     client_session_id="sess-1")
        assert ok["status"] == "recorded" and ok["record"]["by"] == dev
        later = await record_story_risk(pid, "US-01", "sin_riesgo", VERSION, ctx, files=["web/b.tsx"])
        assert later["status"] == "recorded"
        assert (await story_risk_status(pid, "UC-02", ctx))["latest"]["files"] == ["web/b.tsx"]  # vale el último

        a, b = await asyncio.gather(
            record_story_risk(pid, "US-01", "riesgo", VERSION, ctx, files=["db/migrations/1.sql"]),
            record_story_risk(pid, "US-01", "riesgo", VERSION, ctx, files=["db/migrations/1.sql"]),
        )
        assert sorted([a["status"], b["status"]]) == ["reserved", "review_pending"]
        done = await record_story_risk(pid, "US-01", "riesgo", VERSION, ctx, findings=[{"summary": "Nada grave"}])
        assert done["status"] == "findings_recorded"
        again = await record_story_risk(pid, "US-01", "riesgo", VERSION, ctx, findings=[])
        assert again["status"] == "already_recorded"
        async with pool.acquire() as conn:
            rows = await conn.fetch("SELECT verdict, findings FROM story_risk_checks WHERE project_id = $1 "
                                    "ORDER BY id", pid)
        assert [r["verdict"] for r in rows] == ["sin_riesgo", "sin_riesgo", "riesgo"]
        assert json.loads(rows[-1]["findings"]) == [{"summary": "Nada grave"}]
        status = await story_risk_status(pid, "UC-02", ctx)
        assert status["review"]["findings"] == [{"summary": "Nada grave"}] and status["review"]["by"] == dev
    finally:
        await _cleanup(pool, pid, dev)


# ── Migración y /implement ──────────────────────────────────────────


def test_the_migration_adds_one_closed_table_and_has_its_twin():
    src = ROOT / "server/db/migrations/0041_story_risk.sql"
    [twin] = list((ROOT / "supabase/migrations").glob("*_story_risk.sql"))
    assert src.read_bytes() == twin.read_bytes()
    sql = src.read_text(encoding="utf-8")
    assert "CREATE TABLE IF NOT EXISTS story_risk_checks" in sql
    assert "WHERE verdict = 'riesgo'" in sql and "ENABLE ROW LEVEL SECURITY" in sql
    import re

    # No toca filas existentes ni otras tablas: ninguna sentencia de datos, y solo altera la suya.
    assert not re.search(r"^\s*(UPDATE|DELETE|INSERT|TRUNCATE)\b", sql, re.MULTILINE | re.IGNORECASE)
    assert set(re.findall(r"ALTER TABLE (\S+)", sql)) == {"public.story_risk_checks"}


def test_implement_runs_the_pass_and_the_assignment_is_limited_to_security_and_data():
    skill = (ROOT / ".claude/skills/implement/SKILL.md").read_text(encoding="utf-8")
    assert "riesgo-historia.mjs" in skill and "record_story_risk" in skill and "encargo-riesgo.md" in skill
    brief = (ROOT / ".claude/skills/implement/reference/encargo-riesgo.md").read_text(encoding="utf-8")
    assert "seguridad" in brief and "datos" in brief
    assert "No revises" in brief  # lo que queda fuera del encargo
    assert "falla antes del arreglo" in brief  # AC-03: cada hallazgo es una prueba
