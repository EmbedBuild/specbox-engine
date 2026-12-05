"""check_plan_contract — el plan relaciona cada criterio con su fase y sus ficheros (US-126 · UC-12604).

Pura: recibe el texto del plan y los criterios de sus UC; no lee ni guarda nada. /plan la llama antes
de entregar un plan, y /implement al empezar para saber si puede enlazar cada criterio con su fase.
"""

from __future__ import annotations

import re
from typing import Any

from ..impact_radius import ImpactConfigError, plan_impact
from ..plan_contract import (
    CONTRACT_NOTICE_OLD_PLAN,
    PlanContract,
    incomplete_phases,
    parse_plan_contract,
    uncovered_criteria,
)

DEPS_MISSING_NOTICE = (
    "El plan no tiene la sección «## Dependencias nuevas»: escribe una línea por paquete "
    "(«- pypi: nombre», «- npm: nombre») o «Ninguna». La puerta de desviación compara con ella."
)

_CONTRACT_NAME_RE = re.compile(r"contrato|contract", re.IGNORECASE)
_TEST_PATH_RE = re.compile(
    r"\.(test|spec)\.[^/]+$|(^|/)(tests?|e2e|__tests__|spec)/|(^|/)test_[^/]+$|_test\.[^/]+$", re.IGNORECASE
)


def is_contract_test(path: str) -> bool:
    """Una prueba de contrato: un fichero de prueba con «contrato» o «contract» en su nombre o su carpeta."""
    p = (path or "").strip().strip("`").replace("\\", "/")
    return bool(_CONTRACT_NAME_RE.search(p)) and bool(_TEST_PATH_RE.search(p))


def contract_tests_missing(
    plan_content: str, contract: PlanContract, impact: dict[str, Any] | None = None
) -> list[dict[str, Any]]:
    """Las fases que tocan un contrato de API sin su prueba de contrato en **Ficheros:** (UC-14804).

    Un contrato de API lo deciden las reglas del radio de impacto (openapi, `.proto`, GraphQL) y, con
    ``impact``, los globs del proyecto (``api_globs``: el cliente de la API, por ejemplo).
    """
    files_of = {p.title: p.files for p in contract.phases}
    out: list[dict[str, Any]] = []
    for item in plan_impact(plan_content, impact):
        if item["class"] != "api_contract":
            continue
        if any(is_contract_test(f) for f in files_of.get(item["phase"], [])):
            continue
        out.append({"phase": item["phase"], "files": item["files"]})
    return out


async def check_plan_contract(
    plan_content: str,
    uc_criteria: dict[str, list[str]] | None = None,
    default_uc: str | None = None,
    impact: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Check what a plan declares per phase (UC-12604).

    `plan_content` is the plan's text. `uc_criteria` maps each UC of the plan to its criteria ids
    ({"UC-12604": ["AC-01", ...]}); `default_uc` is the UC of a criterion written without it (only
    when the plan names no other UC). Returns contract_version (1 when at least one **Criterios:**
    line outside a code block names a criterion; 0 for an older plan, with a `notice`: /implement
    still works with it, without linking criteria to phases), the phases with their criteria and
    files, the new dependencies, `uncovered` (criteria no phase covers), `incomplete_phases` (phases
    without the **Criterios:** or the **Ficheros:** line), `unattributed` (criteria without their UC
    in a plan of several UCs) and `ok`, true only when none of the three lists has anything.

    `contract_tests_missing` (UC-14804) lists the phases that touch an API contract (the impact
    radius rules and, with `impact`, the project's `api_globs`) without a contract test in their
    **Ficheros:** line. It is a warning: it does not change `ok`.
    """
    contract = parse_plan_contract(plan_content or "", default_uc=default_uc)
    out: dict[str, Any] = {"success": True, **contract.as_dict()}
    if contract.contract_version == 0:
        out["ok"] = False
        out["notice"] = CONTRACT_NOTICE_OLD_PLAN
        return out
    missing = uncovered_criteria(contract, uc_criteria or {})
    incomplete = incomplete_phases(contract)
    unattributed = contract.unattributed()
    out["uncovered"] = missing
    out["incomplete_phases"] = incomplete
    out["unattributed"] = unattributed
    out["ok"] = not (missing or incomplete or unattributed)
    warnings: list[str] = []
    if missing:
        listed = "; ".join(f"{uc}: {', '.join(acs)}" for uc, acs in missing.items())
        warnings.append(f"Criterios que ninguna fase cubre ({listed}): añádelos a la línea **Criterios:** de su fase.")
    if incomplete:
        listed = "; ".join(f"{p['phase']} (sin {' ni '.join(p['missing'])})" for p in incomplete)
        warnings.append(f"Fases sin sus líneas: {listed}. Cada fase lleva **Criterios:** y **Ficheros:**.")
    if unattributed:
        listed = "; ".join(f"{u['phase']}: {u['ac_id']}" for u in unattributed)
        warnings.append(
            f"El plan tiene varias UC y estos criterios no dicen de cuál son ({listed}): "
            "escribe la UC delante («UC-XXXX AC-01»)."
        )
    if contract.dependencies is None:
        warnings.append(DEPS_MISSING_NOTICE)
    try:
        without_test = contract_tests_missing(plan_content or "", contract, impact)
    except ImpactConfigError as exc:
        warnings.append(f"impact no vale ({exc}): la prueba de contrato se comprueba solo con las reglas por defecto.")
        without_test = contract_tests_missing(plan_content or "", contract, None)
    out["contract_tests_missing"] = without_test
    if without_test:
        listed = "; ".join(f"{p['phase']} ({', '.join(p['files'][:3])})" for p in without_test)
        warnings.append(
            f"Fases que tocan un contrato de API sin su prueba de contrato en **Ficheros:** ({listed}): añade la "
            "prueba que compara la respuesta de la API y la base locales con la simulación del cliente "
            "(e2e/specbox/contrato.mjs)."
        )
    if warnings:
        out["warnings"] = warnings
    return out


def register_plan_contract_tools(mcp_instance) -> None:
    """Registra ``check_plan_contract`` (US-126 · UC-12604)."""
    mcp_instance.tool(
        description="Check a plan's contract (pure: pass its text as plan_content and the criteria "
        "of its UCs as uc_criteria {UC: [AC, ...]}). Returns contract_version (1 when a **Criterios:** "
        "line outside a code block names a criterion, 0 for an older plan, with a notice), the "
        "phases with their criteria and files, the plan's «Dependencias nuevas», uncovered "
        "(criteria no phase covers), incomplete_phases (phases missing the **Criterios:** or "
        "**Ficheros:** line), unattributed (criteria without their UC in a plan of several UCs) "
        "and ok. contract_tests_missing warns of phases that touch an API contract (impact radius "
        "rules, or the project's impact.api_globs) without a contract test in their files. /plan calls "
        "it before delivering a plan; /implement at the start."
    )(check_plan_contract)
