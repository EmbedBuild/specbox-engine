## Revisión: Resumen de «Reforma de la sede»

Mediciones confirmadas. No hay scroll horizontal a 390 ni a 1440 px (`scrollWidth` = ancho). Lo que sobresale a 390 px son las pestañas, que quedan recortadas dentro de `nav.overflow-x-auto`. Se confirma en la captura: la barra corta en «Activid». El único hallazgo del JSON, el texto con degradado, está en `pantalla.html:137` y se ve en las dos capturas. El brief no lo justifica.

Todo el marcado está minificado en `pantalla.html:142` (vista ancha) y `pantalla.html:147` (vista estrecha). Por eso cito la línea y el texto o la clase.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 1 | **El producto tiene otro nombre.** Pone «Embed Projects» y el brief dice «SpecBox Projects» (`:9-26`, cabecera de la barra lateral en `:142`). **Hay cifras sin fuente:** el «3» de Inbox (barra lateral y barra inferior) y los «0» de preguntas y decisiones. **Hay funciones sin fuente:** el bloque «Administración» (Admin Dashboard, Usuarios, Proyectos, Audit Log) para quien paga el proyecto. **Hay jerga** en un portal «sin vocabulario técnico»: «ACs», «Roadmap», «Inbox», «Audit Log». Además, «Propietario» cuando Ana es propietaria. |
| 2 | Jerarquía | 3 | Las tres preguntas tienen respuesta en el primer viewport: 40 %, 0/0 y la última actividad. Pero el titular con degradado atrae más que el avance. «2/5 ACs» no se entiende sin saber qué es un AC. El «0» solo, con «dirigidas a ti», no dice «no te toca hacer nada». |
| 3 | Tells | 1 | Hay cuatro sin justificar. (1) Texto con degradado en el h1 (`:137`). (2) Degradado índigo a violeta `#4f46e5`→`#8b5cf6` (`:137`), ajeno a los tokens del sistema. (3) Eyebrow en mayúsculas «ACTIVO» sobre el título (`span.uppercase`, `:142`). El JSON lo da como 0, pero está en el código. (4) Tres tarjetas iguales de métrica (icono, etiqueta, número grande, pie) como estructura (`grid sm:grid-cols-3`). |
| 4 | Tipografía | 3 | IBM Plex Sans encaja con el sistema y la escala de tokens es clara. `tabular-nums` está en 40 %, en los chips y en los contadores. En contra: Title Case de calco inglés («Progreso del Proyecto», «Preguntas Pendientes», «Actividad Reciente»), las mayúsculas en «ACTIVO» y «ADMINISTRACIÓN», «Configuracion» sin tilde y «hace 60d» sin `tabular-nums`. |
| 5 | Color | 2 | Es una herramienta gris con un solo acento negro, y el único color fuerte es un degradado decorativo inyectado con `!important` (`:137`). Ese color no significa nada. El estado «Activo» va con un punto `bg-accent` negro aunque existe `--status-progress-*`. El verde de «2/5» sí trabaja. Contraste: ink-500 sobre blanco da unos 5:1 y el violeta del degradado, unos 3,9:1, que pasa solo por ser texto grande. |
| 6 | Estados y acabado | 3 | Hay `focus-visible` global, hover en las tarjetas y las pestañas y objetivos de 44 px en táctil (`:133-136`). Faltan `:active` en las pestañas y las tarjetas. En escritorio los objetivos se quedan cortos: contraer barra mide unos 24 px; tema y cerrar sesión, unos 32 px; «Ver toda la actividad», unos 20 px de alto. El vacío «0» no orienta. Las sombras tienen desplazamiento y desenfoque. |
| 7 | Responsive | 3 | No desborda (medido) y las tarjetas se apilan. Pero la última actividad queda en «Plano defini…» por `truncate` (captura 390), así que la tercera pregunta no se responde en móvil. Las pestañas se cortan sin ninguna señal y «Miembros» y «Configuración» no se ven. La barra inferior lleva Admin, Usuarios y Proyectos (`/admin/*`) en lugar de «Mis proyectos». |
| 8 | Movimiento | 3 | `prefers-reduced-motion` se respeta globalmente. Las transiciones de color son cortas (`--dur-fast` .12s). Pero la barra lateral usa `transition-all duration-300`, con `width` en la lista parcheada (`:132`): son 300 ms, no menos de 300, y anima una propiedad de layout con la curva por defecto `cubic-bezier(.4,0,.2,1)`, que no es `ease-out`. |

**Total: 19/40 · Veredicto: Block**. Incumple el brief: nombre de producto equivocado, vocabulario técnico en un portal que debe evitarlo y cifras sin fuente. Todo se arregla en una ronda.

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `:9-26` (meta y título), `:142` cabecera de la barra lateral | El producto se llama «Embed Projects» y el brief dice SpecBox Projects. | Cambiar todas las apariciones por «SpecBox Projects». |
| Alta | `:142` y `:147`: badge «3» de Inbox; `span.text-display-lg` «0» en las dos tarjetas | El brief no da esas cifras. | Mostrar `[DATO REAL: nº preguntas pendientes]`, `[DATO REAL: nº decisiones pendientes]` y `[DATO REAL: nº en bandeja]`. No inventar recuentos. |
| Alta | Chip «2/5 ACs», pestaña «Roadmap», «Inbox», «Audit Log», «Admin Dashboard» | Vocabulario técnico en un portal que el brief define «sin vocabulario técnico». | Poner «2 de 5 criterios cumplidos», «Plan», «Bandeja» y quitar los nombres de administración (ver la fila siguiente). |
| Alta | `:137` regla `h1.text-display-xl` | Texto con degradado índigo a violeta: dos tells y fuera de los tokens. | Borrar la regla y dejar el h1 en `text-ink-900`. |
| Media | `:142` bloque «Administración» de la barra lateral; `:142`/`:147` barra inferior Admin/Usuarios/Proyectos | Funciones de administración sin fuente para quien paga el proyecto. En móvil falta «Mis proyectos». | Quitar el bloque de administración en esta vista y poner en la barra inferior Inicio, Bandeja, Mis proyectos y Perfil. |
| Media | `:147` `p.text-body-md.truncate` de la actividad | A 390 px la última actividad se corta en «Plano defini…». | Cambiar `truncate` por `line-clamp-2` (o permitir el salto de línea) por debajo de `md`. |
| Media | `:142`/`:147` punto `bg-accent` + `span.uppercase` «Activo» | Es un eyebrow en mayúsculas y un estado sin color de estado. | Usar un chip `sb-badge--info` en minúsculas («Activo») con `--status-progress-*`. |
| Baja | `:142` | Hay erratas y detalles de acabado: «Configuracion» sin tilde, Title Case, «Propietario» por «Propietaria», objetivos de 24-32 px en escritorio y `duration-300` sobre `width` en `aside`. | Corregir la copy a minúsculas de frase y el género. Dar `min-h-10 min-w-10` a los botones de icono. Bajar la transición de la barra lateral a `--dur-enter` con `ease-out`. |

## Tres problemas prioritarios

1. **Copy y nombre (`:9-26`, `:142`, `:147`):** renombrar a «SpecBox Projects» y quitar la jerga («2 de 5 criterios cumplidos», «Plan», «Bandeja»), porque es lo que más incumple el brief.
2. **Cifras y funciones sin fuente (`:142`, `:147`):** sustituir el «3» y los «0» por marcadores `[DATO REAL: …]` y retirar la navegación de administración, que no corresponde a quien paga el proyecto.
3. **Degradado del h1 (`:137`):** borrar la regla de texto con degradado índigo a violeta, que quita dos tells de golpe y devuelve el protagonismo al avance del 40 %.