"""El contrato de un plan de /plan: fases, criterios, ficheros y dependencias (US-126 · UC-12604).

Desde UC-12604 cada fase del plan lleva dos líneas que se pueden leer:

    ### Fase 2: Retirar sin renumerar
    **Criterios:** UC-12501 AC-01, AC-03
    **Ficheros:** server/tools/spec_mutations.py, server/backends/native_backend.py

y el plan tiene una sección ``## Dependencias nuevas`` con una línea por paquete (``- pypi: rapidfuzz``)
o la palabra «Ninguna». Este módulo es puro (no lee disco): recibe el texto del plan.

``contract_version`` es 1 si al menos una línea ``**Criterios:**`` nombra algún criterio (``AC-NN``)
fuera de un bloque de código, y 0 si no: un plan anterior, o uno que solo trae líneas sueltas de
ficheros. Un plan de contrato 0 no se adivina: no tiene fases y quien lo use dice que la relación
entre fases y criterios no está. Lo que va dentro de un bloque de código (``` o ~~~) es un ejemplo y
no cuenta.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field
from typing import Any

_HEADING = re.compile(r"^(#{2,4})\s+(.+?)\s*$")
_FENCE = re.compile(r"^\s*(`{3,}|~{3,})")
#: «Fase 2: …», «Fase 2. …», «Fase 2 · …», «Fase 2 (UC-1) …», «Fase 2» sola; no «Fase 2 bloqueada» ni
#: «Fase 2.1».
_PHASE_TITLE = re.compile(r"^(?:\W+\s*)?(?:fase|phase)\s+(\d+)\s*(?:[:·—–(\[-]|\.(?!\d)|$)", re.IGNORECASE)
#: La UC de una fase: al principio del título, o justo tras «Fase N» (entre paréntesis o corchetes, o
#: tras «·», «:» o una raya). Una UC citada más adelante en el título no es la de la fase.
_HEADING_UC = re.compile(
    r"^(?:\W+\s*)?(UC-\d+[a-z]?)\b"
    r"|^(?:\W+\s*)?(?:fase|phase)\s+\d+\s*(?:[(\[]\s*|[:.·—–-]\s*)(UC-\d+[a-z]?)\b",
    re.IGNORECASE,
)
#: Una casilla de criterio («- [ ] UC-1 AC-01», «- [x] AC-02: texto»), que sí es parte de la lista.
_CRITERION_ITEM = re.compile(r"^\s*[-*]\s+\[[ xX]\]\s+\**\s*(?:UC-\d+[a-z]?\b|AC-\d+\b)", re.IGNORECASE)
_CHECKBOX = re.compile(r"^\s*[-*]\s+\[[ xX]\]")
_CRITERIA_LINE = re.compile(r"^\s*[-*]?\s*\*\*Criterios:?\*\*:?\s*(.*)$", re.IGNORECASE)
_FILES_LINE = re.compile(r"^\s*[-*]?\s*\*\*Ficheros:?\*\*:?\s*(.*)$", re.IGNORECASE)
_LIST_ITEM = re.compile(r"^\s*[-*]\s+(.+?)\s*$")
_RANGE = re.compile(
    r"\bAC-(\d+)\s*(?:\.\.|–|—|\ba\b|\bal\b|\bhasta\b|\bto\b)\s*(?:AC-)?(\d+)\b", re.IGNORECASE
)
_TOKEN = re.compile(r"\b(UC-\d+[a-z]?)\b|\bAC-(\d+)\b", re.IGNORECASE)
_BACKTICKED = re.compile(r"`([^`]+)`")
_ANNOTATION = re.compile(r"\s+\([^)]*\)\s*$")
_DEPS_HEADING = re.compile(r"^##\s+Dependencias\s+nuevas\b", re.IGNORECASE)
_DEP_LINE = re.compile(r"^\s*[-*]\s+`?([A-Za-z]+)`?\s*:\s*(.+?)\s*$")
_NONE_WORDS = {"ninguna", "ninguno", "none", "-", "—"}
#: Los gestores de paquetes que la sección «Dependencias nuevas» entiende; otra palabra antes de «:»
#: (una nota, por ejemplo) no es un paquete.
ECOSYSTEMS = frozenset({
    "pypi", "pip", "npm", "pnpm", "yarn", "pub", "dart", "go", "cargo", "gem", "maven", "gradle",
    "nuget", "composer", "brew", "apt", "docker",
})

CONTRACT_NOTICE_OLD_PLAN = (
    "El plan no relaciona fases y criterios (no tiene líneas **Criterios:** ni **Ficheros:** en sus "
    "fases): la comparación con el plan y la fase de cada criterio no están disponibles. Los planes "
    "nuevos de /plan las llevan."
)


def ac_key(number: str | int) -> str:
    """``AC-1`` y ``AC-01`` son el mismo criterio: el id con al menos dos cifras."""
    return f"AC-{int(number):02d}"


def _heading_uc(title: str) -> str | None:
    match = _HEADING_UC.search(title)
    if not match:
        return None
    return next(g for g in match.groups() if g).upper()


def _dep_names(text: str) -> list[str]:
    """``rapidfuzz, `httpx>=0.27` `` → [rapidfuzz, httpx>=0.27]; la primera palabra de cada trozo."""
    out: list[str] = []
    for part in re.split(r"[,;]", text):
        words = part.strip().strip("`").split()
        name = words[0].strip("`") if words else ""
        if name and name.lower() not in _NONE_WORDS and name not in out:
            out.append(name)
    return out


def normalize_ac(ac_id: str) -> str:
    match = re.fullmatch(r"\s*AC-(\d+)\s*", ac_id or "", re.IGNORECASE)
    return ac_key(match[1]) if match else (ac_id or "").upper()


@dataclass
class Phase:
    """Una fase del plan con lo que declara."""

    title: str
    criteria: list[tuple[str | None, str]] = field(default_factory=list)  # (UC, AC)
    files: list[str] = field(default_factory=list)
    has_criteria_line: bool = False
    has_files_line: bool = False
    uc: str | None = None  # la UC que nombra su encabezado

    def as_dict(self) -> dict[str, Any]:
        return {
            "title": self.title,
            "criteria": [{"uc_id": uc, "ac_id": ac} for uc, ac in self.criteria],
            "files": list(self.files),
            "declares_criteria": self.has_criteria_line,
            "declares_files": self.has_files_line,
        }


@dataclass
class PlanContract:
    """Lo que el plan declara: sus fases, sus dependencias nuevas y la versión del contrato."""

    phases: list[Phase]
    dependencies: list[dict[str, str]] | None  # None = el plan no tiene la sección
    contract_version: int
    named_ucs: list[str] = field(default_factory=list)  # las UC que nombran criterios o fases

    @property
    def ambiguous(self) -> bool:
        """El plan nombra varias UC: un criterio escrito sin la suya no se atribuye a ninguna."""
        return len(self.named_ucs) > 1

    def unattributed(self) -> list[dict[str, str]]:
        """Los criterios sin UC de un plan de varias UC (no se sabe de cuál son)."""
        if not self.ambiguous:
            return []
        return [{"phase": p.title, "ac_id": ac} for p in self.phases for uc, ac in p.criteria if uc is None]

    def as_dict(self) -> dict[str, Any]:
        return {
            "contract_version": self.contract_version,
            "phases": [p.as_dict() for p in self.phases],
            "dependencies": self.dependencies,
        }


def _criteria_of(text: str, uc: str | None) -> list[tuple[str | None, str]]:
    """``UC-12501 AC-01, AC-03; UC-12502 AC-02`` → [(UC-12501, AC-01), (UC-12501, AC-03), (UC-12502, AC-02)].

    Un rango (``AC-01 a AC-04``, ``AC-01..AC-04``, ``AC-01–AC-04``) cubre todos los de en medio.
    """
    expanded = _RANGE.sub(
        lambda m: ", ".join(ac_key(n) for n in range(int(m[1]), int(m[2]) + 1))
        if int(m[1]) <= int(m[2]) and int(m[2]) - int(m[1]) < 100 else m[0],
        text,
    )
    out: list[tuple[str | None, str]] = []
    current = uc
    for match in _TOKEN.finditer(expanded):
        if match.group(1):
            current = match.group(1).upper()
        else:
            pair = (current, ac_key(match.group(2)))
            if pair not in out:
                out.append(pair)
    return out


def _files_of(text: str) -> list[str]:
    """Las rutas de una línea de ficheros, separadas por comas o punto y coma. En un trozo con comillas
    invertidas cuentan las que van entre ellas («`a.py` y `b.py`»); en uno sin ellas, el trozo entero
    sin la anotación final entre paréntesis («server/x.py (nuevo)»)."""
    out: list[str] = []
    for part in re.split(r"[,;]", text):
        quoted = _BACKTICKED.findall(part)
        for raw in quoted or [part]:
            path = _ANNOTATION.sub("", raw.strip().strip("`").strip()).strip()
            if path and path.lower() not in _NONE_WORDS and path not in out:
                out.append(path)
    return out


def parse_plan_contract(plan_content: str, *, default_uc: str | None = None) -> PlanContract:
    """Las fases, las dependencias nuevas y la versión del contrato.

    Una fase es un encabezado ``##``–``####`` cuyo título empieza por «Fase N» (aunque no traiga las
    líneas, para poder decir que le faltan) o cualquier encabezado con una línea de criterios o de
    ficheros debajo. Las líneas pueden traer el contenido detrás o en una lista justo debajo.
    ``default_uc`` es la UC de un criterio escrito sin la suya, solo si el plan no nombra otra.
    """
    phases: list[Phase] = []
    current: Phase | None = None
    in_deps = False
    fence: str | None = None  # la marca que abrió el bloque de código («```», «````», «~~~»)
    deps: list[dict[str, str]] | None = None
    collecting: str | None = None  # "criteria" | "files": la lista que sigue a una línea vacía
    collected = 0

    def _register(phase: Phase) -> None:
        if not any(p is phase for p in phases):
            phases.append(phase)

    for line in (plan_content or "").splitlines():
        opener = _FENCE.match(line)
        if fence is not None:
            # Solo lo cierra una marca del mismo carácter y al menos igual de larga, sola en su línea.
            if opener and opener[1][0] == fence[0] and len(opener[1]) >= len(fence) and not line.strip()[len(opener[1]):].strip():
                fence = None
            continue
        if opener:
            fence = opener[1]
            collecting = None
            continue
        heading = _HEADING.match(line)
        if heading:
            collecting = None
            in_deps = bool(_DEPS_HEADING.match(line))
            if in_deps:
                deps = deps if deps is not None else []
                current = None
                continue
            title = heading.group(2).strip()
            current = Phase(title=title, uc=_heading_uc(title))
            if _PHASE_TITLE.match(title):
                _register(current)
            continue
        if in_deps:
            dep = _DEP_LINE.match(line)
            if dep and deps is not None and dep.group(1).lower() in ECOSYSTEMS:
                for name in _dep_names(dep.group(2)):
                    entry = {"ecosystem": dep.group(1).lower(), "name": name}
                    if entry not in deps:
                        deps.append(entry)
            continue
        if current is None:
            continue
        if collecting:
            item = _LIST_ITEM.match(line)
            # La lista acaba en la primera línea en blanco tras algún elemento o en una tarea «- [ ]»
            # (una casilla que empieza por su criterio sí es de la lista de criterios).
            is_criterion = collecting == "criteria" and _CRITERION_ITEM.match(line)
            if item and (not _CHECKBOX.match(line) or is_criterion):
                collected += 1
                if collecting == "criteria":
                    current.criteria += [c for c in _criteria_of(item[1], current.uc) if c not in current.criteria]
                else:
                    current.files += [f for f in _files_of(item[1]) if f not in current.files]
                continue
            if not line.strip() and not collected:
                continue
            collecting = None
        crit = _CRITERIA_LINE.match(line)
        if crit:
            current.has_criteria_line = True
            current.criteria += [c for c in _criteria_of(crit.group(1), current.uc) if c not in current.criteria]
            collecting = "criteria" if not crit.group(1).strip() else None
            collected = 0
            _register(current)
            continue
        files = _FILES_LINE.match(line)
        if files:
            current.has_files_line = True
            current.files += [f for f in _files_of(files.group(1)) if f not in current.files]
            collecting = "files" if not files.group(1).strip() else None
            collected = 0
            _register(current)

    if not any(p.criteria for p in phases):
        return PlanContract(phases=[], dependencies=deps, contract_version=0)

    named: list[str] = []
    for phase in phases:
        for uc in [phase.uc, *(c[0] for c in phase.criteria)]:
            if uc and uc not in named:
                named.append(uc)
    default = (default_uc or "").upper() or None
    if default and (not named or named == [default]):
        for phase in phases:
            phase.criteria = list(dict.fromkeys((uc or default, ac) for uc, ac in phase.criteria))
        named = [default]
    return PlanContract(phases=phases, dependencies=deps, contract_version=1, named_ucs=named)


def incomplete_phases(contract: PlanContract) -> list[dict[str, Any]]:
    """Las fases a las que les falta la línea de criterios o la de ficheros (UC-12604 AC-01)."""
    out: list[dict[str, Any]] = []
    for phase in contract.phases:
        missing = [name for name, has in (("Criterios", phase.has_criteria_line), ("Ficheros", phase.has_files_line)) if not has]
        if missing:
            out.append({"phase": phase.title, "missing": missing})
    return out


def _matches(contract: PlanContract, uc: str | None, uc_id: str) -> bool:
    if uc is not None:
        return uc == uc_id.upper()
    # Un criterio sin UC solo es de esta UC si el plan no nombra varias.
    return not contract.ambiguous


def uncovered_criteria(contract: PlanContract, uc_criteria: dict[str, list[str]]) -> dict[str, list[str]]:
    """Los criterios de cada UC que no aparecen en ninguna fase (UC-12604 AC-01)."""
    covered = {(uc, ac) for phase in contract.phases for uc, ac in phase.criteria}
    single = len(uc_criteria) == 1
    out: dict[str, list[str]] = {}
    for uc_id, acs in uc_criteria.items():
        missing = [
            ac for ac in acs
            if (uc_id.upper(), normalize_ac(ac)) not in covered
            and not (single and not contract.ambiguous and (None, normalize_ac(ac)) in covered)
        ]
        if missing:
            out[uc_id] = missing
    return out


def phase_of(contract: PlanContract, uc_id: str, ac_id: str) -> Phase | None:
    """La primera fase que cubre el criterio, o None."""
    key = normalize_ac(ac_id)
    for phase in contract.phases:
        for uc, ac in phase.criteria:
            if ac == key and _matches(contract, uc, uc_id):
                return phase
    return None


def _title_key(title: str) -> str:
    return " ".join((title or "").split()).casefold()


def _covers(contract: PlanContract, phase: Phase, uc_id: str, ac_id: str) -> bool:
    key = normalize_ac(ac_id)
    return any(ac == key and _matches(contract, uc, uc_id) for uc, ac in phase.criteria)


def phase_named(contract: PlanContract, title: str, uc_id: str, ac_id: str) -> Phase | None:
    """La fase del plan que nombra un recibo, para ese criterio.

    Con el mismo título: la que cubre la UC y el criterio, o la única con ese título. Si no hay ninguna
    con ese título y es «Fase N» (el plan se renumeró o el recibo abrevia), solo una fase N que cubra
    la UC y el criterio. Si no, None: quien llama usa la primera fase que nombra el criterio.
    """
    same = [p for p in contract.phases if _title_key(p.title) == _title_key(title)]
    covering = [p for p in same if _covers(contract, p, uc_id, ac_id)]
    if covering:
        return covering[0]
    if len(same) == 1:
        return same[0]
    if same:
        return None
    number = _PHASE_TITLE.match(title or "")
    if number:
        for phase in contract.phases:
            own = _PHASE_TITLE.match(phase.title)
            if own and own[1] == number[1] and _covers(contract, phase, uc_id, ac_id):
                return phase
    return None


def phase_by_number(contract: PlanContract, number: int) -> Phase | None:
    """La fase «Fase N» del plan (UC-12601), por su número y no por su posición: un plan puede
    empezar en la Fase 0. Si varias fases tienen ese número (un plan de varias UC), None: no se
    adivina cuál."""
    found = [p for p in contract.phases if (m := _PHASE_TITLE.match(p.title)) and int(m[1]) == number]
    return found[0] if len(found) == 1 else None


def expected_files(contract: PlanContract) -> list[str]:
    """Todos los ficheros que el plan espera tocar, en el orden en que aparecen."""
    out: list[str] = []
    for phase in contract.phases:
        out += [f for f in phase.files if f not in out]
    return out


# ── Casos límite de cada UC (US-149 · UC-14901) ─────────────────────
#
# Antes de guardar el plan, /plan hace una pasada sobre la spec de cada UC y propone casos límite de
# siete clases (`.claude/skills/plan/reference/casos-limite.md`). La persona decide cada uno; el plan
# los deja en una tabla bajo un encabezado «Casos límite» (con la UC en el título o en la sección):
#
#     #### Casos límite · UC-14901
#     | Caso | Clase | Decisión | Motivo | Escenario |
#     |---|---|---|---|---|
#     | Dos envíos a la vez | Dobles clics y peticiones simultáneas | Aceptado | … | `tests/acceptance/x.feature` · un solo envío |
#
# Un aceptado lleva su escenario (fichero y nombre): contract-first-guard comprueba que existe antes de
# la primera línea de código. Un rechazado lleva su motivo. «Ninguno» en Caso dice que la pasada miró
# esa clase y no encontró nada. Un plan sin tabla vale lo mismo que antes: esto va aparte.

#: Las siete clases, en el orden en que se presentan (clave, nombre).
EDGE_CASE_CLASSES: tuple[tuple[str, str], ...] = (
    ("simultaneas", "Dobles clics y peticiones simultáneas"),
    ("limites", "Vacíos y límites"),
    ("fechas", "Fechas y periodos"),
    ("formatos", "Formatos reales de entrada"),
    ("acentos", "Acentos y rutas"),
    ("roles", "Roles sin permiso o sin módulo"),
    ("navegador", "Navegador"),
)
_CLASS_LABEL = dict(EDGE_CASE_CLASSES)
#: Palabras que reconocen cada clase en la celda «Clase» (sin tildes, en minúsculas).
_CLASS_WORDS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("simultaneas", ("doble", "simultane")),
    ("limites", ("vacio", "limite")),
    ("fechas", ("fecha", "periodo")),
    ("formatos", ("formato",)),
    ("acentos", ("acento", "ruta")),
    ("roles", ("rol", "permiso", "modulo")),
    ("navegador", ("navegador",)),
)
_EDGE_HEADING = re.compile(r"casos?\s+l[ií]mites?|edge\s+cases?", re.IGNORECASE)
_ANY_UC = re.compile(r"\b(UC-\d+[a-z]?)\b", re.IGNORECASE)
_CELL_SPLIT = re.compile(r"(?<!\\)\|")
_SEPARATOR_ROW = re.compile(r"^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$")
_NONE_CASE = {"ninguno", "ninguna", "none", "-", "—", "–"}
_COLUMNS = {"caso": "case", "clase": "class", "decision": "decision", "motivo": "reason", "escenario": "scenario"}
_SCENARIO_SEPARATORS = " \t:·—–->›»«\"'“”"


def _fold(text: str) -> str:
    """Sin tildes, en minúsculas y sin el formato de Markdown (negritas, cursivas)."""
    plain = unicodedata.normalize("NFKD", text or "")
    plain = "".join(ch for ch in plain if not unicodedata.combining(ch))
    return plain.replace("*", "").replace("_", " ").strip().casefold()


def edge_case_class(text: str) -> str | None:
    """La clave de la clase que nombra una celda, o None si no es ninguna de las siete."""
    folded = _fold(text)
    for key, words in _CLASS_WORDS:
        if any(word in folded for word in words):
            return key
    return None


def _decision(text: str) -> str:
    folded = _fold(text).strip("¿?¡!. ")
    if folded.startswith("acept") or folded in {"si", "yes", "accepted"}:
        return "accepted"
    if folded.startswith("rechaz") or folded in {"no", "rejected"}:
        return "rejected"
    return "undecided"


def _scenario(text: str) -> tuple[str | None, str | None]:
    """``\\`ruta\\` · nombre`` o ``ruta::nombre`` → (ruta, nombre). Sin ruta, (None, None)."""
    cell = (text or "").strip()
    quoted = _BACKTICKED.search(cell)
    if quoted:
        path = quoted.group(1).strip()
        name = (cell[: quoted.start()] + " " + cell[quoted.end():]).strip(_SCENARIO_SEPARATORS + " ")
    elif "::" in cell:
        path, name = (part.strip() for part in cell.split("::", 1))
    else:
        return None, None
    name = name.strip(_SCENARIO_SEPARATORS)
    return (path or None), (name or None)


def _cells(line: str) -> list[str]:
    raw = line.strip()
    if raw.startswith("|"):
        raw = raw[1:]
    if raw.endswith("|") and not raw.endswith("\\|"):
        raw = raw[:-1]
    return [cell.replace("\\|", "|").strip() for cell in _CELL_SPLIT.split(raw)]


@dataclass
class EdgeCaseTable:
    """Una tabla de casos límite: de qué UC es (si se sabe) y sus filas."""

    uc: str | None
    heading: str
    rows: list[dict[str, str]] = field(default_factory=list)
    missing_columns: list[str] = field(default_factory=list)


def parse_edge_case_tables(plan_content: str) -> list[EdgeCaseTable]:
    """Las tablas bajo un encabezado «Casos límite» fuera de bloques de código.

    La UC de una tabla es la que nombra su encabezado o, si no, la de la sección donde está (el último
    encabezado de nivel superior que nombra una UC; un encabezado sin UC del mismo nivel o superior la
    cierra).
    """
    tables: list[EdgeCaseTable] = []
    stack: list[tuple[int, str | None]] = []  # (nivel, UC del encabezado)
    current: EdgeCaseTable | None = None
    header: list[str] | None = None
    fence: str | None = None
    for line in (plan_content or "").splitlines():
        opener = _FENCE.match(line)
        if fence is not None:
            if opener and opener[1][0] == fence[0] and len(opener[1]) >= len(fence) and not line.strip()[len(opener[1]):].strip():
                fence = None
            continue
        if opener:
            fence = opener[1]
            header = None
            continue
        heading = re.match(r"^(#{1,6})\s+(.+?)\s*$", line)
        if heading:
            level, title = len(heading.group(1)), heading.group(2)
            while stack and stack[-1][0] >= level:
                stack.pop()
            uc_match = _ANY_UC.search(title)
            own_uc = uc_match.group(1).upper() if uc_match else None
            stack.append((level, own_uc))
            header = None
            if _EDGE_HEADING.search(title):
                section_uc = next((uc for _lvl, uc in reversed(stack) if uc), None)
                current = EdgeCaseTable(uc=section_uc, heading=title)
                tables.append(current)
            else:
                current = None
            continue
        if current is None:
            continue
        if not line.strip().startswith("|"):
            if header is not None:  # la tabla acabó: lo que sigue ya no es suyo
                current = None
                header = None
            continue
        if header is None:
            names = [_fold(c) for c in _cells(line)]
            header = [next((v for k, v in _COLUMNS.items() if name.startswith(k)), "") for name in names]
            current.missing_columns = [c for c in ("case", "class", "decision", "reason", "scenario") if c not in header]
            continue
        if _SEPARATOR_ROW.match(line):
            continue
        values = _cells(line)
        row = {col: (values[i] if i < len(values) else "") for i, col in enumerate(header) if col}
        if any(v.strip() for v in row.values()):
            current.rows.append(row)
    return tables


def edge_case_report(
    plan_content: str, *, uc_ids: list[str] | None = None, default_uc: str | None = None
) -> dict[str, Any]:
    """Los casos límite del plan, por UC y agrupados por las siete clases (UC-14901).

    Devuelve ``ucs`` (por UC: sus casos, ``by_class`` en el orden de las clases y ``classes_missing``),
    ``missing`` (UC de ``uc_ids`` sin tabla), ``incomplete`` (filas sin decidir, aceptadas sin escenario,
    rechazadas sin motivo o con una clase que no es de las siete), ``unattributed`` (filas de una tabla
    sin UC en un plan de varias), ``accepted`` (con el fichero y el nombre de su escenario), ``rejected``
    (con su motivo) y ``ok``.
    """
    contract = parse_plan_contract(plan_content or "", default_uc=default_uc)
    named = list(contract.named_ucs)
    for uc in uc_ids or []:
        if uc.upper() not in named:
            named.append(uc.upper())
    default = (default_uc or "").upper() or None
    single = named[0] if len(named) == 1 else (default if not named else None)

    ucs: dict[str, dict[str, Any]] = {}
    incomplete: list[dict[str, str]] = []
    unattributed: list[dict[str, str]] = []
    accepted: list[dict[str, str]] = []
    rejected: list[dict[str, str]] = []
    for table in parse_edge_case_tables(plan_content):
        uc = table.uc or single
        if uc is None:
            unattributed += [{"heading": table.heading, "case": row.get("case", "")} for row in table.rows]
            continue
        entry = ucs.setdefault(uc, {"cases": [], "by_class": [], "classes_missing": []})
        if table.missing_columns:
            names = {"case": "Caso", "class": "Clase", "decision": "Decisión", "reason": "Motivo", "scenario": "Escenario"}
            incomplete.append({"uc_id": uc, "case": "", "problem": "la tabla no tiene las columnas "
                               + ", ".join(names[c] for c in table.missing_columns)})
        for row in table.rows:
            case = row.get("case", "").strip()
            key = edge_case_class(row.get("class", ""))
            reason = row.get("reason", "").strip()
            is_none = _fold(case) in _NONE_CASE
            decision = "none" if is_none else _decision(row.get("decision", ""))
            path, name = _scenario(row.get("scenario", ""))
            item: dict[str, Any] = {
                "case": case, "class": _CLASS_LABEL.get(key or "", row.get("class", "").strip()),
                "class_key": key, "decision": decision, "reason": reason,
                "scenario": {"file": path, "name": name} if path or name else None,
            }
            entry["cases"].append(item)
            problem = ""
            if key is None:
                problem = f"clase desconocida «{row.get('class', '').strip()}»: usa una de las siete de casos-limite.md"
            elif decision == "undecided":
                problem = "sin decidir"
            elif decision == "accepted" and not (path and name):
                problem = ("aceptado sin escenario: escribe el fichero entre comillas invertidas y el nombre "
                           "del escenario («`ruta` · nombre»)")
            elif decision == "rejected" and not reason:
                problem = "rechazado sin motivo"
            if problem:
                item["problem"] = problem
                incomplete.append({"uc_id": uc, "case": case, "problem": problem})
                continue
            if decision == "accepted":
                accepted.append({"uc_id": uc, "case": case, "class": item["class"], "file": path, "name": name})
            elif decision == "rejected":
                rejected.append({"uc_id": uc, "case": case, "class": item["class"], "reason": reason})

    for uc, entry in ucs.items():
        groups = []
        for key, label in EDGE_CASE_CLASSES:
            cases = [c for c in entry["cases"] if c["class_key"] == key]
            groups.append({"class": key, "label": label, "cases": cases})
        entry["by_class"] = groups
        entry["classes_missing"] = [g["label"] for g in groups if not g["cases"]]

    # Las UC sin tabla: las que se piden o, si no se pide ninguna, las que nombra el plan.
    wanted = [uc.upper() for uc in uc_ids] if uc_ids else named
    missing = [uc for uc in wanted if uc not in ucs]
    ok =bool(ucs) and not (missing or incomplete or unattributed
                            or any(e["classes_missing"] for e in ucs.values()))
    return {
        "ucs": ucs,
        "missing": missing,
        "incomplete": incomplete,
        "unattributed": unattributed,
        "accepted": accepted,
        "rejected": rejected,
        "ok": ok,
    }
