/**
 * lib/parada-regla.mjs — una sesión con trabajo lanzado solo termina su turno con un motivo (US-177 · UC-17701).
 *
 * `alTerminar` es lo que hace stop-reason-guard en cada Stop. Solo actúa con trabajo lanzado y sin pausa
 * (lib/parada-estado.mjs), sin nada en marcha, con un tablero native, en autopilot «equilibrado» o «agresivo» y con la
 * medida `stop_reason` en «warn» o «block». Entonces pregunta al tablero, y `decidir` dice si el turno acaba:
 *   - con un motivo («Te espero: …») que sigue en pie, acaba;
 *   - sin motivo, o con uno ya resuelto, toca seguir con la UC abierta o con la siguiente de lo que se lanzó.
 * En «warn» acaba igual y se apunta; en «block» sigue, con dos avisos seguidos y veinte por UC como mucho.
 *
 * Y si la persona ha respondido en el panel algo que la sesión no sabe (le devolvió una UC, cambió una decisión), el turno
 * sigue con eso por delante, también en «warn» (UC-17702). Si la sesión se queda esperando a la persona, deja apuntado por
 * qué UC: es lo que vigila stop-wait (lib/espera-panel.mjs).
 *
 * Las preguntas van por una sola conexión y con un tope común. Sin respuesta del tablero no se detiene ni se apunta nada.
 */

import { join } from 'node:path';
import { getAutopilotSettings, getProjectConfig, getSatelliteKey } from './config.mjs';
import { avisoDeRespuestas, claveDeRespuesta, recogerCon, respuestasCon } from './decisiones.mjs';
import { recordCorrectionIfBlocked, recordEnforcementEvent } from './enforcement-events.mjs';
import { leerPolitica, modoDe } from './enforcement-policy.mjs';
import { commitDeLaBase, comprobarExamen, gitONada } from './examen.mjs';
import { cabecerasDelDispositivo, URL_POR_DEFECTO } from './heartbeat-send.mjs';
import { SESION } from './heartbeat.mjs';
import { necesitaPersona } from './human-acceptance.mjs';
import { abrirSesion } from './mcp-client.mjs';
import { citado, leerMotivo, quienYCuando } from './parada.mjs';
import {
  borrarTurno, cubre, guardarAvisos, guardarEstado, guardarTurno, huellaDe, idsDe, leerAvisos, leerEstado, leerVistas, raizDeLaSesion,
  sumarVistas, trasCerrar,
} from './parada-estado.mjs';
import { segments } from './shell-segments.mjs';
import { readJsonFile } from './utils.mjs';

/** Desde que arranca el hook: el turno acaba en 3 segundos como mucho, y falta mandar la señal. */
const TOPE_MS = 2800;
/** Lo que tiene que quedar para recoger una decisión: si la respuesta no llega a tiempo, se pierde. */
const MARGEN_MS = 400;
const NIVELES = ['equilibrado', 'agresivo'];
const SEGUIDOS = 2;
const POR_UC = 20;
const APROBADOS = ['approved', 'migration'];
const SEIS = ['criterios por aprobar', 'UC por aceptar', 'decisión de producto', 'algo irreversible', 'solo lo puede hacer la persona', 'bloqueo'];

// ── Lo que sigue en marcha ─────────────────────────────────────────────

const ENVOLTORIOS = /^(?:(?:\w+=\S*|env|nohup|exec|npx|bunx|fvm|uv run|poetry run|bundle exec|(?:npm|pnpm|yarn) (?:exec|dlx)|python[\d.]* -m(?! http\.server)|-y|--yes|--) )+/;
const SERVIDORES = [
  /^(?:npm|pnpm|yarn|bun|turbo|make)(?: (?:-[CFfw]|--(?:filter|dir|prefix|workspace|cwd)) \S+| -\S+| run(?:-script)?| workspace \S+)* (?:dev|start|serve|preview|watch)(?::\S+)?(?= |$)/,
  /^vite(?= |$)(?! build)/,
  /^(?:next|astro|fastapi|wrangler(?: pages)?) dev(?= |$)/,
  /^(?:flutter run|php artisan serve|uvicorn|rails (?:s|server)|python[\d.]* -m http\.server|ngrok|cloudflared tunnel|stripe listen)(?= |$)/,
  /^flask(?: \S+)* run(?= |$)/,
  /^docker(?: |-)compose(?: \S+)* up(?= |$)(?!.* (?:-d|--detach)(?= |$))/,
  /^tail(?: \S+)* (?:-\w*[fF]\w*|--follow\S*)(?= |$)/,
];

/** Si la orden deja abierto un servidor de desarrollo o un registro: manda la última, sin redirecciones ni `| tee`. */
export function esServidor(orden) {
  const sinRedirigir = String(orden || '').replace(/(?:\d|&)?>>?\s*(?:&\d|[^\s;|&]+)/g, ' ');
  const ultima = segments(sinRedirigir).filter(([primera]) => primera && primera !== 'tee').at(-1) ?? [];
  const llana = ultima.map((palabra) => palabra.replace(/\s+/g, '_')).join(' ').replace(ENVOLTORIOS, '').replace(/^\S*\//, '');
  return SERVIDORES.some((servidor) => servidor.test(llana));
}

/** Si la sesión sigue sola: algo programado, o algo en segundo plano que no sea un servidor. */
export function enMarcha({ background_tasks: tareas, session_crons: citas } = {}) {
  const hay = (lista) => (Array.isArray(lista) ? lista : []);
  return hay(citas).length > 0 || hay(tareas).some((t) => t?.type !== 'shell' || !esServidor(t.command));
}

// ── El aviso ───────────────────────────────────────────────────────────

const SIGUE = 'está a medias, sigue con ella.';
const ARRANCA = 'es la siguiente, arráncala con start_uc.';

const aFusionar = (uc) => (uc.human_acceptance
  ? `la aceptó ${quienYCuando(uc.human_acceptance)}: fusiona.`
  : 'puedes fusionar, no hace falta que nadie la acepte.');

function conCriterios(uc) {
  const { state, ...quien } = uc.criteria_approval;
  const aprobados = state === 'approved' ? `sus criterios los aprobó ${quienYCuando(quien)}` : 'sus criterios ya cuentan como aprobados';
  return `${aprobados}. ${uc.status === 'in_progress' ? 'Sigue con ella.' : 'Arráncala con start_uc.'}`;
}

const avisoDe = (uc, toca) => ({
  titulo: 'El turno no acaba todavía: queda trabajo de lo que se lanzó',
  lineas: [
    `${[uc.uc_id, citado(uc.name)].filter(Boolean).join(' ')}: ${toca}`,
    '',
    'Si dudas entre varias opciones, sigue con la opción recomendada y publícala en la cola de decisiones (publish_decision).',
    'Si hace falta la persona, acaba tu mensaje con esta línea y uno de los seis motivos:',
    `  Te espero: <motivo> · ${uc.uc_id} · <lo que necesitas>`,
    `  Motivos: ${SEIS.map((m) => `«${m}»`).join(', ')}.`,
  ],
});

// ── La decisión ────────────────────────────────────────────────────────

/** La siguiente UC de lo que se lanzó: `{ uc }`; `{ sinAprobar }`, su id, si le faltan los criterios; `{}` si no queda ninguna. */
async function siguienteDe(ids, satelite, pregunta) {
  let sinAprobar;
  for (const id of ids) {
    const donde = { US: { us: id }, EP: { epic: id }, UC: { uc_scope: [id] } }[id.slice(0, 2)];
    const dicho = await pregunta('find_next_uc', { ...donde, ...(satelite ? { satellite: satelite } : {}) });
    const uc = dicho && 'result' in dicho ? dicho.result : dicho;
    if (uc === null) continue;
    if (uc?.code === 'NO_APPROVED_UC') {
      sinAprobar ??= uc.unapproved_ucs?.[0];
      continue;
    }
    if (!uc?.uc_id) throw new Error('el tablero no dice cuál es la siguiente');
    const avisada = Array.isArray(uc.enforcement_warnings) && uc.enforcement_warnings.some((a) => a?.measure === 'ac_approval');
    if (!avisada || APROBADOS.includes(uc.criteria_approval?.state)) return { uc };
    sinAprobar ??= uc.uc_id;
  }
  return { sinAprobar };
}

/**
 * Si el turno acaba. `mensaje`: el último de la sesión; `estado`: el de lib/parada-estado.mjs; `modo`: el de stop_reason;
 * `nivel`: el del autopilot; `satelite`: su clave, si la sesión se abrió en uno; `miraExamen` y `miraRecibo`: si esas
 * medidas no están en «off»; `avisosDe(uc)`: los que lleva; `pregunta(tool, args)`: al tablero, y lanza si no responde;
 * `examenDe(uc)`: lo que dice check_exam, y lanza si no se puede comprobar.
 *
 * Devuelve `{ sigue, aviso, senal, evento, estado, avisos }`: el aviso, `{ titulo, lineas }`; la señal, 'libre',
 * `{ motivo, uc }` o undefined (la que diga el mensaje); el evento, `{ outcome, ucId, details }`; y el estado y los
 * avisos que hay que guardar. Lanza si el tablero no responde.
 */
export async function decidir({
  mensaje, estado, modo, nivel, satelite = '', miraExamen = true, miraRecibo = true, avisosDe, pregunta, examenDe,
}) {
  let nuevo = estado;
  const suyas = estado.ucs.filter((u) => cubre(estado.alcance, u)).reverse(); // la última que arrancó, primero

  const acaba = (senal, evento = null) => ({ sigue: false, aviso: null, senal, evento, estado: nuevo, avisos: null });
  const conMotivo = (senal) => acaba(senal, { outcome: 'passed' });
  const sigue = (uc, toca, clave) => {
    const evento = { ucId: uc.uc_id, details: { reason: clave } };
    const sinMotivo = { motivo: 'no_reason', uc: uc.uc_id };
    if (modo !== 'block') return acaba(sinMotivo, { ...evento, outcome: 'warned' });
    const { seguidos, total } = avisosDe(uc.uc_id);
    if (seguidos >= SEGUIDOS || total >= POR_UC) return acaba(sinMotivo);
    return {
      sigue: true, aviso: avisoDe(uc, toca), senal: 'libre', evento: { ...evento, outcome: 'blocked' }, estado: nuevo,
      avisos: { uc: uc.uc_id, seguidos: seguidos + 1, total: total + 1 },
    };
  };

  /** La UC en el tablero, o null si ya no existe. */
  const leerUc = async (id) => {
    const uc = await pregunta('get_uc', { uc_id: id });
    if (uc?.code === 'UC_NOT_FOUND') return null;
    if (!uc?.uc_id || !uc.status) throw new Error('el tablero no da los datos de la UC');
    return uc;
  };
  const haceFaltaPersona = async (uc) => necesitaPersona({
    examen: miraExamen ? await examenDe(uc).catch(() => null) : { needs_person: false },
    declared: (miraRecibo && uc.machine_receipt?.declared) || [],
    humanAcceptance: uc.human_acceptance, verdicts: uc.review_verdicts, level: nivel, backendType: 'native',
  });

  let clave = 'no_reason';
  const dicho = leerMotivo(mensaje);
  if (dicho) {
    const id = dicho.uc ?? suyas[0]?.id;
    const uc = id && ['uc_acceptance', 'criteria_approval'].includes(dicho.motivo) ? await leerUc(id) : null;
    const porAceptar = dicho.motivo === 'uc_acceptance';
    const resuelto = uc && (porAceptar ? !(await haceFaltaPersona(uc)) : APROBADOS.includes(uc.criteria_approval?.state));
    if (!resuelto) return conMotivo(undefined);
    if (porAceptar && uc.status === 'review') return sigue(uc, aFusionar(uc), dicho.motivo);
    if (!porAceptar && ['backlog', 'in_progress'].includes(uc.status)) return sigue(uc, conCriterios(uc), dicho.motivo);
    clave = dicho.motivo; // esa UC ya no espera a nadie: lo que toca lo dice el resto
  }

  const enRevision = [];
  for (const { id } of suyas) {
    const uc = await leerUc(id);
    if (uc?.status === 'in_progress') return sigue(uc, SIGUE, clave);
    if (uc?.status === 'review') enRevision.push(uc);
    else nuevo = trasCerrar(nuevo, id);
  }
  for (const uc of enRevision) {
    if (!(await haceFaltaPersona(uc))) return sigue(uc, aFusionar(uc), clave);
  }
  if (enRevision.length) return conMotivo({ motivo: 'uc_acceptance', uc: enRevision[0].uc_id });

  const { uc, sinAprobar } = await siguienteDe(estado.alcance.ids, satelite, pregunta);
  if (uc) return sigue(uc, ARRANCA, clave);
  if (sinAprobar) return conMotivo({ motivo: 'criteria_approval', uc: sinAprobar });
  nuevo = { ...nuevo, terminado: true };
  return acaba('libre');
}

// ── El final de un turno ───────────────────────────────────────────────

/** El commit de la rama de la UC o, si ya no está, el que tiene el repositorio. */
function commitDeLaUc(raiz, id) {
  const ramas = gitONada(raiz, 'for-each-ref', '--sort=-committerdate', '--format=%(refname:short)', 'refs/heads').split('\n');
  return commitDeLaBase(raiz, ramas.find((rama) => idsDe(rama).includes(id)) ?? 'HEAD');
}

/** Lo que dice check_exam de una UC de la sesión, con el commit de su rama. Lanza si no se puede comprobar. */
async function examenDeLaUc({ uc, estado, boardId, pregunta }) {
  const raiz = estado.ucs.find((u) => u.id === uc.uc_id)?.raiz;
  const [commit, commitBase] = raiz ? [commitDeLaUc(raiz, uc.uc_id), commitDeLaBase(raiz)] : [];
  if (!commit || !commitBase) throw new Error('no se sabe qué commit mirar');
  const marcador = readJsonFile(join(raiz, '.quality/active_uc.json'));
  return comprobarExamen({
    root: raiz, marcador: marcador?.uc_id === uc.uc_id ? marcador : { uc_id: uc.uc_id, feature: uc.uc_id }, boardId, commit, commitBase,
    sellos: Array.isArray(uc.exam_seals) ? uc.exam_seals : [], pregunta,
  });
}

/** Una conexión con el tablero que se abre con la primera pregunta: `{ llamar(tool, args) }`. */
function conexionCon(boardId, quedan) {
  let abierta = null;
  const abrir = async () => {
    const url = process.env.SPECBOX_MCP_URL || URL_POR_DEFECTO;
    const cabeceras = await cabecerasDelDispositivo({ ...process.env, CLAUDE_CODE_MCP_SERVER_URL: url });
    if (!cabeceras.Authorization) throw new Error('este equipo no tiene credencial');
    return abrirSesion({ url, cabeceras, tablero: boardId, topeMs: quedan() });
  };
  return { llamar: async (tool, args) => (await (abierta ??= abrir())).llamar(tool, args) };
}

/**
 * El final de un turno, desde la carpeta del proyecto: pregunta, decide, guarda y apunta. `entrada`: la de Stop. Devuelve
 * `{ sigue, aviso, senal }`, o null si la regla no actúa. Lanza si el tablero no responde a tiempo.
 */
export async function alTerminar(entrada) {
  const sesion = String(entrada.session_id || '');
  const mensaje = entrada.last_assistant_message;
  if (!SESION.test(sesion) || typeof mensaje !== 'string') return null; // sin el mensaje no se sabe si dijo un motivo
  const raiz = raizDeLaSesion();
  const estado = leerEstado(raiz, sesion);
  if (estado.pausa) return leerMotivo(mensaje) ? null : { sigue: false, senal: 'libre' };
  if (!estado.alcance?.ids.length) return null;

  borrarTurno(raiz, sesion); // quien vigilaba la parada anterior acaba aquí
  let decision = null;
  try {
    if (!estado.terminado && !enMarcha(entrada)) decision = await decidirParada({ sesion, mensaje, raiz, estado });
  } finally {
    try {
      guardarTurno(raiz, sesion, { huella: huellaDe(entrada), espera: decision?.espera ?? null });
    } catch {
      // Sin apuntarlo nadie vigila el panel; lo decidido vale igual.
    }
  }
  return decision;
}

/** La decisión de `alTerminar` con trabajo por delante, y `espera`: las UC que hay que vigilar si se queda esperando. */
async function decidirParada({ sesion, mensaje, raiz, estado }) {
  const root = process.cwd();
  const config = getProjectConfig(root);
  const { boardId, backendType } = config;
  const nivel = getAutopilotSettings(root).level;
  if (backendType !== 'native' || !boardId || !NIVELES.includes(nivel) || process.env.SPECBOX_ENFORCEMENT_POLICY === 'off') return null;

  const quedan = () => Math.max(0, TOPE_MS - performance.now());
  const aTiempo = (promesa) => Promise.race([promesa, new Promise((_, no) => { setTimeout(() => no(new Error('sin respuesta a tiempo')), quedan()); })]);
  const conexion = conexionCon(boardId, quedan);
  const pregunta = (tool, args) => conexion.llamar(tool, { board_id: boardId, ...args });
  const alPanel = (tool, args) => aTiempo(conexion.llamar(tool, args)); // las suyas llevan project_id
  const respondidas = (ucIds) => (ucIds.length ? respuestasCon(alPanel, { proyecto: boardId, ucIds }).catch(() => null) : []);

  const politica = await aTiempo(leerPolitica({ root, backendType, boardId, conexion }));
  const modo = modoDe(politica, 'stop_reason');
  if (modo === 'off') return null;

  // La lista, antes que la regla: lo que la persona responda después, o lo ve la regla o despierta a la sesión.
  const ucIds = [...new Set([...estado.ucs.map((u) => u.id), leerMotivo(mensaje)?.uc].filter(Boolean))];
  const respuestas = await respondidas(ucIds);
  const [decision, fallo] = await aTiempo(decidir({
    mensaje, estado, modo, nivel, satelite: getSatelliteKey(raiz), pregunta,
    miraExamen: modoDe(politica, 'sealed_exam') !== 'off', miraRecibo: modoDe(politica, 'machine_receipt') !== 'off',
    avisosDe: (uc) => leerAvisos(raiz, sesion, uc), examenDe: (uc) => examenDeLaUc({ uc, estado, boardId, pregunta }),
  })).then((d) => [d], (err) => [null, err]);
  if (!decision && !respuestas?.length) throw fallo;

  // La UC que pone la regla, si la sesión no la nombró. Si ya sale con los criterios aprobados, es de ahora mismo: no cuenta como sabida.
  const suya = decision?.senal?.uc;
  if (respuestas && suya && !ucIds.includes(suya) && decision.senal.motivo !== 'no_reason') {
    const deEsa = await respondidas([suya]);
    if (deEsa) ucIds.push(suya);
    respuestas.push(...(deEsa ?? []).filter((r) => r.kind !== 'criteria_approved'));
  }

  const yaVistas = leerVistas(raiz, sesion);
  const devueltas = (respuestas ?? []).filter((r) => r.kind === 'returned' && !yaVistas.includes(claveDeRespuesta(r)));
  const conDecision = [...new Set((respuestas ?? []).filter((r) => r.kind === 'decision').map((r) => r.uc_id))];
  // Una decisión no se da por sabida: se recoge o sigue pendiente.
  if (respuestas) sumarVistas(raiz, sesion, respuestas.filter((r) => r.kind !== 'decision').map(claveDeRespuesta));

  // Si la persona ha escrito mientras se preguntaba, manda su mensaje.
  const enElMismoPunto = JSON.stringify(leerEstado(raiz, sesion)) === JSON.stringify(estado);
  if (decision && enElMismoPunto) {
    const quedaAlgo = devueltas.length > 0 || conDecision.length > 0;
    guardarEstado(raiz, sesion, { ...decision.estado, terminado: decision.estado.terminado && !quedaAlgo });
  }
  if (decision?.avisos) guardarAvisos(raiz, sesion, decision.avisos);

  // Lo último: lo que se recoge no se entrega dos veces, así que a partir de aquí hay que contarlo.
  const decisiones = conDecision.length && quedan() > MARGEN_MS
    ? await recogerCon(alPanel, { proyecto: boardId, ucIds: conDecision, sesion }).catch(() => null) ?? []
    : [];
  const nuevo = devueltas.length || decisiones.length ? avisoDeRespuestas({ respuestas: devueltas, decisiones }) : null;
  if (!decision && !nuevo) throw fallo;

  // Si la regla dejaba acabar el turno y sigue por la respuesta, lo que iba a apuntar no ha pasado.
  if (decision?.evento && (decision.sigue || !nuevo)) {
    const evento = { root: raiz, config, measure: 'stop_reason', conexion, ...decision.evento };
    // Lo que se corrige es el último aviso de esta sesión, aunque el motivo sea de otra UC.
    const apunte = evento.outcome === 'passed'
      ? recordCorrectionIfBlocked({ ...evento, ucId: leerAvisos(raiz, sesion).uc })
      : recordEnforcementEvent(evento);
    await aTiempo(apunte).catch(() => {}); // la decisión ya está tomada: el apunte que no llega se pierde
  }
  if (nuevo) {
    const { titulo, lineas } = decision?.sigue ? decision.aviso : {};
    return { sigue: true, senal: 'libre', aviso: { titulo: nuevo.titulo, lineas: [...nuevo.lineas, ...(titulo ? ['', `${titulo}:`, ...lineas] : [])] } };
  }
  const seQueda = !decision.sigue && decision.senal !== 'libre' && decision.senal?.motivo !== 'no_reason';
  const espera = respuestas && ucIds.length && seQueda && enElMismoPunto ? { uc_ids: ucIds, vistas: leerVistas(raiz, sesion) } : null;
  return { ...decision, espera };
}
