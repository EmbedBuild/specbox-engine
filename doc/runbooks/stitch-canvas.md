# Diseñar con Stitch

Stitch es la herramienta de diseño de Google. Tiene un lienzo, donde se ven las pantallas, y un agente que
las dibuja. SpecBox le pasa el sistema de diseño del proyecto y lo que pide cada pantalla. Lo que dibuja
gasta el cupo de la cuenta de Stitch, no el plan de Claude.

Hay dos casos: un [proyecto nuevo](#caso-1--proyecto-nuevo) y
[pasar de Claude Design a Stitch](#caso-2--pasar-de-claude-design-a-stitch-feature-a-feature). El detalle de
cada orden está en [Pantallas en Stitch](../../.claude/skills/design-review/reference/stitch.md) y en
[Migrar una feature](../../.claude/skills/design-review/reference/migrar-a-stitch.md).

- Las órdenes que empiezan por `/` se escriben en Claude Code. Las demás, en la terminal, en la carpeta
  raíz del proyecto.
- `ventas` es la feature de ejemplo (su carpeta es `doc/design/ventas/`) y `resumen`, una de sus pantallas.
  Al copiar, se cambian por los nombres propios.
- Si el proyecto no tiene la carpeta `.claude/skills/`, la ruta de los scripts empieza por `~/.claude/skills/`.

## Qué hace falta una vez

Una cuenta de Google con acceso a Stitch y estas tres órdenes, en cada ordenador:

```bash
npm install -g @google/stitch@latest
stitch login
stitch enable canvas
```
`stitch login` abre el navegador para entrar con la cuenta de Google. Para saber si está todo:
```bash
node .claude/skills/design-review/scripts/stitch.mjs comprobar
```
**Debe salir** `"ok": true`. **Si no sale**, `motivo` dice qué falta y `orden`, lo que hay que lanzar.

## Caso 1 · Proyecto nuevo

1. **Crear el proyecto de Stitch.** En Claude Code se lanza `/visual-setup` y se elige Stitch. Si
   `doc/design/DESIGN.md` ya existe, basta con esta orden, con el nombre del producto en `--title`:
   ```bash
   node .claude/skills/design-review/scripts/stitch.mjs proyecto --design-md doc/design/DESIGN.md --title "Panadería"
   ```
   **Debe salir** `"tipo": "canvas"` y, en `proyecto.url`, el enlace al lienzo:
   `https://stitch.google.com/projects/<id>`. Repetir la orden no crea otro proyecto.
   **Si no sale** porque falta el DESIGN.md, lo genera `/visual-setup`.
2. **Ver con qué se diseña la feature.**
   ```bash
   node .claude/skills/design-review/scripts/stitch.mjs proveedor --feature ventas
   ```
   **Debe salir** `"proveedor": "stitch"` y `"canvas": true`. **Si sale** `claude_design`, `motivo` dice por
   qué: o la feature ya tiene su lienzo en Claude, y es el caso 2, o `claude_design` va primero en
   `veg.providers`, en `.claude/settings.local.json`.
3. **Dibujar las pantallas.** En Claude Code se lanza `/plan US-01`, con el número de la historia. `/plan`
   escribe qué necesita cada pantalla, hace la lista `pantallas.json` y lanza esta orden:
   ```bash
   node .claude/skills/design-review/scripts/stitch.mjs encargo --feature ventas --screens pantallas.json --design-md doc/design/DESIGN.md
   ```
   Cada pantalla tarda de 2 a 5 minutos; en la prueba, 3. **Debe salir** cada una en `hechas`, con
   `resumen.html` (escritorio) y `resumen-390.html` (móvil) en `doc/design/ventas/`. **Si alguna sale en
   `pendientes`**, al lado está el motivo. La misma orden hace solo las que faltan: se le pide a Claude.
4. **Medir la pantalla.** `/plan` ya lo hace. Para repetirlo: `/design-review verify resumen`.
   **Debe salir** un informe con lo que hay que arreglar. **Si no sale**, es que el proyecto no tiene
   Playwright: la pantalla queda «sin medir» y la revisa una persona.
5. **Corregir.** Los cambios se escriben en `doc/design/ventas/resumen.cambios.md`, uno por línea:
   ```bash
   node .claude/skills/design-review/scripts/stitch.mjs corregir --feature ventas --pantalla resumen --cambios doc/design/ventas/resumen.cambios.md --design-md doc/design/DESIGN.md
   ```
   En la prueba tardó de 30 a 50 segundos. **Debe salir** la pantalla en `hechas`. Las demás no cambian: si el
   agente toca otra, SpecBox la deja como estaba y lo dice en `avisos`. **Si sale en `pendientes`**, el
   motivo lleva lo que contestó el agente.

## Caso 2 · Pasar de Claude Design a Stitch, feature a feature

Solo cambia la feature que se nombra; el resto sigue en Claude Design. Antes hace falta el proyecto de
Stitch, que es el paso 1 del caso 1.

1. **Comprobar.** Dice qué pasaría, sin cambiar nada:
   ```bash
   node .claude/skills/design-review/scripts/stitch-migrar.mjs --comprobar --feature ventas --texto
   ```
   **Debe salir** una línea por pantalla, con cuántos diseños suben. **Si sale** un `Aviso`, falta un fichero:
   casi siempre lo arregla `/design-review import ventas`.
2. **Migrar.**
   ```bash
   node .claude/skills/design-review/scripts/stitch-migrar.mjs --feature ventas --design-md doc/design/DESIGN.md --texto
   ```
   En la prueba, 8 diseños y 14 estados tardaron unos 3 minutos. **Debe salir** `ventas · migrada` y el enlace
   del proyecto. **Si sale** `sin terminar`, la feature sigue en Claude Design y cada línea `Sin subir` dice
   el motivo. Una vez arreglado, la misma orden sube solo lo que falta.
3. **Mirar las pantallas en el lienzo.** Se abre el enlace de la línea `Proyecto`. **Debe verse** cada pantalla
   como en Claude Design: los textos con su letra, las imágenes y los dos tamaños. **Si algo no está igual**,
   se puede volver (paso 5): el lienzo de Claude no ha cambiado.
4. **Seguir diseñando.** Para corregir, el paso 5 del caso 1. Para pantallas nuevas, `/plan`. Las features
   nuevas usan el primer nombre de `veg.providers`: para que sea Stitch, `["stitch", "claude_design"]`.
5. **Volver atrás**, si hace falta:
   ```bash
   node .claude/skills/design-review/scripts/stitch-migrar.mjs --volver --feature ventas --texto
   ```
   **Debe salir** `ventas · devuelta` y lo que solo está en Stitch, que no se borra. **Si dice** que hay un
   encargo sin recoger, se repite ese encargo y después esta orden.

## Comentarios

Se escriben en el lienzo de Stitch, sobre la pantalla. Después, en Claude Code, `/design-review comments ventas`
propone qué hacer con cada uno y pregunta antes de tocar nada. Para leerlos sin cambiar nada:
```bash
node .claude/skills/design-review/scripts/stitch.mjs comentarios --feature ventas
```

## Loop

Loop es la parte de Stitch que mira el código y propone mejoras. Desde SpecBox **solo propone**: no abre ramas
ni PR. Hace falta que Google dé acceso a la cuenta. Se usa en Claude Code:

- `/stitch-loop conectar` deja el repo en Loop y crea su primer objetivo. Se hace una vez en cada repo.
- `/stitch-loop traer` enseña las mejoras, pregunta y las crea como UC en pendiente, en la historia «Mejoras de
  Loop». Repetirlo no las duplica. En el orquestador trae las de todos los satélites conectados.
- `/stitch-loop descartar UC-XXXX` descarta la mejora en Stitch, sin vuelta atrás, y archiva su UC.

**El botón «Start» de la web de Stitch sí toca el repo.** Está al lado de cada mejora: Loop programa su solución y
abre una rama y una PR en unos minutos, aunque el loop esté en «solo proponer». La herramienta no puede pararlo.
Esa PR se revisa como cualquier otra, con su UC y sus criterios aprobados.

Las primeras mejoras tardan unos 30 minutos. Conviene comprobar cada una: Loop acierta con el problema, pero a veces
dice que incumple la norma y no es así.

## Cupo agotado

Sale «Stitch no admite más encargos ahora», con las pantallas que faltan. Lo hecho no se pierde. Cuando vuelva
a haber cupo, la misma orden sigue por donde iba.

## Sin sesión

Sale `"ok": false` y, en `orden`, lo que hay que lanzar: `stitch login`. Después se repite la orden que se paró.

## Un proyecto antiguo de Stitch

Es el que tiene `stitch.projectId` sin `"projectType": "canvas"` en `.claude/settings.local.json`. Sigue
funcionando igual y no hay que hacer nada. Para pasar al lienzo nuevo, el paso 1 del caso 1: crea otro
proyecto, no toca el antiguo y da su enlace en `antiguo.url`. Desde ahí, Google lo actualiza en su web.
