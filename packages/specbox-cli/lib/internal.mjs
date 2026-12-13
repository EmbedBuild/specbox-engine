/**
 * Órdenes internas para la extensión de VSCode (UC-3901 AC-03, UC-3904).
 *
 * La extensión empaqueta este paquete y lo ejecuta con el Node del sistema
 * para no reimplementar (y dejar divergir) el almacén seguro, el ayudante ni
 * la configuración de Claude Code: la extensión y `specbox login` hacen
 * exactamente lo mismo en un mismo ordenador. Hablan JSON (una línea por
 * stdout; la entrada, si la hay, por stdin) y no aparecen en `--help`.
 *
 *   _device      id y nombre del dispositivo (los mismos que usa `specbox login`)
 *   _status      ¿hay credencial? dispositivo, caducidad, si Claude Code usa el ayudante y
 *                si el ayudante instalado es el de esta versión (nunca el token: solo su huella)
 *   _connect     guarda la credencial que trae la extensión, instala el ayudante y
 *                configura Claude Code
 *   _configure   instala el ayudante y configura Claude Code, sin credencial
 *   _adopt       con el token que ya tenía la extensión, obtiene un token de
 *                dispositivo (/devices/adopt, que NO revoca el anterior: puede estar
 *                pegado en otros sitios) y lo conecta como `_connect`
 *   _renew       renueva si toca y devuelve el token vigente (para la extensión)
 *   _disconnect  /devices/logout y borra la credencial local
 *   _hooks_status  {project_root} → el estado de cada hook frente a los publicados (UC-11201)
 *   _hooks_update  {project_root, overwrite} → actualiza sin pisar los retocados
 *   _capacidades  {ok, mutar}: el contrato de mutación de esta CLI (CONTRATO_MUTAR, lib/mutar.mjs), para el
 *                bloque de mutación del CI local; sin entrada (UC-15304)
 *   _actualizar   {project_root, comprobar, overwrite, extension_version, lang} → `specbox actualizar --json
 *                --desde-extension` (UC-16007): {ok, code, motivo, mensaje, informe}. motivo: «sin_ultima» (sin
 *                red), «en_marcha» (otra actualización) o «error». Una CLI anterior a la última se relanza con
 *                npx y la entrada; entonces responde la relanzada.
 *   _skills_enlazar {desde} → ajusta los enlaces de skills de Claude Code contra la copia gestionada, como
 *                `specbox actualizar` (UC-16007): para cuando la extensión mueve la copia con su aviso de siempre
 *   _mcp_proyecto {project_root, mcp_url, cloud_api?, credential?} → apunta ese proyecto a otro servidor MCP (uno
 *                local, UC-16401) o lo devuelve al de producción (mcp_url de producción o vacía): {ok, modo, url,
 *                credencial} o {ok: false, reason}. Solo el ámbito local de Claude Code; nunca imprime el token
 */
import { createHash } from "node:crypto";
import { existsSync, statSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";
import { ejecutar, runActualizar } from "./actualizar.mjs";
import {
  claudeUsesHelper,
  configureClaudeCode,
  configurarProyecto,
  esMcpDeProduccion,
  helperCommand,
  normalizarUrlMcp,
  quitarDeProyecto,
  stableNodePath,
} from "./claude.mjs";
import { CLIENT, accountFor } from "./config.mjs";
import { aplicarSkills, carpetaDeSkills, copiaGestionada, esEnlace, hayCopia, planSkills, versionDeCopia } from "./copia-gestionada.mjs";
import { deviceId, hostLabel } from "./device.mjs";
import { hooksStatus, loadPackaged, updateHooks } from "./hooks.mjs";
import { installHelper, installedHelperVersion, packageVersion } from "./install.mjs";
import { messages, pickLang } from "./messages.mjs";
import { CONTRATO_MUTAR } from "./mutar.mjs";
import { credentialFromResponse, renewCredential, renewDue } from "./renew.mjs";
import { relanzar } from "./version-publicada.mjs";

export async function readStdinJson(stream = process.stdin) {
  let raw = "";
  for await (const chunk of stream) raw += chunk;
  return raw.trim() ? JSON.parse(raw) : {};
}

function tokenSha(token) {
  return createHash("sha256").update(String(token)).digest("hex").slice(0, 16);
}

/** Lo que la extensión puede ver de una credencial: todo menos el token. */
export function credentialMeta(credential) {
  return {
    token_sha: tokenSha(credential.token),
    token_id: credential.token_id ?? null,
    device_id: credential.device_id ?? null,
    device_name: credential.device_name ?? null,
    client: credential.client ?? null,
    expires_at: credential.expires_at ?? null,
    renew_after: credential.renew_after ?? null,
    developer: credential.developer ?? null,
  };
}

/**
 * El entorno de las órdenes que lanza `_actualizar`. VSCode abierto desde el Dock no trae el PATH de la
 * terminal: se pone delante la carpeta del node con el que corre esta CLI, que es donde están npm y npx.
 */
export function entornoDeLaExtension(env, nodeDir = dirname(process.execPath)) {
  const partes = String(env.PATH ?? "").split(delimiter).filter(Boolean);
  return partes.includes(nodeDir) ? { ...env } : { ...env, PATH: [nodeDir, ...partes].join(delimiter) };
}

/** El idioma de VSCode (es, es-ES, en…) como lo entiende `pickLang`. */
const langDe = (lang, env) => (lang ? { LANG: String(lang).toLowerCase().startsWith("es") ? "es_ES.UTF-8" : "en_US.UTF-8" } : env);

function safeRead(store, account) {
  try {
    return store.read(account);
  } catch {
    return null;
  }
}

export async function runInternal(command, ctx) {
  const { config, store, account, home, fetchImpl, readInput, out, deps = {} } = ctx;
  const device = () => ({
    device_id: deps.deviceId ?? deviceId(CLIENT, { home }),
    host: deps.host ?? hostLabel(),
    client: CLIENT,
  });
  const connectClaude = () =>
    configureClaudeCode({
      mcpUrl: config.mcpUrl,
      helperCmd: helperCommand((deps.installHelper ?? installHelper)(home), deps.nodePath ?? stableNodePath()),
      run: deps.runCommand,
      claudeJsonPath: deps.claudeJsonPath,
    });
  const usesHelper = () => claudeUsesHelper(deps.claudeJsonPath ? { claudeJsonPath: deps.claudeJsonPath } : {});

  switch (command) {
    case "_device":
      out(device());
      return 0;

    case "_status": {
      const credential = safeRead(store, account);
      out({
        connected: Boolean(credential?.token),
        store: store.kind,
        ...(credential?.token ? credentialMeta(credential) : {}),
        claude_helper: usesHelper(),
        // UC-11301: an older helper in ~/.specbox/bin does not send the Stitch key;
        // the extension reinstalls it with `_configure` when this is false.
        helper_current: installedHelperVersion(home) === (deps.packageVersion ?? packageVersion()),
      });
      return 0;
    }

    case "_connect": {
      const { credential } = await readInput();
      if (!credential?.token) {
        out({ ok: false, reason: "missing_credential" });
        return 1;
      }
      const stored = { ...credential, cloud_api: credential.cloud_api ?? config.cloudApi, updated_at: new Date().toISOString() };
      store.write(account, stored);
      out({ ok: true, store: store.kind, ...credentialMeta(stored), claude: connectClaude() });
      return 0;
    }

    case "_mcp_proyecto": {
      // UC-16401 (US-164): solo en ese proyecto. La entrada de usuario (producción) y su credencial no se tocan.
      const entrada = await readInput();
      const raiz = typeof entrada?.project_root === "string" ? entrada.project_root : "";
      let esCarpeta = false;
      try {
        esCarpeta = Boolean(raiz) && statSync(raiz).isDirectory();
      } catch {
        esCarpeta = false;
      }
      if (!esCarpeta) {
        out({ ok: false, reason: "sin_proyecto" });
        return 1;
      }
      if (esMcpDeProduccion(entrada.mcp_url)) {
        const r = quitarDeProyecto({ projectRoot: raiz, run: deps.runCommand, ...(deps.claudeJsonPath ? { claudeJsonPath: deps.claudeJsonPath } : {}) });
        out(r.ok ? { ok: true, modo: "produccion", quitada: r.quitada } : r);
        return r.ok ? 0 : 1;
      }
      const url = normalizarUrlMcp(entrada.mcp_url);
      if (!url) {
        out({ ok: false, reason: "url_invalida" });
        return 1;
      }
      // El ayudante que ya usa Claude Code se deja como está (lo pone al día la extensión con `_configure`); solo se
      // instala si falta.
      const instalado = join(home, "bin", "mcp-headers.mjs");
      const ayudante = existsSync(instalado) ? instalado : (deps.installHelper ?? installHelper)(home);
      const cloudApi = entrada.cloud_api ?? entrada.credential?.cloud_api ?? null;
      const r = configurarProyecto({
        projectRoot: raiz,
        mcpUrl: url,
        helperCmd: helperCommand(ayudante, deps.nodePath ?? stableNodePath()),
        cloudApi,
        run: deps.runCommand,
      });
      if (!r.ok) {
        out(r);
        return 1;
      }
      let credencial = false;
      if (entrada.credential?.token) {
        // Sin caducidad: nunca se renueva; y si un día se renovara, iría a su API (la local), no a la de producción.
        store.write(accountFor(url), {
          token: String(entrada.credential.token),
          cloud_api: cloudApi,
          client: CLIENT,
          updated_at: new Date().toISOString(),
        });
        credencial = true;
      }
      out({ ok: true, modo: "local", url, credencial });
      return 0;
    }

    case "_configure":
      out({ ok: true, claude: connectClaude() });
      return 0;

    case "_adopt": {
      const { token, issued_via: issuedVia = "vscode" } = await readInput();
      if (!token) {
        out({ ok: false, reason: "missing_token" });
        return 1;
      }
      let res;
      try {
        res = await fetchImpl(`${config.cloudApi}/devices/adopt`, {
          method: "POST",
          headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
          body: JSON.stringify({ ...device(), issued_via: issuedVia }),
        });
      } catch {
        out({ ok: false, reason: "network" });
        return 1;
      }
      if (res.status !== 200) {
        let code = null;
        try {
          code = (await res.json())?.code ?? null;
        } catch {
          // sin cuerpo JSON
        }
        // UC-3902 AC-04 — `device_limit`: la cuenta ya tiene cinco dispositivos
        // y este ordenador no cabe; la extensión enseña dónde desconectar uno.
        const reason =
          res.status === 401
            ? "invalid_token"
            : res.status === 409
              ? code === "device_limit"
                ? "device_limit"
                : "conflict"
              : `http_${res.status}`;
        out({ ok: false, reason });
        return 1;
      }
      const credential = credentialFromResponse(await res.json(), config.cloudApi);
      store.write(account, credential);
      out({ ok: true, token: credential.token, store: store.kind, ...credentialMeta(credential), claude: connectClaude() });
      return 0;
    }

    case "_renew": {
      let credential = safeRead(store, account);
      if (!credential?.token) {
        out({ connected: false });
        return 0;
      }
      let renewed = false;
      if (renewDue(credential)) {
        const next = await renewCredential({ store, account, credential, fetchImpl, lockDir: home });
        renewed = next.token !== credential.token;
        credential = next;
      }
      out({ connected: true, renewed, token: credential.token, ...credentialMeta(credential) });
      return 0;
    }

    case "_disconnect": {
      const credential = safeRead(store, account);
      let remote = false;
      if (credential?.token) {
        try {
          const res = await fetchImpl(`${credential.cloud_api ?? config.cloudApi}/devices/logout`, {
            method: "POST",
            headers: { authorization: `Bearer ${credential.token}` },
          });
          remote = res.status === 200 || res.status === 401;
        } catch {
          remote = false;
        }
      }
      store.remove(account);
      out({ ok: true, remote, had_credential: Boolean(credential?.token) });
      return 0;
    }

    case "_hooks_status":
    case "_hooks_update": {
      const { project_root: projectRoot, overwrite = [] } = await readInput();
      const packaged = (deps.loadPackaged ?? loadPackaged)();
      if (!projectRoot || !packaged) {
        out({ ok: false, reason: projectRoot ? "not_packaged" : "missing_project_root" });
        return 1;
      }
      const status = hooksStatus({ projectRoot, packaged });
      if (command === "_hooks_status") {
        out({ ok: true, ...status });
        return 0;
      }
      out({ ok: true, ...updateHooks({ projectRoot, packaged, overwrite }) });
      return 0;
    }

    case "_capacidades":
      out({ ok: true, mutar: CONTRATO_MUTAR });
      return 0;

    case "_actualizar": {
      const entrada = await readInput();
      let env = deps.env ?? process.env;
      if (!deps.env) {
        env = entornoDeLaExtension(env);
        process.env.PATH = env.PATH; // también para npm y code, que se lanzan con el entorno del proceso
      }
      const t = messages(pickLang(langDe(entrada.lang, env)));
      const lineas = [];
      const errores = [];
      let relanzada = false;
      const code = await runActualizar(
        {
          comprobar: Boolean(entrada.comprobar), json: true, projectRoot: entrada.project_root ?? null,
          overwrite: Array.isArray(entrada.overwrite) ? entrada.overwrite : [], desdeExtension: true,
          extensionVersion: entrada.extension_version ?? null, argv: ["_actualizar"], input: JSON.stringify(entrada),
        },
        {
          ...deps, env, t, fetchImpl,
          print: (linea) => lineas.push(linea),
          printErr: (linea) => errores.push(linea),
          // La relanzada escribe su respuesta en esta misma salida: esta no añade nada.
          relanzar: (args) => {
            relanzada = true;
            return (deps.relanzar ?? relanzar)(args);
          },
        },
      );
      if (relanzada) return code;
      let informe = null;
      try {
        informe = lineas.length ? JSON.parse(lineas.at(-1)) : null;
      } catch {
        informe = null;
      }
      const motivo = informe ? null : errores[0] === t.actualizar.sinUltima ? "sin_ultima" : errores[0] === t.actualizar.enMarcha ? "en_marcha" : "error";
      out({ ok: code === 0 && Boolean(informe), code, motivo, mensaje: errores.join("\n") || null, informe });
      return code;
    }

    case "_skills_enlazar": {
      const { desde = null } = await readInput();
      const env = deps.env ?? process.env;
      const copia = copiaGestionada(env);
      if (esEnlace(copia) || !hayCopia(copia)) {
        out({ ok: false, reason: esEnlace(copia) ? "no_gestionada" : "sin_copia" });
        return 1;
      }
      const version = versionDeCopia(copia);
      const skillsDir = carpetaDeSkills(env);
      const plan = planSkills({ copia, desde, hasta: version, skillsDir, run: deps.run ?? ejecutar });
      const hecho = aplicarSkills({ copia, plan, skillsDir, ...(deps.symlink ? { symlink: deps.symlink } : {}) });
      out({ ok: hecho.fallos.length === 0, version, ...hecho });
      return hecho.fallos.length ? 1 : 0;
    }

    default:
      out({ ok: false, reason: "unknown_command" });
      return 1;
  }
}
