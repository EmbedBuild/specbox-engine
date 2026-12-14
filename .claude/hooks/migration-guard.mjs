#!/usr/bin/env node
/**
 * migration-guard.mjs — PreToolUse de Bash (`if`: psql, supabase db push, supabase migration up) y de
 * `apply_migration` del MCP de Supabase (US-165 · UC-16503).
 *
 * BLOQUEA (exit 2) en un proyecto que declara su entorno local (`.claude/entorno-local.json`) una orden que lleva una
 * migración a producción por otra vía que la orden `aplicar` de ese proyecto, que exige el recibo del ensayo. El
 * mensaje dice cómo ensayarla y aplicarla, y nunca repite la orden (podría llevar una contraseña en su cadena de
 * conexión). Qué cuenta como otra vía: lib/migraciones-a-produccion.mjs.
 *
 * - Sin declaración (en la raíz del proyecto de la sesión ni en CLAUDE_PROJECT_DIR), sale con 0 y sin texto.
 * - Con la declaración mal escrita, avisa una vez por sesión (additionalContext) y no bloquea.
 * - Ante un fallo propio, no bloquea.
 */

import { readHookInput } from './lib/utils.mjs';
import { blockWith, noteWith } from './lib/output.mjs';
import { projectRoot } from './lib/project-root.mjs';
import { huella, primeraVez } from './lib/aviso-una-vez.mjs';
import { juzgarHerramienta, juzgarOrden, leerEntornoLocal, lineasDeBloqueo } from './lib/migraciones-a-produccion.mjs';

const TITULO = 'GUARDIA DE MIGRACIONES: a producción solo llega lo ensayado';

let resultado = null;
try {
  const { toolName, toolInput, cwd, payload } = readHookInput();
  const esBash = toolName === 'Bash' || (!toolName && typeof toolInput.command === 'string');
  const orden = esBash ? String(toolInput.command || '') : '';
  // Lo barato primero: sin psql ni supabase en la orden, o sin ser apply_migration, no hay nada que mirar.
  const candidato = esBash ? /psql|supabase/.test(orden) : /apply_migration$/i.test(String(toolName || ''));
  if (candidato) {
    const entorno = leerEntornoLocal([projectRoot({ cwd }), process.env.CLAUDE_PROJECT_DIR]);
    if (entorno.estado === 'rota') {
      if (primeraVez(payload.session_id, `entorno-local-rota-${huella(`${entorno.ruta}|${entorno.motivo}`)}`, entorno.raiz)) {
        resultado = {
          nota: [
            `${entorno.ruta} no vale (${entorno.motivo}): la guardia de migraciones no mira nada hasta que se arregle.`,
            'Lleva «ensayar» y «aplicar» (las órdenes, como texto) y «destinos» (los alias de ssh, hosts o refs de producción).',
          ],
        };
      }
    } else if (entorno.estado === 'ok') {
      const juicio = esBash ? juzgarOrden(orden, entorno.declaracion) : juzgarHerramienta(toolName, toolInput);
      if (juicio) resultado = { bloqueo: lineasDeBloqueo(juicio, entorno) };
    }
  }
} catch {
  resultado = null; // sin respuesta, no se detiene nada
}

if (resultado?.bloqueo) blockWith(TITULO, resultado.bloqueo);
if (resultado?.nota) noteWith('PreToolUse', 'GUARDIA DE MIGRACIONES: la declaración del entorno local está mal escrita', resultado.nota);
process.exit(0);
