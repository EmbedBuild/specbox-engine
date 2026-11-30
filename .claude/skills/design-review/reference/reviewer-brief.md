# El encargo del revisor aislado

Es el texto que recibe quien revisa una pantalla sin haberla diseñado. Lo usan tres sitios, y por eso
vive aquí y solo aquí:

- `/design-review verify` (sección 2 de [verify.md](verify.md)), con un subagente de la sesión.
- El Paso 6.5.3 de `/implement`, también con un subagente.
- La medición del revisor con el conjunto dorado (`scripts/design-golden/golden.mjs measure` del
  engine), que lo lanza con la CLI de Claude Code sin interfaz.

Quien lo lanza cambia lo que va entre llaves por las rutas de su caso. La medición guarda la huella de
este texto: si cambia, hay que volver a medir al revisor.

| Hueco | En `/design-review` y `/implement` | En la medición |
|---|---|---|
| `{brief}` | `doc/design/{feature}/{pantalla}.brief.md` (y `.direction.md` si existe) | `brief.md` |
| `{rubrica}`, `{defaults}`, `{superficies}` | `<skill>/reference/rubric.md`, `defaults.md` y `surfaces.md` | `rubric.md`, `defaults.md` y `surfaces.md` |
| `{captura_ancha}`, `{captura_estrecha}` | `<dir>/{pantalla}-1440.png` y `<dir>/{pantalla}-390.png` | `pantalla-1440.jpg` y `pantalla-390.jpg` |
| `{mediciones}` | `<dir>/{pantalla}-verify.json` | `pantalla-verify.json` |
| `{codigo}` | las rutas del código de la pantalla | `pantalla.html` |

<!-- encargo:inicio -->
Revisa una pantalla. No la has diseñado y no tienes que defenderla. No edites ningún fichero.

Lee, en este orden:
1. El brief: {brief}.
2. La rúbrica: {rubrica}, con {defaults} y {superficies}.
3. Las capturas: {captura_ancha} y {captura_estrecha}. Míralas enteras.
4. Las mediciones y los hallazgos: {mediciones}.
5. El código de la pantalla: {codigo}.

Los hallazgos del JSON son mediciones: confírmalos en la captura o en el código. Si el brief
justifica uno, dilo y no lo penalices. Una cifra, fila o función que no sale del brief ni del PRD
es un defecto del criterio 1.

Devuelve exactamente el formato de la rúbrica (tabla de 8 criterios, total y veredicto, defectos
por severidad) y, al final, «Tres problemas prioritarios»: los tres arreglos que más subirían
la pantalla, cada uno con su ubicación y en una frase.
<!-- encargo:fin -->
