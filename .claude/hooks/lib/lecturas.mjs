/**
 * lib/lecturas.mjs — dónde apuntan read-tracker y quality-first-guard las lecturas (US-158 · UC-15806, K-08).
 *
 * Con sesión (`session_id` de la entrada del hook): un fichero por sesión, `.quality/read_tracker/<sesión>.jsonl`,
 * en la carpeta del orquestador si el proyecto es un satélite. Una sesión salta entre el orquestador y sus
 * satélites; con un registro por carpeta leía en una lo que escribía en otra y quality-first-guard la detenía
 * (40 de sus 102 bloqueos de S50 terminaron en «otra cosa y repite»). Las rutas se apuntan absolutas.
 *
 * Sin sesión, el de siempre: `.quality/read_tracker.jsonl` del proyecto. quality-first-guard lee los dos, así que
 * la puerta no se vuelve más estricta: lo que contaba sigue contando.
 */

import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { getProjectConfig } from './config.mjs';
import { ignorarEnQuality } from './aviso-una-vez.mjs';

export const REGISTRO_ANTIGUO = join('.quality', 'read_tracker.jsonl');
const UN_DIA_MS = 86_400_000;

/** La carpeta base del registro: la del orquestador si `root` es un satélite y existe; si no, `root`. */
export function baseDeLecturas(root = process.cwd()) {
  const { orchestratorRoot } = getProjectConfig(root);
  if (orchestratorRoot && orchestratorRoot !== '.') {
    const orq = resolve(root, orchestratorRoot);
    if (existsSync(orq)) return orq;
  }
  return resolve(root);
}

/** El registro de la sesión (absoluto), o el antiguo del proyecto si no hay sesión. */
export function registroDeLecturas(sessionId, root = process.cwd()) {
  const sesion = String(sessionId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  if (!sesion) return resolve(root, REGISTRO_ANTIGUO);
  return join(baseDeLecturas(root), '.quality', 'read_tracker', `${sesion}.jsonl`);
}

/**
 * Deja lista la carpeta del registro de la sesión: la crea, la saca de git y, si el registro es nuevo, borra los
 * de más de un día (cada sesión deja el suyo).
 */
export function prepararRegistro(registro) {
  const dir = dirname(registro);
  try {
    mkdirSync(dir, { recursive: true });
  } catch {
    return;
  }
  if (!registro.endsWith(REGISTRO_ANTIGUO)) ignorarEnQuality(dirname(dirname(dir)), 'read_tracker/');
  if (existsSync(registro) || registro.endsWith(REGISTRO_ANTIGUO)) return;
  const ahora = Date.now();
  try {
    for (const nombre of readdirSync(dir)) {
      const fichero = join(dir, nombre);
      try {
        if (ahora - statSync(fichero).mtimeMs > UN_DIA_MS) unlinkSync(fichero);
      } catch {
        // otro proceso lo borró
      }
    }
  } catch {
    // sin carpeta: nada que podar
  }
}
