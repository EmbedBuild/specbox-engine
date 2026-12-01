## Lista de comprobación

| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 183,840,1062,980 | Encima del muro se ve el total (57 proyectos, 953 historias, 78 % de casos hechos), y el muro con su leyenda (Hechos 3400, En revisión 76, En curso 94, En cola 799) da los casos de uso por estado. |
| C-02 | cumple | 1440 | 650,2084,605,310 | Bajo el rótulo «Velocidad que sobrevive a la revisión», las ocho barras cuentan solo lo que ya pasó a hecho, y en la serie se ven las semanas flojas (141 y 114) junto a las de 250 o más. |
| C-03 | cumple | 1440 | 183,420,500,30 | La línea «Foto del 2026-11-19 18:42 UTC» y el enlace «Cómo medimos cada cifra» están en la cabecera, y el método completo tiene su propia sección (183,3290,1062,820). |
| C-04 | cumple | 1440 | 183,840,1062,980 | Están los cinco recuentos (proyectos, desarrolladores, historias, criterios y % hechos) y los cuatro estados de la leyenda con su cifra. |
| C-05 | cumple | 1440 | `.sb-wall` | En el código hay 3400 `.d`, 76 `.r`, 94 `.p` y 799 `.b`: suman 4369, una casilla por caso de uso. |
| C-06 | cumple | 1440 | 183,840,1062,2200 | Todo lo que se ve son agregados; no hay ninguna lista, nombre ni desglose por persona o por proyecto. |
| C-07 | cumple | 1440 | 183,428,230,20 | La foto es del 2026-11-19 18:42 UTC, y la misma fecha se repite bajo el muro y bajo el gráfico de ritmo. |
| F-01 | cumple | 390 | 0,0,390,7873 | La medición da `scrollWidth` 390/390 y 1440/1440, sin ningún elemento que sobresalga. |
| F-02 | cumple | 1440 | 0,0,1440,4974 | La medición no encuentra texto con degradado, y en la captura todo el texto es de color plano. |
| F-03 | cumple | 1440 | 183,3480,500,620 | La medición no encuentra bordes laterales; los bloques del método se separan con filetes horizontales. |
| F-04 | cumple | 1440 | 183,160,400,20 | La medición no encuentra eyebrows: los rótulos van en minúscula monoespaciada y sin mayúsculas espaciadas. |
| F-05 | cumple | 1440 | `.transition-colors` | La medición no encuentra `transition: all`; los enlaces solo animan el color. |
| F-06 | cumple | 1440 | `.sb-icon` | La medición no encuentra emojis; los iconos son SVG de `.sb-icon`. |
| F-07 | cumple | 1440 | 183,330,860,60 | La medición no encuentra fallos de contraste; el secundario #a7a9ae sobre #121315 supera AA. |
| F-08 | cumple | 390 | `.sb-btn` | La medición no encuentra áreas de pulsación por debajo del mínimo. |
| F-09 | cumple | 1440 | `.tabular-nums` | La medición no encuentra fallos, y las cifras de la fila de recuentos llevan `tabular-nums`. |
| F-10 | cumple | 1440 | `.sb-btn` | La medición no encuentra controles sin `:active`, `:focus-visible` o `:disabled`. |
| F-11 | cumple | 1440 | 0,0,1440,4974 | La medición no encuentra bucles ni animaciones que ignoren `prefers-reduced-motion`. |
| F-15 | cumple | 1440 | 0,0,1440,4974 | Todas las cifras de la medición (`numeros`) y todos los textos y enlaces están en «La pantalla, parte por parte» del brief. |
| F-16 | cumple | 1440 | `.sb-btn` | El CSS pone a `:focus-visible` un contorno sólido con `--focus-ring` (#f2f1ee sobre fondo oscuro), que se ve bien. |
| F-17 | cumple | 1440 | 183,840,1062,80 | Los cinco recuentos comparten línea base, las barras comparten base y etiquetas, y las dos columnas del método empiezan a la misma altura. |
| F-18 | cumple | 390 | 0,0,390,7873 | No hay texto cortado: a 390 los titulares, las notas y las etiquetas de semana se leen enteros. |
| F-19 | no cumple | 1440 | 183,208,860,102 | El H1 mide 48 px (`text-display-hero-sm`), lo mismo que las cifras de recuento y casi lo mismo que los H2 de sección (44 px), así que el titular de la página no se distingue de «4369 casos de uso…» (183,680,750,50) ni de «65,1 %…» (183,2650,750,150). |
| F-20 | cumple | 1440 | 183,1780,520,20 | Cada estado tiene siempre el mismo color: hecho en blanco (también en las barras de cerrados), revisión en ámbar, en curso en azul y cola con contorno. |

## Observaciones
- **El muro ocupa mucho a 390.** Mide unos 1900 px (≈0,1040,390,1900) y la leyenda va debajo: quien lee el móvil recorre todo el mosaico sin saber qué significan los colores. Poner la leyenda encima, o hacer las casillas más pequeñas a ese ancho, lo arreglaría.
- **La última semana no se distingue.** La barra 11-16 (258) es la más alta, y la nota avisa de que «puede seguir en curso», pero nada en la barra marca que es parcial.
- **C-02 se cumple por poco.** El gráfico solo da los cerrados; la relación con la revisión (1408 → 1312 → 916) está en otra sección, unos 400 px más abajo, y no hay nada que lleve de una a otra.
- **Monoespaciada como rótulo.** Hay un rótulo en monoespaciada encima de cada título («Actividad en producción», «Métrica norte», «Método»). No es un eyebrow en mayúsculas, pero es el mismo recurso: la mono como voz «técnica» en vez de reservarla para datos.
- **Problemas de copy que vienen del brief.**
  - «Seis métricas que casi nadie publica» y luego la lista tiene cinco.
  - «UTC· Datos agregados» va sin espacio antes del punto medio.
- **Navegación a 390.** Se queda en un botón de menú y el CTA «Instalar» de la cabecera se oculta (`sm:inline-flex`). En esta vista congelada el menú no se puede comprobar.

## Tres problemas prioritarios
Solo un punto no cumple, así que hay un único problema prioritario:

1. **F-19 (1440, 183,208,860,102):** sube el H1 de 48 px (`text-display-hero-sm`) a un nivel que se distinga claramente de los H2 de 44 px y de las cifras de recuento de 48 px, para que la página tenga un titular principal.