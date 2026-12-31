/**
 * Textos de `specbox` en español e inglés, según el idioma del sistema
 * (LC_ALL, LC_MESSAGES o LANG empezando por "es" → español).
 */
export function pickLang(env = process.env) {
  const raw = env.LC_ALL || env.LC_MESSAGES || env.LANG || "";
  return raw.toLowerCase().startsWith("es") ? "es" : "en";
}

const STORE_LABEL = {
  es: { keychain: "Llavero de macOS", "secret-service": "Secret Service", dpapi: "DPAPI de Windows", file: "fichero protegido (~/.specbox, 0600)" },
  en: { keychain: "macOS Keychain", "secret-service": "Secret Service", dpapi: "Windows DPAPI", file: "protected file (~/.specbox, 0600)" },
};

function day(iso, lang) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(lang === "es" ? "es-ES" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
}

export function messages(lang) {
  const es = lang === "es";
  return {
    usage: es
      ? [
          "Uso: specbox <orden> [opciones]",
          "",
          "Órdenes:",
          "  login    conecta este ordenador a SpecBox con tu cuenta de GitHub",
          "  status   enseña con qué cuenta y dispositivo estás conectado",
          "  logout   desconecta este ordenador",
          "  actualizar   pone SpecBox al día (copia del engine, skills, CLI, extensión y hooks del proyecto)",
          "           y dice de qué versión a cuál y qué ha hecho (--comprobar: solo dice qué cambiaría; --json).",
          "           --satelites: el orquestador y sus satélites; --todos: los proyectos SpecBox de esta máquina;",
          "           --rama: los cambios de cada proyecto en chore/specbox-<versión> con un commit (nunca se suben).",
          "           La primera vez: npx -y specbox@latest actualizar",
          "  hooks [status|update]   compara los hooks del proyecto con los publicados y los",
          "           actualiza sin pisar los que cambiaste (--overwrite <hook> para sustituirlo)",
          "  drift    puerta de desviación: cada fichero de la rama con la UC que lo reclama o",
          "           «sin UC», y las dependencias que el plan no declara (--base <rama>, --json)",
          "  recibo alta [--nombre <equipo>]   crea la clave con la que este equipo firma sus recibos en el",
          "           proyecto y la guarda en el llavero del sistema; la autoriza una persona en el panel",
          "  recibo UC-XXXXX   repite el CI entero de la UC en una copia limpia del commit, firma el resultado de",
          "           cada criterio y lo envía; «recibo enviar» manda los que no llegaron",
          "  bloque pagina <bloque>   compone la página con la que una persona aprueba un bloque entero de casos",
          "           con un solo sí, en doc/bloques/<bloque>/pagina.md; si falta algo, lo dice todo de una vez (--json)",
          "  bloque aprobado <bloque>   después del sí, lo apunta en los planes y en la página (--menos \"12=<palabras>\"",
          "           rechaza un caso límite; --cambio \"7=<palabras>\" apunta lo que pidió la persona)",
          "  bloque estado <bloque>   cómo está cada caso del bloque y qué le falta (--json)",
          "  ritmo    el ritmo por semana con los registros de esta máquina, sin red: UC entregadas,",
          "           llamadas y subagentes por UC, la mediana de llamadas por UC de los proyectos,",
          "           contexto medio (--semanas N, --desde/--hasta <fecha>, --proyecto <nombre>[,<nombre>],",
          "           --por-proyecto, --json)",
          "  e2e [estado|instalar|actualizar]   los sensores de pantalla de SpecBox en la e2e del",
          "           proyecto (<carpeta del playwright.config>/e2e/specbox, o --dir <carpeta>); no",
          "           pisa los que cambiaste (--overwrite <fichero> para sustituirlo)",
          "  e2e afectadas --uc UC-XXXXX   solo las pruebas e2e etiquetadas con la UC y las que",
          "           recorren lo cambiado (--base <rama>, --listar); sin mapa, la batería entera",
          "  phpunit afectadas --uc UC-XXXXX   solo las pruebas de PHPUnit del grupo de la UC y las que",
          "           recorren lo cambiado, según la cobertura por prueba de la última batería con pcov",
          "           (--cobertura <carpeta>, por defecto coverage/infection/coverage-xml; --base <rama>,",
          "           --dir <carpeta>, --listar); sin cobertura, la batería entera",
          "  mutar    muta solo el código que cambia la rama (Stryker para TS/JS, mutmut para Python,",
          "           Infection para PHP) y dice qué mutantes sobreviven en las líneas cambiadas, con su",
          "           fichero y su línea; el código de un lenguaje sin mutador queda «sin comprobar»",
          "           (--base <rama>, --dir <carpeta>, --concurrencia N, --listar, --summary <fichero>).",
          "           En PHP, cada mutante lanza solo las pruebas que pasan por su línea; con",
          "           SPECBOX_INFECTION_FICHEROS_ENTEROS=1, los ficheros de prueba enteros. Un mutante",
          "           que llega al tiempo máximo se repasa con el triple (SPECBOX_INFECTION_TIEMPO_REPASO",
          "           fija los segundos) y, si vuelve a llegar, sale aparte como «muere por tiempo».",
          "           Cada pasada que lanza Infection se guarda comprimida en .quality/mutacion/pasadas/",
          "           (las 5 más recientes; SPECBOX_MUTAR_PASADAS cambia el número) y el resumen dice qué",
          "           mutantes cambian de resultado respecto a la anterior en los ficheros idénticos",
          "",
          "Opciones:",
          "  --server <url>   servidor MCP (por defecto el de SpecBox)",
          "  --cloud <url>    API del panel",
          "  --no-browser     no abrir el navegador",
          "  --project <dir>  proyecto de hooks (por defecto, el repositorio actual)",
          "  --version, --help",
        ].join("\n")
      : [
          "Usage: specbox <command> [options]",
          "",
          "Commands:",
          "  login    connect this computer to SpecBox with your GitHub account",
          "  status   show which account and device you are connected with",
          "  logout   disconnect this computer",
          "  update   brings SpecBox up to date (engine copy, skills, CLI, extension and project hooks)",
          "           and says from which version to which and what it did (--check: only says what would change; --json).",
          "           --satellites: the orchestrator and its satellites; --all: this machine's SpecBox projects;",
          "           --branch: each project's changes in chore/specbox-<version> with a commit (never pushed).",
          "           The first time: npx -y specbox@latest update",
          "  hooks [status|update]   compare the project's hooks with the published ones and",
          "           update them without overwriting the ones you changed (--overwrite <hook>)",
          "  drift    drift gate: each file of the branch with the UC that claims it or «sin UC»,",
          "           and the dependencies the plan does not declare (--base <branch>, --json)",
          "  recibo alta [--name <computer>]   creates the key this computer signs its receipts with in the",
          "           project and keeps it in the system keychain; a person authorizes it in the panel",
          "  recibo UC-XXXXX   repeats the UC's whole CI in a clean copy of the commit, signs the result of each",
          "           criterion and sends it; «recibo enviar» sends the ones that did not arrive",
          "  block pagina <block>   builds the page a person approves a whole block of cases with, in a single yes,",
          "           in doc/bloques/<block>/pagina.md; when something is missing, it says all of it at once (--json)",
          "  block aprobado <block>   after the yes, notes it in the plans and on the page (--except \"12=<words>\"",
          "           rejects an edge case; --change \"7=<words>\" notes what the person asked for)",
          "  block estado <block>   how each case of the block is and what it is missing (--json)",
          "  ritmo    weekly pace from this computer's logs, offline: UCs delivered, calls and",
          "           subagents per UC, the median of calls per UC across projects, average context",
          "           (--weeks N, --since/--until <date>, --project-name <name>[,<name>], --by-project,",
          "           --json)",
          "  e2e [status|install|update]   SpecBox screen sensors in the project's e2e",
          "           (<playwright.config folder>/e2e/specbox, or --dir <folder>); it does not",
          "           overwrite the ones you changed (--overwrite <file> to replace it)",
          "  e2e affected --uc UC-XXXXX   only the e2e tests tagged with the UC and the ones that",
          "           cover what changed (--base <branch>, --list); without a map, the full run",
          "  phpunit affected --uc UC-XXXXX   only the PHPUnit tests in the UC's group and the ones",
          "           that cover what changed, from the per-test coverage of the last run with pcov",
          "           (--coverage <folder>, coverage/infection/coverage-xml by default; --base <branch>,",
          "           --dir <folder>, --list); without coverage, the full run",
          "  mutate   mutate only the code the branch changes (Stryker for TS/JS, mutmut for Python,",
          "           Infection for PHP) and list the mutants that survive on the changed lines, with",
          "           file and line; code in a language without a mutator is left «unchecked»",
          "           (--base <branch>, --dir <folder>, --concurrency N, --list, --summary <file>).",
          "           In PHP, each mutant runs only the tests that go through its line; with",
          "           SPECBOX_INFECTION_FICHEROS_ENTEROS=1, the whole test files. A mutant that reaches",
          "           the timeout is rerun with three times the time (SPECBOX_INFECTION_TIEMPO_REPASO",
          "           sets the seconds) and, if it reaches it again, is listed apart as «dies by timeout».",
          "           Each run that launches Infection is saved compressed in .quality/mutacion/pasadas/",
          "           (the 5 most recent; SPECBOX_MUTAR_PASADAS changes the number) and the summary lists",
          "           the mutants whose result changes since the previous run in identical files",
          "",
          "Options:",
          "  --server <url>   MCP server (SpecBox's by default)",
          "  --cloud <url>    panel API",
          "  --no-browser     do not open the browser",
          "  --project <dir>  project for hooks (default: the current repository)",
          "  --version, --help",
        ].join("\n"),
    loginTitle: es ? "SpecBox · conectar este ordenador" : "SpecBox · connect this computer",
    openUrl: (url) => (es ? `  1. Abre esta dirección (se abre sola si puede):\n     ${url}` : `  1. Open this address (it opens by itself if it can):\n     ${url}`),
    confirmCode: (code) =>
      es
        ? `  2. Comprueba que el código es este y confírmalo con tu cuenta de GitHub:\n     ${code}`
        : `  2. Check that the code is this one and confirm it with your GitHub account:\n     ${code}`,
    waiting: (minutes) => (es ? `\nEsperando la confirmación… (el código caduca en ${minutes} min)` : `\nWaiting for the confirmation… (the code expires in ${minutes} min)`),
    connected: (cred, storeKind) => {
      const who = cred.developer?.handle ? `@${cred.developer.handle}` : cred.developer?.display_name ?? "?";
      return es
        ? `\n✓ Conectado como ${who} en «${cred.device_name}».\n  El token está en el ${STORE_LABEL.es[storeKind] ?? storeKind}; caduca el ${day(cred.expires_at, "es")} y se renueva solo.`
        : `\n✓ Connected as ${who} on “${cred.device_name}”.\n  The token is in the ${STORE_LABEL.en[storeKind] ?? storeKind}; it expires on ${day(cred.expires_at, "en")} and renews itself.`;
    },
    fileStoreWarning: es
      ? "  ⚠ No hay almacén seguro del sistema disponible: el token queda en ~/.specbox/credentials.json con permisos 0600."
      : "  ⚠ No system secure store is available: the token is kept in ~/.specbox/credentials.json with 0600 permissions.",
    claudeConfigured: (updated) =>
      es
        ? `✓ Claude Code configurado: ${updated.map((u) => (u.cwd ? `${u.name} (${u.cwd})` : u.name)).join(", ")} envía el token en cada conexión.\n  Reinicia Claude Code (o /mcp → reconectar) para usarlo ya.`
        : `✓ Claude Code configured: ${updated.map((u) => (u.cwd ? `${u.name} (${u.cwd})` : u.name)).join(", ")} sends the token on every connection.\n  Restart Claude Code (or /mcp → reconnect) to use it now.`,
    claudeFailed: (failed) =>
      es
        ? `  ⚠ No se pudo actualizar: ${failed.map((f) => `${f.name} (${f.cwd ?? "usuario"})`).join(", ")}.`
        : `  ⚠ Could not update: ${failed.map((f) => `${f.name} (${f.cwd ?? "user"})`).join(", ")}.`,
    claudeManual: (cmd) =>
      es
        ? `  ⚠ No encuentro la orden \`claude\`. Configura Claude Code con:\n     ${cmd}`
        : `  ⚠ The \`claude\` command was not found. Configure Claude Code with:\n     ${cmd}`,
    howItWorks: (url) => (es ? `\nCómo funciona: ${url}` : `\nHow it works: ${url}`),
    loginError: (code) =>
      ({
        denied: es ? "✗ Cancelado en el navegador: el ordenador no se ha conectado." : "✗ Cancelled in the browser: this computer was not connected.",
        expired: es ? "✗ El código caducó antes de confirmarse. Ejecuta specbox login otra vez." : "✗ The code expired before it was confirmed. Run specbox login again.",
        rate_limited: es ? "✗ Demasiados intentos seguidos. Espera unos minutos." : "✗ Too many attempts in a row. Wait a few minutes.",
        network: es ? "✗ No hay conexión con el panel de SpecBox." : "✗ Cannot reach the SpecBox panel.",
        device_limit: es
          ? "✗ Tu cuenta ya tiene 5 dispositivos conectados. Desconecta uno en https://cloud.specbox.build/profile y ejecuta specbox login otra vez."
          : "✗ Your account already has 5 connected devices. Disconnect one at https://cloud.specbox.build/profile and run specbox login again.",
      })[code] ?? (es ? `✗ No se pudo conectar (${code}).` : `✗ Could not connect (${code}).`),
    notConnected: es ? "Este ordenador no está conectado. Ejecuta: specbox login" : "This computer is not connected. Run: specbox login",
    statusTitle: es ? "SpecBox · este ordenador" : "SpecBox · this computer",
    statusLines: (cred, storeKind, server, valid, helper) => {
      const who = cred.developer?.handle ? `@${cred.developer.handle} (${cred.developer.display_name})` : cred.developer?.display_name ?? "?";
      const state =
        valid === null
          ? es ? "sin comprobar (no hay conexión con el panel)" : "not checked (cannot reach the panel)"
          : valid
            ? es ? "válido ✓" : "valid ✓"
            : es ? "caducado o revocado ✗ → ejecuta specbox login" : "expired or revoked ✗ → run specbox login";
      return (es
        ? [
            `  Cuenta:       ${who}`,
            `  Dispositivo:  ${cred.device_name}`,
            `  Caduca:       ${day(cred.expires_at, "es")} (se renueva sola desde el ${day(cred.renew_after, "es")})`,
            `  Almacén:      ${STORE_LABEL.es[storeKind] ?? storeKind}`,
            `  Servidor:     ${server}`,
            `  Token:        ${state}`,
            `  Claude Code:  ${helper ? "usa el ayudante ✓" : "sin configurar ✗ → ejecuta specbox login"}`,
          ]
        : [
            `  Account:      ${who}`,
            `  Device:       ${cred.device_name}`,
            `  Expires:      ${day(cred.expires_at, "en")} (renews itself from ${day(cred.renew_after, "en")})`,
            `  Store:        ${STORE_LABEL.en[storeKind] ?? storeKind}`,
            `  Server:       ${server}`,
            `  Token:        ${state}`,
            `  Claude Code:  ${helper ? "uses the helper ✓" : "not configured ✗ → run specbox login"}`,
          ]
      ).join("\n");
    },
    e2eNotPackaged: es
      ? "Este specbox no trae los sensores empaquetados (¿se ejecuta desde el repositorio?). Usa npx specbox@latest e2e."
      : "This specbox carries no packaged sensors (running from the repository?). Use npx specbox@latest e2e.",
    e2eNoBrowser: (root) =>
      es
        ? `${root} no tiene e2e de navegador (ningún playwright.config en la raíz ni en una carpeta de primer nivel): no se instalan los sensores. Si la e2e está en otro sitio, dala con --dir <carpeta>.`
        : `${root} has no browser e2e (no playwright.config at the root or in a first-level folder): the sensors are not installed. If the e2e lives elsewhere, give it with --dir <folder>.`,
    e2eStatus: (status, where) => {
      const label = es
        ? { current: "al día", updatable: "se actualiza", modified: "retocado: no se toca", missing: "falta: se instala" }
        : { current: "up to date", updatable: "will be updated", modified: "changed locally: left as is", missing: "missing: will be installed" };
      const lines = [
        es
          ? `Sensores de SpecBox en ${where} frente a ${status.version} (instalados: ${status.installed_version ?? "ninguno"})`
          : `SpecBox sensors in ${where} against ${status.version} (installed: ${status.installed_version ?? "none"})`,
      ];
      for (const f of status.files.filter((x) => x.state !== "current")) lines.push(`  ${f.path.padEnd(16)} ${label[f.state]}`);
      if (!status.differs) lines.push(es ? "  Todo al día." : "  Everything is up to date.");
      return lines.join("\n");
    },
    e2eUpdated: (r) => {
      const lines = [es ? `✓ Sensores en ${r.version}: ${r.written.length} escritos.` : `✓ Sensors at ${r.version}: ${r.written.length} written.`];
      for (const k of r.kept) {
        lines.push(
          es
            ? `  ${k.path}: lo cambiaste tú; la versión nueva está en ${k.new}. Compáralas y quédate con la tuya o pasa a la nueva con --overwrite ${k.path.replace(/\.mjs$/, "")}.`
            : `  ${k.path}: you changed it; the new version is in ${k.new}. Compare them and keep yours or switch with --overwrite ${k.path.replace(/\.mjs$/, "")}.`,
        );
      }
      return lines.join("\n");
    },
    e2eSinPlaywright: (app) =>
      es
        ? `No encuentro @playwright/test desde ${app}: instala las dependencias de la e2e (npm install) y vuelve a lanzarlo.`
        : `@playwright/test cannot be found from ${app}: install the e2e dependencies (npm install) and run it again.`,
    e2eListaFallida: (salida) =>
      (es ? "Playwright no pudo listar las pruebas:\n" : "Playwright could not list the tests:\n") + String(salida).trim().split("\n").slice(-12).join("\n"),
    e2eAfectadas: (sel, { uc, mapa }) => {
      const lines = [];
      const motivo = sel.motivo;
      if (sel.modo === "entera") {
        const porque = !motivo
          ? ""
          : motivo.clave === "sinMapa"
            ? es
              ? `no hay mapa de la última batería entera (${mapa}); se guarda al terminar`
              : `there is no map of the last full run (${mapa}); it is saved at the end`
            : motivo.clave === "mapaDeOtraApp"
              ? es
                ? `el mapa (${mapa}) es de otra carpeta (${motivo.app || "la raíz"}); se rehace al terminar`
                : `the map (${mapa}) belongs to another folder (${motivo.app || "the root"}); it is rebuilt at the end`
              : motivo.clave === "sinBase"
                ? es
                  ? `no encuentro la rama base (${motivo.base}) para saber qué cambió (--base <rama>)`
                  : `the base branch (${motivo.base}) cannot be found to know what changed (--base <branch>)`
                : es
                  ? `el mapa no conoce ${motivo.ficheros.slice(0, 5).join(", ")}${motivo.ficheros.length > 5 ? ` y ${motivo.ficheros.length - 5} más` : ""}; se rehace al terminar`
                  : `the map does not know ${motivo.ficheros.slice(0, 5).join(", ")}${motivo.ficheros.length > 5 ? ` and ${motivo.ficheros.length - 5} more` : ""}; it is rebuilt at the end`;
        lines.push(es ? `Batería entera (${sel.total} pruebas): ${porque}.` : `Full run (${sel.total} tests): ${porque}.`);
        return lines.join("\n");
      }
      const quien = uc ? (es ? ` por ${uc}` : ` by ${uc}`) : "";
      if (!sel.elegidas.length) {
        lines.push(es ? `Ninguna prueba afectada${quien} (de ${sel.total}): no se lanza nada.` : `No tests affected${quien} (of ${sel.total}): nothing runs.`);
      } else {
        lines.push(es ? `Pruebas afectadas${quien}: ${sel.elegidas.length} de ${sel.total}.` : `Tests affected${quien}: ${sel.elegidas.length} of ${sel.total}.`);
        for (const p of sel.elegidas) lines.push(`  · ${p.fichero}:${p.linea}  ${p.titulo}  ← ${p.porque.join("; ")}`);
      }
      if (sel.sinEfecto.length) {
        lines.push(
          es
            ? `Cambios que no eligen pruebas: ${sel.sinEfecto.slice(0, 8).join(", ")}${sel.sinEfecto.length > 8 ? "…" : ""}`
            : `Changes that select no tests: ${sel.sinEfecto.slice(0, 8).join(", ")}${sel.sinEfecto.length > 8 ? "…" : ""}`,
        );
      }
      return lines.join("\n");
    },
    e2eMapaGuardado: (mapa, ruta) => {
      const archivos = new Set(mapa.pruebas.flatMap((p) => p.archivos)).size;
      if (!mapa.pruebas.length) {
        return es
          ? `Mapa guardado en ${ruta} sin pruebas: ninguna abrió una página en Chromium, así que la próxima vez también irá la batería entera.`
          : `Map saved in ${ruta} with no tests: none opened a page in Chromium, so next time the full run goes too.`;
      }
      return es
        ? `Mapa guardado en ${ruta}: ${mapa.pruebas.length} pruebas, ${archivos} ficheros recorridos.`
        : `Map saved in ${ruta}: ${mapa.pruebas.length} tests, ${archivos} files covered.`;
    },
    phpunitSinPhpunit: (dir) =>
      es
        ? `No encuentro vendor/bin/phpunit en ${dir}: instala las dependencias del proyecto (composer install) o da su carpeta con --dir <carpeta>.`
        : `vendor/bin/phpunit cannot be found in ${dir}: install the project's dependencies (composer install) or give its folder with --dir <folder>.`,
    phpunitSinPhp: () =>
      es
        ? `Falta PHP: instala PHP o da la orden que lo lanza en SPECBOX_PHP (p. ej. SPECBOX_PHP='docker run --rm -v "$PWD":/app -w /app <imagen> php').`
        : `PHP is missing: install PHP or give the command that runs it in SPECBOX_PHP (e.g. SPECBOX_PHP='docker run --rm -v "$PWD":/app -w /app <image> php').`,
    phpunitListaFallida: (salida) =>
      (es ? "PHPUnit no pudo listar las pruebas (--list-tests-xml):\n" : "PHPUnit could not list the tests (--list-tests-xml):\n") +
      String(salida).trim().split("\n").slice(-12).join("\n"),
    phpunitAfectadas: (sel, { uc, cobertura }) => {
      const lines = [];
      const motivo = sel.motivo;
      if (sel.modo === "entera") {
        const lista = (fs) => `${fs.slice(0, 5).join(", ")}${fs.length > 5 ? (es ? ` y ${fs.length - 5} más` : ` and ${fs.length - 5} more`) : ""}`;
        const porque = !motivo
          ? ""
          : motivo.clave === "sinCobertura"
            ? es
              ? `no hay cobertura por prueba de la última batería (${cobertura}); la deja la batería con pcov del CI local`
              : `there is no per-test coverage of the last run (${cobertura}); the local CI's run with pcov leaves it`
            : motivo.clave === "coberturaAMedias"
              ? es
                ? `la cobertura de la última batería está a medias (${cobertura}): se está escribiendo o se cortó`
                : `the coverage of the last run is half written (${cobertura}): it is being written or was cut`
              : motivo.clave === "sinBase"
                ? es
                  ? `no encuentro la rama base (${motivo.base}) para saber qué cambió (--base <rama>)`
                  : `the base branch (${motivo.base}) cannot be found to know what changed (--base <branch>)`
                : es
                  ? `la cobertura no conoce ${lista(motivo.ficheros)}`
                  : `the coverage does not know ${lista(motivo.ficheros)}`;
        lines.push(es ? `Batería entera (${sel.total} pruebas): ${porque}.` : `Full run (${sel.total} tests): ${porque}.`);
        return lines.join("\n");
      }
      const quien = uc ? (es ? ` por ${uc}` : ` by ${uc}`) : "";
      if (!sel.elegidas.length) {
        lines.push(es ? `Ninguna prueba afectada${quien} (de ${sel.total}): no se lanza nada.` : `No tests affected${quien} (of ${sel.total}): nothing runs.`);
      } else {
        lines.push(es ? `Pruebas afectadas${quien}: ${sel.elegidas.length} de ${sel.total}.` : `Tests affected${quien}: ${sel.elegidas.length} of ${sel.total}.`);
        for (const p of sel.elegidas) lines.push(`  · ${p.fichero ?? "?"}  ${p.clave}  ← ${p.porque.join("; ")}`);
      }
      if (sel.sinEfecto.length) {
        const fs = `${sel.sinEfecto.slice(0, 8).join(", ")}${sel.sinEfecto.length > 8 ? "…" : ""}`;
        lines.push(es ? `Cambios que no eligen pruebas: ${fs}` : `Changes that select no tests: ${fs}`);
      }
      return lines.join("\n");
    },
    hooksNotPackaged: es
      ? "Este specbox no trae hooks empaquetados (¿se ejecuta desde el repositorio?). Usa npx specbox@latest hooks."
      : "This specbox carries no packaged hooks (running from the repository?). Use npx specbox@latest hooks.",
    hooksStatus: (status, root) => {
      const label = es
        ? { current: "al día", updatable: "se actualiza", modified: "retocado: no se toca", missing: "falta: se instala", retired: "ya no se publica: no se borra" }
        : { current: "up to date", updatable: "will be updated", modified: "changed locally: left as is", missing: "missing: will be installed", retired: "no longer published: not deleted" };
      const lines = [
        es
          ? `Hooks de ${root} frente a SpecBox ${status.version} (instalados: ${status.installed_version ?? "sin registro"})`
          : `Hooks of ${root} against SpecBox ${status.version} (installed: ${status.installed_version ?? "no record"})`,
      ];
      const differ = status.hooks.filter((h) => h.state !== "current");
      for (const h of differ) lines.push(`  ${h.path.padEnd(36)} ${label[h.state]}`);
      // UC-15701: the agents /implement launches; a missing one gets its own warning instead of a list line.
      for (const a of status.agents ?? []) {
        const path = `.claude/agents/${a.path}`;
        if (a.state === "missing") {
          lines.push(
            es
              ? `  Aviso: falta el agente ${path}; /implement lanza sus fases con él. Se instala con specbox hooks update.`
              : `  Warning: the agent ${path} is missing; /implement runs its phases with it. Install it with specbox hooks update.`,
          );
        } else if (a.state !== "current") lines.push(`  ${path.padEnd(36)} ${label[a.state]}`);
      }
      if (status.settings_missing.length) {
        lines.push(es ? `  .claude/settings.json: faltan ${status.settings_missing.length} registros de hooks (se añaden)` : `  .claude/settings.json: ${status.settings_missing.length} hook registrations missing (will be added)`);
      }
      const rewrite = status.settings_rewrite?.length ?? 0;
      if (rewrite) {
        lines.push(es ? `  .claude/settings.json: ${rewrite} rutas de hooks relativas (pasan a la del proyecto)` : `  .claude/settings.json: ${rewrite} relative hook paths (switch to the project path)`);
      }
      const remove = status.settings_remove?.length ?? 0;
      if (remove) {
        lines.push(es ? `  .claude/settings.json: ${remove} registros de scripts de /implement que no son hooks (se quitan)` : `  .claude/settings.json: ${remove} registrations of /implement scripts that are not hooks (will be removed)`);
      }
      // UC-12918: the conditions an earlier SpecBox version published, as the extension says it.
      const realign = status.settings_realign?.length ?? 0;
      if (realign) {
        lines.push(es ? `  .claude/settings.json: ${realign} condiciones de hooks de una versión anterior pasan a la actual (las tuyas siguen)` : `  .claude/settings.json: ${realign} hook conditions from an older version will switch to the current one (yours stay)`);
      }
      if (!status.differs) lines.push(es ? "  Todo al día." : "  Everything is up to date.");
      else lines.push(es ? `  ${status.hooks.length - differ.length} hooks al día.` : `  ${status.hooks.length - differ.length} hooks up to date.`);
      return lines.join("\n");
    },
    hooksUpdated: (r) => {
      const lines = [es ? `✓ Hooks actualizados a ${r.version}: ${r.written.length} escritos.` : `✓ Hooks updated to ${r.version}: ${r.written.length} written.`];
      for (const k of r.kept) {
        lines.push(
          es
            ? `  ${k.path}: lo cambiaste tú; la versión nueva está en ${k.new}. Compáralas y quédate con la tuya o pasa a la nueva con --overwrite ${k.path.replace(/\.mjs$/, "")}.`
            : `  ${k.path}: you changed it; the new version is in ${k.new}. Compare them and keep yours or switch with --overwrite ${k.path.replace(/\.mjs$/, "")}.`,
        );
      }
      const agentsWritten = r.agents_written ?? [];
      if (agentsWritten.length) {
        lines.push(es ? `  .claude/agents: ${agentsWritten.length} agentes escritos (${agentsWritten.join(", ")}).` : `  .claude/agents: ${agentsWritten.length} agents written (${agentsWritten.join(", ")}).`);
      }
      for (const k of r.agents_kept ?? []) {
        lines.push(
          es
            ? `  .claude/agents/${k.path}: lo cambiaste tú; la versión nueva está en ${k.new}. Compáralas y quédate con la tuya o pasa a la nueva con --overwrite ${k.path.replace(/\.md$/, "")}.`
            : `  .claude/agents/${k.path}: you changed it; the new version is in ${k.new}. Compare them and keep yours or switch with --overwrite ${k.path.replace(/\.md$/, "")}.`,
        );
      }
      if (r.settings_added) {
        lines.push(es ? `  .claude/settings.json: ${r.settings_added} registros añadidos (copia en ${r.settings_backup ?? "—"}).` : `  .claude/settings.json: ${r.settings_added} registrations added (copy in ${r.settings_backup ?? "—"}).`);
      }
      if (r.settings_rewritten) {
        lines.push(es ? `  .claude/settings.json: ${r.settings_rewritten} rutas actualizadas a la del proyecto; tus retoques siguen (copia en ${r.settings_backup ?? "—"}).` : `  .claude/settings.json: ${r.settings_rewritten} paths updated to the project path; your changes stay (copy in ${r.settings_backup ?? "—"}).`);
      }
      if (r.settings_removed) {
        lines.push(es ? `  .claude/settings.json: ${r.settings_removed} registros de scripts de /implement quitados (no son hooks).` : `  .claude/settings.json: ${r.settings_removed} registrations of /implement scripts removed (they are not hooks).`);
      }
      if (r.settings_realigned) {
        lines.push(es ? `  .claude/settings.json: ${r.settings_realigned} condiciones de hooks puestas al día; las tuyas siguen (copia en ${r.settings_backup ?? "—"}).` : `  .claude/settings.json: ${r.settings_realigned} hook conditions updated to the current version; yours stay (copy in ${r.settings_backup ?? "—"}).`);
      }
      return lines.join("\n");
    },
    hooksGlobalStatus: (g) => {
      if (!g.exists) return es ? `${g.path} no existe: no hay nada que limpiar.` : `${g.path} does not exist: nothing to clean.`;
      if (!g.specbox.length) return es ? `${g.path} no tiene registros de hooks de SpecBox.` : `${g.path} has no SpecBox hook registrations.`;
      const lines = [
        es
          ? `${g.path}: ${g.specbox.length} registros de hooks de SpecBox. Los hooks se registran en cada proyecto; en el fichero global se ejecutan en todos y fallan fuera de la raíz.`
          : `${g.path}: ${g.specbox.length} SpecBox hook registrations. Hooks are registered in each project; in the global file they run everywhere and fail outside the project root.`,
      ];
      for (const r of g.specbox) lines.push(`  ${r.event}${r.matcher ? ` (${r.matcher})` : ""}: ${r.command}`);
      lines.push(es ? "  Se quitan con: specbox hooks update --global (con copia antes)." : "  Remove them with: specbox hooks update --global (with a copy first).");
      return lines.join("\n");
    },
    hooksGlobalCleaned: (r) =>
      es
        ? `✓ ${r.path}: ${r.removed.length} registros quitados (copia en ${r.backup}). Lo demás sigue igual.\n  En cada proyecto, ejecuta specbox hooks update para registrar sus hooks con la ruta del proyecto.`
        : `✓ ${r.path}: ${r.removed.length} registrations removed (copy in ${r.backup}). Everything else stays.\n  In each project, run specbox hooks update to register its hooks with the project path.`,
    loggedOut: (name, remote) =>
      es
        ? `✓ Dispositivo desconectado: «${name}».${remote ? "" : "\n  ⚠ No se pudo avisar al panel: desconéctalo también en Perfil → Dispositivos conectados."}\n  Claude Code seguirá configurado y se conectará sin cuenta hasta que vuelvas a ejecutar specbox login.`
        : `✓ Device disconnected: “${name}”.${remote ? "" : "\n  ⚠ The panel could not be told: disconnect it also in Profile → Connected devices."}\n  Claude Code stays configured and connects without an account until you run specbox login again.`,
    actualizar: textosActualizar(es),
    recibo: textosRecibo(es),
    bloque: textosBloque(es),
  };
}

/** UC-17801 — los textos de `specbox bloque` y, en `pagina`, los de la página que lee la persona. */
export function textosBloque(es) {
  const l = (enEspanol, enIngles) => (es ? enEspanol : enIngles);
  const n = (k, uno, varios) => `${k} ${k === 1 ? uno : varios}`;
  const y = (cosas) => new Intl.ListFormat(l("es", "en")).format(cosas);
  const c = (nombre) => l(`«${nombre}»`, `“${nombre}”`);
  const cuantas = {
    casos: (k) => l(n(k, "caso", "casos"), n(k, "case", "cases")),
    criterios: (k) => l(n(k, "criterio", "criterios"), n(k, "criterion", "criteria")),
    limites: (k) => l(n(k, "caso límite", "casos límite"), n(k, "edge case", "edge cases")),
    decisiones: (k) => l(n(k, "decisión", "decisiones"), n(k, "decision", "decisions")),
    pantallas: (k) => l(n(k, "pantalla", "pantallas"), n(k, "screen", "screens")),
    accesos: (k) => l(n(k, "acceso", "accesos"), n(k, "access", "accesses")),
  };
  const momento = (cuando) => {
    const [region, fecha] = [l("es-ES", "en-GB"), new Date(cuando)];
    const [dia, hora] = [fecha.toLocaleDateString(region, { day: "numeric", month: "long" }), fecha.toLocaleTimeString(region, { hour: "2-digit", minute: "2-digit" })];
    return l(`el ${dia} a las ${hora}`, `on ${dia} at ${hora}`);
  };
  const camposDeAccesos = {
    id: l("son letras, números, puntos y guiones, 64 como mucho.", "it takes letters, numbers, dots and dashes, 64 at most."),
    nombre: l("falta, en una línea.", "it is missing, in one line."),
    casos: l("es «todos» o una lista con algún caso del bloque.", "it is “todos” or a list with some case of the block."),
    servicio: l("es el nombre de la entrada del llavero, en una línea.", "it is the name of the keychain entry, in one line."),
    cuenta: l("es el nombre de la cuenta, o no se pone.", "it is the account name, or it is left out."),
    variable: l("es el nombre de una variable, como TIENDA_CLAVE.", "it is the name of a variable, like SHOP_KEY."),
    repo: l("es el dueño y el nombre, como Acme/tienda_api.", "it is the owner and the name, like Acme/shop_api."),
    perfil: l("es el nombre de un perfil de AWS, o no se pone.", "it is the name of an AWS profile, or it is left out."),
    dura_horas: l("son las horas que dura la sesión, de 1 a 36; sin él, 12.", "it is how many hours the session lasts, from 1 to 36; without it, 12."),
    programa: l("es el nombre de un programa, sin ruta ni opciones.", "it is the name of a program, with no path or options."),
    url: l("es una dirección http o https, sin usuario, contraseña ni clave.", "it is an http or https address, with no user, password or key."),
    como: l("es cómo se da: un enlace o una orden, en una línea y sin usuario, contraseña ni clave en la dirección.", "it is how to give it: a link or a command, in one line and with no user, password or key in the address."),
  };
  /** UC-17802: los accesos, en la terminal y en la página. */
  const deAccesos = {
    c,
    estados: { comprobado: l("comprobado", "checked"), pendiente: l("pendiente", "pending") },
    despues: l(" y después ", " and then "),
    loDijo: ({ quien, cuando }) => l(`lo dijo ${quien} ${momento(cuando)}`, `${quien} said so ${momento(cuando)}`),
    de: (nombre, aviso) => `${c(nombre)}: ${aviso}`,
    noDice: l("El bloque no dice qué accesos necesita.", "The block does not say which accesses it needs."),
    campo: (quien, campo) => l(`Acceso ${quien}: «${campo}» ${camposDeAccesos[campo]}`, `Access ${quien}: “${campo}”: ${camposDeAccesos[campo]}`),
    sinClase: (quien, clase, clases) => l(`Acceso ${quien}: «clase»${clase ? `, ${clase},` : ""} no es una de estas: ${y(clases)}.`, `Access ${quien}: “clase”${clase ? `, ${clase},` : ""} is not one of these: ${y(clases)}.`),
    deMas: (quien, campo, clase) => l(`Acceso ${quien}: «${campo}» no es un campo de la clase ${clase}.`, `Access ${quien}: “${campo}” is not a field of the class ${clase}.`),
    otroCaso: (quien, uc) => l(`Acceso ${quien}: en «casos», ${uc ?? "uno"} no está en el bloque.`, `Access ${quien}: in “casos”, ${uc ?? "one"} is not in the block.`),
    repetido: (quien) => l(`Acceso ${quien}: su «id» está repetido.`, `Access ${quien}: its “id” is repeated.`),
    sinComprobar: (id, k) => l(`No se han comprobado los accesos de ${id}: queda por arreglar ${n(k, "cosa", "cosas")}.`, `The accesses of ${id} were not checked: ${n(k, "thing", "things")} to fix.`),
    noLoDiceLaPersona: (id, suyos) => {
      const cuales = suyos.length ? l(`Lo son: ${y(suyos)}.`, `These are: ${y(suyos)}.`) : l("En este bloque no hay ninguno.", "This block has none.");
      return `${c(id)} ${l("no es un acceso de los que dice la persona.", "is not an access the person vouches for.")} ${cuales}`;
    },
    falta: (nombre, pasos) => l(`Falta el acceso «${nombre}»: ${pasos.join(" y después ")}`, `The access “${nombre}” is missing: ${pasos.join(" and then ")}`),
    avisos: {
      tarde: () => l("no ha contestado a tiempo", "it did not answer in time"),
      noSeEncuentra: (programa) => l(`no se encuentra ${programa} en este equipo`, `${programa} was not found on this computer`),
      otraCuenta: (activa, cuenta) => l(`la cuenta activa es ${activa}, y hace falta ${cuenta}`, `the active account is ${activa}, and it takes ${cuenta}`),
      noSube: (cuenta, repo) => l(`${cuenta} no puede subir ramas a ${repo}`, `${cuenta} cannot push branches to ${repo}`),
      otroPago: (variables) => l(`con ${y(variables)} en el entorno, Claude gastaría fuera de la suscripción`, `with ${y(variables)} in the environment, Claude would spend outside the subscription`),
      caduca: ({ cuando, antes, comoMuyTarde }) =>
        `${antes ? l("caduca antes de que acabe el bloque:", "it expires before the block ends:") : l("caduca", "it expires")} ${momento(cuando)}${comoMuyTarde ? l(", como muy tarde", ", at the latest") : ""}`,
    },
    salida: ({ id, accesos, pagina }) => {
      if (!accesos) return deAccesos.noDice;
      if (!accesos.length) return l(`${id} no necesita ningún acceso.`, `${id} needs no access.`);
      const cuantos = (estado) => accesos.filter((a) => a.estado === estado).length;
      const [bien, faltan] = [cuantos("comprobado"), cuantos("pendiente")];
      const hueco = " ".repeat(14);
      const esperan = (casos) => (casos === "todos" ? l("lo esperan todos los casos", "all the cases wait for it") : l(`lo ${casos.length === 1 ? "espera" : "esperan"} ${y(casos)}`, `${y(casos)} ${casos.length === 1 ? "waits" : "wait"} for it`));
      const deUno = (a) => [
        `  ${deAccesos.estados[a.estado].padEnd(10)}  ${[a.nombre, a.dicho && deAccesos.loDijo(a.dicho), a.como && esperan(a.casos)].filter(Boolean).join(" · ")}`,
        ...(a.como?.split("\n") ?? []).map((paso) => hueco + paso),
        ...(a.como && a.clase === "a_mano" ? [`${hueco}${l("Cuando esté:", "Once it is there:")} specbox bloque accesos ${id} --hecho ${a.id}`] : []),
      ];
      const avisos = accesos.filter((a) => a.aviso).map((a) => `  - ${deAccesos.de(a.nombre, a.aviso)}`);
      return [
        `${id} · ${l(`${n(bien, "acceso comprobado", "accesos comprobados")} y ${n(faltan, "pendiente", "pendientes")}`, `${cuantas.accesos(bien)} checked and ${faltan} pending`)}`, "",
        ...accesos.flatMap(deUno), ...(avisos.length ? ["", ...avisos] : []),
        ...(pagina ? ["", l(`La página está al día: ${pagina}`, `The page is up to date: ${pagina}`)] : []),
      ].join("\n");
    },
  };
  const esperaA = (ucs) => l(`espera a ${y(ucs)}`, `waits for ${y(ucs)}`);
  const soloLaPersona = l("solo lo puede hacer la persona", "only the person can do it");
  const aparcadoPor = (necesita, cuando) => l(`${soloLaPersona}: ${necesita}, desde ${momento(cuando)}`, `${soloLaPersona}: ${necesita}, parked ${momento(cuando)}`);
  const permisos = {
    push_branches: l("Subir ramas", "Push branches"),
    open_prs: l("Abrir PR", "Open PRs"),
    merge_prs: l("Fusionarlas", "Merge them"),
    deploy_test: l("Publicar en el entorno de pruebas", "Publish to the test environment"),
    reset_test_data: l("Rehacer los datos de ejemplo del entorno de pruebas", "Rebuild the sample data of the test environment"),
    spend_money: l("Gastar dinero", "Spend money"),
    deploy_production: l("Publicar en producción", "Publish to production"),
    delete_real_data: l("Borrar datos reales", "Delete real data"),
    personal_data_access: l("Dar acceso a datos personales", "Give access to personal data"),
    contact_third_parties: l("Escribir a terceros", "Write to third parties"),
  };
  const partes = {
    formato: l("tiene que ser 1.", "it has to be 1."),
    titulo: l("falta el título.", "the title is missing."),
    que: l("falta decir qué se hace.", "what gets done is missing."),
    para_quien: l("falta decir para quién es.", "who it is for is missing."),
    no_se_hace: l("falta lo que no se hace, en una lista de 1 a 10.", "what does not get done is missing, as a list of 1 to 10."),
    hecho_cuando: l("falta cuándo está hecho, en una lista de 1 a 10.", "when it is done is missing, as a list of 1 to 10."),
    cubre: l("falta la lista de permisos.", "the list of permissions is missing."),
    casos: l("falta la lista de casos, cada uno con su «uc» (UC-1401).", "the list of cases is missing, each with its “uc” (UC-1401)."),
    decisiones: l("falta la lista de lo que has decidido tú; sin nada, va vacía.", "the list of what you decided is missing; with nothing, leave it empty."),
    idioma: l("es «es» o «en», o no se pone.", "it is “es” or “en”, or it is left out."),
    epica: l("es una épica (EP-03), o no se pone.", "it is an epic (EP-03), or it is left out."),
    limite_semana: l("es un entero de 1 a 100; sin él, 90.", "it is a whole number from 1 to 100; without it, 90."),
    fuera: l("es una lista de casos con su motivo.", "it is a list of cases with their reason."),
    pantallas: l("es una lista de pantallas.", "it is a list of screens."),
    accesos: l("es una lista de accesos; si no hace falta ninguno, va vacía.", "it is a list of accesses; when none is needed, it goes empty."),
    duracion_horas: l("son las horas que va a tardar el bloque, más de 0 y 720 como mucho, o no se pone.", "it is how many hours the block will take, over 0 and up to 720, or it is left out."),
  };
  const enLaLista = { decisiones: "D", fuera: l("Fuera, ", "Left out, "), pantallas: l("Pantalla ", "Screen ") };
  const noRegistra = l(
    "Este servidor todavía no registra bloques: la página se puede leer, pero su sí no se puede guardar hasta ponerlo al día. Tampoco se ha podido mirar si la épica tiene más casos.",
    "This server does not register blocks yet: the page can be read, but its yes cannot be saved until it is updated. Nor could it be checked whether the epic has more cases.",
  );
  return {
    uso: l(
      "Uso: specbox bloque pagina <bloque> [--json]\n  Compone doc/bloques/<bloque>/pagina.md, con la que una persona aprueba el bloque entero con un solo sí. Si falta algo, no la escribe y lo dice todo de una vez.\n     specbox bloque aprobado <bloque> [--menos \"12=<palabras>\"] [--cambio \"7=<palabras>\"]\n  Después del sí: acepta en los planes los casos límite de la página y apunta en ella quién la aprobó y cuándo. --menos rechaza uno con las palabras de la persona; --cambio apunta lo que pidió de un caso límite (7), una decisión (D3) o un criterio (UC-1402/AC-01).\n     specbox bloque estado <bloque> [--json]\n  Dice de cada caso si está hecho, en marcha, listo, en espera, aparcado, sin un acceso o sin aprobar, y qué le falta.\n     specbox bloque siguiente <bloque> [--json]\n  Da el primer caso que puede arrancar: aprobado, sin nada que esperar y con sus accesos comprobados en este equipo. Si no hay ninguno, dice por qué.\n     specbox bloque accesos <bloque> [--hecho <acceso>] [--falta <acceso>] [--json]\n  Comprueba en este equipo los accesos del bloque, dice cómo se da cada uno de los que faltan y los pone al día en la página. --hecho apunta que ya está uno que ningún programa puede comprobar; --falta, que no.",
      "Usage: specbox bloque pagina <block> [--json]\n  Builds doc/bloques/<block>/pagina.md, for a person to approve the whole block with a single yes. When something is missing, it says all of it at once.\n     specbox bloque aprobado <block> [--except \"12=<words>\"] [--change \"7=<words>\"]\n  After the yes: accepts the page's edge cases in the plans and notes on the page who approved it and when. --except rejects one with the person's words; --change notes what they asked for in an edge case (7), a decision (D3) or a criterion (UC-1402/AC-01).\n     specbox bloque estado <block> [--json]\n  Says whether each case is done, under way, ready, waiting, parked, missing an access or not approved, and what it is missing.\n     specbox bloque siguiente <block> [--json]\n  Gives the first case that can start: approved, waiting for nothing and with its accesses checked on this computer. When there is none, it says why.\n     specbox bloque accesos <block> [--done <access>] [--missing <access>] [--json]\n  Checks the block's accesses on this computer, says how to give each missing one and updates them on the page. --done notes that one no program can check is there; --missing, that it is not.",
    ),
    malNombre: (id) => l(`«${id}» no es un nombre de bloque, como EP-03.`, `“${id}” is not a block name, like EP-03.`),
    sinTablero: l("Los bloques necesitan un tablero native, y este proyecto no lo tiene.", "Blocks need a native board, and this project has none."),
    sinCredencial: l("Este equipo no está conectado a SpecBox: se conecta con specbox login.", "This computer is not connected to SpecBox: specbox login connects it."),
    sinRespuesta: (motivo) => l(`No se ha podido leer el tablero: ${motivo}`, `The board could not be read: ${motivo}`),
    sinBloque: (ruta) => l(`No existe ${ruta}, donde se dice qué se aprueba.`, `${ruta}, which says what gets approved, does not exist.`),
    noEsJson: (ruta, motivo) => l(`${ruta} no es un JSON válido: ${motivo}`, `${ruta} is not valid JSON: ${motivo}`),
    otroBloque: (ruta, id, otro) => l(`${ruta}: en «bloque» tiene que poner ${id}, y pone ${otro ?? "nada"}.`, `${ruta}: “bloque” has to say ${id}, and it says ${otro ?? "nothing"}.`),
    sinPagina: (id, k) => l(`No hay página de ${id}: queda por arreglar ${n(k, "cosa", "cosas")}.`, `There is no page for ${id}: ${n(k, "thing", "things")} to fix.`),
    parte: (parte) => `${c(parte)}: ${partes[parte]}`,
    sinCampo: (parte, i, campo) => l(`${enLaLista[parte]}${i}: falta «${campo}».`, `${enLaLista[parte]}${i}: “${campo}” is missing.`),
    malDonde: (i) => l(`Pantalla ${i}: «donde» es un enlace o la ruta de un fichero, en una línea.`, `Screen ${i}: “donde” is a link or the path of a file, in one line.`),
    malosCasos: (i) => l(`Pantalla ${i}: «casos» es una lista de casos, como UC-1401, o no se pone.`, `Screen ${i}: “casos” is a list of cases, like UC-1401, or it is left out.`),
    noSeCubre: (permiso) =>
      permisos[permiso]
        ? l(`«cubre»: un sí no cubre nunca «${permisos[permiso]}» (${permiso}).`, `“cubre”: a yes never covers “${permisos[permiso]}” (${permiso}).`)
        : l(`«cubre»: «${permiso}» no es un permiso de la lista.`, `“cubre”: “${permiso}” is not a permission on the list.`),
    repetido: (uc) => l(`${uc} sale más de una vez entre «casos» y «fuera».`, `${uc} shows up more than once between “casos” and “fuera”.`),
    malaDependencia: (uc) => l(`${uc}: en «depende_de», cada caso va con su «uc» y su «porque».`, `${uc}: in “depende_de”, each case goes with its “uc” and its “porque”.`),
    sinPorque: (uc, otro) => l(`${uc} espera a ${otro} y no dice por qué.`, `${uc} waits for ${otro} and does not say why.`),
    deSiMismo: (uc) => l(`${uc} se espera a sí mismo.`, `${uc} waits for itself.`),
    vaDespues: (uc, otro) => l(`${uc} espera a ${otro}, que va después en el orden.`, `${uc} waits for ${otro}, which comes later in the order.`),
    circulo: (ucs) => l(`${y(ucs)} se esperan en círculo.`, `${y(ucs)} wait for each other in a circle.`),
    noEsta: (uc) => l(`${uc} no está en el tablero.`, `${uc} is not on the board.`),
    sinCriterios: (uc) => l(`${uc} no tiene ningún criterio.`, `${uc} has no criteria.`),
    esperaFuera: (uc, otro) => l(`${uc} espera a ${otro}, que no está en el bloque y sigue sin terminar.`, `${uc} waits for ${otro}, which is not in the block and is not finished.`),
    esperaANadie: (uc, otro) => l(`${uc} espera a ${otro}, que no está en el tablero.`, `${uc} waits for ${otro}, which is not on the board.`),
    deMas: (uc) => l(`${uc} es de la épica: ponlo en «casos» o, con su motivo, en «fuera».`, `${uc} belongs to the epic: put it in “casos” or, with its reason, in “fuera”.`),
    susPlanes: (uc, planes) =>
      planes.length
        ? l(`${uc} tiene su tabla de casos límite en varios planes: ${y(planes)}.`, `${uc} has its table of edge cases in several plans: ${y(planes)}.`)
        : l(`${uc} no tiene su tabla de casos límite en ningún plan.`, `${uc} has no table of edge cases in any plan.`),
    nadaPorAprobar: l("No queda ningún caso por aprobar.", "There is no case left to approve."),
    demasiados: ({ hay, tope, acaba, empieza, cruces }) =>
      l(
        `Quedan ${hay} casos por aprobar y en un sí caben ${tope}. Pártelo: uno acaba en ${acaba} y el otro empieza en ${empieza}, con ${n(cruces, "dependencia", "dependencias")} entre los dos.`,
        `There are ${hay} cases to approve and a yes fits ${tope}. Split it: one ends at ${acaba} and the other starts at ${empieza}, with ${n(cruces, "dependency", "dependencies")} between them.`,
      ),
    noRegistra,
    deAccesos,
    sinBloques: l("Este servidor todavía no registra bloques: hasta ponerlo al día no hay ningún sí que mirar.", "This server does not register blocks yet: until it is updated there is no yes to look at."),
    noHayPagina: (ruta, id) => l(`No existe ${ruta}: se hace con specbox bloque pagina ${id}.`, `${ruta} does not exist: specbox bloque pagina ${id} builds it.`),
    sinDatos: (ruta, id) => l(`${ruta} no lleva al final los datos del bloque. Hazla otra vez: specbox bloque pagina ${id}`, `${ruta} does not have the block's data at the end. Build it again: specbox bloque pagina ${id}`),
    sinSi: (id) => l(`${id} todavía no tiene el sí en el tablero: lo da la persona en el chat. No se ha apuntado nada.`, `${id} does not have the yes on the board yet: the person gives it in the chat. Nothing was noted.`),
    otroSi: (id, ucs) =>
      l(
        `El sí de ${id} no es el de esta página: ${ucs.length ? `cambia ${y(ucs)}` : "han cambiado las decisiones, los casos límite, el orden o lo que cubre"}. Enséñasela a la persona y pídele el sí. No se ha apuntado nada.`,
        `The yes of ${id} is not for this page: ${ucs.length ? y(ucs) : "the decisions, the edge cases, the order or what it covers"} changed. Show it to the person and ask for the yes. Nothing was noted.`,
      ),
    sinApuntar: (id, k) => l(`No se ha apuntado nada de ${id}: queda por arreglar ${n(k, "cosa", "cosas")}.`, `Nothing was noted for ${id}: ${n(k, "thing", "things")} to fix.`),
    sinPalabras: (texto) => l(`«${texto}»: van el número, un igual y las palabras de la persona, como 12=ese no hace falta.`, `“${texto}”: it takes the number, an equals sign and the person's words, like 12=not that one.`),
    dosVeces: (clave) => l(`${clave} sale dos veces: junta sus palabras en una.`, `${clave} shows up twice: put its words together.`),
    noEsDeLaPagina: ({ clave, menos }, k) =>
      menos
        ? l(`--menos ${clave}: no es el número de un caso límite de la página, que tiene ${k}.`, `--except ${clave}: it is not the number of an edge case on the page, which has ${k}.`)
        : l(`--cambio ${clave}: no es un caso límite de la página (tiene ${k}), ni una decisión (D3), ni un criterio (UC-1402/AC-01).`, `--change ${clave}: it is not an edge case on the page (it has ${k}), nor a decision (D3), nor a criterion (UC-1402/AC-01).`),
    yaNoEsta: (uc, k, plan) => l(`${uc}: el caso límite ${k} de la página ya no está igual en ${plan}.`, `${uc}: edge case ${k} of the page is no longer the same in ${plan}.`),
    noEstaba: (uc, caso, plan) => l(`${uc}: «${caso}» está sin decidir en ${plan} y no salía en la página.`, `${uc}: “${caso}” is undecided in ${plan} and was not on the page.`),
    nota: ({ por, cuando }, palabras) => `${por}, ${day(cuando, l("es", "en"))}: ${c(palabras)}`,
    apuntado: ({ por, cuando }, rutas) =>
      rutas.length
        ? [l(`✓ Apuntado el sí de ${por}, del ${day(cuando, "es")}, en:`, `✓ Noted the yes of ${por}, from ${day(cuando, "en")}, in:`), ...rutas.map((ruta) => `  - ${ruta}`)].join("\n")
        : l(`✓ El sí de ${por}, del ${day(cuando, "es")}, ya estaba apuntado.`, `✓ The yes of ${por}, from ${day(cuando, "en")}, was already noted.`),
    soloLaPersona,
    juntos: y,
    motivos: {
      espera: ({ espera_a }) => esperaA(espera_a),
      falta_acceso: ({ accesos }) => l(`necesita ${y(accesos.map(c))}`, `needs ${y(accesos.map(c))}`),
      aparcado: ({ accesos, cuando }) => aparcadoPor(y(accesos.map(c)), cuando),
      retirado: () => l("no está en el tablero", "it is not on the board"),
      sin_aprobar: ({ aprobacion, cambios }) => {
        if (!cambios) return aprobacion === "added" ? l("se añadió después del sí", "added after the yes") : l("el bloque todavía no tiene el sí", "the block does not have the yes yet");
        const verbos = { changed: l(["cambió", "cambiaron"], ["changed", "changed"]), added: l(["se añadió", "se añadieron"], ["added", "added"]), retired: l(["se quitó", "se quitaron"], ["removed", "removed"]) };
        const dichos = Object.keys(verbos).filter((k) => cambios[k].length).map((k) => `${verbos[k][cambios[k].length === 1 ? 0 : 1]} ${y(cambios[k])}`);
        return `${y(dichos)} ${l("después del sí", "after the yes")}`;
      },
    },
    estado: ({ bloque, titulo, aprobado, recordatorio, casos }) => {
      const situacion = {
        hecho: l("hecho", "done"), en_marcha: l("en marcha", "under way"), listo: l("listo", "ready"), espera: l("en espera", "waiting"),
        sin_aprobar: l("sin aprobar", "not approved"), retirado: l("retirado", "removed"),
        falta_acceso: l("falta acceso", "no access"), aparcado: l("aparcado", "parked"),
      };
      const ancho = Math.max(...Object.values(situacion).map((texto) => texto.length));
      const elSi = aprobado
        ? l(`Aprobado por ${aprobado.por} el ${day(aprobado.cuando, "es")}.`, `Approved by ${aprobado.por} on ${day(aprobado.cuando, "en")}.`)
        : l("Todavía no tiene el sí.", "It does not have the yes yet.");
      const dias = Math.floor((Date.now() - Date.parse(aprobado?.cuando)) / 86_400_000);
      const aviso = l(`El sí sigue valiendo, pero han pasado ${dias} días y no ha empezado ningún caso.`, `The yes still holds, but ${dias} days have gone by and no case has started.`);
      return [
        [bloque, titulo].filter(Boolean).join(" · "), recordatorio ? `${elSi} ${aviso}` : elSi, "",
        // Sin el sí, el motivo de los que están sin aprobar es el de arriba.
        ...casos.map((k) => `  ${k.uc}  ${situacion[k.situacion].padEnd(ancho)}  ${[k.nombre, (aprobado || k.situacion !== "sin_aprobar") && k.motivo].filter(Boolean).join(" · ")}`),
      ].join("\n");
    },
    sinElSi: (id) => l(`${id} todavía no tiene el sí de la persona: sin él no arranca ningún caso.`, `${id} does not have the person's yes yet: no case starts without it.`),
    ningunoListo: ({ id, accesos, en_marcha, sin_aprobar, esperan }) => {
      const uno = (cosas) => cosas.length === 1;
      const porque = [
        accesos.length && l(`${uno(accesos) ? "falta el acceso" : "faltan los accesos"} ${y(accesos.map(c))}`, `${uno(accesos) ? "the access" : "the accesses"} ${y(accesos.map(c))} ${uno(accesos) ? "is" : "are"} missing`),
        en_marcha.length && l(`${y(en_marcha)} ${uno(en_marcha) ? "está" : "están"} en marcha`, `${y(en_marcha)} ${uno(en_marcha) ? "is" : "are"} under way`),
        sin_aprobar.length && l(`${y(sin_aprobar)} ${uno(sin_aprobar) ? "está" : "están"} sin aprobar`, `${y(sin_aprobar)} ${uno(sin_aprobar) ? "is" : "are"} not approved`),
        ...esperan.map((k) => `${k.uc} ${esperaA(k.espera_a)}`),
      ].filter(Boolean);
      return porque.length
        ? l(`Ningún caso de ${id} puede arrancar todavía: ${porque.join("; ")}.`, `No case of ${id} can start yet: ${porque.join("; ")}.`)
        : l(`En ${id} no queda nada por hacer: todo está hecho.`, `There is nothing left to do in ${id}: everything is done.`);
    },
    siguiente: ({ siguiente, en_marcha, aparcados, motivo }) => [
      siguiente ? `${l("Siguiente", "Next")}: ${[siguiente.uc, siguiente.nombre, siguiente.satelite].filter(Boolean).join(" · ")}` : motivo,
      ...(siguiente && en_marcha.length ? [`${l("En marcha", "Under way")}: ${y(en_marcha)}`] : []),
      ...(aparcados.length ? [`${l("Aparcados", "Parked")}:`, ...aparcados.map((a) => `  ${a.uc} · ${aparcadoPor(a.necesita, a.cuando)}`)] : []),
    ].join("\n"),
    sinDibujo: (nombre, ucs) => l(`La pantalla «${nombre}» (${y(ucs)}) sale sin dibujo: no dice dónde verla.`, `The screen “${nombre}” (${y(ucs)}) has no drawing: it does not say where to see it.`),
    hecha: (ruta, k) =>
      `${l("✓ Página hecha", "✓ Page built")}: ${ruta}\n  ${y([cuantas.casos(k.casos), cuantas.criterios(k.criterios), cuantas.limites(k.casos_limite), cuantas.decisiones(k.decisiones)])}`,
    pagina: {
      cuantas, permisos, noRegistra, deAccesos,
      accesos: l("Accesos", "Access"),
      columnasAccesos: l(["Acceso", "Estado", "Casos", "Cómo se da"], ["Access", "Status", "Cases", "How to give it"]),
      todos: l("Todos", "All"),
      sinAccesos: l("No hace falta ninguno.", "None is needed."),
      sinDecir: l("sin decir", "not stated"),
      aprobada: (por, cuando) => l(`Aprobada por ${por} el ${day(cuando, "es")}.`, `Approved by ${por} on ${day(cuando, "en")}.`),
      pidio: l("Al dar el sí pidió:", "With the yes, they asked for:"),
      pedido: ({ clave, menos, palabras }) =>
        `${/^\d/.test(clave) ? l("Caso límite ", "Edge case ") : ""}${clave}${menos ? l(", rechazado", ", rejected") : ""}: ${c(palabras)}`,
      bloque: l("Bloque", "Block"),
      unSi: (k) =>
        l(
          `Con un solo sí apruebas ${k === 1 ? "el caso" : `los ${k} casos`} de esta página: criterios, casos límite, lo que he decidido yo y lo que puedo hacer sin volver a preguntarte.`,
          `A single yes approves the ${k === 1 ? "case" : `${k} cases`} on this page: criteria, edge cases, what I decided and what I can do without asking again.`,
        ),
      comoSeDa: l(
        "Contesta «sí» en el chat. Si algo no te convence, di su número: «sí, menos el 12» o «sí, pero el D3 de otra forma». Si después cambia un criterio, solo te pregunto otra vez por ese caso.",
        "Answer “yes” in the chat. If something does not convince you, say its number: “yes, except 12” or “yes, but D3 another way”. If a criterion changes later, I only ask again about that case.",
      ),
      que: l("Qué se hace", "What gets done"),
      paraQuien: l("Para quién:", "Who it is for:"),
      queNo: l("Qué no se hace:", "What does not get done:"),
      hechoCuando: l("Estará hecho cuando:", "It will be done when:"),
      cubre: l("Qué cubre tu sí", "What your yes covers"),
      columnasCubre: l(["Sí cubre", "No cubre nunca"], ["It covers", "It never covers"]),
      semana: (k) => l(`Al llegar al ${k} % del uso de la semana, acabo el caso en marcha y no empiezo otro.`, `At ${k}% of the week's usage, I finish the case under way and start no other.`),
      detras: l("Lo que va detrás:", "What comes next:"),
      decisiones: l("Lo que he decidido yo", "What I decided"),
      columnasDecisiones: l(["Nº", "Qué había que decidir", "Lo que recomiendo", "Por qué", "Si lo cambias"], ["No.", "What had to be decided", "What I recommend", "Why", "If you change it"]),
      sinDecisiones: l("No he tenido que tomar ninguna decisión por ti.", "I did not have to decide anything for you."),
      orden: l("Orden de los casos", "Order of the cases"),
      columnasOrden: l(["Nº", "Caso", "Espera a", "Si se para, esperan"], ["No.", "Case", "Waits for", "If it stops, how many wait"]),
      situacion: { hecho: l("ya hecho", "already done"), en_marcha: l("en marcha", "under way") },
      noEntran: l("Los ya hechos o en marcha no entran en tu sí.", "The ones already done or under way are not part of your yes."),
      porQueEspera: l("Por qué espera cada uno", "Why each one waits"),
      espera: (uc, otro, porque) => l(`${uc} espera a ${otro}: ${porque}`, `${uc} waits for ${otro}: ${porque}`),
      fuera: l("Los que se quedan fuera, y por qué", "The ones left out, and why"),
      pantallas: l("Pantallas", "Screens"),
      sinPantallas: l("Este bloque no tiene pantallas.", "This block has no screens."),
      sinDibujo: l("sin dibujo", "no drawing"),
      criterios: l("Criterios", "Criteria"),
      limites: l("Casos límite", "Edge cases"),
      comoLeerLimites: l("Lo que se sale de lo normal, y qué se hace entonces.", "What goes out of the ordinary, and what is done then."),
      columnasLimites: l(["Nº", "Si pasa esto", "Qué se hace y por qué"], ["No.", "If this happens", "What we do, and why"]),
      sinLimites: l("ninguno.", "none."),
    },
  };
}

/** UC-17401 y UC-17403 — los textos de `specbox recibo`. */
function textosRecibo(es) {
  const n = (k, uno, varios) => `${k} ${k === 1 ? uno : varios}`;
  const tiempo = (s) => (s >= 60 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${s} s`);
  return {
    uso: es
      ? "Uso: specbox recibo alta [--nombre <equipo>]\n  Crea la clave con la que este equipo firma sus recibos y pide permiso: la autoriza una persona en el panel.\n     specbox recibo UC-XXXXX [--base <rama>]\n  Repite el CI entero en una copia limpia del commit, firma el resultado de cada criterio y lo envía. --base, solo si origin no tiene main ni master.\n     specbox recibo enviar\n  Manda los recibos guardados que no llegaron."
      : "Usage: specbox recibo alta [--name <computer>]\n  Creates the key this computer signs its receipts with and asks for permission: a person authorizes it in the panel.\n     specbox recibo UC-XXXXX [--base <branch>]\n  Repeats the whole CI in a clean copy of the commit, signs the result of each criterion and sends it. --base, only when origin has neither main nor master.\n     specbox recibo enviar\n  Sends the saved receipts that did not arrive.",
    sinTablero: es
      ? "Los recibos necesitan un tablero native y este proyecto no lo tiene en .claude/project-config.json (en un satélite, el de su orquestador)."
      : "Receipts need a native board and this project has none in .claude/project-config.json (in a satellite, its orchestrator's).",
    sinCredencial: es
      ? "Este equipo no está conectado a SpecBox: se conecta con specbox login."
      : "This computer is not connected to SpecBox: specbox login connects it.",
    sinCrearClave: es ? "No se ha creado ninguna clave." : "No key was created.",
    sinLlavero: (kind) => {
      const motivo =
        kind === "secret-service"
          ? es
            ? "En Linux hace falta secret-tool (paquete libsecret-tools) y una sesión con llavero."
            : "On Linux you need secret-tool (package libsecret-tools) and a session with a keyring."
          : es
            ? `No se pudo leer o guardar la clave (${STORE_LABEL.es[kind]}). Desbloquéalo y repite el alta.`
            : `The key could not be read or saved (${STORE_LABEL.en[kind]}). Unlock it and try again.`;
      return `${motivo} ${es ? "No se ha registrado ninguna clave nueva." : "No new key was registered."}`;
    },
    fallo: (motivo) =>
      es
        ? `No se pudo completar el alta: ${motivo}\n  La clave se queda en el almacén de este equipo: la próxima alta usa la misma.`
        : `The request could not be completed: ${motivo}\n  The key stays in this computer's store: the next attempt uses the same one.`,
    noAdmitido: es ? "el servidor aún no admite recibos firmados." : "the server does not support signed receipts yet.",
    otraHuella: es
      ? "la huella que da el servidor no es la de la clave de este equipo."
      : "the fingerprint the server gives is not the one of this computer's key.",
    estadoDesconocido: (estado) =>
      es ? `el servidor deja la clave en el estado «${estado}».` : `the server leaves the key in the state “${estado}”.`,
    revocado: (huella) =>
      es
        ? `La clave de este equipo (huella ${huella}) estaba revocada en este proyecto: se crea otra, solo para él.`
        : `This computer's key (fingerprint ${huella}) was revoked in this project: a new one is created, only for it.`,
    pendiente: (nombre, huella, enlace) =>
      es
        ? `Alta pendiente: «${nombre}»\n  Huella: ${huella}\n  La autoriza en el panel una persona que administre el proyecto, si ve allí esta misma huella:\n  ${enlace}`
        : `Request pending: “${nombre}”\n  Fingerprint: ${huella}\n  A person who manages the project authorizes it in the panel, if they see this same fingerprint there:\n  ${enlace}`,
    autorizado: (nombre, huella) =>
      es
        ? `✓ Equipo autorizado en este proyecto: «${nombre}»\n  Huella: ${huella}`
        : `✓ Computer authorized in this project: “${nombre}”\n  Fingerprint: ${huella}`,

    // Antes de copiar nada.
    sinCommit: es ? "Aquí no hay un repositorio de git con algún commit." : "There is no git repository with a commit here.",
    sinCi: es
      ? "El commit no tiene el CI local del estándar (scripts/ci-local.sh y scripts/ci-local/lib.sh), y el recibo es de ese CI."
      : "The commit does not have the standard local CI (scripts/ci-local.sh and scripts/ci-local/lib.sh), and the receipt is of that CI.",
    sinBase: (rama) =>
      es
        ? `${rama ? `La rama base ${rama} no está en origin o no tiene` : "No hay una rama base con"} commits en común con esta. Se elige con --base <rama>.`
        : `${rama ? `The base branch ${rama} is not in origin or has no` : "There is no base branch with"} commits in common with this one. --base <branch> chooses it.`,
    baseNoPrincipal: (principal) =>
      es
        ? `El recibo se compara siempre con origin/${principal}, la rama principal: con otra base, un examen cambiado parecería venir de ella. --base solo hace falta si origin no tiene main ni master.`
        : `The receipt is always compared with origin/${principal}, the main branch: with another base, a changed exam would seem to come from it. --base is only needed when origin has neither main nor master.`,
    baseConElCommit: (rama) =>
      es
        ? `La rama ${rama} ya lleva este commit: no sirve de base, porque no se vería qué cambia la UC.`
        : `The branch ${rama} already has this commit: it cannot be the base, because what the UC changes would not show.`,
    sinNombre: (nombre) =>
      es
        ? `El proyecto no tiene un remoto origin con «owner/nombre», y su carpeta, «${nombre}», no sirve de nombre: solo valen letras sin tilde, números, puntos y guiones.`
        : `The project has no origin remote with “owner/name”, and its folder, “${nombre}”, cannot be the name: only unaccented letters, digits, dots, hyphens and underscores.`,
    informeFuera: (glob) =>
      es
        ? `«${glob}», en specbox.receipt.reports, sale de la raíz del proyecto: los informes van con su ruta desde ella.`
        : `“${glob}”, in specbox.receipt.reports, leaves the project root: reports go with their path from it.`,
    sinVecino: (ruta) =>
      es
        ? `Falta un repositorio que el proyecto necesita al lado: ${ruta} (specbox.receipt.neighbors) no está o no es la raíz de un repositorio de git.`
        : `A repository the project needs next to it is missing: ${ruta} (specbox.receipt.neighbors) is not there or is not the root of a git repository.`,
    llaveroCerrado: (kind) =>
      es
        ? `No se pudo leer la clave de este equipo (${STORE_LABEL.es[kind]}). Con el almacén desbloqueado, la orden se puede repetir.`
        : `This computer's key could not be read (${STORE_LABEL.en[kind]}). Once the store is unlocked, the command can be repeated.`,
    sinClave: es
      ? "Este equipo aún no tiene clave para firmar en este proyecto. Se pide con: specbox recibo alta"
      : "This computer has no key to sign in this project yet. To ask for one: specbox recibo alta",
    sinAutorizar: (huella) =>
      es
        ? `La clave de este equipo (huella ${huella}) no está autorizada en este proyecto. Se pide otra con: specbox recibo alta`
        : `This computer's key (fingerprint ${huella}) is not authorized in this project. To ask for another one: specbox recibo alta`,
    sinServidor: (motivo) => (es ? `No se pudo preguntar al servidor: ${motivo}` : `The server could not be asked: ${motivo}`),
    sinUc: (uc, motivo) => (es ? `El tablero no da los criterios de ${uc}: ${motivo}` : `The board does not give the criteria of ${uc}: ${motivo}`),
    servidorAnterior: es
      ? "El servidor es anterior a los recibos del CI: no da la huella del texto de cada criterio."
      : "The server is older than CI receipts: it does not give the fingerprint of each criterion's text.",

    // La copia y el CI.
    sinConfirmar: (ficheros, resto) =>
      es
        ? `Quedan fuera del recibo ${n(ficheros.length + resto, "fichero", "ficheros")} sin confirmar en git:\n  ${ficheros.join("\n  ")}${resto ? `\n  y ${resto} más` : ""}`
        : `Left out of the receipt, ${n(ficheros.length + resto, "file", "files")} not committed to git:\n  ${ficheros.join("\n  ")}${resto ? `\n  and ${resto} more` : ""}`,
    esperando: (nombre) =>
      es ? `Otro CI está usando Docker: ${nombre}. Este empieza cuando acabe.` : `Another CI is using Docker: ${nombre}. This one starts when it finishes.`,
    turnoAgotado: (nombre, minutos) =>
      es
        ? `${nombre} sigue usando Docker después de ${minutos} minutos de espera. No se ha copiado nada: la orden se puede repetir cuando acabe.`
        : `${nombre} is still using Docker after waiting ${minutos} minutes. Nothing was copied: the command can be repeated when it finishes.`,
    copiando: (uc, commit) => (es ? `${uc}: el CI entero en una copia limpia del commit ${commit}` : `${uc}: the whole CI in a clean copy of commit ${commit}`),
    vecino: (nombre, rama, commit) =>
      es ? `  Al lado, ${nombre}: ${rama ? `rama ${rama}` : "sin rama"}, commit ${commit}` : `  Next to it, ${nombre}: ${rama ? `branch ${rama}` : "no branch"}, commit ${commit}`,
    sinBorrar: (carpeta) => (es ? `No se pudo borrar la copia: ${carpeta}` : `The copy could not be deleted: ${carpeta}`),
    sinPasada: (motivo) => (es ? `No hay recibo: no se pudo pasar el CI en la copia (${motivo})` : `No receipt: the CI could not run in the copy (${motivo})`),
    parado: es ? "Parado: el CI no sigue, la copia está borrada y no hay recibo." : "Stopped: the CI is not running, the copy is deleted and there is no receipt.",
    ciCortado: (estado) =>
      es
        ? `No hay recibo: el CI se cortó sin terminar o no pasó todos sus bloques. Sus registros: ${estado}`
        : `No receipt: the CI was cut short or did not run all its blocks. Its logs: ${estado}`,

    // El resultado.
    informeIlegible: (nombre) => (es ? `El informe ${nombre} no se entiende y no cuenta.` : `The report ${nombre} cannot be understood and does not count.`),
    criterio: ({ id, result, scenarios }) => {
      const que = { passed: es ? "pasa" : "passes", failed: es ? "falla" : "fails", no_test: es ? "sin prueba" : "no test" }[result];
      const cuantos = scenarios.length ? ` · ${es ? n(scenarios.length, "escenario", "escenarios") : n(scenarios.length, "scenario", "scenarios")}` : "";
      return [`${id} ${que}${cuantos}`, ...scenarios.filter((s) => s.result === "failed").map((s) => `  ✘ ${s.name}`)].join("\n");
    },
    enRojo: (bloques, estado) =>
      es
        ? `Bloques que fallaron: ${bloques.join(", ") || "ninguno, pero el CI terminó en rojo"}\n  Sus registros: ${estado}`
        : `Blocks that failed: ${bloques.join(", ") || "none, but the CI ended in red"}\n  Their logs: ${estado}`,
    resumen: (uc, result, commit, segundos) =>
      es
        ? `${result === "green" ? "✓" : "✘"} ${uc}: CI en ${result === "green" ? "verde" : "rojo"} en el commit ${commit}, en ${tiempo(segundos)}`
        : `${result === "green" ? "✓" : "✘"} ${uc}: CI ${result === "green" ? "green" : "red"} at commit ${commit}, in ${tiempo(segundos)}`,

    // El envío.
    enviado: (uc, commit) => (es ? `✓ Recibo de ${uc} firmado y enviado (commit ${commit})` : `✓ Receipt of ${uc} signed and sent (commit ${commit})`),
    rechazado: (uc, commit, motivo, codigo) =>
      es ? `El servidor no admite el recibo de ${uc} (commit ${commit}): ${motivo} [${codigo}]` : `The server does not accept the receipt of ${uc} (commit ${commit}): ${motivo} [${codigo}]`,
    sinEnviar: (motivo) =>
      es
        ? `El recibo está firmado y guardado, pero no se pudo enviar: ${motivo}\n  Se manda con: specbox recibo enviar`
        : `The receipt is signed and saved, but could not be sent: ${motivo}\n  To send it: specbox recibo enviar`,
    nadaPendiente: es ? "No hay recibos pendientes de enviar." : "There are no receipts waiting to be sent.",
  };
}

/** UC-16001 — los textos de `specbox actualizar`. */
function textosActualizar(es) {
  const ancho = 20;
  const etiqueta = es
    ? {
      copia: "Copia del engine", extension: "Extensión de VSCode", cli: "CLI instalada", proyecto: "Hooks del proyecto",
      skills: "Skills", hooks: "Hooks", e2e: "Sensores e2e", cambiados: "Ficheros cambiados",
      changelog: "Changelog", informe: "Informe", proyectos: "Proyectos",
    }
    : {
      copia: "Engine copy", extension: "VSCode extension", cli: "Installed CLI", proyecto: "Project hooks",
      skills: "Skills", hooks: "Hooks", e2e: "E2E sensors", cambiados: "Changed files",
      changelog: "Changelog", informe: "Report", proyectos: "Projects",
    };
  const fila = (clave, texto) => `  ${etiqueta[clave].padEnd(ancho)} ${texto}`;
  const n = (k, uno, varios) => `${k} ${k === 1 ? uno : varios}`;
  // «+N ~N −N»: lo cambiado solo si hay algo, para que «añade una y retira otra» diga «+1 −1».
  const resumen = (c) => `+${c.anadidas.length}${c.cambiadas.length ? ` ~${c.cambiadas.length}` : ""} −${c.retiradas.length}`;
  return {
    etiqueta,
    fila,
    sinUltima: es
      ? "SpecBox: no se pudo saber la última versión publicada (sin red, o npm y GitHub no responden). No se ha tocado nada."
      : "SpecBox: could not find out the latest published version (offline, or npm and GitHub do not answer). Nothing was touched.",
    noSePudoUsar: (v) =>
      es
        ? `SpecBox: no se pudo usar la ${v} con npx (sigue saliendo una versión anterior). Prueba: npx -y specbox@${v} actualizar`
        : `SpecBox: could not use ${v} with npx (an older version still answers). Try: npx -y specbox@${v} update`,
    cabecera: ({ version, npm, etiqueta: tag, orden, desde }) =>
      es
        ? `SpecBox ${version} es la última publicada (npm ${npm ?? "—"} · etiqueta ${tag ? `v${tag}` : "—"}) · orden ${orden}${desde ? ` (relanzada desde ${desde})` : ""}`
        : `SpecBox ${version} is the latest published (npm ${npm ?? "—"} · tag ${tag ? `v${tag}` : "—"}) · command ${orden}${desde ? ` (relaunched from ${desde})` : ""}`,
    estado: (p, clave) => {
      if (clave === "cli" && p.accion === "no_instalada") return es ? "no instalada con npm" : "not installed with npm";
      // UC-16007: sin `code` en el PATH no se puede saber si está: se dice cómo ponerla.
      if (clave === "extension" && p.sinCode && p.accion === "no_instalada") {
        return es
          ? "no instalada, o falta la orden code en el PATH (en VSCode: «Shell Command: Install 'code' command in PATH»)"
          : "not installed, or the code command is not in PATH (in VSCode: «Shell Command: Install 'code' command in PATH»)";
      }
      switch (p.accion) {
        case "actualizar":
          return `${p.antes ?? "—"} → ${p.despues}`;
        case "al_dia":
          return p.antes && p.antes !== p.despues
            ? es ? `${p.antes} (al día con ${p.despues})` : `${p.antes} (up to date with ${p.despues})`
            : es ? `${p.despues} (al día)` : `${p.despues} (up to date)`;
        case "mas_nueva":
          return es ? `${p.antes} (más nueva que la publicada: no se baja)` : `${p.antes} (newer than the published one: never downgraded)`;
        case "no_gestionada":
          return es
            ? "es un enlace a otra carpeta: no es la copia gestionada y no se toca"
            : "is a link to another folder: not the managed copy, left alone";
        case "no_specbox":
          return es ? "no es un proyecto SpecBox" : "not a SpecBox project";
        case "engine":
          return es ? "es el repo del engine: sus hooks son la fuente y no se tocan" : "it is the engine repo: its hooks are the source and are left alone";
        case "settings_invalido":
          return es
            ? ".claude/settings.json no es un JSON válido: el proyecto no se toca"
            : ".claude/settings.json is not valid JSON: the project is left alone";
        default:
          return es ? "no instalada" : "not installed";
      }
    },
    /** UC-16002 — lo que se hizo con cada pieza. */
    resultado(p, clave) {
      const orden = p.orden ? (es ? `; ejecuta ${p.orden}` : `; run ${p.orden}`) : "";
      switch (p.estado) {
        case "movida":
        case "actualizada":
          return `${p.antes ?? "—"} → ${p.despues}`;
        case "bloqueada":
          return es
            ? `${p.antes}: no se mueve, tiene cambios locales en: ${p.ficheros.join(", ")}`
            : `${p.antes}: not moved, it has local changes in: ${p.ficheros.join(", ")}`;
        case "sin_permisos":
          return es ? `${p.antes}: sin permisos para instalar${orden}` : `${p.antes}: no permission to install${orden}`;
        case "orden":
          return es ? `${p.antes ?? "—"}: no se pudo instalar${orden}` : `${p.antes ?? "—"}: could not install${orden}`;
        case "desde_extension":
          return es ? `${p.antes} → ${p.objetivo}: la pone al día VSCode` : `${p.antes} → ${p.objetivo}: VSCode updates it`;
        case "no_specbox":
          return es
            ? "no es un proyecto SpecBox: solo se ha actualizado la máquina"
            : "not a SpecBox project: only the machine was updated";
        case "engine":
          return es ? "es el repo del engine: sus hooks son la fuente y no se tocan" : "it is the engine repo: its hooks are the source and are left alone";
        case "error": {
          const motivo = {
            no_cambio: es ? ` tras moverla a ${p.objetivo}` : ` after moving it to ${p.objetivo}`,
            sin_etiqueta: es ? ` (no se encuentra la etiqueta v${p.objetivo})` : ` (tag v${p.objetivo} not found)`,
            git: es ? " (git no responde)" : " (git does not answer)",
          }[p.motivo] ?? (p.detalle ? ` (${p.detalle})` : "");
          return `error: ${es ? "sigue en" : "still on"} ${p.despues ?? p.antes ?? "—"}${motivo}${orden}`;
        }
        default:
          return this.estado({ ...p, despues: p.objetivo ?? p.despues }, clave);
      }
    },
    skills: (c, plan) => {
      const partes = [resumen(c)];
      if (c.anadidas.length) partes.push(`${es ? "añadir" : "add"}: ${c.anadidas.join(", ")}`);
      if (c.cambiadas.length) partes.push(`${es ? "cambiar" : "change"}: ${c.cambiadas.join(", ")}`);
      if (c.retiradas.length) partes.push(`${es ? "retirar" : "retire"}: ${c.retiradas.join(", ")}`);
      const sinEnlace = plan.enlazar.filter((s) => !c.anadidas.includes(s));
      if (sinEnlace.length) partes.push(`${es ? "sin enlazar hasta hoy" : "never linked until now"}: ${sinEnlace.join(", ")}`);
      if (plan.ocupadas.length) partes.push(`${es ? "nombre ocupado, no se toca" : "name taken, left alone"}: ${plan.ocupadas.join(", ")}`);
      return partes.join(" · ");
    },
    /** UC-16002 — lo que se hizo en la carpeta de skills. */
    skillsHechas: (s) => {
      const partes = [resumen(s)];
      const lista = (nombres, esTxt, enTxt) => nombres.length && partes.push(`${es ? esTxt : enTxt}: ${nombres.join(", ")}`);
      lista(s.enlazadas, "enlazadas", "linked");
      lista(s.copiadas, "copiadas", "copied");
      lista(s.renovadas, "renovadas", "renewed");
      lista(s.quitadas, "quitadas", "removed");
      lista(s.ocupadas, "nombre ocupado, no se toca", "name taken, left alone");
      lista(s.fallos.map((f) => f.nombre), "no se pudo", "failed");
      return partes.join(" · ");
    },
    /** UC-16004 — los nombres de las skills añadidas, cambiadas y retiradas (para el .md). */
    skillsNombres: (c) =>
      [
        [c.anadidas, es ? "añadidas" : "added"],
        [c.cambiadas, es ? "cambiadas" : "changed"],
        [c.retiradas, es ? "retiradas" : "retired"],
      ]
        .filter(([lista]) => lista?.length)
        .map(([lista, nombre]) => `- ${nombre}: ${lista.join(", ")}`),
    sinSkills: (copia) =>
      copia?.accion === "no_gestionada"
        ? es ? "la copia no es la gestionada: las skills no se tocan" : "not the managed copy: skills are not touched"
        : es ? "sin copia gestionada: las skills no se tocan" : "no managed copy: skills are not touched",
    hooks: (h, condicional) => {
      const partes = [];
      partes.push(es ? `${h.escribir.length} ${condicional ? "se escribirían" : "escritos"}` : `${h.escribir.length} ${condicional ? "would be written" : "written"}`);
      if (h.conservar.length)
        partes.push(es
          ? n(h.conservar.length, condicional ? "retocado se conservaría" : "retocado se conserva", condicional ? "retocados se conservarían" : "retocados se conservan") + " (.new)"
          : n(h.conservar.length, condicional ? "changed hook would be kept" : "changed hook kept", condicional ? "changed hooks would be kept" : "changed hooks kept") + " (.new)");
      if (h.newRenovados?.length)
        partes.push(es
          ? `${condicional ? ".new que se renovaría" : ".new renovado"}: ${h.newRenovados.join(", ")}`
          : `${condicional ? ".new to be renewed" : ".new renewed"}: ${h.newRenovados.join(", ")}`);
      if (h.retirados.length)
        partes.push(es
          ? `${n(h.retirados.length, "ya no se publica", "ya no se publican")}: no se ha borrado (${h.retirados.join(", ")})`
          : `${n(h.retirados.length, "no longer published", "no longer published")}: not deleted (${h.retirados.join(", ")})`);
      const s = h.settings;
      const ajustes = s.anadir + s.reescribir + s.quitar + s.realinear;
      if (ajustes) partes.push(es ? `${ajustes} registros de settings.json` : `${ajustes} settings.json registrations`);
      if (h.resultado?.settings_backup)
        partes.push(es ? `copia de la configuración en ${h.resultado.settings_backup}` : `settings backup in ${h.resultado.settings_backup}`);
      return partes.join(" · ");
    },
    /** UC-16003 — los sensores de pantalla de la e2e. */
    e2e: (e, condicional) => {
      const partes = [es
        ? n(e.escribir.length, condicional ? "se escribiría" : "escrito", condicional ? "se escribirían" : "escritos")
        : n(e.escribir.length, condicional ? "would be written" : "written", condicional ? "would be written" : "written")];
      if (e.conservar.length)
        partes.push(es
          ? n(e.conservar.length, condicional ? "retocado se conservaría" : "retocado se conserva", condicional ? "retocados se conservarían" : "retocados se conservan") + " (.new)"
          : n(e.conservar.length, condicional ? "changed sensor would be kept" : "changed sensor kept", condicional ? "changed sensors would be kept" : "changed sensors kept") + " (.new)");
      return partes.join(" · ");
    },
    cambiados: (lista, max = Infinity) => {
      if (!lista.length) return es ? "ninguno" : "none";
      const resto = lista.length - Math.min(max, lista.length);
      return `${lista.slice(0, max).join(", ")}${resto ? (es ? ` y ${resto} más` : ` and ${resto} more`) : ""}`;
    },
    /** UC-16004 — los títulos del changelog entre las dos versiones. */
    changelog(c, max = Infinity) {
      if (!c.disponible) return this.changelogNoDisponible;
      if (!c.titulos.length) return es ? `sin títulos entre ${c.desde} y ${c.hasta}` : `no titles between ${c.desde} and ${c.hasta}`;
      const resto = c.titulos.length - Math.min(max, c.titulos.length);
      const vistos = c.titulos.slice(0, max).map((x) => `${x.version}${x.nombre ? ` «${x.nombre}»` : ""}`).join(" · ");
      return `${vistos}${resto ? (es ? ` y ${resto} más` : ` and ${resto} more`) : ""}`;
    },
    changelogNoDisponible: es ? "changelog no disponible" : "changelog not available",
    /** UC-16004 — lo que queda en manos de la persona. */
    pendiente: (p) => {
      switch (p.tipo) {
        case "recargar_skills":
          return es
            ? "Ejecuta /reload-skills en las sesiones abiertas de Claude Code, o abre una sesión nueva si una skill o un hook no aparece."
            : "Run /reload-skills in open Claude Code sessions, or open a new session if a skill or hook does not show up.";
        case "recargar_vscode":
          return es ? "Recarga VSCode (Developer: Reload Window) para usar la extensión nueva." : "Reload VSCode (Developer: Reload Window) to use the new extension.";
        case "extension_en_vscode":
          return es ? "VSCode pone al día la extensión: recarga la ventana cuando te lo pida." : "VSCode updates the extension: reload the window when it asks.";
        case "instalar_extension":
          return es ? `Instala la extensión: ${p.orden}` : `Install the extension: ${p.orden}`;
        case "instalar_cli":
          return es ? `Instala la CLI: ${p.orden}` : `Install the CLI: ${p.orden}`;
        case "copia_con_cambios":
          return es
            ? `La copia del engine tiene cambios locales: deshazlos o guárdalos (git -C "${p.ruta}" stash) y vuelve a lanzar specbox actualizar.`
            : `The engine copy has local changes: undo or save them (git -C "${p.ruta}" stash) and run specbox update again.`;
        case "copia_error":
          return es
            ? `La copia del engine no se pudo mover: mira git -C "${p.ruta}" status y vuelve a lanzar specbox actualizar.`
            : `The engine copy could not be moved: check git -C "${p.ruta}" status and run specbox update again.`;
        case "settings_invalido":
          return es
            ? "Arregla .claude/settings.json (no es JSON válido) y vuelve a lanzar specbox actualizar."
            : "Fix .claude/settings.json (it is not valid JSON) and run specbox update again.";
        case "abrir_pr": {
          const nombres = (p.proyectos ?? [p.proyecto]).join(", ");
          return es
            ? `Abre una PR en ${nombres} con los ficheros cambiados (la orden no hace commits).`
            : `Open a PR in ${nombres} with the changed files (the command makes no commits).`;
        }
        case "subir_rama":
          return es
            ? `Sube la rama ${p.rama} y abre su PR en: ${p.proyectos.join(", ")} (no se ha subido nada).`
            : `Push the ${p.rama} branch and open its PR in: ${p.proyectos.join(", ")} (nothing was pushed).`;
        case "commit_fallido":
          return es
            ? `El commit falló en ${p.proyectos.map((x) => x.nombre).join(", ")}: los cambios quedan en su rama sin commit.`
            : `The commit failed in ${p.proyectos.map((x) => x.nombre).join(", ")}: the changes are left uncommitted on its branch.`;
        case "proyectos_saltados":
          return es
            ? `Se saltaron ${p.proyectos.map((x) => x.nombre).join(", ")}: mira el motivo y vuelve a lanzar la orden.`
            : `${p.proyectos.map((x) => x.nombre).join(", ")} were skipped: check why and run the command again.`;
        default:
          return p.tipo;
      }
    },
    /** UC-16005 — una línea por proyecto. */
    filaProyecto: (nombre, texto) => `  ${nombre.padEnd(ancho)} ${texto}`,
    proyecto(p, hecho, max = Infinity) {
      const fs = p.ficheros ?? [];
      const ficheros = `${fs.slice(0, max).join(", ")}${fs.length > max ? (es ? ` y ${fs.length - max} más` : ` and ${fs.length - max} more`) : ""}`;
      const motivo = {
        no_existe: es ? "la carpeta no existe" : "the folder does not exist",
        settings_invalido: es ? ".claude/settings.json no es JSON válido" : ".claude/settings.json is not valid JSON",
        cambios_sin_commit: es ? `cambios sin commit en ${ficheros}` : `uncommitted changes in ${ficheros}`,
        otra_rama: es
          ? `está en la rama ${p.actual ?? "—"}, no en ${p.principal ?? "main"} (--rama sale de la principal)`
          : `it is on branch ${p.actual ?? "—"}, not ${p.principal ?? "main"} (--branch starts from the main one)`,
        cambios_ajenos: es
          ? `tiene cambios sin commit (${(p.ficheros ?? []).length}) y --rama necesita la copia limpia`
          : `it has uncommitted changes (${(p.ficheros ?? []).length}) and --branch needs a clean copy`,
        rama_existe: es ? `la rama ${p.rama?.nombre} ya existe (fusiónala o bórrala antes)` : `the ${p.rama?.nombre} branch already exists (merge or delete it first)`,
        sin_git: es ? "no es un repo git (--rama lo necesita)" : "not a git repo (--branch needs one)",
        es_el_engine: es ? "es el repo del engine: sus hooks son la fuente" : "it is the engine repo: its hooks are the source",
        git: es ? `git: ${p.detalle}` : `git: ${p.detalle}`,
      }[p.motivo] ?? p.motivo;
      const objetivo = p.objetivo ?? p.despues;
      switch (p.estado) {
        case "actualizado": {
          const n = p.cambiados?.length ?? 0;
          const ficheros = es ? `${n} fichero${n === 1 ? "" : "s"}` : `${n} file${n === 1 ? "" : "s"}`;
          const rama = p.rama?.commit ? (es ? ` · rama ${p.rama.nombre} (${p.rama.commit}, sin subir)` : ` · branch ${p.rama.nombre} (${p.rama.commit}, not pushed)`) : "";
          return `${p.antes ?? "—"} → ${p.despues} · ${ficheros}${rama}`;
        }
        case "actualizar":
          return `${p.antes ?? "—"} → ${objetivo}`;
        case "al_dia":
          return p.antes && objetivo && p.antes !== objetivo
            ? es ? `${p.antes} (al día con ${objetivo})` : `${p.antes} (up to date with ${objetivo})`
            : es ? `${p.antes} (al día)` : `${p.antes} (up to date)`;
        case "no_specbox":
          return es ? "no es un proyecto SpecBox" : "not a SpecBox project";
        case "error":
          return es
            ? `el commit falló (${p.detalle}): los cambios quedan en la rama ${p.rama?.nombre} sin commit`
            : `the commit failed (${p.detalle}): the changes are left uncommitted on ${p.rama?.nombre}`;
        default:
          return `${hecho ? (es ? "saltado" : "skipped") : es ? "se saltaría" : "would be skipped"}: ${motivo}`;
      }
    },
    resumenProyectos: (lista, todas, hecho) => {
      const cuenta = (estados) => lista.filter((p) => estados.includes(p.estado)).length;
      // En español, «1 saltado» y «2 saltados»; en inglés no cambia.
      const n = (estados, uno, varios) => {
        const c = cuenta(estados);
        return [c, es && c !== 1 ? varios : uno];
      };
      const partes = [
        hecho ? n(["actualizado", "actualizar"], es ? "actualizado" : "updated", "actualizados") : [cuenta(["actualizado", "actualizar"]), es ? "por actualizar" : "to update"],
        [cuenta(["al_dia"]), es ? "al día" : "up to date"],
        hecho ? n(["saltado"], es ? "saltado" : "skipped", "saltados") : n(["saltado"], es ? "se saltaría" : "would be skipped", "se saltarían"),
        [cuenta(["error"]), es ? "con error" : "with errors"],
        [cuenta(["no_specbox"]), es ? "sin SpecBox" : "without SpecBox"],
      ].filter(([n]) => n > 0).map(([n, txt]) => `${n} ${txt}`);
      const deTodas = todas
        ? es
          ? ` (de ${todas.conocidas} carpetas que conoce Claude Code${todas.no_existen ? `; ${todas.no_existen} ya no existe${todas.no_existen === 1 ? "" : "n"}` : ""})`
          : ` (of ${todas.conocidas} folders Claude Code knows${todas.no_existen ? `; ${todas.no_existen} no longer exist${todas.no_existen === 1 ? "s" : ""}` : ""})`
        : "";
      return `${lista.length}${partes.length ? `: ${partes.join(" · ")}` : ""}${deTodas}`;
    },
    masProyectos: (n, hecho) =>
      `  ${es ? `y ${n} más` : `and ${n} more`}: ${hecho ? (es ? "ver el informe" : "see the report") : es ? "--json los lista todos" : "--json lists them all"}`,
    sinSatelites: es
      ? "SpecBox: esta carpeta no declara satélites (multirepo.satellites en .claude/settings.local.json): --satelites es para el orquestador. No se ha tocado nada."
      : "SpecBox: this folder declares no satellites (multirepo.satellites in .claude/settings.local.json): --satellites is for the orchestrator. Nothing was touched.",
    mdColumnasProyecto: es ? ["Proyecto", "Antes", "Después", "Resultado"] : ["Project", "Before", "After", "Result"],
    teQueda: es ? "Te queda:" : "Left to you:",
    teQuedaNada: es ? "Te queda: nada, todo al día." : "Left to you: nothing, all up to date.",
    mdTitulo: (inf) => `SpecBox ${inf.de ?? "—"} → ${inf.a}${inf.modo === "comprobar" ? (es ? " (comprobación)" : " (check)") : ""}`,
    mdSubtitulo: (inf) =>
      es
        ? `${inf.fecha} · orden ${inf.orden_version}${inf.relanzada_desde ? ` (relanzada desde ${inf.relanzada_desde})` : ""}`
        : `${inf.fecha} · command ${inf.orden_version}${inf.relanzada_desde ? ` (relaunched from ${inf.relanzada_desde})` : ""}`,
    mdPiezas: es ? "Piezas" : "Pieces",
    mdColumnas: es ? ["Pieza", "Antes", "Después", "Resultado"] : ["Piece", "Before", "After", "Result"],
    pieComprobar: es ? "Comprobación: no se ha tocado nada." : "Check only: nothing was touched.",
    enMarcha: es
      ? "SpecBox: ya hay una actualización en marcha. Espera a que acabe (su cerrojo caduca a los 10 minutos). No se ha tocado nada."
      : "SpecBox: an update is already running. Wait for it to finish (its lock expires after 10 minutes). Nothing was touched.",
  };
}
