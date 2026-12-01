# Brief P2: landing de «Propuestas» (página comercial, modo Persuade)

## Producto y contexto real

embed.build es un estudio de software unipersonal de Jerez de la Frontera. Envía sus propuestas
comerciales como una página web privada con enlace y PIN, en lugar de un PDF adjunto.

La herramienta que usa para hacerlo se llama **Propuestas** y vive en `propuestas.embed.build`. Lo que
hace hoy, sin inventar nada:

- Cada propuesta es una página web con secciones (Resumen, Alcance, Inversión, Plazos, Condiciones) y un
  PDF con el mismo contenido.
- El cliente la abre con un enlace y un PIN de 4 cifras. El PIN se le manda por otro canal (WhatsApp o
  teléfono). El cliente no crea ninguna cuenta.
- Quien la envía ve:
  - las aperturas, con fecha, hora y dispositivo (portátil o móvil);
  - el tiempo de lectura de cada sección, que le dice dónde se frenó el cliente;
  - si la propuesta se ha aceptado online.
- Puede ampliar la validez, generar un PIN nuevo o revocar el acceso.
- Opcionalmente, la propuesta puede llevar una calculadora de retorno que el cliente toca.

La página que hay que diseñar es la **landing pública de Propuestas**: la que presenta la herramienta a
otros estudios pequeños y freelancers y les invita a pedir **acceso anticipado**. El producto todavía
no está abierto a terceros: no hay precios ni clientes externos.

## Quién la visita y para qué

Un freelancer o un estudio de 1 a 5 personas (diseño, desarrollo, marketing) que vende proyectos a
pymes. Hoy manda propuestas en PDF por email y no sabe si se leen. Llega desde LinkedIn o por
recomendación, y la mitad de las veces desde el móvil (390 px); el resto, en portátil (1440 px).

Tiene que poder responder en menos de un minuto:

1. ¿Qué gano frente a mandar un PDF?
2. ¿Qué ve mi cliente y qué tiene que hacer? (Sin cuenta: enlace y PIN.)
3. ¿Cómo empiezo y qué me cuesta? (Acceso anticipado gratuito; los precios no están decididos.)

## Página a construir (un único HTML)

1. **Cabecera** con el nombre del producto y el acceso a «Pedir acceso anticipado».
2. **Primera pantalla** con la propuesta de valor y la llamada a la acción principal.
3. **Cómo funciona**, en tres pasos: preparas la propuesta, la envías con enlace y PIN, y ves qué se lee
   y cuándo se acepta.
4. **Lo que ves tú**: una representación del panel de seguimiento (aperturas, lectura por sección,
   aceptación), hecha con HTML, CSS o SVG. Nada de capturas inventadas como imagen.
5. **Lo que ve tu cliente**: la propuesta en el móvil, sin registro, con el PIN.
6. **Preguntas frecuentes**, cuatro como mínimo:
   - ¿Mi cliente necesita cuenta?
   - ¿Puedo usar mi marca?
   - ¿Dónde están los datos y qué pasa con el RGPD? (La respuesta concreta va como marcador
     `[DATO REAL]`, porque aún no está publicada.)
   - ¿Cuánto cuesta?
7. **Formulario de acceso anticipado** con nombre, email y a qué te dedicas, con sus estados: enviado,
   error de email no válido y error de envío con reintento. Pueden ir como variantes visibles al pie
   o en un bloque de demostración.

## Datos de ejemplo (usar estos, no inventar «Acme»)

Para la representación del panel, usar como ejemplo una propuesta a «Taller Hermanos Ríos» («Web de
citas para el taller», 4.800 €): abierta 3 veces, 9 min de lectura, se frenó 4 min 35 s en Inversión.

Cualquier cifra de resultados que no venga de aquí va como marcador entre corchetes, por ejemplo
`[CIFRA REAL]`. Nada de testimonios ni logos de clientes inventados.

## Restricciones técnicas

- Un único fichero HTML autocontenido, con el CSS dentro de `<style>`. JavaScript mínimo y opcional,
  solo para los estados del formulario y demostraciones. Sin frameworks ni Tailwind. Se permite Google
  Fonts mediante `<link>`.
- **Modo claro**. Idioma: español de España. Moneda en euros y fechas en formato español.
- Tiene que funcionar a 1440 px y a 390 px sin scroll horizontal.
- Accesibilidad básica: contraste AA, foco visible, etiquetas en los botones de icono y en los campos.
- Sin imágenes externas ni fotos de stock: ilustraciones y maquetas en HTML, CSS o SVG.
- Nada de texto de relleno (lorem ipsum) ni marcas inventadas tipo «Acme».
- **El HTML no puede incluir ningún comentario ni texto que mencione qué skill o guía se ha usado.**

## La pantalla, parte por parte

El contenido de demostración que enseña esta versión congelada, para que cada cifra, fila, nombre y función de la pantalla tenga su fuente: el texto de la disposición ancha (1440 px), con los titulares en negrita y cada dato, fila, nombre o control en su línea (el valor de una cifra va justo antes o después de su etiqueta). Es una lista de contenido, no un encargo de diseño: el orden de las líneas es el del texto de la página y no fija el orden de las secciones, la jerarquía, la disposición ni el estilo, que siguen siendo decisiones de la pantalla.

- Saltar al contenido
- Propuestas
- Pedir acceso anticipado
- Envía la propuesta.
- Mira qué se lee y cuándo se acepta.
- Tu oferta deja de ser un PDF adjunto: es una página privada que tu cliente abre con un enlace y un PIN, sin crear cuenta. Tú ves cuántas veces la abre, dónde se detiene y si la acepta.
- Pedir acceso anticipado
- Ver cómo funciona
- Acceso anticipado gratuito. Los precios aún no están decididos.
- Para Taller Hermanos Ríos
- Web de citas para el taller
- Resumen
- Una web para que vuestros clientes pidan cita sin tener que llamar al taller.
- Alcance
- Calendario de citas, recordatorios y un panel para organizar el trabajo del día.
- Inversión
- 4.800 €
- Desglose por fases y forma de pago.
- Aquí se frenó
- 4 min 35 s
- de los 9 min de lectura
- Plazos
- Fases de trabajo y fecha de entrega de cada una.
- Condiciones
- Validez de la oferta, garantía y propiedad del código.
- La propuesta a Taller Hermanos Ríos con su lectura encima: abierta 3 veces, 9 min en total y sin aceptar todavía.

**Cómo funciona**

**Preparas la propuesta**

- Resumen, alcance, inversión, plazos y condiciones. Se publica como página web y como PDF con el mismo contenido. Si te encaja, le añades una calculadora de retorno para que tu cliente pruebe con sus cifras.

**La envías con enlace y PIN**

- Mandas el enlace como siempre y el PIN de 4 cifras por otro canal, por WhatsApp o por teléfono. Tu cliente no crea ninguna cuenta.

**Ves qué se lee y cuándo se acepta**

- Cada apertura queda registrada con fecha, hora y dispositivo, y cada sección con su tiempo de lectura. Si tu cliente acepta online, lo ves en el panel.

**Lo que ves tú**

- Cada propuesta tiene su seguimiento: cuándo se abre, desde qué dispositivo, cuánto se lee cada sección y si se ha aceptado.
- En el ejemplo, Taller Hermanos Ríos pasó más de la mitad de su lectura en la Inversión. Ya sabes de qué hablar cuando le llames.
- Desde el mismo panel amplías la validez, generas un PIN nuevo o revocas el acceso.
- Cambia el estado del ejemplo
- Pendiente
- Aceptada
- Web de citas para el taller
- Taller Hermanos Ríos
- Importe
- 4.800 €
- Válida hasta
- 5/11/2026
- Lectura por sección
- 9 min en total
- Resumen
- 1 min 05 s
- Alcance
- 2 min 10 s
- Inversión
- 4 min 35 s
- Aquí se frenó: más de la mitad de la lectura.
- Plazos
- 50 s
- Condiciones
- 20 s
- Aperturas
- 3
- lun. 5 oct.
- 19:06
- Portátil
- mar. 6 oct.
- 8:14
- Móvil
- jue. 8 oct.
- 22:31
- Portátil
- Aceptación
- Todavía no la ha aceptado. Cuando la acepte online, lo verás aquí.
- Ampliar validez
- Generar PIN nuevo
- Revocar acceso
- El seguimiento de la misma propuesta, tal como lo ves en el panel.

**Lo que ve tu cliente**

- Un enlace y un PIN. Nada de registrarse ni de recordar contraseñas: la propuesta se abre en el navegador, en el móvil o en el portátil.
- Abre el enlace que le has mandado.
- Escribe el PIN de 4 cifras que le has dado por WhatsApp o por teléfono.
- Lee la propuesta por secciones y, si está de acuerdo, la acepta ahí mismo.
- La propuesta también existe en PDF, con el mismo contenido que la página.
- propuestas.embed.build
- Te han enviado una propuesta
- Web de citas para el taller
- Para Taller Hermanos Ríos
- Escribe el PIN de 4 cifras
- 4
- 8
- Te lo han mandado por WhatsApp o por teléfono.
- Abrir propuesta
- Sin cuenta ni contraseña.
- propuestas.embed.build
- Web de citas para el taller
- Resumen
- Alcance
- Inversión
- Plazos
- Condiciones
- Inversión
- 4.800 €
- Diseño de la web y del calendario de citas
- Recordatorios de cita para vuestros clientes
- Panel para organizar el trabajo del taller
- Aceptar propuesta
- La misma propuesta en el móvil de tu cliente: primero el PIN, después la propuesta con su botón para aceptarla.

**Preguntas frecuentes**

**¿Mi cliente necesita cuenta?**

- No. Abre la propuesta con el enlace y el PIN de 4 cifras que le mandas por WhatsApp o por teléfono. No se registra ni elige contraseña.

**¿Puedo usar mi marca?**

- La propuesta es tuya y tu cliente la recibe de ti. Qué se puede personalizar hoy, como el logo, los colores o el dominio: [DATO REAL]

**¿Dónde están los datos y qué pasa con el RGPD?**

- De tu cliente se registra cuándo abre la propuesta, desde qué tipo de dispositivo, cuánto tiempo lee cada sección y si la acepta. Dónde se alojan esos datos y cómo se cumple el RGPD: [DATO REAL]

**¿Cuánto cuesta?**

- Nada durante el acceso anticipado. Los precios todavía no están decididos, así que no hay ningún plan de pago que elegir.

**¿Y si mi cliente prefiere un PDF?**

- Cada propuesta tiene también su PDF, con el mismo contenido que la página.

**¿Puedo cortar el acceso a una propuesta enviada?**

- Sí. Puedes revocar el acceso, generar un PIN nuevo o ampliar la validez cuando lo necesites.

**Pide acceso anticipado**

- Propuestas todavía no está abierta a otros estudios. Si vendes proyectos a pymes y quieres probarla con tus próximas propuestas, déjanos tus datos y te escribimos.
- Gratis durante el acceso anticipado. Los precios aún no están decididos.
- Nombre
- Email
- A qué te dedicas
- Diseño
- Desarrollo
- Marketing
- Otra cosa
- Pedir acceso anticipado
- Tratamiento de tus datos: [DATO REAL]

**Así responde el formulario**

- Los tres mensajes que puede devolver al pulsar «Pedir acceso anticipado».
- Enviado
- Has pedido acceso anticipado
- Te escribiremos a nombre@tuestudio.es con los siguientes pasos.
- Email no válido
- Email
- nombre@tuestudio
- Este email no es válido. Escríbelo completo, por ejemplo nombre@tuestudio.es.
- Error de envío
- No se ha podido enviar la solicitud.
- Tus datos siguen en el formulario. Comprueba la conexión y vuelve a intentarlo.
- Reintentar
- Propuestas es una herramienta de embed.build, estudio de software de Jerez de la Frontera.
- propuestas.embed.build

**Notas sobre esta versión**

- La página trae, ocultos hasta que se dan, los estados que el brief pide demostrar: la aceptación («Aceptada online por Taller Hermanos Ríos.») y el reintento del formulario («El segundo intento ha llegado bien.»).

## Lista de comprobación

Escrita a partir de este brief, sin mirar la pantalla (US-133). Los puntos fijos de la web se añaden solos.

| Punto | Criterio | Sale de | Esencial | Qué se comprueba | Frase del brief |
|---|---|---|---|---|---|
| C-01 | 2 | pregunta 1 | sí | La primera pantalla dice qué se gana frente al PDF: saber qué se lee y si se acepta | «¿Qué gano frente a mandar un PDF?» |
| C-02 | 2 | pregunta 2 | sí | Se ve que el cliente abre la propuesta con enlace y PIN, sin crear cuenta | «¿Qué ve mi cliente y qué tiene que hacer?» |
| C-03 | 2 | pregunta 3 | sí | Se ve cómo empezar (acceso anticipado gratuito) y que los precios no están decididos | «¿Cómo empiezo y qué me cuesta?» |
| C-04 | 1 | dato | sí | La página no inventa precios, clientes, testimonios ni logos | «Nada de testimonios ni logos de clientes inventados.» |
| C-05 | 2 | pieza 1 | no | La cabecera lleva el nombre del producto y el acceso a «Pedir acceso anticipado» | «Cabecera con el nombre del producto y el acceso a «Pedir acceso anticipado».» |
| C-06 | 2 | pieza 2 | no | La llamada principal, pedir acceso anticipado, está en la primera pantalla | «Primera pantalla con la propuesta de valor y la llamada a la acción principal» |
| C-07 | 1 | pieza 3 | no | «Cómo funciona» tiene tres pasos: preparar, enviar con enlace y PIN, y ver qué se lee y cuándo se acepta | «Cómo funciona, en tres pasos» |
| C-08 | 1 | pieza 4 | no | El panel de seguimiento enseña aperturas, lectura por sección y aceptación, hecho con HTML, CSS o SVG | «aperturas, lectura por sección, aceptación» |
| C-09 | 1 | dato | no | El ejemplo del panel es la propuesta a Taller Hermanos Ríos: abierta 3 veces, 9 min de lectura y 4 min 35 s en Inversión | «abierta 3 veces, 9 min de lectura, se frenó 4 min 35 s en Inversión» |
| C-10 | 1 | pieza 5 | no | Lo que ve el cliente: la propuesta en el móvil, sin registro, con el PIN | «la propuesta en el móvil, sin registro, con el PIN» |
| C-11 | 1 | pieza 6 | no | Hay al menos cuatro preguntas frecuentes, y la del RGPD va como marcador [DATO REAL] | «Preguntas frecuentes, cuatro como mínimo» |
| C-12 | 6 | pieza 7 | no | El formulario pide nombre, email y a qué te dedicas, con etiqueta en cada campo | «nombre, email y a qué te dedicas» |
| C-13 | 6 | estado | no | El formulario enseña enviado, email no válido y error de envío con reintento | «enviado, error de email no válido y error de envío con reintento» |
| C-14 | 5 | restricción | sí | La página está en modo claro, en español de España, con euros y fechas en formato español | «Modo claro. Idioma: español de España. Moneda en euros y fechas en formato español.» |
| C-15 | 1 | restricción | no | No hay imágenes externas ni fotos de stock: ilustraciones y maquetas en HTML, CSS o SVG | «Sin imágenes externas ni fotos de stock: ilustraciones y maquetas en HTML, CSS o SVG.» |
