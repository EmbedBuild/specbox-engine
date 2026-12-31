/**
 * lib/espera-panel.mjs — la sesión parada espera, sin gastar, lo que la persona responda en el panel (US-177 · UC-17702).
 *
 * `esperar` es lo que hace stop-wait en cada Stop, a la vez que stop-reason-guard decide si el turno acaba. Espera su
 * decisión (el turno de lib/parada-estado.mjs) y, si la sesión se queda esperando a la persona, pregunta al tablero hasta
 * que hay una respuesta que la sesión no conoce. Devuelve el aviso que la despierta, `{ titulo, lineas }`, o null.
 *
 * Acaba sin despertarla si la persona escribe en el chat, si la sesión vuelve a pararse o se cierra, si muere quien lanzó
 * el proceso o al cumplirse las 24 horas. No manda ninguna señal: para el tablero, la sesión sigue en espera.
 */

import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { setTimeout as dormir } from 'node:timers/promises';
import { getProjectConfig } from './config.mjs';
import { avisoDeRespuestas, boardDelEquipo, claveDeRespuesta, recogerCon, respuestasCon } from './decisiones.mjs';
import { SESION } from './heartbeat.mjs';
import {
  borrarVigia, guardarVigia, huellaDe, leerEstado, leerTurno, leerVigia, raizDeLaSesion, sumarVistas, vivo,
} from './parada-estado.mjs';

/** Cómo se lanzó Claude Code cuando hay un chat abierto. Con `claude -p`, el programa se quedaría esperando a este hook. */
export const CHATS = ['cli', 'claude-vscode', 'orca', 'claude-desktop'];
/** Un Claude Code anterior lo trataría como un hook normal y dejaría la sesión parada 24 horas. */
const MINIMA = [2, 1, 333];
const COLA = 64 * 1024;
const TOPE_GUARDA_MS = 5000;
const TOPE_LLAMADA_MS = 10_000;
/** Un minuto menos que su `timeout`: acaba él antes de que Claude Code lo corte. */
const TOPE_ESPERA_MS = 24 * 3_600_000 - 60_000;

/** Los milisegundos hasta la siguiente mirada: al principio, más a menudo. Nunca un minuto; el servidor limita las llamadas por día. */
export const ritmoDe = (llevaMs) => (llevaMs < 5 * 60_000 ? 20_000 : 45_000);

// ── Si toca esperar ────────────────────────────────────────────────────

/** La versión de Claude Code que escribe esa transcripción: la de su última línea que la dice, o null. */
export function versionDe(ruta) {
  let fd;
  try {
    fd = openSync(ruta, 'r');
    const { size } = fstatSync(fd);
    const cola = Buffer.alloc(Math.min(size, COLA));
    readSync(fd, cola, 0, cola.length, size - cola.length);
    // Línea a línea: la que dice una tool dentro de su respuesta no es la de Claude Code.
    for (const linea of cola.toString('utf8').split('\n').reverse()) {
      try {
        const { version } = JSON.parse(linea);
        if (typeof version === 'string') return version;
      } catch {
        // vacía, o cortada por el principio
      }
    }
  } catch {
    // sin transcripción
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
  return null;
}

/** Si ese Claude Code sabe dejar un hook de Stop en segundo plano y despertar a la sesión. */
export function sabeEsperar(version) {
  const partes = /^(\d+)\.(\d+)\.(\d+)/.exec(version ?? '')?.slice(1).map(Number);
  if (!partes) return false;
  const distinta = partes.findIndex((n, i) => n !== MINIMA[i]);
  return distinta === -1 || partes[distinta] > MINIMA[distinta];
}

/**
 * Lo que decidió la guarda para esta parada, o null si no llega a tiempo. Escrito después de `desde`, vale al momento; uno
 * de antes con la misma huella puede ser de la parada anterior, y solo vale si no llega otro.
 */
export async function turnoDeEstaParada({ raiz, sesion, huella, desde, topeMs = TOPE_GUARDA_MS }) {
  for (;;) {
    const turno = leerTurno(raiz, sesion);
    const suyo = turno?.huella === huella;
    if (suyo && turno.at >= desde) return turno;
    if (Date.now() >= desde + topeMs) return suyo ? turno : null;
    await dormir(50);
  }
}

// ── La espera ──────────────────────────────────────────────────────────

const ACABADA = Symbol('acabada');
const milisegundos = (valor) => (Number(valor) > 0 ? Number(valor) : null);

/** `entrada`, la de Stop; `padre`, el proceso que lanzó este, leído al arrancar. */
export async function esperar(entrada, { env = process.env, padre = process.ppid } = {}) {
  const sesion = String(entrada.session_id || '');
  if (!CHATS.includes(env.CLAUDE_CODE_ENTRYPOINT) || !SESION.test(sesion)) return null;
  const raiz = raizDeLaSesion();
  const { alcance, pausa } = leerEstado(raiz, sesion);
  if (!alcance?.ids.length || pausa || !sabeEsperar(versionDe(entrada.transcript_path))) return null;

  const turno = await turnoDeEstaParada({ raiz, sesion, huella: huellaDe(entrada), desde: Math.floor(performance.timeOrigin) });
  if (!turno?.espera) return null;

  const { uc_ids: ucIds, vistas } = turno.espera;
  const { boardId: proyecto } = getProjectConfig(process.cwd());
  const sabidas = new Set(vistas);
  const inicio = Date.now();
  const fijo = milisegundos(env.SPECBOX_PANEL_WAIT_MS);
  const fin = inicio + (milisegundos(env.SPECBOX_PANEL_WAIT_MAX_MS) ?? TOPE_ESPERA_MS);
  guardarVigia(raiz, sesion, ucIds);
  process.on('exit', () => borrarVigia(raiz, sesion));

  /** Si la sesión sigue en esta parada y nadie más la vigila. */
  const enPie = () => {
    if (Date.now() >= fin || process.ppid !== padre || !vivo(padre)) return false;
    const ahora = leerTurno(raiz, sesion);
    return ahora?.huella === turno.huella && ahora.at === turno.at && (leerVigia(raiz, sesion)?.pid ?? process.pid) === process.pid;
  };
  const acabada = (async () => {
    while (enPie()) await dormir(Math.min(1000, fijo ?? 1000));
    return ACABADA;
  })();

  /** Una mirada al tablero: lo que ha respondido de esas UC. Si falla, o ha llegado al límite de llamadas, otra vez será. */
  const mirar = async () => {
    try {
      const llamar = await boardDelEquipo({ env, topeMs: TOPE_LLAMADA_MS });
      return { llamar, respuestas: (llamar && (await respuestasCon(llamar, { proyecto, ucIds }))) ?? [] };
    } catch {
      return { respuestas: [] };
    }
  };

  /** El aviso con lo que la sesión no conoce, o null. Desde que recoge una decisión ya no se echa atrás: no se entrega dos veces. */
  const avisoDe = async ({ llamar, respuestas }) => {
    const nuevas = respuestas.filter((r) => !sabidas.has(claveDeRespuesta(r)));
    if (!nuevas.length || !enPie()) return null;
    const cambiadas = nuevas.filter((r) => r.kind === 'decision');
    const recogidas = cambiadas.length
      ? await recogerCon(llamar, { proyecto, ucIds: [...new Set(cambiadas.map((r) => r.uc_id))], sesion }).catch(() => null)
      : [];
    if (recogidas?.length === 0) for (const r of cambiadas) sabidas.add(claveDeRespuesta(r)); // las recogió otra
    const contadas = nuevas.filter((r) => r.kind !== 'decision');
    if (!recogidas?.length && !(contadas.length && enPie())) return null;
    try {
      sumarVistas(raiz, sesion, contadas.map(claveDeRespuesta));
    } catch {
      // sin poder apuntarlo, se cuenta igual
    }
    return avisoDeRespuestas({ respuestas: contadas, decisiones: recogidas ?? [] });
  };

  for (;;) {
    const visto = await Promise.race([acabada, mirar()]);
    if (visto === ACABADA) return null;
    const aviso = await avisoDe(visto);
    if (aviso) return aviso;
    if ((await Promise.race([acabada, dormir(fijo ?? ritmoDe(Date.now() - inicio))])) === ACABADA) return null;
  }
}
