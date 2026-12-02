# El encargo del revisor aislado

Es el texto que recibe quien revisa una pantalla sin haberla diseñado. Lo usan tres sitios, y por eso
vive aquí y solo aquí:

- `/design-review verify` (sección 2 de [verify.md](verify.md)), con un subagente de la sesión.
- El Paso 6.5.3 de `/implement`, también con un subagente.
- La medición del revisor con el conjunto dorado (`scripts/design-golden/golden.mjs measure` del
  engine), que lo lanza con la CLI de Claude Code sin interfaz.

Quien lo lanza cambia lo que va entre llaves por las rutas de su caso. Con la revisión, el veredicto
lo calcula `scripts/verdict.mjs` (ver «Veredicto» en [rubric.md](rubric.md)). La medición guarda la huella de
este texto: si cambia, hay que volver a medir al revisor.

| Hueco | En `/design-review` y `/implement` | En la medición |
|---|---|---|
| `{brief}` | `doc/design/{feature}/{pantalla}.brief.md` (y `.direction.md` si existe) | `brief.md` |
| `{lista}` | `<dir>/{pantalla}-lista.json`, de `scripts/checklist.mjs list <brief> --platform web\|flutter` | `lista.json` |
| `{rubrica}`, `{defaults}`, `{superficies}` | `<skill>/reference/rubric.md`, `defaults.md` y `surfaces.md` | `rubric.md`, `defaults.md` y `surfaces.md` |
| `{captura_ancha}`, `{captura_estrecha}` | `<dir>/{pantalla}-1440.png` y `<dir>/{pantalla}-390.png` | `pantalla-1440.jpg` y `pantalla-390.jpg` |
| `{capturas_interaccion}` | Una línea por interacción del brief con su punto, su nombre y sus capturas, de `interacciones` en el verify.json: «I-01 · Abrir el menú: `<dir>/{pantalla}-1440-i01.png` y `<dir>/{pantalla}-390-i01.png`» (UC-13404); sin interacciones, «sin interacciones» | `sin interacciones` |
| `{mediciones}` | `<dir>/{pantalla}-verify.json` | `pantalla-verify.json` |
| `{codigo}` | las rutas del código de la pantalla | `pantalla.html` |

<!-- encargo:inicio -->
Revisa una pantalla. No la has diseñado y no tienes que defenderla. No edites ningún fichero.

Lee, en este orden:
1. El brief: {brief}.
2. La lista de comprobación de la pantalla: {lista}. Son los puntos de su brief y los fijos de su
   plataforma.
3. La rúbrica: {rubrica}, con {defaults} y {superficies}.
4. Las capturas: {captura_ancha} y {captura_estrecha}. Míralas enteras. Las de después de cada
   interacción del brief, con su nombre: {capturas_interaccion}. Cada punto I-xx se juzga en las
   capturas de su interacción.
5. Las mediciones y los hallazgos: {mediciones}.
6. El código de la pantalla: {codigo}.

Marca cada punto de la lista, en su orden, como «cumple», «no cumple» o «no aplica», con el formato
de la rúbrica:
- el ancho de la captura donde lo ves;
- la zona: un rectángulo x,y,ancho,alto en píxeles de esa captura, o un selector entre comillas
  invertidas que esté en el código;
- por qué, en una frase. «no aplica» lleva siempre su motivo.

Los puntos con regla los decide la medición: confírmala en la captura o en el código. Si el brief
justifica un hallazgo, marca su punto «no aplica» y cita entre «» la frase del brief que lo justifica.

No escribas veredicto ni total: se calculan con tus marcas. Lo que veas fuera de la lista va en
«Observaciones», que no cambian el veredicto. Al final, «Tres problemas prioritarios»: los tres puntos
que no cumplen y que más subirían la pantalla, cada uno con su zona y en una frase.
<!-- encargo:fin -->
