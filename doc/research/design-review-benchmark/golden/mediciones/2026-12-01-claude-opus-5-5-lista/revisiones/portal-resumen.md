## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 332,262,334,123 | El 40 % y su barra abren la primera tarjeta, arriba a la izquierda, y se leen sin bajar. |
| C-02 | cumple | 1440 | 683,262,684,123 | Preguntas y Decisiones pendientes están en la misma fila que el avance, con su recuento en grande, dentro de Resumen. |
| C-03 | cumple | 1440 | 332,410,1035,160 | La actividad reciente muestra la última entrada con su autora, el texto y «hace 60d». |
| C-04 | cumple | 1440 | 455,334,191,24 | Bajo la barra salen los chips «2 partidas» y «2/5 ACs». |
| C-05 | cumple | 1440 | 332,190,650,40 | Las pestañas Roadmap, Actividad, Miembros y Configuracion están juntas debajo del título. |
| C-06 | cumple | 1440 | 352,330,294,30 | Las cifras coinciden con el brief: 40 %, 2 partidas y 2/5. |
| C-07 | no cumple | 1440 | 560,334,86,24 | «2/5 ACs» usa una sigla técnica (criterios de aceptación) que la persona que paga no tiene por qué conocer, y «Roadmap» también es jerga. |
| F-01 | cumple | 390 | `nav.flex` | `scrollWidth` es 390 y 1440. Lo que sobresale son las pestañas, dentro de un `nav` con `overflow-x-auto`. |
| F-02 | cumple | 1440 | 332,100,262,40 | La medición no encuentra hallazgos y el título está pintado en un color sólido. |
| F-03 | cumple | 1440 | 332,262,1035,309 | La medición no encuentra hallazgos y las tarjetas tienen el borde igual en los cuatro lados. |
| F-04 | cumple | 1440 | 332,76,60,16 | La medición no encuentra hallazgos: «ACTIVO» es un estado con su punto, no un rótulo decorativo. |
| F-05 | cumple | 1440 | 683,262,334,123 | La medición no encuentra hallazgos y las tarjetas usan `transition-colors`. |
| F-06 | cumple | 1440 | 352,284,170,18 | La medición no encuentra hallazgos y los iconos son de Lucide, en SVG. |
| F-07 | cumple | 1440 | 704,345,70,15 | La medición no encuentra hallazgos y el texto secundario, como «dirigidas a ti», se lee bien. |
| F-08 | cumple | 390 | 0,855,390,45 | La medición no encuentra hallazgos y las pestañas inferiores ocupan el ancho entero. |
| F-09 | cumple | 1440 | 352,330,294,30 | La medición no encuentra hallazgos y las cifras usan `tabular-nums` en el código. |
| F-10 | cumple | 1440 | 332,190,650,40 | La medición no encuentra hallazgos y los controles definen sus estados en el código. |
| F-11 | cumple | 1440 | 352,314,294,8 | La medición no encuentra hallazgos y no hay bucles. |
| F-15 | cumple | 1440 | 0,0,1440,900 | Cada cifra, nombre y fila (v1.1.0, 3, 40 %, 2, 2/5, 0, hace 60d, Ana Auditoría) sale del brief. |
| F-16 | cumple | 1440 | 332,190,650,40 | Pestañas, tarjetas y enlaces definen un anillo de `focus-visible`. |
| F-17 | cumple | 1440 | 332,262,1035,123 | Las tres tarjetas comparten arriba y alto, y los iconos de cabecera y las cifras se alinean entre sí. |
| F-18 | no cumple | 390 | 53,770,285,30 | La entrada de actividad se corta en «Plano defini…» con `truncate` y sin `title` ni otra forma de leerla entera, y es la respuesta a la pregunta 3. |
| F-19 | cumple | 1440 | 332,100,660,130 | Título, subtítulo, pestañas, cabeceras de tarjeta, cifras y pies forman niveles que se distinguen bien. |
| F-20 | cumple | 1440 | 455,334,191,24 | El verde solo marca criterios cumplidos, y los estados neutros (ACTIVO, partidas, Inbox) van en tinta o gris. |

## Observaciones
- A 390 px las pestañas se cortan en «Activid» y Miembros y Configuracion quedan fuera, sin un degradado ni una flecha que diga que la fila se desplaza (`nav.flex`).
- A 390 px «Ver toda la actividad» queda pegado a la barra inferior y medio tapado por ella (130,835,130,20).
- «Configuracion» no lleva tilde. El brief lo copia así, pero se lee como una errata.
- Las cabeceras de las tarjetas de arriba van en gris normal, y «Actividad Reciente» en negro seminegrita y más pequeña: el mismo nivel tiene dos tratamientos.
- En la navegación lateral, «Admin Dashboard», «Audit Log» e «Inbox» están en inglés. El brief lo justifica por la cuenta de administración, pero se nota frente al resto de la pantalla, que está en español.
- A 1440 px queda casi la mitad inferior vacía. Con 0 preguntas y 0 decisiones, las dos tarjetas podrían decir que no hace falta hacer nada en lugar de enseñar solo un «0».
- La barra de avance va en negro neutro. Para la pieza principal del producto, el color trabaja poco.

## Tres problemas prioritarios
Solo dos puntos no cumplen:
1. **C-07** (1440, 560,334,86,24): cambiar «2/5 ACs» por «2 de 5 criterios cumplidos» y, si el producto lo permite, «Roadmap» por «Plan». Así se quita la jerga a quien paga el proyecto.
2. **F-18** (390, 53,770,285,30): dejar que la última actividad ocupe dos líneas (`line-clamp-2`) en lugar de usar `truncate`, o añadirle el texto completo en `title`, para que a 390 px se lea qué ha pasado.