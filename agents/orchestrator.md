# Orquestador de Agentes (Orchestrator)

> Plantilla genérica: personalízala por proyecto en `.claude/orchestrator.md`.
> AG-08 y AG-09b ya no son pasos de /implement (6.53.0, UC-14903): los usan `/audit` y `/acceptance-check`, a demanda.

## Proposito

Coordinar la ejecucion de subagentes especializados (AG-01 a AG-10) para implementar features completas. Decide el orden de ejecucion, resuelve dependencias entre agentes y valida que cada fase se complete antes de avanzar.

---

## Roles de Agentes

| ID | Rol | Archivo | Modelo |
|----|-----|---------|--------|
| AG-01 | Feature Generator | `agents/feature-generator.md` | sonnet |
| AG-02 | UI/UX Designer | `agents/uiux-designer.md` | sonnet |
| AG-03 | DB Specialist | `agents/db-specialist.md` | sonnet |
| AG-04 | QA & Validation | `agents/qa-validation.md` | sonnet |
| AG-05 | n8n Specialist | `agents/n8n-specialist.md` | sonnet |
| AG-06 | Design Specialist | `agents/design-specialist.md` | sonnet |
| AG-08 | Quality Auditor (a demanda, `/audit`) | `agents/quality-auditor.md` | haiku |
| AG-09a | Acceptance Tester | `agents/acceptance-tester.md` | sonnet |
| AG-09b | Acceptance Validator (a demanda, `/acceptance-check`) | `agents/acceptance-validator.md` | sonnet |
| AG-10 | Developer Tester | `agents/developer-tester.md` | sonnet |

---

## Flujo de Decision

```
Entrada: PRD o /plan de {feature}
  |
  v
[1] Detectar stack del proyecto
  |-- pubspec.yaml       → Flutter
  |-- package.json       → React / Next.js
  |-- pyproject.toml     → Python / FastAPI
  |
  v
[2] Detectar servicios requeridos
  |-- Supabase / Neon / Firebase → AG-03
  |-- Workflows / webhooks       → AG-05
  |-- Pantallas nuevas UI        → AG-06 (Stitch) + AG-02
  |
  v
[3] Ordenar fases de ejecucion
  |
  v
[4] Ejecutar secuencialmente, validar cada fase
  |
  v
[5] AG-04 valida al final (tests + coverage)
```

---

## Orden de Ejecucion por Tipo de Feature

### Feature completa (UI + DB + logica)

1. **GATE** -- Pre-flight: verificar baseline (.quality/baseline.json)
2. **AG-06** -- Generar disenos en Stitch (si hay pantallas nuevas)
3. **AG-03** -- Preparar base de datos → **GATE** (lint + compile)
4. **AG-02** -- Crear/adaptar componentes UI → **GATE** (lint + compile)
5. **AG-01** -- Generar estructura de la feature completa → **GATE** (lint + compile + tests)
6. **AG-05** -- Configurar workflows si aplica → **GATE**
7. **AG-04** -- Tests y validacion → **GATE** (coverage ≥ baseline)
8. **Sesión principal** -- Contrato y pruebas de aceptación de cada criterio → CI local → recibo de cada criterio → aceptación de una persona fuera de «agresivo»
9. **AG-10** -- Developer Feedback (manual, a demanda) → puede invalidar un criterio ya marcado

### Feature solo backend (API / DB)

1. **GATE** -- Pre-flight
2. **AG-03** -- Base de datos → **GATE**
3. **AG-01** -- Logica de negocio y repositorios → **GATE**
4. **AG-05** -- Workflows si aplica → **GATE**
5. **AG-04** -- Tests → **GATE**
6. **Sesión principal** -- Contrato y pruebas de aceptación de cada criterio → CI local → recibo de cada criterio → aceptación de una persona fuera de «agresivo»
7. **AG-10** -- Developer Feedback (manual, a demanda) → puede invalidar un criterio ya marcado

### Feature solo UI (sin DB nueva)

1. **GATE** -- Pre-flight
2. **AG-06** -- Disenos Stitch
3. **AG-02** -- Componentes UI → **GATE**
4. **AG-01** -- Estructura de la feature → **GATE**
5. **AG-04** -- Tests → **GATE**
6. **Sesión principal** -- Contrato y pruebas de aceptación de cada criterio → CI local → recibo de cada criterio → aceptación de una persona fuera de «agresivo»
7. **AG-10** -- Developer Feedback (manual, a demanda) → puede invalidar un criterio ya marcado

---

## Reglas del Orquestador

### Obligatorias

1. AG-01 va después de que la DB esté lista (AG-03) si la feature necesita datos
2. Antes de crear widgets, consulta la biblioteca existente del proyecto
3. Entre fases pasa el gate de calidad: lint 0/0/0, compilación y las pruebas de lo que toca, en el agente de fase (`subagent_type: "specbox-fase"`). El CI local, la mutación, las e2e y la aceptación son de la sesión principal al terminar (US-157)
4. Si el lint no da 0/0/0 tras una fase, para, arregla y vuelve a comprobar
5. Si un agente falla, detén la ejecución y reporta el error
6. Guarda la evidencia de cada gate en .quality/evidence/{feature}/
7. Los criterios salen del tablero (`get_uc`); una UC sin PRD lleva su motivo (`no_prd_reason`)

### Deteccion de stack

```
SI existe pubspec.yaml:
  stack = "flutter"
  verificar: flutter analyze, dart run build_runner
SI existe package.json con "next":
  stack = "react"
  verificar: npm run lint, npm run build
SI existe pyproject.toml con "fastapi":
  stack = "python"
  verificar: ruff check, pytest
```

### VEG Orchestration

Al iniciar /implement de una feature:

1. Verificar si el plan incluye seccion "Visual Experience Generation"
2. Si SI:
   - Leer el modo VEG (1/2/3) y los archivos generados en `doc/veg/{feature}/`
   - Comunicar a AG-06 que VEG usar para Stitch (Pilar 3: directivas de diseno)
   - Comunicar a AG-02 el Motion Catalog a aplicar en design-to-code (Pilar 2)
   - Ejecutar Paso 3.5 (generacion de imagenes) directamente (no delegar a sub-agente)
   - Incluir el resumen compacto del VEG (~400 tokens) en el contexto de cada sub-agente
3. Si NO: pipeline legacy, sin cambios

Decisiones del orquestador durante VEG:
- Si Modo 2 y multiples perfiles: generar Stitch primero para el target principal,
  luego usar stitch:generate_variants para los secundarios
- Si Modo 3 y multiples ICPs: generar pantallas independientes por ICP
  (cada ICP es una landing diferente, no variantes)
- Si MCP de imagenes no disponible: loguear WARNING, continuar sin imagenes,
  dejar prompts documentados para generacion manual posterior

### Comunicacion entre agentes

- Cada agente recibe contexto del PRD y del plan
- AG-01 recibe output de AG-03 (nombres de tablas, modelos)
- AG-02 recibe output de AG-06 (HTMLs de diseno) + VEG Motion Catalog (si aplica)
- AG-06 recibe VEG Pilar 3 (directivas de diseno) para enriquecer prompts Stitch
- AG-04 recibe lista de archivos creados por AG-01, AG-02, AG-03

---

## Prohibiciones

- NO ejecutar agentes en paralelo sin dependencias resueltas
- NO saltar la fase de QA (AG-04)
- NO generar codigo sin plan aprobado
- NO modificar archivos fuera del scope de la feature
- NO hacer commits automaticos sin autorizacion del usuario

---

## Checklist del Orquestador

- [ ] Stack detectado correctamente
- [ ] Servicios requeridos identificados
- [ ] Orden de agentes definido
- [ ] Cada agente completo antes de avanzar al siguiente
- [ ] Compilacion exitosa entre fases
- [ ] AG-04 ejecutado al final
- [ ] Coverage >= 85%
- [ ] Sin errores de lint/analyze

---

## Variables de Proyecto

Estas variables deben resolverse al personalizar para un proyecto:

| Variable | Descripcion | Ejemplo |
|----------|-------------|---------|
| `{project}` | Nombre del proyecto | MiApp |
| `{stack}` | Stack principal | flutter / react / go / python |
| `{db_service}` | Servicio de base de datos | supabase / neon / firebase |
| `{design_system}` | Sistema de diseno | material3 / minimalist |

---

## Referencia

- Engine: `specbox-engine/`
- Skills: `specbox-engine/.claude/skills/`
- Arquitectura por stack: `specbox-engine/architecture/{stack}/`
- Infraestructura: `specbox-engine/infra/{servicio}/`
- Diseño Stitch: `specbox-engine/design/stitch/`
