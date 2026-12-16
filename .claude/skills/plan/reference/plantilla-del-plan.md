# /plan · Plantilla del plan: Paso 4

> Referencia de `/plan` (US-158 · UC-15803). Al escribir el plan. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 4: Generar Plan de Implementación

### Regla de redaccion cara-al-cliente (US-33 / UC-3302)

> Aplica a **todo AC que este skill derive o reescriba**, no solo a los del
> `/prd`. Un AC generado aquí acaba en el mismo board y en la misma pantalla
> delante del cliente.

La regla completa, con los ejemplos reales antes → despues, vive en
`.claude/skills/prd/reference/regla-cara-al-cliente.md`. No se
duplica aquí para que no puedan divergir. Resumen operativo:

| No | En su lugar |
|----|-------------|
| Credenciales (usuario, contrasena, api key, secret, token con valor) | Nombrar el mecanismo, no el secreto |
| **Rutas de fichero internas** (`web/src/lib/x.ts`, `server/y.py`) | Nombrar el **comportamiento observable**, no su ubicacion |
| Lenguaje despectivo o jerga interna («roto», «chapuza», «hardcoded») | Terminos neutros y verificables |

**Un AC generado por este skill que cite una ruta de fichero es un fallo de la
UC**, no un detalle de estilo. Es la trampa mas facil de pisar desde `/plan`,
porque el plan tecnico SI habla de ficheros: el plan puede nombrarlos, el AC no.

Distinguir las dos cosas:

- **Plan** → «Fase 2: modificar `server/tools/_mutation_helpers.py`». Correcto,
  el plan es interno.
- **AC** → «El gate deja de marcar como no verificables los criterios escritos
  en indicativo». Correcto, describe el comportamiento observable.
- **AC** → ❌ «`validate_ac_text` deja de anadir `not_testable`». Cita la
  implementacion: si manana la funcion cambia de nombre, el AC miente.

Antes de cerrar el plan, pasar `validate_ac_quality` y revisar **las dos
listas** que devuelve: `failed` (calidad de definicion: reescribir esos criterios)
y `warnings` (exposicion). Las dos avisan; el servidor no detiene nada.

### Template de Plan

```markdown
# Plan: [Título del PRD]

> Generado: [fecha]
> Origen: [US-XX (Trello) / MCPROFIT-N (Plane) / texto / feature]
> Estado: Pendiente

---

## Resumen

[1-2 oraciones del objetivo]

## Análisis UI (Fase 0)

### Componentes Requeridos

| Requisito | Componente | Estado | Acción |
|-----------|------------|--------|--------|
| [req] | [widget] | ✅/❌ | Reutilizar/CREAR |

### Widgets a Crear

[Lista con specs básicas]

## Fuente de diseño

> Obligatoria si el plan tiene pantallas o UI. Se completa con lo que devuelve
> `generate_design_md_tool` en el Paso 5.5.1.

- **Fuente de producción**: los tokens del sistema `[ruta de design-system.tokens.json]`
  ([nombre], versión [N]). Colores, tipografía, radios y estados salen solo de ahí (y del
  registro de componentes del sistema, si el proyecto lo tiene).
- **Diseños de Stitch / Claude Design de este plan**: son **candidatos**. Sirven para decidir
  disposición, jerarquía y flujo; nunca son fuente de producción y el código no copia sus valores.
- **Lienzo de Claude Design** (si se usó, Paso 6.0b): [dirección del lienzo]. Una fila por pantalla:

  | Pantalla | Artboard 1440 | Artboard 390 | Brief |
  |---|---|---|---|
  | [pantalla] | `[artboard].dc.html` | `[pantalla]-390.dc.html` | `doc/design/[feature]/[pantalla].brief.md` |

  Las pantallas aprobadas llegan al proyecto con `/design-review import`.
- **Proyecto Canvas de Stitch** (si se usó, Paso 6.0c): [enlace del proyecto]. Una fila por pantalla:

  | Pantalla | Fichero en Stitch | Marco 1440 | Marco 390 | Brief |
  |---|---|---|---|---|
  | [pantalla] | `screens/[feature]/[pantalla].html` | `[marco]` | `[marco]` | `doc/design/[feature]/[pantalla].brief.md` |

  Las vistas ya están en `doc/design/[feature]/`; el registro es `stitch.json`.
- **DESIGN.md**: generado desde los tokens (`values_outside_system` vacío); no se edita a mano.
- *Si el proyecto no tiene tokens del sistema*: [mensaje del aviso `SYSTEM_TOKENS_MISSING`, con
  su enlace a la guía]. Mientras tanto la fuente es el Brand Kit / DESIGN.md, y los diseños
  siguen siendo candidatos.

---

## Fases de Implementación

> **Contrato del plan (UC-12604).** Cada fase lleva, justo debajo del título, dos líneas que se leen
> solas: `**Criterios:**` con los criterios que cubre (`UC-XXXX AC-NN, AC-NN`) y `**Ficheros:**` con
> los ficheros que espera tocar, separados por comas. Cada criterio de la UC aparece en al menos una
> fase. /implement las usa para enlazar cada criterio con su fase, sus ficheros y su prueba, y para
> comparar al cerrar lo hecho con lo que el plan esperaba.
>
> **Funciones (UC-15802).** En las tareas de cada fase, nombra las funciones que toca entre comillas
> invertidas (`contextoDe`, `pideProbar()`). /implement da al subagente cada fichero con la función y su
> línea (`scripts/encargo-fase.mjs`), y así lee la función en lugar del fichero entero.

### Fase 1: Preparación [AG-03 si existe]
**Criterios:** UC-XXX AC-01
**Ficheros:** supabase/migrations/[fecha]_[nombre].sql

- [ ] Verificar/crear tablas en DB
- [ ] Configurar índices y RLS
- [ ] Tiempo estimado: X min

### Fase 2: Componentes UI [AG-02 si existe]
**Criterios:** UC-XXX AC-02
**Ficheros:** lib/core/widgets/[widget].dart

- [ ] Crear widgets faltantes en `lib/core/widgets/`
- [ ] [Lista de widgets a crear]
- [ ] Tiempo estimado: X min

### Fase 3: Feature Structure [AG-01 si existe]
**Criterios:** UC-XXX AC-03, AC-04
**Ficheros:** lib/data/models/[feature]_model.dart, lib/presentation/features/[feature]/bloc/[feature]_bloc.dart

- [ ] Modelo con Freezed
- [ ] Repository contract + impl
- [ ] BLoC + Events + States
- [ ] Page + Layouts responsivos
- [ ] Routes con GoRouteData
- [ ] Tiempo estimado: X min

### Fase 4: Integración
**Criterios:** UC-XXX AC-03
**Ficheros:** lib/core/di/injection.dart, lib/core/router/app_router.dart

- [ ] Registrar en DI
- [ ] Añadir rutas
- [ ] build_runner
- [ ] dart fix --apply
- [ ] Tiempo estimado: X min

### Fase 5: QA [AG-04 si existe]
**Criterios:** UC-XXX AC-01, AC-02, AC-03, AC-04
**Ficheros:** test/features/[feature]/[feature]_bloc_test.dart, e2e/acceptance/UC-XXX.spec.ts

- [ ] Tests unitarios BLoC
- [ ] Tests de repository
- [ ] Widget tests
- [ ] Coverage 85%+
- [ ] Tiempo estimado: X min

---

## Casos límite

> La pasada del Paso 4.8 (UC-14901): una tabla por UC con las siete clases. Decide la persona.

#### Casos límite · UC-XXX

| Caso | Clase | Decisión | Motivo | Escenario |
|---|---|---|---|---|
| [caso concreto] | Dobles clics y peticiones simultáneas | Aceptado | [por qué] | `e2e/acceptance/UC-XXX.spec.ts` · [nombre del escenario] |
| [caso concreto] | Vacíos y límites | Rechazado | [por qué no] | |
| Ninguno | Navegador | — | [por qué no aplica] | |

---

## Comandos Finales

```bash
dart run build_runner build --delete-conflicting-outputs
dart fix --apply && dart analyze
flutter test --coverage
```

---

## Pendiente de decidir

> Lo que el plan deja abierto se marca con `[POR DECIDIR: que falta y quien lo decide]` y se
> lista aqui. El triaje de /implement (Paso 0.4c) lo encuentra y para antes de crear la rama.
> Si no queda nada, escribir «Ninguno».

- [POR DECIDIR: decision abierta — quien la toma]

---

## Dependencias nuevas

> Una línea por paquete que el plan añade (`- pypi: nombre`, `- npm: nombre`, `- pub: nombre`,
> `- go: módulo`), o «Ninguna». La puerta de desviación del CI local compara con esta lista.

- Ninguna

---

## Alternativas y Tradeoffs

| Decision | Opcion elegida | Alternativa descartada | Razon |
|----------|---------------|----------------------|-------|
| [ej: State mgmt] | [BLoC] | [Riverpod] | [Consistencia con proyecto] |
| [ej: Navegacion] | [GoRouter] | [Auto Route] | [Ya integrado] |

---

## Archivos a Crear/Modificar

```
lib/
├── core/widgets/           # Nuevos widgets compartidos
│   └── [widgets nuevos]
├── data/
│   ├── models/[feature]_model.dart
│   └── repositories/[feature]_repository_impl.dart
├── domain/
│   └── repositories/[feature]_repository.dart
└── presentation/features/[feature]/
    ├── bloc/
    ├── page/
    ├── layouts/
    ├── widgets/
    └── routes/
```

---

## Referencias

- PRD: [link al work item en Plane]
- UI Patterns: `doc/ui-reference/UI_PATTERNS.md` (si existe)
- Skill UI: `.claude/skills/adapt-ui/`
```

---
