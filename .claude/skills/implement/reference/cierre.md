# /implement · Cierre: Pasos 8 y 8.5 y resumen final

> Referencia de `/implement` (US-158 · UC-15802). La PR, lo que se comprueba antes de fusionar, los
> recibos, la aceptación, la revisión por riesgo de la historia, la fusión y el cierre en el tablero.
> Movido del núcleo en la 6.58.2; `correspondencia.md` dice dónde estaba cada paso.

## Paso 8: Crear Pull Request

> **CI de GitHub, solo a mano.** Las pruebas se pasan en local antes de la PR (Pasos 6 a 7.8); la CI
> de GitHub se lanza a mano (`workflow_dispatch`) al cerrar un bloque grande. Ni este paso ni el
> merge (8.5) esperan a un check remoto ni lanzan workflows: en un repo privado cada ejecución
> gasta minutos del plan de GitHub.

### 8.1 Push de la rama

```bash
git push -u origin feature/{nombre-del-plan}
```

### 8.2 Generar resumen de PR

Analizar todos los commits de la rama para generar el body:

```bash
# Ver commits de la rama
git log main..HEAD --oneline

# Ver archivos cambiados
git diff main..HEAD --stat
```

### 8.3 Crear PR

> Antes, el CI local entero en verde en el commit actual (`bash scripts/ci-local.sh`, o el recibo del Paso 7.6). Si no, el hook
> `ci-local-pr-guard` detiene `gh pr create` y dice qué falta: bloques en fallo, ejecución de otro
> commit, parcial, en marcha o interrumpida (UC-14803).

```bash
gh pr create \
  --title "[Feature] {Titulo del plan}" \
  --body "$(cat <<'EOF'
## Summary

{Resumen del plan en 2-3 bullet points}

## Changes

{Lista de cambios principales agrupados por fase}

## Stitch Designs

{Si aplica: lista de pantallas generadas con links a HTMLs}

## Design Review

{Si hubo Paso 6.5: una fila por pantalla. Con modo warn, un Block o Needs changes también va aquí.
Si la UC no tiene pantallas, omitir sección.}

| Pantalla | Veredicto | Nota | Tres problemas prioritarios | Informe |
|----------|-----------|------|-----------------------------|---------|
| {pantalla} | {Approve / Needs changes / Block} | {N}/40 | {1; 2; 3} | [verify.md](doc/design/{feature}/{pantalla}.verify.md) · [390](doc/design/{feature}/verify/{pantalla}-390.jpg) · [1440](doc/design/{feature}/verify/{pantalla}-1440.jpg) |

Modo: `{warn / block}` · Cifras sin fuente tras la corrección: {ninguna / lista}

## Acceptance Evidence

{Generar tabla desde results.json de las pruebas de aceptación (Paso 7.5). Si no hay PRD/AC-XX, omitir sección.}

| Criterio | Status | Evidencia |
|----------|--------|-----------|
| AC-01: {descripción} | ✅ PASS | [screenshot](evidence/AC-01.png) |
| AC-02: {descripción} | ✅ PASS | [screenshot](evidence/AC-02.png) |
| AC-XX: {descripción} | ❌ FAIL | [trace](evidence/AC-XX_trace.zip) |

**CI local**: {bloques en verde / el que falla} · **Aceptación de la persona**: {pedida en el panel / no hace falta (agresivo)}

## Test Plan

- [ ] Tests unitarios pasan con 85%+ coverage
- [ ] Lint sin errores
- [ ] Build exitoso
- [ ] Acceptance tests pasan
- [ ] {Criterios adicionales del plan}

## Developer Feedback

{Si existe .quality/evidence/${feature}/feedback-summary.json con open > 0:}

| ID | Severity | AC-XX | Status | GitHub |
|----|----------|-------|--------|--------|
{Fila por cada FB-NNN open}

{Si no hay feedback o todos resueltos: "No developer feedback reported."}

## Plan Reference

`{path al plan}`

---
🤖 Implementado con [SpecBox Engine](https://github.com/jesusperezdeveloper/specbox-engine) `/implement`
EOF
)"
```

### 8.4 Vincular con work item (si aplica)

Si el plan referencia un work item de Plane/Trello:
- Anadir link a la PR en un comentario del work item
- Actualizar estado a "En Pruebas"

---

## Paso 8.5: Merge Secuencial (Post-PR)

> Si estamos en modo autopilot (ejecutando múltiples cards en secuencia),
> merge antes de iniciar la siguiente card. Esto evita conflictos entre PRs.

### 8.5.0 Validacion pre-merge (BLOQUEANTES)

> Estas validaciones se ejecutan ANTES de verificar condiciones de auto-merge.
> Si una falla, no se fusiona.

```
VALIDACION 1: ¿Estamos en una rama feature/?
  branch = git branch --show-current
  ¿branch empieza con "feature/"?
  ├── SI: OK
  └── NO: ❌ ERROR FATAL
      → "BLOQUEADO: No se puede hacer merge desde '{branch}'.
         El protocolo requiere una rama feature/ con PR asociada.
         Algo salto el Paso 1 (Crear Rama de Feature)."
      → PARAR INMEDIATAMENTE.

VALIDACION 2: ¿Existe PR abierta para esta rama?
  gh pr view --json state,url 2>/dev/null
  ¿Existe PR con state == "OPEN"?
  ├── SI: OK — guardar URL para referencia
  └── NO: ❌ ERROR FATAL
      → "BLOQUEADO: No hay PR abierta para la rama actual.
         El Paso 8 debio crear una PR antes de llegar aqui.
         Sin PR no hay acceptance evidence ni review."
      → PARAR. Ofrecer ejecutar Paso 8 como recovery.

VALIDACION 3 (solo Trello spec-driven): ¿El UC esta en estado correcto?
  uc_data = get_uc(board_id, uc_id)
  ¿uc_data.status == "in_progress"?
  ├── SI: OK — el UC fue iniciado correctamente con start_uc
  └── NO: ⚠️ WARNING
      → "El UC {uc_id} esta en estado '{uc_data.status}' en lugar de 'in_progress'.
         Esto indica que start_uc no fue llamado o fallo."
      → Intentar start_uc como recovery
      → Continuar con WARNING en el log

VALIDACION 4: ¿El flag veg_images_pending esta activo?
  ¿veg_images_pending == true?
  ├── SI: Auto-merge BLOQUEADO
  │   → "⚠️ Auto-merge bloqueado: VEG Pilar 1 incompleto ({N} imagenes placeholder).
  │      Opciones:
  │      a) Generar imagenes con /implement --images-only
  │      b) Aprobar merge manualmente aceptando calidad visual degradada
  │      c) Crear PENDING_IMAGES.md y resolver post-merge"
  │   → Esperar decision del usuario
  └── NO: OK
```

### 8.5.1 Verificar condiciones de auto-merge

Auto-merge SOLO si se cumplen TODAS estas condiciones:
- El CI local está en verde (Paso 7.6)
- Todos los acceptance tests pasan
- **Cada criterio de la UC está hecho con un recibo que pasa** (8.5.1b; lo comprueba el hook
  `merge-guard`, medida `closing_evidence`, UC-12401)
- **Fuera de «agresivo», una persona aceptó la UC en el panel** (8.5.1c; medida `human_acceptance`,
  UC-14903). En «agresivo» no hace falta: no se lanza ningún evaluador
- **El examen es el que se selló antes del código o, si cambió, una persona aceptó la UC viendo los cambios**
  (8.5.1b.5; medida `sealed_exam`, UC-17303). También en «agresivo»
- **Cada criterio automático va firmado por un equipo**: el último recibo del repositorio de la PR está en verde y después
  no ha cambiado código ni el examen. Si algún criterio no lo comprueba una máquina, una persona aceptó la UC (8.5.1c;
  medida `machine_receipt`, UC-17404). También en «agresivo»
- **Si la fusión cierra la historia, su pasada por riesgo está hecha** (8.5.1d, UC-14902): «sin
  riesgo» registrado, o la revisión única hecha con sus hallazgos convertidos en pruebas
- El usuario ha confirmado modo autopilot
- **No hay feedback abierto con severity critical o major** (verificar feedback-summary.json)
- **No hay VEG images pendientes** (`veg_images_pending == false`)

### 8.5.1a Verificar feedback abierto

Si existe `.quality/evidence/${feature}/feedback-summary.json`:
- Leer campo `blocking`
- Si `blocking == true` → merge bloqueado por feedback

```
¿Todas las condiciones se cumplen?
├── SÍ → Paso 8.5.2 (auto-merge)
└── NO → Pausar, notificar al usuario, esperar aprobación manual
         → Si el bloqueo es por feedback:
           "⚠️ Merge bloqueado: {N} feedback tickets abiertos ({blocking_ids})"
           "Resolver con /feedback resolve FB-NNN o aprobar manualmente"
         → Si un feedback invalida un criterio ya marcado:
           "⚠️ El feedback {FB-NNN} invalida {AC-XX}: corrígelo y vuelve a marcarlo."
         → Cuando el usuario apruebe: continuar con 8.5.2
```

### 8.5.1a Escribir Implementation Status en PRD (v5.0 Spec-Code Sync — v5.32.0 update)

Antes del merge, escribir el Implementation Status en el PRD:

1. Localizar el PRD de la historia: `doc/prd/<slug>/prd.md` (o `PRD.md` o `<slug>_prd.md`),
   `doc/prd/{feature}.md` o `doc/prds/…`; si no está por nombre, el único que define la US (un
   encabezado o una línea `>` la nombra) o el único que la nombra; en un satélite, el del
   orquestador (el mismo orden en el servidor y en `lib/prd-locate.mjs`, UC-12211, UC-12219).
   - Si freeform: ya se hizo en Paso 7.7a (saltar este paso)
2. Construir el aggregate desde phase_outputs.jsonl con la tool
   `aggregate_phase_outputs` (Paso 5.1.1b). Sus `phase_deltas` son los bloques Markdown que
   antes llamábamos `implementation_deltas`.
3. Escribir la sección en el PRD con la tool `write_implementation_status(project_path, uc_id,
   branch, phase_deltas=agg.phase_deltas, us_id=us_id, behaviors={ac_id: frase})`: compila la
   sección y la añade al final del PRD (append-only). **`behaviors` (UC-12211)**: por cada criterio,
   en una frase, el comportamiento entregado («El recibo aparece en el correo del cliente»); va bajo
   «Comportamiento entregado», además de ficheros y decisiones. Con el MCP remoto, ver la nota de
   abajo (`files_content`).
4. (Lo hace la misma tool del paso 3.)
5. Commit del PRD actualizado **en la misma rama de la UC**, para que vaya en la misma PR que el
   código (en un satélite, en una PR del orquestador enlazada desde la descripción de esta):
   ```bash
   git add {ruta del PRD}
   git commit -m "docs({feature}): add Implementation Status for {uc_id}"
   git push origin {branch}
   ```
6. **Validación antes de fusionar (medida `spec_in_pr`, UC-12211).** El hook `prd-sync-guard`
   revisa `gh pr merge`: si la PR no cambia el PRD (ni enlaza una PR del orquestador que lo
   cambie), en «warn» avisa y en «block» detiene la fusión con el PRD esperado. Una UC sin PRD se
   marca antes con `update_uc(board_id, uc_id, no_prd_reason="por qué")` (al menos 10 caracteres);
   una UC anterior a la regla no se detiene.
7. Si `agg.overall_status == "empty"` → WARNING (probable Task legacy que no
   escribio phase_outputs.jsonl); fallback al flujo anterior con git diff.

**Tambien disponible como MCP tool:** `write_implementation_status(project_path, uc_id, branch, phase_deltas)`
**Consulta posterior:** `get_implementation_status(project_path, item_id)` — devuelve JSON con deltas y overall_status

> **MCP remoto (UC-8604)**: el servidor alojado no lee tu repositorio. Pasa el PRD como
> `files_content={"doc/prds/{prd_file}": <contenido>}` (con `project_path="."`) y escribe el PRD
> que vuelve en `files_changed` antes del commit del paso 5. `get_implementation_status` igual,
> sin nada que escribir.

### 8.5.1b Marcar criterios y pasar a revisión (antes de fusionar)

> **UC-12401.** Los criterios se marcan **antes** de `gh pr merge`, no después: el hook
> `merge-guard` (medida `closing_evidence`) mira que cada criterio esté hecho con un recibo que
> pase. Una prueba de aceptación que falla se marca con `"passed": false`; su criterio queda
> sin demostrar y la fusión no sigue en «block» (en «warn», avisa). El autopilot **para aquí** y
> el informe dice qué criterio falla: no se fusiona a la espera de arreglarlo después.

**Con un recibo de equipo en verde (Paso 7.6), no marques a mano lo que firmó** (UC-17404): `get_uc` da `proof: "signed"`
en esos criterios, ya marcados con su prueba y su commit.

- **Qué se marca aquí**: los criterios que no comprueba una máquina, con `mark_ac`. El resto de los pasos (revisión,
  evidencia, capturas y examen) no cambia.
- **Los ficheros de cada criterio van antes del recibo**, con `mark_ac_batch` (`files` y `phase`, punto 4), si la rama
  cambia alguno que el plan no nombra: los reclama la puerta de desviación, que es un bloque del CI. El recibo del equipo
  no los lleva y no los borra: vale el último justificante que los tenga.
- **Un commit posterior que toca código o el examen pide otro `specbox recibo UC-XXX`.** Uno de documentación (`doc/`,
  `docs/`, los `.md` de la raíz, un README o un CHANGELOG) o de `.quality/evidence/`, no.

#### Todos los backends (Trello/Plane/FreeForm):
1. Llamar `move_uc(board_id, uc_id, "review")` — mueve UC a **Review** (NO a Done)
2. Adjuntar evidencia: `attach_evidence(board_id, uc_id, "uc", "ag09", evidence_md)` (con el
   contrato de cada criterio, 7.5.9)
3. Reportar acceptance tests, salvo los criterios ya firmados: `mark_ac_batch(board_id, uc_id, results)`, con un recibo por AC
   (`{"ac_id", "passed", "evidence": {type: test|screenshot|diff|url|pr, label, link?, detail?,
   commit, repo}}`, US-56/UC-5601): el panel y el portal lo enseñan como prueba de que el criterio se
   cumple. `commit` y `repo` son los de `.quality/evidence/{feature}/tested_commit.json` (7.5.11), y
   un enlace a un fichero del repo va a `https://github.com/{repo}/blob/{tested_commit}/…`, nunca a
   `blob/main` (UC-11702).
4. **Cada AC que cubre una prueba de aceptación lleva un recibo `test`** (UC-11703), además de su
   captura. Sale de `results.json` (7.5.6), una entrada por AC:

   ```
   {"ac_id": "{id}", "passed": {status == "PASS"}, "evidence": {
     "type": "test",
     "label": "{fichero .feature o de la prueba}: {scenario}",
     "link": "https://github.com/{repo}/blob/{tested_commit}/{ruta del fichero de la prueba}",
     "detail": "{status} · {N} pasos · {duration_ms} ms",
     "commit": "{tested_commit}", "repo": "{repo}",
     "test": "{fichero de la prueba}::{scenario}",
     "phase": "{título de la fase del plan que cubre el AC}",
     "files": ["{ficheros de esa fase que la rama cambió}"]}}
   ```

   **Criterio, fase, ficheros y prueba (UC-12604).** `phase` y `files` salen de la fase del plan
   cuya línea **Criterios:** nombra el AC (`check_plan_contract`, Paso 0.4d); si lo nombran varias,
   la primera, que es la que lo implementa (la de QA lo vuelve a nombrar), y `phase` lleva su título
   tal como está en el plan. `files` (como mucho 50 rutas de hasta 200 caracteres: si son más, las
   50 primeras; un recibo que pase del tope hace que `mark_ac_batch` no marque nada) se queda con
   los de esa fase que la rama cambió de verdad (`git diff --name-only origin/main...HEAD`). Los
   guardan todos los backends: native y FreeForm con el recibo, Trello y Plane en el comentario del
   criterio. `get_uc` los devuelve en cada criterio (`files` son los del recibo; los que el plan espera
   van aparte, en `plan_files`). Con un plan anterior (`contract_version: 0`) el recibo va sin
   `phase` ni `files`, como siempre.

   La captura (de 7.5.6 o de la verificación de 6.5.5) va en su propio `mark_ac`: un criterio puede
   tener varios recibos. `get_uc` marca como «sin prueba que se repita» (`flags`) el criterio hecho
   que no tiene ningún recibo `test` que pase: la suite de no regresión no lo vuelve a comprobar.

5. **Comprobar el examen** (UC-17303), con la PR ya subida:

   ```bash
   node .claude/hooks/lib/examen.mjs comprobar --uc {uc_id}
   ```

   Compara el examen de la entrega con el que se selló antes del código (3.6.2), y el acta del panel enseña qué cambió.

   | Salida | Qué hacer |
   |---|---|
   | 0 | Seguir. Si dice que el examen cambió, cuéntalo al pedir la aceptación: qué ficheros y por qué. En un tablero que no es native no hay sello, y lo dice |
   | 2 | Arreglar lo que dice y repetir: la UC, la rama base (`--base`) o el commit |
   | 1 | No se ha podido comprobar: falta la credencial, o el servidor no responde o aún no lo admite. Repetir antes de pedir la aceptación |

   Que cambie no es un error: una prueba mal escrita se corrige. Basta con que lo vea una persona, y no se vuelve a sellar
   para que deje de salir. Tras otro commit que toque el examen, repite la orden.

### 8.5.1c Aceptación de la persona antes de fusionar (UC-14903)

> Desde la 6.53.0 no hay evaluador aislado ni `record_review_verdict`: lo que cazaba ya lo cazan el CI
> local y las pruebas de cada criterio. El hook `merge-guard` (medida `human_acceptance`) solo mira
> si una persona aceptó la UC.

- **Autopilot «agresivo»**: no se pide nada más, salvo en los dos casos de abajo. No lances ningún subagente de revisión (la única
  excepción es la pasada por riesgo de la historia, 8.5.1d).
- **Otros niveles**: una **persona** acepta la UC en revisión desde el panel («Aceptar UC», UC-12404).
  Avisa con el enlace a la UC y espera: no fusiones antes. Si la devuelve, corrige, vuelve a marcar
  los criterios y espera otra vez su aceptación.
- **Siempre que haga falta la persona**, acaba el mensaje con `Te espero: UC por aceptar · UC-XXXX · aceptarla en el panel`
  (medida `stop_reason`, UC-17701): así sale en el tablero lo que espera y desde cuándo. Si ya la aceptó, o si la fusión no la
  necesita, no te pares: fusiona.
- **Si el examen cambió** (medida `sealed_exam`), hace falta la persona en cualquier nivel, también en «agresivo»: acepta
  la UC en el panel marcando «He visto los cambios del examen». Si cambia otra vez después, tiene que aceptarla otra vez.
- **Si un criterio va «declarado por el agente»** (medida `machine_receipt`; `get_uc` → `machine_receipt.declared`), también
  hace falta la persona en cualquier nivel: ninguna máquina lo comprueba. Su aceptación no sustituye a la firma de los
  automáticos (`machine_receipt.missing`): esos necesitan otro `specbox recibo UC-XXX`. Sin respuesta del servidor, en
  «block» no se fusiona.
- En «warn» la fusión sigue y `merge-guard` avisa de lo que falta; en «block» la detiene hasta tenerlo.

### 8.5.1d Pasada por riesgo al fusionar la historia (UC-14902)

> Solo cuando esta fusión **cierra la historia**: las demás UC de la historia están hechas o en
> revisión. Una regla determinista decide si el cambio entero de la historia toca riesgo, y el LLM
> revisa solo donde la regla dice que lo hay, una vez por historia.

1. `story_risk_status(board_id, uc_id, repo="{owner/repo}")` devuelve `closes_story`, las UC de la
   historia con sus ficheros de cierre y lo que ya está registrado (`latest`, `review`). Con
   `closes_story: false`, sigue a 8.5.2: la pasada toca al fusionar la última UC.
2. La regla, en local (necesita git):

   ```bash
   mkdir -p .quality/evidence/{feature}/riesgo
   node .claude/hooks/lib/riesgo-historia.mjs --uc {uc_id} --board {board_id} --json \
     > .quality/evidence/{feature}/riesgo/regla.json
   ```

   Sin la identidad del dispositivo, añade `--otras UC-A,UC-B` con las demás UC de la historia. Mira
   la rama (`origin/main...HEAD`) y los commits de las demás UC en `origin/main` (los que nombran la
   UC en su asunto); una UC sin commits cuenta por sus ficheros de cierre. Las pruebas y la
   documentación no cuentan. Devuelve `verdict`, `rule_version`, `files`, `triggers` (cada fichero
   que activa la regla y por qué) y `sources` (de dónde salió el cambio de cada UC). La regla son los
   patrones versionados de `.claude/hooks/lib/riesgo-patrones.mjs`, más el contrato de API y la
   migración del radio de impacto. Mira las líneas añadidas y las quitadas, y un fichero movido
   cuenta con todo su contenido.
3. Según `verdict`:
   - **`sin_riesgo`**: `record_story_risk(board_id, us_id, "sin_riesgo", rule_version, files=files)`.
     No se lanza ninguna revisión por LLM. El servidor suma los ficheros de cierre de las UC de la
     historia; si responde `STORY_HAS_RISK` (un fichero es riesgo por su ruta), sigue como `riesgo`.
   - **`riesgo`**: reserva la revisión única con
     `record_story_risk(board_id, us_id, "riesgo", rule_version, files=files, triggers=triggers)`.
     - `status: "already_reviewed"`: la historia ya tuvo su revisión. **No lances otra**: sigue a 8.5.2.
       Si la respuesta trae `uncovered` (ficheros con riesgo que entraron después y la revisión no
       leyó), díselo a la persona con esa lista: solo hay una revisión por historia y decide ella.
     - `status: "review_pending"`: otra sesión la reservó y no registró sus hallazgos. **No lances
       otra**: avisa a la persona con quién y cuándo. Si la reservó esta misma sesión y se cortó, la
       respuesta es `reserved` con `resumed: true`: termina la revisión.
     - `status: "reserved"`: escribe en `.quality/evidence/{feature}/riesgo/` el cambio entero de la
       historia en `historia.diff` (`git diff origin/main...HEAD -- <files>` más `git show <commit> --
       <files>` de cada commit de `sources`, con los `files` de la regla: sin pruebas ni
       documentación, que no cuentan y multiplican el tamaño) y sus criterios en `criterios.md`
       (`get_uc` de cada UC). Después lanza **un**
       subagente con la herramienta `Agent` y `subagent_type: "specbox-riesgo"`
       (`.claude/agents/specbox-riesgo.md`: solo lee, contexto limpio, sin el CLAUDE.md del proyecto,
       80 turnos como mucho). El encargo, corto: la carpeta `.quality/evidence/{feature}/riesgo/` y
       el encargo `.claude/skills/implement/reference/encargo-riesgo.md`, limitado a seguridad y
       datos; lee solo esos tres ficheros. Con la UC activa, `subagent-launch-guard` no deja lanzarlo
       sin tipo ni con uno genérico. Si el proyecto no tiene `.claude/agents/specbox-riesgo.md`,
       `specbox hooks update` lo instala.
     - Cada hallazgo se convierte en una prueba nueva **en la sesión principal**. Escríbela,
       comprueba que falla, arregla el código y comprueba que pasa. Su recibo va al criterio que
       protege, con `mark_ac`: `type: "test"`, `label` que empiece por «Hallazgo de la revisión por
       riesgo», `test` y, en `detail`, «falla antes del arreglo (commit X), pasa después (commit Y)».
       Un hallazgo de una UC ya cerrada va al criterio de esa UC.
     - Al terminar, `record_story_risk(board_id, us_id, "riesgo", rule_version, findings=[{summary,
       uc_id, ac_id, file, test, fix}])`, con la lista vacía si no hubo hallazgos. No hay otra revisión.
   - **`sin_comprobar`**: no se pudo leer el cambio de alguna UC (`unchecked`). Trátalo como `riesgo`
     (el lado seguro) y dilo en el resumen.
4. Una sospecha que no se puede demostrar con una prueba («Para la persona:» en la respuesta del
   revisor) va al resumen para la persona y no detiene la fusión.

El hook `merge-guard` deja una nota en `gh pr merge` si la fusión cierra una historia con riesgo sin
la revisión reservada, o una historia sin riesgo que no está registrada. Trello y Plane no guardan la
pasada (`STORY_RISK_NOT_STORED`): se hace igual y se dice en el resumen.

### 8.5.2 Merge

```bash
gh pr merge --squash --delete-branch
```

### 8.5.3 Actualizar main

```bash
git checkout main
git pull origin main
```

### 8.5.4 Actualizar work item (después de fusionar)

Los criterios y el paso a revisión ya se hicieron en 8.5.1b, antes de fusionar. Aquí solo se
comprueba con `get_uc` que la UC sigue en **Review** con sus recibos.

> Tras fusionar, la sesión cierra la UC con `complete_uc` y los ficheros de la PR. Fuera de «agresivo» solo fusiona
> después de que una persona la acepte en el panel (8.5.1c): esa es la puerta humana.
> La US sigue sola a sus UCs (UC-4305): pasa a Review cuando todos sus UCs están en Review/Done y a Done cuando se
> completa el último. No hace falta llamar a `move_us`.

**Los ficheros de la UC al cerrarla (UC-12603).** Quien llame a `complete_uc` le pasa los ficheros
que cambió la PR de la UC y su repositorio, sacados de la PR fusionada. `gh pr view --json files`
devuelve como mucho 100: usa la API paginada.

```bash
gh api "repos/<owner>/<repo>/pulls/<n>/files" --paginate -q '.[].filename'
```

```
complete_uc(board_id, uc_id, evidence=..., files=[<esas rutas>], repo="<owner>/<repo>")
```

El tablero los guarda con la UC (si se vuelve a cerrar, suma los de la PR nueva; con una UC ya
cerrada, la misma llamada añade la lista sin moverla). Un cambio posterior en uno de ellos, desde otra
UC o sin UC y en el mismo repositorio, sale en la puerta de desviación con esta UC y la propuesta de
revisar sus criterios. Sin `files`, la UC no avisa nunca y la respuesta lo dice
(`closed_files_missing`); `move_uc` a «done» tampoco guarda la lista. Trello y Plane no la guardan
(`closed_files_not_stored`).

**El documento de comportamiento (UC-12605).** Al cerrar la UC con `complete_uc`, el hook
`app-docs-fragment` escribe en `doc/spec/<funcionalidad>.md` (la carpeta del PRD de la historia, en el
orquestador si es multirepo) la sección de cada historia que define el PRD, con sus UC cerradas y sus
criterios: lo que el sistema hace hoy. Si todas esas historias quedan sin nada pendiente, marca el PRD
como superado con la fecha y ese documento, y desde entonces `run_acceptance_check` lee el documento y
no el PRD; si una vuelve a tener trabajo (`start_uc`, `import_spec` con UC nuevas, `add_uc`, `move_uc`
fuera de «done»), le quita la marca en cualquier rama. Lo
hace solo con el repositorio del canon en su rama principal (como el roadmap) y con un servidor 6.47.0
o posterior: el cierre que /implement hace tras fusionar y volver a main lo deja escrito; súbelo con el
siguiente cambio de docs. No pases `with_behavior_doc` ni `behavior_doc_us_ids` a mano: los pone el hook.

### 8.5.5 Siguiente UC/card

#### Si origen es una épica (EP-NN mode, US-78):
```
→ Llamar find_next_uc(board_id, epic=EP-NN) para la siguiente UC de la épica
→ Si devuelve una UC: start_uc y volver a 0.1a-bis paso 3
→ Si devuelve None: la épica no tiene más UC pendientes → parar y resumir con get_epic
```

#### Si origen es una historia (US-XX mode), en cualquier tablero:
```
→ Llamar find_next_uc(board_id, us="US-XX") para la siguiente UC de la historia
  (en un satélite, también satellite=<clave>)
→ Si devuelve una UC:
  → start_uc(board_id, uc_id) — mueve el UC (y su US, si hace falta) a In Progress
  → Volver a Paso 0.1a con el nuevo UC
  → El nuevo feature branch parte del main actualizado (post-merge)
  → CERO conflictos garantizados
→ Si devuelve None: la historia no tiene más UC pendientes
  → La US ya esta en Review sola (UC-4305); pasara a Done cuando el humano
    complete el ultimo UC — no llamar a move_us
  → Finalizar pipeline con resumen global. No saltes a UC de otras historias
```

#### Si origen es una sola UC (UC-XXX mode):
```
→ Al cerrarla, parar y resumir, aunque queden otras en su historia
```

#### Si origen es plan local:
```
→ Volver a Paso 0 con la siguiente card
→ El nuevo feature branch parte del main actualizado (post-merge)
→ CERO conflictos garantizados
```

Si no hay mas cards → finalizar pipeline con resumen global.

---

## Output Final

En un tablero native, el resumen dice cuántos criterios van firmados por un equipo y cuáles declara el agente (UC-17404).
Sale de `get_uc`: `machine_receipt.signed` y `machine_receipt.total`, y los criterios con `proof: "declared"`. Si
`machine_receipt.authorized_machines` es 0, di también cómo dar de alta un equipo: `npx specbox recibo alta` en él, y que
quien administra el proyecto lo autorice en el panel, comparando la huella.

```
## ✅ Implementacion Completada

**Plan**: `{path al plan}`
**Rama**: `feature/{nombre}`
**PR**: {url de la PR}

### Resumen de ejecucion:

| Fase | Estado | Commits |
|------|--------|---------|
| Diseño Stitch | ✅/⏭️ Saltado | {N} |
| Design-to-code | ✅/⏭️ Saltado | {N} |
| {Fase 1 del plan} | ✅ | {N} |
| {Fase 2 del plan} | ✅ | {N} |
| Integracion | ✅ | {N} |
| QA | ✅ | {N} |

### Metricas:

- **Archivos creados**: {N}
- **Archivos modificados**: {N}
- **Tests**: {N} pasando
- **Criterios firmados por un equipo**: {signed}/{total} ({X} %) · declara el agente: {AC-NN, … / ninguno}
- **Sin equipo autorizado** (solo si no hay ninguno): `npx specbox recibo alta` y autorizarlo en el panel
- **Coverage**: {X}%
- **Commits**: {N} totales
- **Diseños Stitch**: {N} pantallas (si aplica)

### PR lista para review:
{url de la PR}
```

---
