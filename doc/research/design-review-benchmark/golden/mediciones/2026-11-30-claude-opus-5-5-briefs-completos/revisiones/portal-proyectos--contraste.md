Pantalla revisada sin editar ningún fichero. Leí el brief, la rúbrica con defaults.md y surfaces.md, las dos capturas, el JSON y el HTML.

Sobre el JSON:
- **Confirmado:** el único hallazgo de contraste (h1 a 1,61:1). Lo provoca un `!important` en `pantalla.html:144`.
- **Confirmado:** `scrollWidth` es igual al ancho en 390 y en 1440 px, así que no hay scroll horizontal.
- **No es verdad:** `transition-all: 0`. Hay `transition-all` en la barra lateral, en `pantalla.html:149`. El detector no lo vio.

Lo que justifica el brief y no penalizo:
- La marca «Embed Projects».
- Los textos en inglés «Inbox», «Admin Dashboard» y «Audit Log».
- La sección de administración.
- «Propietario» para Ana.
- Que «App de reservas» no tenga descripción.
- Una tarjeta por proyecto.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 3 | Todas las cifras salen del brief (1.1.0, 3, 1, 2, 30, 0). Pero la barra inferior del móvil tiene dos pestañas que el brief no da: «Inicio» y «Perfil» (`pantalla.html:154`). El brief solo añade «Admin» y «Usuarios». Fuera de eso, es un panel de tarjetas que serviría para cualquier producto. |
| 2 | Jerarquía | 3 | «Tienes 3 acciones pendientes» contesta enseguida la primera pregunta. En cambio, el aviso va en gris neutro (`bg-accent-soft #e9e8e4`) y destaca menos que las pastillas de color. «0 preguntas» y «0 decisiones» ocupan lo mismo que lo que está pendiente. «30 sept» no tiene etiqueta y no se sabe que es el último movimiento (pie de las tarjetas en las capturas). |
| 3 | Tells | 3 | Hay dos tells claros y uno dudoso: `transition-all` en el `aside`, los enlaces y el botón de contraer (`:149`); el mismo `rounded-lg` (10 px) en enlaces, aviso, tarjetas y pastillas (`:149`); y `uppercase` en «Ver todas» (`:149`, `:154`). Las tarjetas por proyecto están justificadas por el brief. |
| 4 | Tipografía | 3 | IBM Plex Sans y Plex Mono, con una escala de 24/16/14/12. Lo más importante («1 pregunta para ti», «2 decisiones pendientes») va al tamaño más pequeño, 12 px. «VER TODAS» está en mayúsculas sin motivo. La fecha va en monoespaciada sin que se compare con otras cifras. Las cifras de las pastillas no llevan `tabular-nums`. |
| 5 | Color | 2 | El h1 mide 1,61:1 (`#c4c4c4` sobre `#f7f6f4`, `:144`) y no llega a AA. El ámbar se usa para dos cosas distintas: el estado «En pausa» y la pregunta pendiente (`:149`). El color sí marca estados (verde, ámbar y azul), pero el gris del texto (`#6b6e74`) es frío y el papel es cálido. |
| 6 | Estados y acabado | 2 | Tarjetas, aviso, enlaces y botones de la barra lateral no tienen `focus-visible` (solo lo tiene la barra inferior, `:154`), y no hay `:active` en escritorio. El proyecto sin pendientes enseña pastillas «0», no un estado vacío. Áreas de pulsación en escritorio por debajo de 40 px: contraer, 24 px; tema y salir, 32 px (`:149`). Radios no concéntricos: tarjeta de 10 px con 24 px de relleno y pastillas de 10 px dentro. |
| 7 | Responsive | 4 | No hay scroll horizontal (390 = 390, medido). La lista aparece a unos 200 px y la barra inferior tiene 44 px de alto. Pero ninguna pestaña marca la página actual (falta `aria-current`) y no se sabe si «Mis proyectos» es «Inicio» o «Proyectos» (`:154`). |
| 8 | Movimiento | 3 | `transition-all` con `duration-300` en el `aside` (`:149`), así que no baja de 300 ms. La curva por defecto es `cubic-bezier(.4,0,.2,1)`, que es ease-in-out y no ease-out. A favor: el desplazamiento al pasar por el aviso usa `transform`, no hay animación al cargar y se respeta `prefers-reduced-motion` (`:132`). |

**Total: 23/40 · Veredicto: Block.** El título de la página tiene un contraste de 1,61:1, ilegible según la regla de Block. Es un arreglo de una línea; sin él, el veredicto sería Needs changes.

## Defectos (por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `pantalla.html:144`, h1 «Mis proyectos» | `color: #c4c4c4 !important` da 1,61:1 (hacen falta 3:1). Es visible en las dos capturas. | Borrar la regla y dejar `text-ink-900`. |
| Media | `:149`/`:154`, chip de estado «En pausa» | Usa `bg-warning-bg text-warning-text`, el mismo ámbar que «1 pregunta para ti»: un color con dos significados. | Pasar «En pausa» a un neutro (`bg-paper-200 text-ink-700`) y dejar el ámbar solo para lo que espera a Ana. |
| Media | `:154`, barra inferior del móvil | Las pestañas «Inicio» y «Perfil» no salen del brief, y ninguna pestaña marca la página actual. | Quitar o justificar en el PRD «Inicio» y «Perfil», y marcar la pestaña de «Mis proyectos» con `aria-current="page"` y un estilo de activa. |
| Media | `:149`, `aside`, enlaces de navegación y botón de contraer | `transition-all` y `duration-300`. El detector no lo encontró. | Cambiarlo por `transition-colors` a 150 ms con ease-out. |
| Media | `:149`/`:154`, tarjetas, aviso, enlaces y botones de la barra lateral | No hay `focus-visible` ni `:active`; solo los tiene la barra inferior. | Aplicar el mismo anillo `focus-visible:outline-focus-ring` y un `active:` a esos controles. |
| Media | `:149`, botones de contraer, tema y salir | Miden 24 y 32 px en escritorio, por debajo de 40 px. | Darles `p-3` o un `size-10` mínimo. |
| Baja | `:149`/`:154`, pastillas dentro de las tarjetas | El radio exterior y el interior son iguales (10 px) aunque haya 24 px de relleno. | Bajar las pastillas a `rounded-sm` (4 px) o subir el radio de la tarjeta. |
| Baja | `:149`/`:154`, pie de las tarjetas («30 sept») | La fecha no tiene etiqueta y va en monoespaciada; no se entiende que es el último movimiento, como dice el brief. | Poner delante «Último movimiento» en `text-caption` y la fecha en sans con `tabular-nums`. No añade ninguna cifra nueva. |

## Tres problemas prioritarios

1. **`pantalla.html:144`:** hay que borrar el `color: #c4c4c4 !important` del h1 para que el título vuelva a `ink-900` y pase AA; eso quita el Block.
2. **`pantalla.html:149` y `:154`, chip «En pausa»:** si el estado pasa a un neutro, el ámbar señala solo lo que espera a Ana y la pregunta pendiente se ve antes.
3. **`pantalla.html:154`, barra inferior del móvil:** conviene quitar las pestañas sin fuente («Inicio» y «Perfil») y marcar la activa con `aria-current` para que en el móvil se sepa dónde se está.