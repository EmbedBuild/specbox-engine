# /implement · Checklist y referencia rápida

> Referencia de `/implement` (US-158 · UC-15802). Se repasa antes de dar la UC por cerrada. Texto de la
> versión 6.58.2, movido sin cambios.

## Checklist de Calidad

- [ ] Plan leido y parseado correctamente
- [ ] Rama creada desde main
- [ ] Stack detectado
- [ ] Stitch Design Gate pasado (Paso 0.5d — si UC tiene pantallas)
- [ ] VEGs cargados del plan (si aplica)
- [ ] Disenos Stitch generados con directivas VEG (si aplica)
- [ ] Usuario informado de costes antes de generar (Paso 3.5.0 — €0 con Canva)
- [ ] MCP health check ejecutado antes de generar imagenes (Paso 3.5.1)
- [ ] Imagenes generadas con MCP o PENDING_IMAGES.md creado (Paso 3.5.4)
- [ ] Motion dependencies instaladas antes de design-to-code (Paso 4.0)
- [ ] Design-to-code ejecutado con Motion Catalog (si VEG activo)
- [ ] Mobile hover→tap enforcement aplicado (si proyecto responsive/mobile)
- [ ] Assets VEG registrados en el proyecto (Paso 6.1b, si aplica)
- [ ] Contrato y pruebas de cada criterio confirmados antes del primer código (Paso 3.6)
- [ ] Examen sellado antes del primer código (Paso 3.6.2, si el tablero es native)
- [ ] Todas las fases del plan implementadas
- [ ] Commits parciales por fase
- [ ] Integracion completada (DI, routing, config)
- [ ] Pantallas verificadas (Paso 6.5): `.verify.md` con veredicto, capturas versionadas y, como mucho, una ronda de corrección sin datos inventados
- [ ] Build sin errores
- [ ] Tests con 85%+ coverage
- [ ] Lint sin errores
- [ ] PRD con acceptance criteria (AC-XX) localizado
- [ ] Acceptance tests en verde (1 por criterio funcional), sin cambiarlos para que pasen
- [ ] Evidencia visual capturada (screenshots/traces)
- [ ] CI local en verde
- [ ] Cada criterio con un recibo que pasa (su prueba)
- [ ] Fuera de «agresivo», la UC aceptada por una persona en el panel
- [ ] Si la sesión se para antes de acabar, uno de los seis motivos en la última línea (`stop_reason`)
- [ ] Examen comprobado tras subir la PR (8.5.1b.5) y, si cambió, visto por una persona en cualquier nivel
- [ ] PR creada con secciones Design Review (si hay pantallas) y Acceptance Evidence
- [ ] Work item actualizado (si aplica)
- [ ] Self-healing log limpio (0 level 3+ events)
- [ ] Healing budget no excedido (≤8 auto-heals total)

---

## Referencia Rapida

| Concepto | Valor |
|----------|-------|
| Planes | `doc/plans/{nombre}_plan.md` |
| Diseños | `doc/design/{feature}/` |
| Branch naming | `feature/{nombre-plan-kebab-case}` |
| Coverage minimo | 85% |
| Commits | Uno por fase + integracion + tests + acceptance |
| PR body | Summary + Changes + Stitch + Acceptance Evidence + Test Plan |
| Acceptance tests | `test/acceptance/` o `tests/acceptance/` |
| Evidencia acceptance | `.quality/evidence/{feature}/acceptance/` |
| Calidad | CI local en verde (sin AG-08) |
| Aceptación | Recibo de cada criterio = su prueba; fuera de «agresivo», una persona en el panel |
| Merge secuencial | Auto-merge con CI en verde, criterios demostrados y, si hace falta, la persona |

---

## Referencia MCP Trello (dev-engine-trello)

| Tool | Uso en /implement |
|------|-------------------|
| `get_us(board_id, us_id)` | Paso 0: cargar datos de la US |
| `list_uc(board_id, us_id)` | Paso 0: listar UCs hijos |
| `get_uc(board_id, uc_id)` | Paso 0: detalle completo del UC (ACs, pantallas) |
| `find_next_uc(board_id, us?, epic?, satellite?)` | Paso 0/8.5: determinar siguiente UC a implementar (por historia, UC-17701; por épica o satélite, US-78) |
| `start_uc(board_id, uc_id)` | Paso 0: mover UC (y su US) a In Progress + timestamp |
| `complete_uc(board_id, uc_id, evidence, files, repo)` | Paso 8.5: mover UC a Done + actualizar US (a Done si era el ultimo UC); `files` y `repo` = los de su PR (UC-12603) |
| `move_us(board_id, us_id, target)` | Solo correcciones manuales: start_uc / move_uc / complete_uc ya mueven la US (UC-4305) |
| `mark_ac_batch(board_id, uc_id, results)` | Paso 8.5: reportar resultados de ACs a Trello |
| `attach_evidence(board_id, id, type, kind, md)` | Paso 8.5: adjuntar delivery report como PDF |
| `get_evidence(board_id, id, type)` | Paso 0: buscar plan/PRD adjunto |
