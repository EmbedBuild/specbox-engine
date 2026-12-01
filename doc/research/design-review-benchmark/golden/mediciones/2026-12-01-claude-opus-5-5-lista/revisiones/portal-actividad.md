## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 332,508,591,392 | Las entradas van del 30 sept al 28 sept, de la más reciente a la más antigua, en una sola columna. |
| C-02 | cumple | 1440 | 412,530,500,340 | Cada entrada lleva el nombre de la persona y la fecha en la primera línea («Ana Auditoría 30 sept», «Luis Cliente … 30 sept»). |
| C-03 | no cumple | 1440 | 332,508,591,392 | En la cronología solo hay notas y preguntas. Las decisiones y los cambios de estado no salen como entradas: las decisiones están aparte, en la columna derecha. |
| C-04 | no cumple | 1440 | 0,190,259,210 | Hay vocabulario técnico o de administración en inglés: «Admin Dashboard», «Audit Log», «Inbox», «Roadmap», «Necesitan tu input» y «v1.1.0». |
| F-01 | cumple | 390 | 32,186,326,36 | La medición da `scrollWidth` 390 y 1440. Lo que sobresale son las pestañas, que van dentro de un `nav` con `overflow-x-auto` y quedan recortadas. |
| F-02 | cumple | 1440 | 332,100,300,40 | La medición no encuentra texto con degradado y en la captura no se ve ninguno. |
| F-03 | no cumple | 1440 | 332,508,6,392 | Hay 4 hallazgos: las tarjetas de la cronología llevan `border-l-4` (negro en notas, gris en preguntas) y la respuesta anidada lleva `border-l-2`. |
| F-04 | cumple | 1440 | 332,76,60,16 | La medición da 0 hallazgos. «ACTIVO» funciona como estado, con su punto, y no como rótulo de sección. |
| F-05 | no cumple | 1440 | `.transition-all` | Hay 8 hallazgos de `transition: all`, en el `aside` (0.3 s) y en los enlaces y el botón de la barra lateral. |
| F-06 | cumple | 1440 | 332,186,640,44 | Los iconos son SVG de un mismo juego. La medición no encuentra emojis. |
| F-07 | cumple | 1440 | 412,530,500,260 | La medición no encuentra pares de contraste por debajo de AA. |
| F-08 | no cumple | 390 | 316,542,20,20 | Hay 10 hallazgos a 390. La papelera mide 24×24, «Mis proyectos» 109×20, las pestañas 42 de alto, «Adjuntar» 36 y «Responder» 40. |
| F-09 | cumple | 1440 | 412,530,500,20 | La medición da 0 hallazgos: no hay tablas ni series de cifras que alinear. |
| F-10 | cumple | 1440 | 766,404,133,40 | La medición da 0 hallazgos. Hay `:focus-visible` global y los botones tienen `disabled:` (por ejemplo «Publicar nota», que sale desactivado). |
| F-11 | cumple | 1440 | 0,0,259,900 | La medición da 0 hallazgos y no hay bucles ni animaciones de carga. |
| F-15 | no cumple | 1440 | 0,0,259,74 | El producto se llama «Embed Projects» y no «SpecBox Projects». Los recuentos 3, 1 y 2 no están entre las cifras del brief, y nada del brief pide la sección de Administración (Usuarios, Proyectos, Audit Log). |
| F-16 | cumple | 1440 | 332,186,640,44 | El CSS define un contorno global en `:focus-visible` con `outline: var(--stroke-focus) solid var(--focus-ring)`. |
| F-17 | cumple | 1440 | 332,262,1036,546 | El editor y el botón «Hacer una pregunta» empiezan a la misma altura, y avatares, nombres y textos están alineados en su columna. |
| F-18 | cumple | 390 | 32,186,326,36 | «Activid» sale cortada, pero está dentro de un `nav` con desplazamiento horizontal y se puede leer entera desplazándolo. |
| F-19 | no cumple | 1440 | 956,720,412,60 | El título de la tarjeta de decisión (`text-display-sm`) casi iguala al encabezado «Decisiones pendientes», y su descripción va a 16 px, más grande que el cuerpo de la cronología, que va a unos 14 px. |
| F-20 | no cumple | 1440 | 412,768,118,20 | «Pendiente» (un estado) y «Alta» (una prioridad) usan el mismo `bg-warning-bg text-warning-text`, así que dos significados distintos comparten color. |

## Observaciones
- Las dos capturas solo enseñan el primer viewport (900 px de alto). La respuesta anidada, la etiqueta «Respondida» y la decisión «Color de la fachada» no salen en ellas, y las he juzgado por el código.
- Faltan tildes y eñes en la copy: «Anade una nota», «Configuracion», «Proponer decision», «pregunto a» (por «preguntó»).
- La respuesta del 30 sept va dentro de la pregunta del 28 sept, más abajo que entradas más antiguas. Quien busque lo último que ha pasado puede no verla.
- Las dos entradas del 30 sept no llevan hora, así que no se sabe cuál fue antes.
- «PREGUNTA DE LUIS CLIENTE» está en mayúsculas encima del título de la pregunta (`uppercase`). La regla del rótulo en mayúsculas no la detecta, pero se parece a ese default.
- «hace 2mes» va en `font-mono` (es una fecha en monoespaciada) y le falta el espacio y el plural.
- «a favor: Más luz · en contra: Se ensucia antes» encadena metadatos con un punto medio.
- A 390 hay dos navegaciones a la vez: las pestañas y la barra inferior, que incluye Admin y Usuarios.
- La pregunta de Luis Cliente sale dos veces en el primer viewport: en la cronología y en «Necesitan tu input».

## Tres problemas prioritarios
1. **F-15**, 1440, 0,0,259,74: el producto debe llamarse «SpecBox Projects», y hay que quitar la sección de Administración y los recuentos que no salen del brief.
2. **C-04**, 1440, 0,190,259,210: hay que sustituir «Inbox», «Roadmap», «Admin Dashboard», «Audit Log», «input» y «v1.1.0» por palabras de negocio en español, o quitarlos.
3. **C-03**, 1440, 332,508,591,392: las decisiones y los cambios de estado tienen que entrar en la cronología como entradas propias y distinguirse de los avisos y las preguntas.