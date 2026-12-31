/**
 * Los accesos que necesita un bloque (UC-17802): si están en este equipo, cómo se da cada uno y desde cuándo se ven bien.
 *
 * Nada de lo que viene escrito en el bloque se lanza: cada clase sabe a qué programa preguntar, con los argumentos en una lista y
 * sin terminal, y `como` solo se enseña. Lo que contesta un programa puede llevar una clave: se mira lo justo, y ni se enseña ni se
 * guarda, tampoco al fallar.
 */
import { execFile } from "node:child_process";
import { accessSync, constants, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { userInfo } from "node:os";
import { dirname, join } from "node:path";
import { UC, enUnaLinea, esTexto, lista, opcional } from "./bloque-datos.mjs";

const HORA = 3_600_000;
const TOPE_MS = 20_000; // para cada acceso, lance los programas que lance

// ── Cómo tiene que ser cada campo ──────────────────────────────────────

const es = (patron) => (v) => typeof v === "string" && patron.test(v);
/** Con un salto de línea o un carácter de control no cabe en una tabla ni se puede citar para una terminal. */
const enLinea = (v) => esTexto(v) && !/[\p{Cc}\u2028\u2029]/u.test(v);
/** Un parámetro con nombre de clave y algo dentro: `?token=…`, `&api_key=…`. */
const CLAVE_EN_LA_CONSULTA = /[?&#]([\w.-]*[_.-])?(token|key|apikey|secret|password|passwd|pwd|clave|signature|sig)=[^&#\s]/i;
/** Un enlace o una orden. Con un usuario, una contraseña o una clave en una dirección, no: se verían en la página. */
const sinClave = (v) => {
  if (!enLinea(v) || /:[\\/]+[^\s\\/?#]*@/.test(v) || CLAVE_EN_LA_CONSULTA.test(v)) return false;
  const { username, password } = URL.canParse(v) ? new URL(v) : {};
  return !username && !password;
};
const direccion = (v) => sinClave(v) && URL.canParse(v) && ["http:", "https:"].includes(new URL(v).protocol);
const CUENTA = /^[A-Za-z0-9][\w-]{0,99}$/;

// ── El llavero de cada sistema ─────────────────────────────────────────

const citar = (v) => `'${v.replaceAll("'", "'\\''")}'`;
/** Para PowerShell, donde también cierran las comillas tipográficas. Lo que no las necesita va sin ellas: así vale también en cmd. */
const citarEnWindows = (v) => (/^[\w.@+-]+$/.test(v) ? v : `'${v.replace(/['\u2018-\u201b]/g, "$&$&")}'`);
const enGVariant = (v) => `'${v.replace(/[\\']/g, "\\$&")}'`;

/** En cada uno, cómo se mira si la entrada está, sin pedir nunca su valor, y la orden que la guarda, que lo pide al ejecutarla. */
const LLAVEROS = {
  darwin: {
    esta: async ({ servicio, cuenta }, { lanzar }) =>
      (await lanzar("security", ["find-generic-password", "-s", servicio, ...(cuenta ? ["-a", cuenta] : [])])).bien,
    guardar: ({ servicio, cuenta }) => `security add-generic-password -U -s ${citar(servicio)} -a ${cuenta ? citar(cuenta) : '"$USER"'} -w`,
  },
  linux: {
    // secret-tool enseña la clave al buscarla. Esta llamada solo dice dónde está, y sale con 0 aunque no haya ninguna.
    esta: async ({ servicio, cuenta }, { lanzar }) => {
      const atributos = `{'service': ${enGVariant(servicio)}${cuenta ? `, 'account': ${enGVariant(cuenta)}` : ""}}`;
      const { bien, dice } = await lanzar("gdbus", [
        "call", "--session", "--dest", "org.freedesktop.secrets", "--object-path", "/org/freedesktop/secrets",
        "--method", "org.freedesktop.Secret.Service.SearchItems", atributos,
      ]);
      return bien && dice.includes("'/org/freedesktop/secrets/");
    },
    guardar: ({ nombre, servicio, cuenta }) =>
      `secret-tool store --label=${citar(nombre)} service ${citar(servicio)}${cuenta ? ` account ${citar(cuenta)}` : ""}`,
  },
  win32: {
    // Sale con 0 también sin ninguna: entonces lo dice entre asteriscos, en el idioma del equipo.
    esta: async ({ servicio }, { lanzar }) => {
      const { bien, dice } = await lanzar("cmdkey", [`/list:${servicio}`]);
      return bien && !/^\s*\*.*\*\s*$/m.test(dice);
    },
    guardar: ({ servicio, cuenta }) => `cmdkey /generic:${citarEnWindows(servicio)} /user:${cuenta ? citarEnWindows(cuenta) : "$Env:USERNAME"} /pass`,
  },
};
const llaveroDe = (platform) => LLAVEROS[platform] ?? LLAVEROS.linux;

// ── Las clases ─────────────────────────────────────────────────────────

const DOCKER = { darwin: "open -a Docker", win32: 'Start-Process "$Env:ProgramFiles\\Docker\\Docker\\Docker Desktop.exe"' };
/** Con una de estas, Claude no usa la suscripción, aunque la sesión esté abierta. */
const OTRO_PAGO = ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_USE_BEDROCK", "CLAUDE_CODE_USE_VERTEX", "CLAUDE_CODE_USE_FOUNDRY"];
const otroPago = (env) => OTRO_PAGO.filter((variable) => env[variable]);
const conPerfil = ({ perfil }) => (perfil ? ["--profile", perfil] : []);

/**
 * Cada clase: `campos`, lo suyo y cómo tiene que ser; `comprobar`, si está (o { caduca }, si dice hasta cuándo); `dar`, los pasos para
 * darlo y, si hace falta, un aviso. Sin `comprobar`, solo lo puede decir la persona. `dura`: las horas que vale desde que se ve bien.
 */
export const CLASES = {
  llavero: {
    campos: { servicio: enLinea, cuenta: opcional(enLinea), como: opcional(sinClave) },
    comprobar: (a, equipo) => llaveroDe(equipo.platform).esta(a, equipo),
    dar: (a, { platform }) => ({ pasos: [a.como, llaveroDe(platform).guardar(a)] }),
  },
  variable: {
    campos: { variable: es(/^[A-Za-z_]\w{0,127}$/), como: sinClave },
    comprobar: (a, { env }) => Boolean(env[a.variable]),
    dar: (a) => ({ pasos: [a.como] }),
  },
  github: {
    campos: { repo: es(/^[A-Za-z0-9][\w-]{0,99}\/(?!\.{1,2}$)[\w.-]{1,100}$/), cuenta: opcional(es(CUENTA)) },
    comprobar: async (a, { lanzar }) => {
      const { bien, dice } = await lanzar("gh", ["api", `repos/${a.repo}`, "--jq", ".permissions.push"]);
      return bien && dice === "true";
    },
    dar: async ({ repo, cuenta }, { lanzar }) => {
      const { bien, dice: activa } = await lanzar("gh", ["api", "user", "--jq", ".login"]);
      if (!bien || !CUENTA.test(activa)) return { pasos: ["gh auth login"] };
      if (cuenta && cuenta.toLowerCase() !== activa.toLowerCase()) return { pasos: [`gh auth switch --user ${cuenta}`], aviso: ["otraCuenta", activa, cuenta] };
      return { pasos: [`https://github.com/${repo}/settings/access`], aviso: ["noSube", activa, repo] };
    },
  },
  aws: {
    campos: { perfil: opcional(es(/^[A-Za-z0-9_][\w.@+-]{0,63}$/)), dura_horas: opcional((v) => typeof v === "number" && v >= 1 && v <= 36) },
    dura: ({ dura_horas: horas = 12 }) => horas,
    comprobar: async (a, { lanzar }) => (await lanzar("aws", ["sts", "get-caller-identity", ...conPerfil(a)])).bien,
    dar: async (a, { lanzar }) => {
      for (const dato of ["sso_session", "sso_start_url"]) {
        const { bien, dice } = await lanzar("aws", ["configure", "get", dato, ...conPerfil(a)]);
        if (bien && dice) return { pasos: [["aws sso login", ...conPerfil(a)].join(" ")] };
      }
      return { pasos: [["aws login", ...conPerfil(a)].join(" ")] };
    },
  },
  claude: {
    campos: {},
    comprobar: async (a, { lanzar, env }) => {
      if (otroPago(env).length) return false;
      const { bien, dice } = await lanzar("claude", ["auth", "status"]);
      if (!bien) return false;
      const sesion = JSON.parse(dice); // si no es un JSON, no está: el error, que copia el texto, no sale de aquí
      return Boolean(sesion.loggedIn) && ["claude.ai", "oauth_token"].includes(sesion.authMethod) && { caduca: sesion.loginExpiresAt };
    },
    dar: (a, { env, platform }) => {
      const sobran = otroPago(env);
      if (!sobran.length) return { pasos: ["claude auth login"] };
      const quitar = platform === "win32" ? `Remove-Item ${sobran.map((v) => `Env:${v}`).join(", ")}` : `unset ${sobran.join(" ")}`;
      return { pasos: [quitar], aviso: ["otroPago", sobran] };
    },
  },
  docker: {
    campos: {},
    comprobar: async (a, { lanzar }) => {
      const { bien, dice } = await lanzar("docker", ["info", "--format", "{{.ServerVersion}}"]);
      return bien && dice !== "";
    },
    dar: (a, { platform }) => ({ pasos: [DOCKER[platform] ?? "sudo systemctl start docker"] }),
  },
  programa: {
    campos: { programa: es(/^[A-Za-z0-9][\w.+-]{0,63}$/), como: sinClave },
    comprobar: (a, { env, platform }) => enElPath(a.programa, env, platform),
    dar: (a) => ({ pasos: [a.como] }),
  },
  web: {
    campos: { url: direccion, como: opcional(sinClave) },
    comprobar: async (a, { pedir }) => {
      const respuesta = await pedir(a.url);
      respuesta?.body?.cancel().catch(() => {}); // solo interesa el código
      return respuesta?.status < 500;
    },
    dar: (a) => ({ pasos: [a.como ?? a.url] }),
  },
  a_mano: { campos: { como: sinClave }, dar: (a) => ({ pasos: [a.como] }) },
};

/** Los que ningún programa puede comprobar: su `id`. */
export const losDeLaPersona = (accesos) => accesos.filter((a) => !CLASES[a.clase].comprobar).map((a) => a.id);

/** Si ese programa está en el PATH y se puede ejecutar. Se busca y no se lanza: a saber qué hace sin argumentos. */
function enElPath(programa, env, platform) {
  const enWindows = platform === "win32";
  const variable = (nombre) => env[Object.keys(env).find((k) => (enWindows ? k.toUpperCase() : k) === nombre)] ?? "";
  const finales = enWindows ? ["", ...(variable("PATHEXT") || ".COM;.EXE;.BAT;.CMD").split(";")] : [""];
  return variable("PATH").split(enWindows ? ";" : ":").filter(Boolean)
    .some((carpeta) => finales.some((final) => sePuedeEjecutar(join(carpeta, `${programa}${final}`))));
}

function sePuedeEjecutar(ruta) {
  try {
    accessSync(ruta, constants.X_OK);
    return statSync(ruta).isFile();
  } catch {
    return false;
  }
}

// ── Lo que está mal escrito ────────────────────────────────────────────

const id = es(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/);
const claseDe = (a) => (typeof a.clase === "string" && Object.hasOwn(CLASES, a.clase) ? CLASES[a.clase] : undefined);

/** Lo que falta o no vale en los accesos. Nunca dice el valor de un campo, que puede ser una clave: solo una clase o un caso que lo parezcan. */
export function problemasDeLosAccesos(bloque, ucs, t) {
  const todos = lista(bloque.accesos).map((a) => (a && typeof a === "object" ? a : {}));
  const comunes = { id, nombre: enLinea, casos: (v) => v === "todos" || (lista(v).length > 0 && v.every((uc) => typeof uc === "string")) };
  return todos.flatMap((a, i) => {
    const quien = id(a.id) ? t.c(a.id) : i + 1;
    const clase = claseDe(a);
    const campos = { ...comunes, ...clase?.campos };
    const deMas = clase ? Object.keys(a).filter((k) => k !== "clase" && !Object.hasOwn(campos, k)) : [];
    return [
      ...Object.keys(campos).filter((campo) => !campos[campo](a[campo])).map((campo) => t.campo(quien, campo)),
      ...(clase ? [] : [t.sinClase(quien, es(/^[a-z_]{1,30}$/i)(a.clase) ? a.clase : null, Object.keys(CLASES))]),
      ...deMas.map((campo) => t.deMas(quien, campo, a.clase)),
      ...lista(a.casos).filter((uc) => !ucs.includes(uc)).map((uc) => t.otroCaso(quien, es(UC)(uc) ? uc : null)),
      ...(id(a.id) && todos.findIndex((otro) => otro.id === a.id) < i ? [t.repetido(quien)] : []),
    ];
  });
}

// ── Mirar ──────────────────────────────────────────────────────────────

/** Lanza un programa de verdad. De un fallo solo sale su código: el Error lleva la orden entera y lo que escribió. */
const lanzarDeVerdad = (programa, args, { env, signal }) =>
  new Promise((resolve) => {
    const hijo = execFile(programa, args, { env, windowsHide: true }, (err, stdout) =>
      resolve({ status: err ? (err.code === "ENOENT" ? 127 : Number(err.code) || 1) : 0, stdout }));
    hijo.stdin?.end(); // si pregunta algo, que no se quede esperando
    signal.addEventListener("abort", () => {
      hijo.kill("SIGKILL");
      hijo.stdout?.destroy(); // la puede tener abierta otro programa que haya lanzado él
      hijo.stderr?.destroy();
    }, { once: true });
  });

/** `hacer(equipo)`, con un tope para todo lo que lance o pida: cuando se acaba, nada contesta y nada más se lanza. */
async function conTope({ ejecutar = lanzarDeVerdad, fetchImpl, env, platform = process.platform, topeMs = TOPE_MS }, hacer) {
  const corte = new AbortController();
  const { signal } = corte;
  const seAcabo = new Promise((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }));
  const esperar = async (pedir) => (signal.aborted ? undefined : Promise.race([(async () => pedir())().catch(() => undefined), seAcabo]));
  let noEsta;
  const equipo = {
    env,
    platform,
    lanzar: async (programa, args) => {
      const r = await esperar(() => ejecutar(programa, args, { env, signal }));
      if (r?.status === 127) noEsta = programa;
      return { bien: r?.status === 0, dice: String(r?.stdout ?? "").trim() };
    },
    pedir: (url) => esperar(() => fetchImpl(url, { redirect: "manual", signal })),
    /** Por qué no se ha podido saber, si ha sido por eso. */
    porque: () => (signal.aborted ? ["tarde"] : noEsta && ["noSeEncuentra", noEsta]),
  };
  const reloj = setTimeout(() => corte.abort(), topeMs);
  try {
    return await hacer(equipo);
  } finally {
    clearTimeout(reloj);
  }
}

const mirar = (a, deps) => conTope(deps, async (equipo) => {
  const { comprobar, dar } = CLASES[a.clase];
  const visto = await (async () => comprobar?.(a, equipo))().catch(() => false);
  if (visto) return { visto: true, caduca: visto.caduca };
  const { pasos, aviso } = await dar(a, equipo);
  return { visto: false, pasos: pasos.filter(Boolean), aviso: equipo.porque() ?? aviso };
});

/**
 * Mira todos a la vez y dice cómo está cada uno. `guardado`: el fichero de este equipo donde se apunta desde cuándo se ve cada uno;
 * `duracion`: las horas que va a tardar el bloque, si se sabe. Lo guardado se lee al final, sin esperar ya a nada: lo que la persona
 * apunte mientras tanto con --hecho cuenta y no se pierde.
 */
export async function comprobarAccesos(accesos, { guardado, duracion, ...deps }) {
  const mirados = await Promise.all(accesos.map((a) => mirar(a, deps)));
  return apuntar(guardado, (g) => accesos.map((a, i) => conLoGuardado(a, mirados[i], g, duracion)));
}

function conLoGuardado(a, { visto, caduca, pasos, aviso }, g, duracion) {
  const ahora = Date.now();
  const { comprobar, dura } = CLASES[a.clase];
  const dicho = (!comprobar && g.a_mano[a.id]) || null;
  const bien = comprobar ? visto : dicho !== null;
  const hasta = () => (dura ? Date.parse(g.vistos[a.id]) + dura(a) * HORA : new Date(caduca ?? NaN).getTime());
  if (bien) {
    // Si ya ha pasado lo que dura y sigue en pie, es otra sesión: se cuenta desde ahora.
    if (!g.vistos[a.id] || (dura && !(hasta() > ahora))) g.vistos[a.id] = new Date(ahora).toISOString();
    delete g.perdidos[a.id];
  } else if (g.vistos[a.id]) {
    delete g.vistos[a.id];
    g.perdidos[a.id] = new Date(ahora).toISOString();
  }
  const fin = bien ? hasta() : NaN;
  const antes = fin < ahora + duracion * HORA;
  const avisar = Number.isFinite(fin) && (duracion === undefined || antes);
  return {
    id: a.id, nombre: a.nombre, clase: a.clase, casos: a.casos, estado: bien ? "comprobado" : "pendiente",
    pasos: bien ? null : pasos, dicho, caduca: Number.isFinite(fin) ? new Date(fin).toISOString() : null, perdido: g.perdidos[a.id] ?? null,
    aviso: bien ? (avisar ? ["caduca", { cuando: fin, antes, comoMuyTarde: Boolean(dura) }] : null) : (aviso ?? null),
  };
}

/** Uno, como sale en --json. `t`: los textos de los accesos, en el idioma de quien lo va a leer. */
export const decirDeUno = ({ id: suyo, nombre, clase, casos, estado, pasos, caduca, aviso }, t) => ({
  id: suyo, nombre, clase, casos, estado, como: pasos?.join("\n") ?? null, caduca, aviso: aviso && t.avisos[aviso[0]](...aviso.slice(1)),
});

// ── Lo que se guarda en este equipo ────────────────────────────────────

/** Apunta lo que dice la persona de un acceso que ningún programa puede comprobar: que ya está (`hecho`) o que falta. */
export async function apuntarLoDicho({ hecho, falta }, { guardado, ...deps }) {
  const quien = hecho && (enUnaLinea((await conTope(deps, ({ lanzar }) => lanzar("git", ["config", "user.name"]))).dice) || usuario(deps.env));
  const cuando = new Date().toISOString();
  apuntar(guardado, (g) => {
    if (hecho) g.a_mano[hecho] = { quien, cuando };
    if (!falta) return;
    delete g.a_mano[falta];
    delete g.vistos[falta];
    g.perdidos[falta] ??= cuando;
  });
}

function usuario(env) {
  try {
    return userInfo().username;
  } catch {
    return env.USER ?? env.USERNAME ?? "—"; // un contenedor puede no tener ese usuario dado de alta
  }
}

/** Lee lo guardado, lo cambia y, si algo ha cambiado, lo escribe. Todo seguido, sin ningún await: otro proceso puede estar en lo mismo. */
function apuntar(ruta, cambiar) {
  const guardado = leer(ruta);
  const antes = JSON.stringify(guardado);
  const sale = cambiar(guardado);
  if (JSON.stringify(guardado) !== antes) escribir(ruta, guardado);
  return sale;
}

function leer(ruta) {
  let escrito;
  try {
    escrito = JSON.parse(readFileSync(ruta, "utf8"));
  } catch {
    escrito = null; // todavía no hay nada, o no se entiende: se vuelve a mirar todo
  }
  // Sin prototipo: un acceso se puede llamar «constructor», y nadie ha dicho que esté.
  const parte = (nombre) => Object.assign(Object.create(null), escrito?.[nombre]);
  return { formato: 1, a_mano: parte("a_mano"), vistos: parte("vistos"), perdidos: parte("perdidos") };
}

function escribir(ruta, guardado) {
  const carpeta = dirname(ruta);
  mkdirSync(carpeta, { recursive: true });
  // Es de este equipo: no se sube con el proyecto.
  if (!existsSync(join(carpeta, ".gitignore"))) writeFileSync(join(carpeta, ".gitignore"), "*\n");
  const temporal = `${ruta}.${process.pid}.tmp`;
  writeFileSync(temporal, `${JSON.stringify(guardado, null, 2)}\n`);
  renameSync(temporal, ruta);
}
