# /prd · Plantilla del PRD spec-driven

> Referencia de `/prd` (US-158 · UC-15803). Al escribir un PRD desde una historia del tablero. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Template: PRD Spec-Driven

```markdown
# PRD: [US-XX] [Nombre de la User Story]
<!-- @specbox:prd format="2" -->

> Origen: Trello board [board_name] | US-XX
> Generado: [fecha]

## Resumen

[1-2 parrafos: objetivo de la US y que problema resuelve para el usuario]

## Alcance

### Incluye
- [Funcionalidad explicita 1]
- [Funcionalidad explicita 2]

### No incluye
- [Exclusion explicita 1 — evita scope creep]
- [Exclusion explicita 2]

### Casos límite
> Cada caso que roza el alcance, con lo que debe pasar. Las exclusiones de «No incluye» se siembran
> por historia (`exclusions` en `import_spec`); una historia sin ellas sale con el aviso
> `no_exclusions` (UC-12306).

| Caso | Comportamiento esperado |
|------|-------------------------|
| [Entrada vacía, límite, permiso que falta, dato duplicado…] | [Lo que muestra o registra el sistema] |

---

## User Story

**ID**: [US-XX]
**Nombre**: [nombre]
**Actor**: [usuario objetivo]
**Horas estimadas**: [N]h
**Pantallas**: [lista]

> Como [actor], quiero [objetivo], para [beneficio].

---

## Use Cases

### UC-XXX: [Nombre]
- **Actor**: [actor]
- **Horas**: [N]h
- **Pantallas**: [pantallas]
- **Estado**: [user_stories/backlog/in_progress/review/done]

#### Acceptance Criteria
- [ ] **AC-01**: [Criterio especifico y testable]
- [ ] **AC-02**: [Criterio especifico y testable]

### UC-XXX: [Nombre]
...

---

## Interacciones UI

> Esta seccion alimenta el analisis de componentes en /plan

### Visualizacion de datos
| Dato | Volumen | Atributos visibles | Acciones por item |
|------|---------|-------------------|-------------------|
| [ej: Propiedades] | [20-100] | [nombre, direccion, precio] | [ver, editar, eliminar] |

### Acciones del usuario
| Accion | UC asociado | Frecuencia | Criticidad | Requiere confirmacion |
|--------|-------------|------------|------------|----------------------|
| [ej: Crear propiedad] | UC-001 | Ocasional | Media | No |

### Formularios
| Formulario | UC asociado | Campos | Contexto |
|------------|-------------|--------|----------|
| [ej: Nueva propiedad] | UC-002 | [8-12] | Modal / Pagina dedicada |

---

## Audiencia (alimenta VEG)

> Esta seccion es OPCIONAL. Si se incluye, activa Visual Experience Generation en /plan.
> Sin esta seccion, el pipeline funciona en modo legacy (sin VEG).

### Targets de la aplicacion
{Descripcion general de a quien va dirigida}

### Target 1: {Nombre}
- **Perfil**: {quien es, edad, rol, nivel tecnico}
- **Contexto de uso**: {cuando, donde, con que frecuencia}
- **JTBD Racional**: {que problema necesita resolver}
- **JTBD Emocional**: {como quiere sentirse al usar la app}
- **Referentes**: {apps/webs que usa y le gustan}
- **Expectativa visual**: {que tipo de UI esperaria}

### Target 2: {Nombre}
...

### ICPs para Landings (si aplica)
{Solo cuando el feature incluye landings o campanas dirigidas}

#### ICP 1: {Nombre}
- **Perfil completo**: {demografia, psicografia, cargo, sector}
- **JTBD Racional**: {necesidad funcional especifica}
- **JTBD Emocional**: {necesidad emocional especifica}
- **Objeciones principales**: {que le frena}
- **Trigger de conversion**: {que le convence}

---

## Requisitos No Funcionales (NFRs)

| NFR | Criterio | Medicion |
|-----|----------|----------|
| Rendimiento | Carga inicial < 2s en 4G | Lighthouse / DevTools |
| Seguridad | RLS por tenant | Test de aislamiento |
| Accesibilidad | WCAG 2.1 AA | axe-core audit |
| Offline | [Si aplica] | Test sin conexion |

---

## Alternativas descartadas

> Cada opción que se planteó y no se eligió, con el motivo y quién la descartó (UC-12303). Salen de
> la conversación de /prd y del discovery (`doc/discovery/<feature>/`). Si no hubo ninguna, escribir
> «Ninguna»: la sección no se quita. `check_prd_format` avisa (`missing_alternatives`) si falta.

| Opción | Motivo | Quién la descartó |
|--------|--------|-------------------|
| [Alternativa planteada] | [Por qué no] | [Persona o rol] |

---

## Riesgos

| Riesgo | Probabilidad | Impacto | Mitigacion |
|--------|-------------|---------|------------|
| [Dependencia externa X] | Media | Alto | [Plan B] |
| [Complejidad de integracion] | Alta | Medio | [Spike previo] |

---

## Pendiente de decidir

> Cada decision abierta se marca en el texto con `[POR DECIDIR: que falta y quien lo decide]`
> y se lista aqui. `start_uc` no arranca una UC con una marca en su texto o en sus criterios
> (medida `pending_decisions`, UC-12305). Si no queda nada, escribir «Ninguno».

- [POR DECIDIR: decision abierta — quien la toma]

---

## Restricciones de implementación (opcional, de este cambio)

> Solo lo que este cambio obliga a respetar: una ruta, una API, una versión, un formato de datos.
> El stack, los ficheros y el diseño técnico van al plan (/plan). Es la única sección donde un PRD
> de formato 2 nombra ficheros: `check_prd_format` avisa de las rutas fuera de ella (UC-12304).
> Si no hay ninguna, escribir «Ninguna».

- [Restricción y por qué la impone este cambio]

---

## Criterios de Aceptacion (consolidado)

### Funcionales (validados por AG-09)
[Copiar todos los AC-XX de los UCs arriba, consolidados]

- [ ] **AC-01**: [Criterio — de UC-XXX]
- [ ] **AC-02**: [Criterio — de UC-XXX]
...

### Tecnicos (no validados por AG-09)
- [ ] Proyecto compila sin errores
- [ ] Tests con 85%+ coverage

---
**Prioridad**: [urgent/high/medium/low/none]
**Complejidad**: [Baja/Media/Alta]
*Generado: [fecha]*
```

---
