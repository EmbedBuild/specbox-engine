// Habla con la herramienta oficial de Stitch (`@google/stitch`): la encuentra, la lanza sin shell y
// traduce sus errores (US-168 · UC-16801). La sesión de Google la lleva ella: aquí no se leen sus
// credenciales (`~/.stitch`) ni se copia su salida en un mensaje de error.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { win32 } from 'node:path';

export const VERSION_MINIMA = '0.14.1';
export const ORDENES = {
  instalar: 'npm install -g @google/stitch@latest',
  entrar: 'stitch login',
  canvas: 'stitch enable canvas',
};
const MIB = 1024 * 1024;

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');

// Qué se lanza: {comando, previos}, o null si la variable apunta a un guion que no existe.
export function binario({ valor = process.env.SPECBOX_STITCH_BIN, plataforma = process.platform, path = process.env.PATH, exists = existsSync } = {}) {
  const pedido = valor || 'stitch';
  if (/\.m?js$/.test(pedido)) return exists(pedido) ? { comando: process.execPath, previos: [pedido] } : null;
  if (plataforma === 'win32' && pedido === 'stitch') {
    // npm deja un stitch.cmd, que spawnSync no lanza sin shell: se lanza con node el guion que envuelve.
    for (const entrada of (path || '').split(';')) {
      const carpeta = entrada.replace(/^"|"$/g, '');
      if (!carpeta || !exists(win32.join(carpeta, 'stitch.cmd'))) continue;
      const guion = win32.join(carpeta, 'node_modules', '@google', 'stitch', 'dist', 'stitch.js');
      if (exists(guion)) return { comando: process.execPath, previos: [guion] };
    }
  }
  return { comando: pedido, previos: [] };
}

function fallo(message, code, remediation) {
  return Object.assign(new Error(message), { code, ...(remediation ? { remediation } : {}) });
}

// Una línea corta y sin nada con forma de credencial.
function limpio(texto) {
  return String(texto ?? '')
    .split('\n')[0]
    .replace(/\b(Bearer\s+\S+|ya29\.\S+|AIza[\w-]+|AQ\.\S+)/g, '[oculto]')
    .slice(0, 300);
}

function ejecutar(args, { tiempo = 60_000 } = {}) {
  const orden = `stitch ${args.slice(0, 2).filter((a) => a !== '--json').join(' ')}`;
  const bin = binario();
  const r = bin
    ? spawnSync(bin.comando, [...bin.previos, ...args], {
      encoding: 'utf8', timeout: tiempo, maxBuffer: 64 * MIB, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    })
    : { error: { code: 'ENOENT' } };
  if (r.error?.code === 'ENOENT') throw fallo('La herramienta de Stitch no está instalada.', 'SIN_HERRAMIENTA', ORDENES.instalar);
  if (r.error?.code === 'ETIMEDOUT') throw fallo(`\`${orden}\` no ha respondido en ${Math.round(tiempo / 1000)} s.`, 'TIMEOUT');
  if (r.error) throw fallo(`No se puede lanzar \`${orden}\` (${r.error.code}).`, r.error.code);
  return { orden, salida: r.status, stdout: r.stdout, stderr: r.stderr };
}

// Lanza `stitch <args> --json` y devuelve su `data`, o el objeto entero si no trae envoltorio (`status`).
export function llamar(args, opciones) {
  const { orden, salida, stdout, stderr } = ejecutar([...args, '--json'], opciones);
  let respuesta = null;
  try {
    respuesta = JSON.parse(stdout.trim() || stderr);
  } catch { /* se cuenta abajo, sin citar la salida: podría llevar credenciales */ }
  if (respuesta?.success === false) {
    const { code, message, remediation } = respuesta.error ?? {};
    throw fallo(`\`${orden}\`: ${limpio(message) || 'ha fallado sin decir por qué'}`, code || 'ERROR', limpio(remediation));
  }
  if (respuesta?.success === true) return respuesta.data;
  if (salida !== 0 || respuesta === null || typeof respuesta !== 'object') {
    throw fallo(`\`${orden}\` ha respondido algo que no se entiende (salida ${salida}).`, 'RESPUESTA_ILEGIBLE');
  }
  return respuesta;
}

const VERSION = /(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?/;

export function esAnterior(version, minima = VERSION_MINIMA) {
  const [a, b] = [version, minima].map((v) => VERSION.exec(v));
  for (let i = 1; i <= 3; i++) if (a[i] !== b[i]) return Number(a[i]) < Number(b[i]);
  return Boolean(a[4]) && !b[4];
}

// Si se puede trabajar con Stitch y, si no, la orden exacta que falta. Otro fallo (la red) se lanza.
export function comprobar() {
  const falta = (motivo, orden, version = null) => ({ ok: false, motivo, orden, version });
  let version;
  try {
    version = VERSION.exec(ejecutar(['--version']).stdout)?.[0];
  } catch (e) {
    if (e.code !== 'SIN_HERRAMIENTA') throw e;
    return falta(e.message, ORDENES.instalar);
  }
  if (!version) return falta('Lo que hay instalado como `stitch` no dice su versión: no es la herramienta de Google.', ORDENES.instalar);
  if (esAnterior(version)) {
    return falta(`La herramienta de Stitch instalada es la ${version} y hace falta la ${VERSION_MINIMA} o posterior.`, ORDENES.instalar, version);
  }
  const estado = llamar(['status']);
  if (!estado.authenticated) return falta('No hay sesión de Google en la herramienta de Stitch.', ORDENES.entrar, version);
  // Antes que la credencial de Canvas: apagado puede no traerla, y entrar otra vez no lo encendería.
  if (estado.experiments?.canvas === false) return falta('Los proyectos Canvas están apagados en la herramienta de Stitch.', ORDENES.canvas, version);
  if (!estado.canvas?.present) return falta('La sesión de Stitch no sirve para los proyectos Canvas.', ORDENES.entrar, version);
  return { ok: true, motivo: null, orden: null, version };
}
