Ya tengo todo leído y comprobado en el código (copy, tokens de color y movimiento). Esta es la revisión.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 3 | La pantalla es de este producto. El hero enseña un criterio real (US-53 › UC-5301 › AC-03), el muro tiene 4369 casillas, el historial es de UC-5301 y el texto del hook es real. Las cuentas del brief cuadran: 3400+76+94+799 = 4369 y 3400/4369 = 78 %. Hay tres cosas que no salen del brief. En la tarjeta AC-01 (`pantalla.html:121`, zona «Una entrega real», a la derecha) aparecen «UC-5303, decisión de Marta 2026-10-01» y todo el enunciado del criterio. La tarjeta «SpecBox Mobile» describe iOS/Android, Face ID y «En prueba privada». La tarjeta Cloud promete «auditoría y coste por caso de uso». |
| 2 | Jerarquía | 3 | El hero contesta bien a «qué hace» y a «cómo lo instalo», y la tarjeta AC-03 ya adelanta la evidencia. El paso a paso queda en torno a y≈2650 px a 1440 porque antes va el muro (unas 1000 px). «Qué cuesta» llega en torno a y≈6400 (13 000 px de página a 390). Hay cuatro piezas que compiten por ser la principal: muro, terminal, épica y gráfico de barras. |
| 3 | Tells | 1 | Cuento cuatro sin justificar en el brief. (a) Eyebrow en cada sección («Evidencias, no relatos», «Cómo funciona», «Qué es gratis y qué no»…; `data-page-eyebrow`, `:121`). (b) Monoespaciada usada para dar aire «técnico» en esos eyebrows y en las columnas «Los frameworks de specs / Los revisores… / [x] SpecBox». (c) La plantilla de métrica héroe 57 / 35 / 953 / 16.886 / 78 % encima del muro. (d) Metadatos encadenados con puntos medios inventados: «Para equipos · de pago · precios próximamente». La numeración 01–04 de los comandos sí está justificada porque es una secuencia, y «→» y «por Marta ·» vienen del brief. |
| 4 | Tipografía | 4 | IBM Plex Sans + Mono es una elección coherente para el producto, con una escala clara en el titular y los H2. Los recuentos del muro y las barras llevan `tabular-nums`. Resta que la mono se use en texto que no es dato, como arriba. |
| 5 | Color | 3 | Los neutros oscuros están entonados (#121315, ink-900 #f2f1ee) y hay un token por estado. Pero «hecho» es blanco en el muro y en su leyenda, y verde (`status-done`) en la épica y en el historial: el mismo significado con dos colores. La banda clara «El LLM pone la velocidad» rompe la paleta sin cumplir ninguna función. Las casillas «En cola» casi no se distinguen del fondo. |
| 6 | Estados y acabado | 4 | El estado vacío está en su sitio real («Sin datos de ritmo todavía.»). Hay `hover` en la navegación y en los botones, y el JSON no da hallazgos de área de pulsación ni de estados de controles. Skeleton y error no aplican a una página estática. Los radios son uniformes en las tarjetas anidadas (hero y precios). |
| 7 | Responsive | 4 | `scrollWidth` es 390/390 y 1440/1440, sin elementos que sobresalgan (medido). La navegación tiene menú móvil. Resta la longitud: 12 976 px a 390, con el muro y las cifras de apoyo antes de la entrega real. |
| 8 | Movimiento | 4 | Las duraciones son de 120–180 ms (`--dur-*`), con `cubic-bezier(.2,0,0,1)`, sin `transition: all` y con `prefers-reduced-motion` que pone las duraciones a 0. El pulso está bajo `motion-safe`. Resta que las barras de la épica animan `width` (`transition-[width]`) en lugar de `transform`. |

**Total: 26/40 · Veredicto: Needs changes**

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | Tarjeta AC-01, sección «Una entrega real» (`:121`) | «UC-5303», «decisión de Marta 2026-10-01» y el enunciado completo del criterio no salen del brief. | Usar solo los textos del brief para AC-01 (PR #75…) o marcar el enunciado como `[DATO REAL: enunciado AC-01]`. |
| Alta | Tarjetas «SpecBox Mobile» y «SpecBox Cloud», sección de precios | Describen funciones sin fuente: iOS/Android, Face ID, prueba privada, auditoría y coste por caso de uso. | Quitar esas funciones o marcarlas como `[DATO REAL: …]` hasta que estén en el PRD. |
| Media | Muro de casos de uso y su leyenda frente a la épica y el historial | «Hecho» se pinta blanco en el muro y verde en el resto de la página. | Usar `status-done` también en las casillas y en la leyenda «Hechos». |
| Media | Eyebrows mono de todas las secciones (`data-page-eyebrow`, `:121`) | Es el tell de eyebrow más mono como disfraz técnico, y se repite en cada H2. | Quitarlos o conservar solo el del hero; dejar la mono para IDs, cifras y comandos. |
| Media | Fila 57 / 35 / 953 / 16.886 / 78 % sobre el muro | Plantilla de métrica héroe que compite con la pieza dominante. | Pasar las cifras a una línea de texto en el subtítulo del muro, en cuerpo normal. |
| Media | Orden de secciones a 390 y 1440 | El paso a paso y el precio quedan muy abajo y responden tarde a dos de las tres preguntas. | Subir «Una entrega real» justo detrás del hero, antes del muro. |
| Baja | Eyebrows de precios («Para equipos · de pago · precios próximamente») | Cadena de puntos medios inventada. | Escribirlo como frase: «De pago, para equipos. Precio próximamente.» |
| Baja | Barras de progreso de la épica (`transition-[width]`) | Animan `width` en lugar de `transform`. | Animar `transform: scaleX()` con `transform-origin: left`. |

## Tres problemas prioritarios

1. **Tarjeta AC-01 de «Una entrega real»:** quitar «UC-5303, decisión de Marta 2026-10-01» y el enunciado sin fuente, y dejar solo los textos del brief o un `[DATO REAL: …]`.
2. **Tarjetas Mobile y Cloud en «Gratis para quien construye»:** retirar o marcar como pendientes las funciones que no salen del brief ni del PRD (Face ID, iOS/Android, prueba privada, auditoría, coste por caso de uso).
3. **Eyebrows mono y fila de métricas sobre el muro (`:121`):** eliminar los eyebrows de sección y pasar las cinco cifras a una línea de texto, para que el muro sea la única pieza dominante y el criterio de tells pase de 1 a 3 o 4.