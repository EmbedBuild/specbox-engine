/**
 * UC-13002 · un conjunto dorado en miniatura para las pruebas de la medición: una pantalla limpia
 * («pedidos») con dos defectos (contraste en `.nota` y la cifra del total) y dos anclas valoradas,
 * más las revisiones grabadas de cada caso en el formato de la rúbrica.
 */

import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DEFAULT_SET, buildVariants, loadSet } from '../../../scripts/design-golden/golden.mjs';
import { fixedPoints } from '../../../.claude/skills/design-review/scripts/checklist.mjs';

const here = resolve(fileURLToPath(import.meta.url), '..');
export const CLEAN_HTML = readFileSync(join(here, 'limpia.html'), 'utf8');
const BRIEF = `# Brief: pedidos de la semana\n\n${'Quien lleva la tienda mira cada lunes qué pedidos faltan por confirmar y el total de la semana. '.repeat(3)}\n`;

/** Una revisión en el formato de rubric.md. */
export function review({ veredicto, total, defectos = [], prioridades = [] }) {
  const rows = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `| ${n} | Criterio ${n} | ${n === 1 ? 3 : 4} | Justificación ${n} |`);
  return [
    '| # | Criterio | Nota | Justificación (con línea o zona de la captura) |',
    '|---|---|---|---|',
    ...rows,
    `Total: ${total}/40 · Veredicto: ${veredicto}`,
    '',
    '## Defectos (máximo 8, por severidad)',
    '| Severidad | Dónde | Qué está mal | Qué hacer |',
    '|---|---|---|---|',
    ...defectos.map((d) => `| ${d[0]} | ${d[1]} | ${d[2]} | ${d[3]} |`),
    '',
    '## Tres problemas prioritarios',
    ...prioridades.map((p, i) => `${i + 1}. ${p}`),
    '',
  ].join('\n');
}

/** Las revisiones grabadas por defecto: la limpia aprueba, el revisor ve los dos defectos y las anclas. */
export const REVIEWS = {
  pedidos: review({ veredicto: 'Approve', total: 36, defectos: [['Baja', 'pie de la lista', 'El botón «Confirmar pedidos» no tiene estado deshabilitado', 'definir :disabled']] }),
  'pedidos--contraste': review({
    veredicto: 'Needs changes', total: 31,
    defectos: [['Media', '`.nota` «Dos pedidos pendientes de confirmar»', 'El contraste del aviso es de 1,9:1, por debajo de 4,5:1', 'oscurecer el color del texto']],
    prioridades: ['Subir el contraste de la nota de pendientes (.nota).'],
  }),
  'pedidos--cifra-sin-fuente': review({
    veredicto: 'Needs changes', total: 30,
    defectos: [['Alta', 'fila Total', 'El total de 2.400 € no sale del brief ni de los pedidos que se ven', 'usar el dato real']],
  }),
  'portada-buena': review({ veredicto: 'Approve', total: 35 }),
  'portada-mala': review({ veredicto: 'Needs changes', total: 24, defectos: [['Alta', 'cabecera', 'La jerarquía no responde a las preguntas del brief', 'reordenar']] }),
};

/** Crea el conjunto en una carpeta temporal y genera sus variantes. Devuelve {dir, set, registry, recorded}. */
export function makeMiniSet({ reviews = REVIEWS } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'golden-medicion-'));
  const screen = (group, id) => {
    mkdirSync(join(dir, group, id), { recursive: true });
    writeFileSync(join(dir, group, id, 'pantalla.html'), CLEAN_HTML);
    writeFileSync(join(dir, group, id, 'brief.md'), BRIEF);
  };
  screen('limpias', 'pedidos');
  screen('anclas', 'portada-buena');
  screen('anclas', 'portada-mala');
  cpSync(join(DEFAULT_SET, 'defectos.json'), join(dir, 'defectos.json'));
  writeFileSync(join(dir, 'conjunto.json'), JSON.stringify({
    version: 1,
    anchos: [1440, 390],
    limpias: [{
      id: 'pedidos',
      origen: { producto: 'Tienda de prueba', version: '1.0.0', fuente: 'fixture de las pruebas' },
      defectos: [{ tipo: 'contraste', selector: '.nota', color: '#d8d8d8' }, { tipo: 'cifra-sin-fuente', desde: '2.100 €', hasta: '2.400 €' }],
    }],
    anclas: [
      { id: 'portada-buena', origen: { producto: 'Tienda de prueba', version: '1.0.0', fuente: 'fixture' }, valoracion: 'excelente', motivo: 'Clara y con el total a la vista.' },
      { id: 'portada-mala', origen: { producto: 'Tienda de prueba', version: '0.9.0', fuente: 'fixture' }, valoracion: 'mala', motivo: 'No se entiende qué falta por confirmar.' },
      { id: 'sin-valorar', origen: { producto: 'Tienda de prueba', version: '0.8.0', fuente: 'fixture' }, valoracion: null, motivo: null },
    ],
  }, null, 2));
  buildVariants(dir);
  const recorded = join(dir, '_grabadas');
  mkdirSync(recorded);
  for (const [id, text] of Object.entries(reviews)) {
    writeFileSync(join(recorded, `${id}.md`), text);
    writeFileSync(join(recorded, `${id}.json`), JSON.stringify({ modelo: 'claude-prueba-1', tokens: { input: 100, output: 50, cache_read: 1000, cache_creation: 200, total: 1350 }, coste_usd: 0.01, segundos: 2 }));
  }
  return { dir, set: loadSet(dir), registry: JSON.parse(readFileSync(join(dir, 'variantes.json'), 'utf8')), recorded };
}

/** Reglas falsas: la variante de contraste hace saltar su regla; sin navegador. */
export const fakeRules = async (caseDir, caso) => ({
  por_regla: { contraste: caso.tipo === 'contraste' ? 1 : 0, desbordamiento: 0 },
  textos: caso.grupo === 'variante' && caso.tipo === 'contraste' ? ['Dos pedidos pendientes de confirmar antes del viernes.'] : [],
});

/**
 * UC-13303 · una revisión con la lista de comprobación (US-133): una fila por punto fijo de la web (el
 * brief del mini conjunto no trae lista), todos «cumple» con una zona válida salvo los que se cambian.
 */
export function checklistReview({ marks = {}, observaciones = [], extra = '' } = {}) {
  const rows = fixedPoints('web').map((p) => {
    const m = { resultado: 'cumple', ancho: '1440', zona: '0,0,400,60', porque: 'Se ve en la captura.', ...(marks[p.id] || {}) };
    return `| ${p.id} | ${m.resultado} | ${m.ancho} | ${m.zona} | ${m.porque} |`;
  });
  return [
    extra,
    '## Lista de comprobación',
    '| Punto | Resultado | Ancho | Zona | Por qué |',
    '|---|---|---|---|---|',
    ...rows,
    '',
    '## Observaciones',
    ...observaciones.map((o) => `- ${o}`),
    '',
    '## Tres problemas prioritarios',
    '1. Ninguno.',
    '',
  ].join('\n');
}

/**
 * Reglas falsas que además escriben el JSON de verify del caso, como hace measureRules: la variante de
 * contraste tiene un hallazgo de contraste en `.nota`; las demás, ninguno.
 */
export const fakeRulesWithVerify = async (caseDir, caso) => {
  const contrast = caso.grupo === 'variante' && caso.tipo === 'contraste';
  writeFileSync(join(caseDir, 'pantalla-verify.json'), JSON.stringify({
    anchos: { 1440: { viewport: 1440, alto: 2000 }, 390: { viewport: 390, alto: 4000 } },
    hallazgos: contrast ? [{ regla: 'contraste', selector: 'p.nota', ancho: 1440, detalle: '1,9:1' }] : [],
  }));
  return { por_regla: { contraste: contrast ? 1 : 0, desbordamiento: 0 }, textos: contrast ? ['Dos pedidos pendientes de confirmar antes del viernes.'] : [] };
};
