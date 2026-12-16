#!/usr/bin/env node
// Proyectos Canvas de Stitch con la herramienta oficial de Google (US-168).
//
// Uso:
//   node stitch.mjs comprobar
//   node stitch.mjs proyecto --design-md <ruta> --title <título> [--settings .claude/settings.local.json]
//   node stitch.mjs proveedor --feature <feature> [--settings S]
//   node stitch.mjs encargo --feature <feature> --screens <pantallas.json> --design-md <ruta> [--settings S]
//                           [--solo <slug>] [--rehacer <slug>]
//   node stitch.mjs corregir --feature <feature> --pantalla <slug> --cambios <fichero.md> --design-md <ruta>
//                            [--settings S]
//   node stitch.mjs comentarios --feature <feature> [--settings S]
//   node stitch.mjs resolver --feature <feature> --hilo <id> --tipo diseño|alcance --respuesta="<qué se cambió>"
//                            [--pantalla <slug>] [--feedback FB-NNN] [--settings S]
//
// `comprobar` dice si la herramienta está instalada (0.14.1 o posterior) y con sesión: {ok, motivo, orden,
// version}. `orden` es lo que la persona tiene que lanzar.
//
// `proyecto` (UC-16801) deja el proyecto de Stitch del repositorio en un proyecto Canvas cuyo DESIGN.md es
// idéntico al de --design-md, y lo apunta en la configuración (`stitch.projectId` y `stitch.projectType`):
//   - sin proyecto configurado, lo crea;
//   - con uno Canvas, lo reutiliza: nunca crea otro;
//   - con uno antiguo, crea el nuevo y guarda el antiguo en `stitch.legacyProjectId`. El antiguo no se
//     toca: Google lo actualiza desde su web. Si ya lo actualizaron, lo adopta.
//
// `proveedor` (UC-16802) dice con qué se diseña la feature: {proveedor, motivo, canvas}. No llama a Stitch.
//
// `encargo` (UC-16802) pide al agente cada pantalla que falte, con su brief y su dirección, en una sola
// conversación por feature, y deja sus vistas a 1440 y a 390 en `doc/design/{feature}/`. --screens es una
// lista JSON: [{"slug"?, "titulo", "ucs", "brief": "<ruta>", "direccion": "<ruta>", "opcion"?}].
//   - cada pantalla tarda de 2 a 5 minutos; con todo hecho no llama a Stitch;
//   - si se corta o se acaba el cupo, la misma orden sigue por donde iba, sin reenviar lo enviado;
//   - --solo hace una; --rehacer vuelve a encargar una hecha.
// `corregir` pide cambios en una pantalla hecha, en la misma conversación. Las dos imprimen un resumen
// {feature, proyecto, conversacion, hechas, pendientes, avisos}, nunca el HTML. Si el agente toca otra
// pantalla hecha, se restaura en Stitch y sale en `avisos` (UC-16803).
//
// `comentarios` (UC-16803) da los hilos abiertos del lienzo que son de la feature, con su pantalla, su autor
// y su texto: {feature, proyecto, hilos, otras_features, avisos}. Solo lee. `resolver` contesta en un hilo
// con lo que se cambió, lo resuelve y lo apunta; uno de alcance pide su --feedback. Si se corta, la misma
// orden no contesta dos veces.
//
// No usa clave de API ni lee credenciales: la sesión de Google la lleva la herramienta.
//
// Salida: 0 hecho · 1 error, o alguna pantalla pendiente · 2 falta la herramienta o la sesión (imprime
// `motivo` y `orden`) · 3 Stitch no admite más encargos ahora (imprime el resumen: lo hecho y lo que falta).

import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { proveedorDe } from './lib/proveedor.mjs';
import { comprobar, llamar } from './lib/stitch-cli.mjs';
import { comentarios, resolver } from './lib/stitch-comentarios.mjs';
import { corregir, encargo } from './lib/stitch-pantallas.mjs';
import {
  SETTINGS, comoFalta, crearCanvas, escribirConfiguracion, esCanvas, esId, fail, falta, guardarFichero, leerConfiguracion, leerProyecto,
  sinRellenar, urlProyecto,
} from './lib/stitch-proyecto.mjs';

export { SETTINGS, escribirConfiguracion, guardarFichero, leerConfiguracion, leerFichero, leerProyecto, urlProyecto } from './lib/stitch-proyecto.mjs';

// ── proyecto ─────────────────────────────────────────────────────────────

export function proyecto({ designMd, title, settings = SETTINGS }) {
  if (!designMd || !title?.trim()) throw fail('Faltan --design-md o --title', 'USO');
  if (!existsSync(designMd) || !readFileSync(designMd, 'utf8').trim()) throw fail(`${designMd} no existe o está vacío: genera antes el DESIGN.md.`, 'DESIGN_MD');
  const herramienta = comprobar();
  if (!herramienta.ok) throw falta(herramienta);

  const { projectId, projectType, legacyProjectId } = leerConfiguracion(settings).stitch ?? {};
  const previo = sinRellenar(projectId) ? null : projectId;
  if (previo !== null && !esId(previo)) throw fail(`stitch.projectId de ${settings} no es un id de proyecto de Stitch.`, 'CONFIGURACION');

  let id = previo;
  let datos = null;
  let creado = false;
  let antiguoBorrado = false;
  try {
    if (previo) datos = leerProyecto(previo);
    if (!esCanvas(datos)) {
      if (previo && projectType === 'canvas') {
        throw fail(`El proyecto Canvas de la configuración (${previo}) ${datos ? 'no es de tipo Canvas' : 'no existe o no es de esta cuenta'}. No se ha creado otro: corrige stitch.projectId en ${settings}, o quítalo para crear uno nuevo.`, 'CANVAS_NO_VALE');
      }
      antiguoBorrado = previo !== null && datos === null;
      ({ id, datos } = crearCanvas(title, settings));
      creado = true;
    }
  } catch (e) {
    throw comoFalta(e, herramienta.version);
  }

  const avisos = [];
  const cambios = {};
  if (creado) cambios.projectId = id;
  if (projectType !== 'canvas') cambios.projectType = 'canvas';
  let antiguo = esId(legacyProjectId) && !sinRellenar(legacyProjectId) ? legacyProjectId : null;
  if (creado && previo) {
    antiguo = previo;
    if (sinRellenar(legacyProjectId)) cambios.legacyProjectId = previo;
    else if (legacyProjectId !== previo) avisos.push(`stitch.legacyProjectId ya guardaba otro proyecto (${legacyProjectId}) y se conserva. El que se acaba de sustituir es ${previo}: apúntalo si lo necesitas.`);
    if (antiguoBorrado) avisos.push(`El proyecto antiguo ${previo} ya no existe en Stitch o no es de esta cuenta.`);
  }
  // Antes que el DESIGN.md: si algo se corta después, el reintento reutiliza este proyecto.
  if (Object.keys(cambios).length) {
    try {
      escribirConfiguracion(settings, cambios);
    } catch (e) {
      throw fail(`El proyecto es ${urlProyecto(id)}, pero no se ha podido apuntar en ${settings} (${e.code}). Pon «${id}» en stitch.projectId y repite.`, 'CONFIGURACION');
    }
  }

  const { huella, guardado } = guardarFichero({ id, ruta: 'DESIGN.md', local: designMd });
  return {
    proyecto: { id, titulo: datos.title ?? title, tipo: 'canvas', url: llamar(['url', 'project', id]).url },
    creado,
    design_md: { ruta: designMd, huella, guardado, identico: true },
    configuracion: { fichero: settings, cambios },
    antiguo: antiguo ? { id: antiguo, url: urlProyecto(antiguo) } : null,
    avisos,
  };
}

// ── CLI ──────────────────────────────────────────────────────────────────

const USO = `Uso: node stitch.mjs comprobar
     node stitch.mjs proyecto --design-md <ruta> --title <título> [--settings ${SETTINGS}]
     node stitch.mjs proveedor --feature <feature> [--settings S]
     node stitch.mjs encargo --feature <feature> --screens <pantallas.json> --design-md <ruta> [--settings S] [--solo <slug>] [--rehacer <slug>]
     node stitch.mjs corregir --feature <feature> --pantalla <slug> --cambios <fichero.md> --design-md <ruta> [--settings S]
     node stitch.mjs comentarios --feature <feature> [--settings S]
     node stitch.mjs resolver --feature <feature> --hilo <id> --tipo diseño|alcance --respuesta="<qué se cambió>" [--pantalla <slug>] [--feedback FB-NNN] [--settings S]`;

const imprimir = (objeto) => console.log(JSON.stringify(objeto, null, 2));

const TEXTO = { type: 'string' };

const imprimirPantallas = (r) => {
  imprimir(r);
  return r.pendientes.length ? 1 : 0;
};

const SUBCOMANDOS = {
  comprobar: {
    options: {},
    hacer: () => {
      const r = comprobar();
      imprimir(r);
      return r.ok ? 0 : 2;
    },
  },
  proyecto: {
    options: { 'design-md': TEXTO, title: TEXTO, settings: TEXTO },
    hacer: (v) => {
      imprimir(proyecto({ designMd: v['design-md'], title: v.title, settings: v.settings }));
      return 0;
    },
  },
  proveedor: {
    options: { feature: TEXTO, settings: TEXTO },
    hacer: (v) => {
      imprimir(proveedorDe(v));
      return 0;
    },
  },
  encargo: {
    options: { feature: TEXTO, screens: TEXTO, 'design-md': TEXTO, settings: TEXTO, solo: TEXTO, rehacer: TEXTO },
    hacer: async ({ 'design-md': designMd, ...v }) => imprimirPantallas(await encargo({ ...v, designMd })),
  },
  corregir: {
    options: { feature: TEXTO, pantalla: TEXTO, cambios: TEXTO, 'design-md': TEXTO, settings: TEXTO },
    hacer: async ({ 'design-md': designMd, ...v }) => imprimirPantallas(await corregir({ ...v, designMd })),
  },
  comentarios: {
    options: { feature: TEXTO, settings: TEXTO },
    hacer: (v) => {
      imprimir(comentarios(v));
      return 0;
    },
  },
  resolver: {
    options: { feature: TEXTO, hilo: TEXTO, tipo: TEXTO, respuesta: TEXTO, pantalla: TEXTO, feedback: TEXTO, settings: TEXTO },
    hacer: (v) => {
      imprimir(resolver(v));
      return 0;
    },
  },
};

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const sub = Object.hasOwn(SUBCOMANDOS, cmd ?? '') ? SUBCOMANDOS[cmd] : null;
  if (!sub) {
    console.error(USO);
    return 1;
  }
  try {
    return await sub.hacer(parseArgs({ args, options: sub.options }).values);
  } catch (e) {
    if (e.comprobacion) {
      imprimir(e.comprobacion);
      return 2;
    }
    if (e.resumen) imprimir(e.resumen);
    console.error(`${cmd}: ${e.message}`);
    if (e.remediation) console.error(`Qué hacer, según la herramienta: ${e.remediation}`);
    if (e.code === 'USO' || e.code?.startsWith?.('ERR_PARSE_ARGS')) console.error(USO);
    return e.code === 'SIN_CUPO' ? 3 : 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main().then((codigo) => { process.exitCode = codigo; });
}
