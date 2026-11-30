# Revisión: Mis proyectos (SpecBox Projects, Operate)

He confirmado las mediciones en las capturas y en el código. El único hallazgo del JSON es el contraste del h1, y es real: viene de `pantalla.html:144`. El detector no vio dos cosas que sí están en el código: `transition-all` y áreas de pulsación de escritorio por debajo de 40 px. Las dos van incluidas abajo.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 2 | La marca dice «Embed Projects» en la barra lateral, el `<title>` y los metadatos OG (`:9`, `:13-26`, `:149`), pero el brief dice «SpecBox Projects». El brief pide un portal «sin vocabulario técnico» y la navegación usa «Inbox», «Admin Dashboard» y «Audit Log». Además, una sección Administración entera (Usuarios, Proyectos, Audit Log) y, en móvil, las pestañas Admin y Usuarios (`:154`) no salen del brief. La descripción «Obra y mudanza de la oficina central.» tampoco está en el brief. El rol dice «Propietario» y el brief, «propietaria». Las cifras visibles sí cuadran todas con el brief (v1.1.0, 3, 1, 2, 30 sept, 0, 0). |
| 2 | Jerarquía | 3 | Las dos preguntas tienen respuesta: el aviso arriba y una tarjeta por proyecto con su chip de estado. Pero el aviso es gris sobre gris (`bg-accent-soft #e9e8e4`) y no destaca como algo urgente. Lo más importante de cada tarjeta («1 pregunta para ti») va en `text-caption`, más pequeño que la descripción. La fecha «30 sept» aparece sin etiqueta, y el brief pide «la fecha del último movimiento». Los chips de «0 preguntas» y «0 decisiones» ocupan lo mismo que los pendientes reales. |
| 3 | Tells | 3 | Hay dos tells: (a) `transition-all` en el aside, los enlaces de navegación y el botón de contraer (`:149`); (b) una paleta gris con un único acento, que aquí es `--accent: var(--ink-900)`, negro: el aviso principal no lleva ningún color. Además hay un caso dudoso: la etiqueta «ADMINISTRACIÓN» en mayúsculas en la barra lateral. No hay degradados, borde lateral, emojis ni `→`. |
| 4 | Tipografía | 3 | IBM Plex Sans + Plex Mono (`:132`) es una elección deliberada, y la mono se reserva para la fecha, que es un dato. Fallos: «VER TODAS» y «ADMINISTRACIÓN» en `uppercase` sin necesidad; las cifras de los chips y del aviso no llevan `tabular-nums` (solo lo lleva la insignia móvil); y el texto clave de cada tarjeta va al tamaño de caption. |
| 5 | Color | 2 | El h1 tiene un contraste de 1,61:1 (`#c4c4c4 !important` en `:144`) y se ve casi borrado en las dos capturas. El ámbar de aviso significa a la vez «En pausa» y «pregunta pendiente» (`bg-warning-bg` en los dos casos, `:149`), así que no hay un color por significado. Los neutros sí están entonados (`#f7f6f4`, `#1a1b1e`), y `ink-500` sobre `paper-000` ronda 4,9:1, que pasa AA. |
| 6 | Estados y acabado | 2 | Las tarjetas, el aviso y los enlaces de la barra lateral no tienen `focus-visible` ni `:active`; solo los tiene la barra de pestañas móvil. En escritorio, el botón de contraer mide 24 px (`p-1` + icono de 16) y los de tema y cerrar sesión, 32 px: todos por debajo de 40. La regla `pointer: coarse` (`:140-143`) solo arregla el táctil. El proyecto sin pendientes enseña dos cajas con «0» en vez de un estado vacío claro. Las sombras (`0 1px 2px`) son correctas. |
| 7 | Responsive | 4 | `scrollWidth` es 390 a 390 px y 1440 a 1440 px, sin scroll horizontal. A 390 px la lista empieza a unos 208 px, la barra lateral pasa a pestañas de 44 px y las tarjetas se apilan. Problemas: «pendientes VER TODAS» casi se tocan en el aviso, y hay 6 pestañas, dos de ellas de administración. |
| 8 | Movimiento | 3 | La reducción de movimiento se respeta de forma global (`prefers-reduced-motion` en `:132`) y no hay animación de carga; el desplazamiento de la flecha del aviso usa `transform`. Fallos: `transition-all` con `duration-300` en el aside (no queda por debajo de 300 ms) y con 150 ms en los enlaces, usando la curva por defecto en lugar de `ease-out`. |

**Total: 22/40 · Veredicto: Block.** El título es ilegible (1,61:1) y el nombre del producto no es el del brief.

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `pantalla.html:144` | `h1.text-display-lg { color: #c4c4c4 !important; }` deja el h1 en 1,61:1, por debajo del 3:1 exigido. Se ve en las dos capturas. | Quitar la regla para que el h1 use `text-ink-900`. |
| Alta | `:9`, `:13-26`, `:149` (marca en la barra lateral) | El producto se llama «Embed Projects» y el brief dice «SpecBox Projects». Los metadatos mezclan embed.build y specbox.build. | Cambiar a «SpecBox Projects» en la marca, el `<title>` y los OG. |
| Media | `:149` (navegación) y `:154` (pestañas móviles) | La sección Administración (Admin Dashboard, Usuarios, Proyectos, Audit Log) y las pestañas Admin y Usuarios no están en el brief, y «Inbox», «Admin Dashboard» y «Audit Log» son jerga en inglés en un portal sin vocabulario técnico. | Ocultar la sección de administración para la propietaria y traducir «Inbox» (por ejemplo, «Pendientes»). |
| Media | `:149`, chip «En pausa» | Usa el mismo `warning-bg/text` que «1 pregunta para ti»: un mismo color con dos significados. | Pasar «En pausa» a un token neutro y dejar el ámbar solo para lo que espera respuesta de la propietaria. |
| Media | `:149`, tarjetas, aviso, enlaces y botones de la barra lateral | No tienen `focus-visible` ni `:active`. Los botones de contraer, tema y cerrar sesión miden 24 y 32 px en escritorio. | Añadir el mismo anillo `focus-visible` que ya usa la barra de pestañas y llevar esos botones a 40 px como mínimo. |
| Media | `:149`, pie de cada tarjeta | «30 sept» aparece sin etiqueta y no se entiende que es el último movimiento. | Etiquetarla («Último movimiento: 30 sept») sin añadir datos nuevos. |
| Baja | `:149`, aside, enlaces y botón de contraer | `transition-all`, con `duration-300` en el aside. | Usar `transition-colors` (o `transform`) a ≤200 ms con `ease-out`. |
| Baja | `:149`, descripción de «Reforma de la sede» y «Propietario» | La descripción no sale del brief, y el rol está en masculino cuando el brief dice «propietaria». | Marcar la descripción como `[DATO REAL: descripción]` o quitarla, y escribir «Propietaria». |

## Tres problemas prioritarios

1. **`pantalla.html:144`**: quitar la regla `color: #c4c4c4 !important` del h1 para que «Mis proyectos» pase de 1,61:1 a contraste AA.
2. **`pantalla.html:9`, `:13-26` y `:149`**: renombrar «Embed Projects» a «SpecBox Projects», que es el producto que pide el brief.
3. **`pantalla.html:149` y `:154`**: quitar la sección y las pestañas de administración de la vista de la propietaria y traducir «Inbox», «Admin Dashboard» y «Audit Log», para que la pantalla no muestre funciones fuera del brief ni jerga técnica.