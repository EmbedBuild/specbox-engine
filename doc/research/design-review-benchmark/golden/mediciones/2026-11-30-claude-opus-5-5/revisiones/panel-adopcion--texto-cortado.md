He revisado la pantalla: **23/40, veredicto Block**. Hay dos motivos: el título de la página sale recortado, y tres secciones enteras muestran cifras que no salen del brief. No he editado ningún fichero.

El JSON no trae hallazgos. Lo he confirmado en las capturas: no hay desbordamiento a 390 ni a 1440 (`scrollWidth` = ancho) y no aparece ningún aviso de contraste. En la captura de 390, la barra de pestañas que tapa el primer gráfico es la barra fija pintada a la altura del viewport (unos 844 px): es un efecto de la captura de página completa, no un defecto. El brief habla de «modo Inform», que no figura en `surfaces.md`; lo he juzgado como un panel de lectura semanal.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 2 | La copy de las tres primeras preguntas y la tabla de cohortes salen del brief al pie de la letra (están bien). Pero hay tres secciones sin fuente: «¿Cuánto llega a Cloud?» (6, 1, 15, 3, 4 y las barras 3/4/2/5/4/3/4/1), «¿Qué se ve desde fuera?» (135, 298, 2.040, 468, 19) y «¿Desde qué pantalla se usa el panel?» (58, 29, 17, 21 y sus desgloses). Tampoco salen del brief el bloque «Plataforma (23 activas)» con macOS, Windows y Linux, los rangos «Todo» y «A medida», el filtro «Idioma del site» y el pie «Native Backend · Postgres» (l. 207). |
| 2 | Jerarquía | 3 | Las tres preguntas tienen cifra, gráfico y fuente (zonas 1, 2 y 4 a 1440). Pero el título se corta y la página se alarga a 3.514 px a 1440 y a 6.737 px a 390 con secciones que el brief no pide. Las respuestas quedan diluidas entre material ajeno. |
| 3 | Tells | 2 | Hay tres sin justificar. (a) Rejilla de mini-KPI con número, etiqueta y delta de color en la sección Cloud: es la plantilla de métrica héroe (l. 162/212). (b) Paleta gris sin acento: las series se distinguen solo por tonos de gris (l. 145). (c) Metadatos con punto medio en «Native Backend · Postgres» (l. 207). Además hay un caso dudoso: la etiqueta «SUPERADMIN» en mayúsculas espaciadas de la barra lateral (l. 162). La cifra principal de cada pregunta sí la pide el brief. |
| 4 | Tipografía | 3 | IBM Plex Sans para el texto y Plex Mono para ejes y cifras: es un uso correcto de la mono. Hay `tabular-nums` (l. 145, 156) y la escala es clara. Pero `h1.text-display-xl { max-height: 18px; overflow: hidden }` (l. 157) recorta «Adopción» por la mitad en las dos capturas. |
| 5 | Color | 3 | Verde y rojo se reservan para los deltas y el naranja marca la caída mayor (8 %): un color por significado. En cambio, Cloud, Otros boards y FreeForm, y también «Al día», «Una por detrás» y «Más antiguas», son grises apilados casi indistinguibles en las barras (zonas 1 y 4). El contraste cumple AA según la medición. |
| 6 | Estados y acabado | 2 | `focus-visible`, `hover` y `disabled` están definidos, y las áreas táctiles son de 44 px en `pointer: coarse` (l. 152-155). «Ver como tabla» en cada bloque es un acierto. No hay ningún estado vacío, error inline ni skeleton en su sitio real. Las clases `animate-pulse` existen en el CSS pero no se usan en la página. Solo aparece «Vacía: aún no ha pasado» en la leyenda de cohortes. |
| 7 | Responsive | 4 | Sin scroll horizontal (medido). El selector de rango pasa a `select` y la cohorte cabe a 390 px. Pesa la longitud: 6.737 px, de los que la mitad inferior es contenido sin fuente. |
| 8 | Movimiento | 4 | No hay `transition: all`. Duraciones de 150 a 200 ms con curva de salida. `prefers-reduced-motion` anula transiciones y animaciones, también el bucle `sb-pulse` (l. 145). Pero la barra lateral anima `width` (`transition-[width] duration-200`, l. 162), que es una propiedad de layout. |

**Total: 23/40 · Veredicto: Block**

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | l. 157, cabecera de la página | `max-height: 18px; overflow: hidden` corta el H1 «Adopción» a los dos anchos. | Borrar esa regla. |
| Alta | Secciones «¿Cuánto llega a Cloud?», «¿Qué se ve desde fuera?» y «¿Desde qué pantalla se usa el panel?» (l. 162-207 y su copia estrecha en l. 212-257) | Tres bloques con decenas de cifras que no están en el brief ni responden a sus tres preguntas. | Quitarlos o, si el PRD los pide, cambiar cada cifra por `[DATO REAL: …]` y avisar. |
| Alta | Barra de filtros (l. 162) | Los rangos «Todo» y «A medida» y el filtro «Idioma del site» no están en el brief, que pide solo 7, 30 y 90 días. | Dejar solo 7, 30 y 90 días y quitar el filtro de idioma. Con él se iría también la nota «El idioma, si se elige…» del embudo. |
| Media | Bloque «Plataforma (23 activas)» y «Site 9 (45 %)» en la zona de versiones | macOS 14, Windows 7 y Linux 2 no tienen fuente. Site 9 (45 %) es una cifra derivada que el brief no da. | Quitar Plataforma y dejar en Origen solo «Marketplace 11 (55 %)», o marcar el resto como `[DATO REAL]`. |
| Media | Gráficos de barras apiladas (zonas 1 y 4) y l. 145 | Las series de tipo de board y de versión son tres grises cercanos: no se distinguen sin leer la leyenda. | Dar a «Cloud» y a «Al día» un tono propio con significado y dejar el gris para el resto. |
| Media | Las cuatro secciones del brief | No hay estado vacío ni de error para un rango sin datos o una fuente caída. | Añadir en cada gráfico un vacío inline («Sin activaciones en este rango») y un error con «Reintentar», en su sitio. |
| Baja | Pie de página (l. 207) | «Native Backend · Postgres» no tiene fuente y usa metadatos con punto medio. | Quitarlo. |
| Baja | Barra lateral (l. 162) | `transition-[width]` anima una propiedad de layout. | Animar `transform` o quitar la transición. |

## Tres problemas prioritarios

1. **l. 157 (estilos del `h1.text-display-xl`):** borrar la regla `max-height: 18px; overflow: hidden` para que el título «Adopción» se lea entero a 1440 y a 390.
2. **Secciones Cloud, «desde fuera» y «desde qué pantalla» (l. 162-257):** quitar estos tres bloques, o marcar cada cifra como `[DATO REAL: …]`, porque nada de lo que enseñan sale del brief y alargan la página hasta 6.737 px en móvil.
3. **Barra de filtros y bloque Plataforma (l. 162/212):** dejar solo los rangos de 7, 30 y 90 días y quitar el filtro de idioma, el bloque Plataforma y «Site 9 (45 %)», que son controles y cifras sin fuente.