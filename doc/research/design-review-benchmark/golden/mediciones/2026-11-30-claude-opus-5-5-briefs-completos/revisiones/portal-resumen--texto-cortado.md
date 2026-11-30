# Revisión: «Reforma de la sede» (resumen del proyecto)

La pantalla queda en **Block** porque el título del proyecto sale cortado e ilegible en los dos anchos. Lo causa una regla CSS concreta. El resto de la pantalla son arreglos medios y bajos.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 3 | El contenido y las cifras (v1.1.0, 40 %, 2 partidas, 2/5 ACs, 0, 0, hace 60d, Inbox 3) salen del brief. «Configuracion», sin tilde, y «ACs» también están en el brief, así que no se penalizan. En la barra inferior del móvil hay dos pestañas, «Inicio» y «Perfil» (`pantalla.html:142` y `:147`, `href="/"` y `href="/profile"`), que no salen del brief. El brief solo añade «Admin» y «Usuarios» en el móvil. |
| 2 | Jerarquía | 3 | Las tres preguntas tienen respuesta en el primer vistazo: el 40 % arriba a la izquierda, los dos 0 de pendientes y la última actividad. Pero el h1 sale cortado en las dos capturas, así que no se lee de qué proyecto es la pantalla. Además, los dos «0» pesan lo mismo que el avance (`text-display-lg`), y lo que más destaca es la ausencia de tareas. |
| 3 | Tells | 3 | Hay dos sin justificar. (a) Gris con un solo acento casi negro (`--accent-hover:#2e2f33`, neutros `--ink-*` y `--paper-*`, `:125`); el verde solo aparece en «2/5 ACs». (b) Tres tarjetas idénticas con la plantilla de métrica (icono, título, número grande y etiqueta pequeña) en la fila superior. «ACTIVO» y «ADMINISTRACIÓN» en mayúsculas vienen así en el brief, así que no cuentan. |
| 4 | Tipografía | 2 | IBM Plex Sans (`:77`) es una elección deliberada, con escala de display de 30, 24, 20 y 17 px y `tabular-nums` en el 40 %, los 0 y los chips. Pero `h1.text-display-xl { max-height: 18px !important; overflow: hidden !important; }` (`:137`) recorta un titular de 30 px con 36 px de interlineado: solo se ve la mitad superior de las letras. |
| 5 | Color | 3 | Los neutros son cálidos y coherentes (`#f7f6f4`, `#efeeeb`). El secundario `#6b6e74` sobre blanco da unos 5,0:1 y sobre `#f7f6f4` unos 4,6:1, así que pasa AA. El color casi no trabaja: los pendientes, el estado «ACTIVO» y el progreso son todos negros o grises. |
| 6 | Estados y acabado | 2 | Los dos pendientes a 0 solo enseñan «0 dirigidas a ti» y no dicen que no hay nada que hacer. Las pestañas (`<button role="tab" …>`, `:142`) y «Ver toda la actividad» no tienen `focus-visible` ni `:active` propios; la barra inferior sí. Las áreas de pulsación pasan: 40 px en escritorio (`h-10`) y 44 px en táctil (`:133-135`). |
| 7 | Responsive | 3 | La medición a 390 px da `scrollWidth` 390, sin scroll horizontal. Los elementos que sobresalen según el JSON son las pestañas Actividad, Miembros y Configuración, recortadas dentro de un `overflow-x-auto`. Se confirma en la captura: «Activid» aparece cortado y no hay nada que indique que se puede desplazar. La fila de actividad se trunca a «Plano defini…», y eso pierde la respuesta a «¿qué es lo último que ha pasado?». El título también sale recortado. |
| 8 | Movimiento | 3 | `prefers-reduced-motion` se respeta de forma global (`:125`, con `transition:none!important` y `animation:none!important`). Pero la barra lateral lleva `transition-all duration-300` (`:142`), y `:132` define `.transition-all` incluyendo `width`. Eso anima el ancho (una propiedad de layout) durante 300 ms, que no es menos de 300. |

**Total: 22/40 · Veredicto: Block**, porque el h1 es ilegible a los dos anchos.

El JSON trae `hallazgos: []`, así que el detector no vio el recorte del h1. Lo he confirmado en las dos capturas y en `:137`.

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `pantalla.html:137` y la cabecera en las dos capturas | `max-height: 18px` y `overflow: hidden` sobre el h1 de 30/36 px dejan «Reforma de la sede» cortado por la mitad. | Borrar la regla de `:137`. |
| Media | Fila de actividad a 390 px (`<p class="text-body-md text-ink-700 truncate">`, `:147`) | `truncate` deja «Plano defini…», y se pierde el último suceso. | Quitar `truncate` para que el texto pase a varias líneas, y poner «hace 60d» debajo del texto en el móvil. |
| Media | Pestañas a 390 px (`nav … overflow-x-auto`, `:147`) | Se ve «Activid» cortado, Miembros y Configuración quedan fuera, y nada indica que hay más. | Reducir el padding a `px-3` y añadir un degradado de borde que indique que se puede desplazar, o dejar las pestañas sin icono en el móvil para que quepan. |
| Media | Barra lateral `transition-all duration-300` (`:142`) y `:132` | Anima `width` durante 300 ms: una propiedad de layout, en el límite de la duración. | Limitar la transición a color y fondo, o mover el colapso a `transform` con ≤ 200 ms y `ease-out`. |
| Media | Tarjetas «Preguntas» y «Decisiones Pendientes» (`:142` y `:147`) | Dos «0» en `text-display-lg` pesan lo mismo que el 40 %, y el estado vacío no dice que no hay nada que hacer. | Cuando valen 0, bajar la cifra a `text-body-md text-ink-500`. Si se quiere una frase de estado vacío, debe salir del PRD; si no, se marca como `[DATO REAL: copy de vacío]`. |
| Baja | Barra inferior del móvil (`:142` y `:147`, pestañas «Inicio» y «Perfil») | Son dos entradas de navegación que no salen del brief (criterio 1). | Renombrar «Inicio» a «Mis proyectos», que sí está en el brief, y llevar «Perfil» a la entrada de «Ana Auditoría», o marcar las dos como pendientes de PRD. |
| Baja | Pestañas (`role="tab"`) y «Ver toda la actividad» (`:142` y `:147`) | No tienen `focus-visible` ni `:active` propios. | Copiar las clases `focus-visible:outline-*` y `active:*` que ya usa la barra inferior. |
| Baja | Paleta (`:125`) | Gris con un solo acento negro: el estado «ACTIVO» (punto `bg-accent`) y los pendientes no usan color de estado. | Dar al punto de «ACTIVO» el color de éxito que ya existe (`success-*`) para que el color marque estado. |

## Tres problemas prioritarios

1. **Título recortado (`pantalla.html:137`):** borrar la regla `h1.text-display-xl { max-height: 18px; overflow: hidden }` para que «Reforma de la sede» se lea entero a 1440 y a 390 px.
2. **Actividad truncada en el móvil (fila de «Actividad Reciente», `:147`):** quitar `truncate` del texto para que la respuesta a «¿qué es lo último que ha pasado?» se lea completa.
3. **Pestañas ocultas en el móvil (`nav role="tablist"`, `:147`):** compactar las pestañas o señalar que se pueden desplazar, para que Actividad, Miembros y Configuración se vean.