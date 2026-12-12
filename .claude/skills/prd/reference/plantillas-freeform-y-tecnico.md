# /prd · Plantillas del PRD de funcionalidad y técnico

> Referencia de `/prd` (US-158 · UC-15803). Al escribir un PRD nuevo. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Template: PRD Feature (Freeform)

```markdown
# PRD: [Titulo]
<!-- @specbox:prd format="2" -->

## Descripcion
[1-2 parrafos: que es y que problema resuelve]

## Objetivo
[Una oracion clara]

## Usuario Objetivo
[Rol del usuario]

## Alcance

### Incluye
- [Funcionalidad explicita]

### No incluye
- [Exclusion explicita]

### Casos límite
> Cada caso que roza el alcance, con lo que debe pasar. Las exclusiones de «No incluye» se siembran
> por historia (`exclusions` en `import_spec`); una historia sin ellas sale con el aviso
> `no_exclusions` (UC-12306).

| Caso | Comportamiento esperado |
|------|-------------------------|
| [Entrada vacía, límite, permiso que falta, dato duplicado…] | [Lo que muestra o registra el sistema] |

---

## Épicas

> D20: una historia pertenece a una épica o a ninguna. Un PRD puede abrir una o varias, o sumarse
> a una existente (Paso 2.7).

| Épica | Nombre | Objetivo | Historias |
|-------|--------|----------|-----------|
| [EP-NN o «nueva»] | [nombre] | [resultado que persigue] | US-01, US-02 |

## User Stories y Use Cases

### US-01: [Nombre de la User Story] · épica [EP-NN] · satélites `[engine]`, `[cloud]`

> Como [actor], quiero [objetivo], para [beneficio].

#### UC-001: [Nombre del Use Case]
- **Actor**: [actor]
- **Satélite**: [repo donde va el código]
- **Horas estimadas**: [N]h
- **Pantallas**: [lista]

**Acceptance Criteria:**
- [ ] **AC-01**: [Criterio especifico y testable]
- [ ] **AC-02**: [Criterio especifico y testable]

#### UC-002: [Nombre del Use Case]
...

### US-02: [Nombre]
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

### Selecciones/Filtros
| Filtro | Opciones | Seleccion | Frecuencia |
|--------|----------|-----------|------------|
| [ej: Tipo propiedad] | [5-7] | Unica | Frecuente |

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
| Rendimiento | [Criterio medible] | [Como se mide] |
| Seguridad | [Criterio medible] | [Como se mide] |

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
| [Riesgo identificado] | [B/M/A] | [B/M/A] | [Plan] |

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

## Dependencias
- [Features o servicios requeridos]

---

## Criterios de Aceptacion (consolidado)

### Funcionales
- [ ] **AC-01**: [Criterio especifico y testable — de UC-001]
- [ ] **AC-02**: [Criterio especifico y testable — de UC-001]
- [ ] **AC-03**: [Criterio especifico y testable — de UC-002]

### Tecnicos (no validados por AG-09)
- [ ] Proyecto compila sin errores
- [ ] Tests con 85%+ coverage

---
**Prioridad**: [urgent/high/medium/low/none]
**Complejidad**: [Baja/Media/Alta]
*Generado: [fecha]*
```

---

## Template: PRD Tecnico

```markdown
# PRD: [Titulo]
<!-- @specbox:prd format="2" -->

## Resumen Ejecutivo
[2-3 parrafos: objetivo del refactor y por que es necesario]

## Alcance

### Incluye
- [Cambio explicito]

### No incluye
- [Exclusion explicita]

### Casos límite
> Cada caso que roza el alcance, con lo que debe pasar. Las exclusiones de «No incluye» se siembran
> por historia (`exclusions` en `import_spec`); una historia sin ellas sale con el aviso
> `no_exclusions` (UC-12306).

| Caso | Comportamiento esperado |
|------|-------------------------|
| [Entrada vacía, límite, permiso que falta, dato duplicado…] | [Lo que muestra o registra el sistema] |

---

## Objetivos
1. **[Objetivo 1]** - [Descripcion]
2. **[Objetivo 2]** - [Descripcion]

---

## Restricciones de implementación (opcional, de este cambio)

> Solo lo que este cambio obliga a respetar: una ruta, una API, una versión, un formato de datos.
> El stack, los ficheros y el diseño técnico van al plan (/plan). Es la única sección donde un PRD
> de formato 2 nombra ficheros: `check_prd_format` avisa de las rutas fuera de ella (UC-12304).
> Si no hay ninguna, escribir «Ninguna».

- [Restricción y por qué la impone este cambio]

### Estado actual vs propuesto

#### ACTUAL:
```
[Estructura actual]
```

#### PROPUESTO:
```
[Nueva estructura]
```

---

## Cambios de UI (si aplica)

### Componentes a modificar
| Componente actual | Cambio | Componente nuevo |
|-------------------|--------|------------------|
| [widget_x] | Reemplazar | [widget_y] |

---

## A Eliminar
- [ ] [Elemento] - [Razon]

## A Mantener
- [Elemento]

---

## Plan de Implementacion (alto nivel)

### Fase 1: [Nombre]
- [Tarea]

### Fase 2: [Nombre]
- [Tarea]

### Fase 3: Cleanup
- Eliminar archivos no usados
- Validar compilacion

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
| [Riesgo identificado] | [B/M/A] | [B/M/A] | [Plan] |

---

## Pendiente de decidir

> Cada decision abierta se marca en el texto con `[POR DECIDIR: que falta y quien lo decide]`
> y se lista aqui. `start_uc` no arranca una UC con una marca en su texto o en sus criterios
> (medida `pending_decisions`, UC-12305). Si no queda nada, escribir «Ninguno».

- [POR DECIDIR: decision abierta — quien la toma]

---

## Criterios de Aceptacion

### Funcionales
- [ ] **AC-01**: [Criterio especifico y testable]
- [ ] **AC-02**: [Criterio especifico y testable]

### Tecnicos (no validados por AG-09)
- [ ] Proyecto compila sin errores
- [ ] Tests pasan

---
*Generado: [fecha]*
```

---
