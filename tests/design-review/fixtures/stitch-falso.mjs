#!/usr/bin/env node
// Herramienta de Stitch simulada (US-168): responde con las formas de `@google/stitch` 0.14.1 y no sale a
// la red. Las pruebas la ponen en SPECBOX_STITCH_BIN. Datos inventados.
//
// Todo vive en la carpeta de STITCH_FALSO_DIR:
//   estado.json            lo que hay en «Stitch» y los casos preparados (ver INICIAL); puede no existir
//   ficheros/<proyecto>/…  los bytes de cada fichero guardado
//   llamadas.jsonl         el argv de cada llamada, en orden
//
// Casos que una prueba prepara en estado.json, por `<verbo recurso>` y en cola (uno por llamada):
//   fallos: {"get project": [null, {"code": "NETWORK_ERROR"}]}   la primera va bien y la segunda falla.
//           Un fallo también puede ser {"crudo": "texto", "salida": 1} o {"cuelga": <ms>}.
//   antes:  {"save file": [{"ruta": "DESIGN.md", "contenido": "…"}]}   alguien guarda justo antes.
//
// Para una orden nueva: su fila en ORDENES, con las opciones que admite y la función que devuelve `data`.

import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';

const INICIAL = {
  version: '0.14.1',
  authenticated: true,
  canvasPresent: true,
  experiments: { loop: true, canvas: true },
  siguiente: 1001,
  tipoAlCrear: 'DESIGN_V2',
  alterarAlGuardar: false,
  proyectos: {},
  fallos: {},
  antes: {},
};
const MIME = { '.md': 'text/markdown', '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.txt': 'text/plain' };
const SIN_VALOR = new Set(['json', 'wait']);

class Fallo extends Error {
  constructor(code, message = `Fallo simulado: ${code}`, remediation) {
    super(message);
    Object.assign(this, { code, remediation });
  }
}

const dir = process.env.STITCH_FALSO_DIR;
if (!dir) {
  console.error('stitch-falso: falta STITCH_FALSO_DIR');
  process.exit(1);
}
const argv = process.argv.slice(2);
const ficheroEstado = join(dir, 'estado.json');
const estado = { ...INICIAL, ...(existsSync(ficheroEstado) ? JSON.parse(readFileSync(ficheroEstado, 'utf8')) : {}) };
const guardarEstado = () => writeFileSync(ficheroEstado, `${JSON.stringify(estado, null, 2)}\n`);

// ── Proyectos y ficheros ─────────────────────────────────────────────────

function elProyecto(id) {
  if (!id) throw new Fallo('MISSING_PROJECT', 'Project id is required.', 'Pass --project <id>.');
  const p = estado.proyectos[id];
  if (!p) throw new Fallo('RESOURCE_NOT_FOUND', `Project '${id}' not found.`);
  return { name: `projects/${id}`, origin: 'MCP', screenInstances: [], ...p };
}

function enDisco(proyecto, ruta) {
  if (!ruta || ruta.startsWith('/') || ruta.split('/').includes('..')) throw new Fallo('INVALID_PATH', `Invalid path '${ruta}'.`);
  return join(dir, 'ficheros', proyecto, ...ruta.split('/'));
}

function ficha(proyecto, ruta) {
  const bytes = readFileSync(enDisco(proyecto, ruta));
  return {
    id: ruta,
    path: ruta,
    mimeType: MIME[extname(ruta)] || 'application/octet-stream',
    sizeBytes: bytes.length,
    etag: `"${createHash('sha256').update(bytes).digest('hex')}"`,
    isDirectory: false,
  };
}

function escribir(proyecto, ruta, bytes) {
  const destino = enDisco(proyecto, ruta);
  mkdirSync(dirname(destino), { recursive: true });
  writeFileSync(destino, bytes);
}

function rutas(proyecto, sub = '') {
  const base = join(dir, 'ficheros', proyecto, sub);
  if (!existsSync(base)) return [];
  return readdirSync(base, { withFileTypes: true })
    .flatMap((d) => (d.isDirectory() ? rutas(proyecto, `${sub}${d.name}/`) : [`${sub}${d.name}`]))
    .sort();
}

// ── Órdenes: `<verbo recurso>` → opciones que admite y qué devuelve ──────

const ORDENES = {
  'create project': {
    opciones: ['title'],
    hacer: (_, { title }) => {
      if (!title) throw new Fallo('INVALID_ARGUMENTS', 'Missing --title.');
      const id = String(estado.siguiente++);
      estado.proyectos[id] = { title, projectType: estado.tipoAlCrear };
      return elProyecto(id);
    },
  },
  'get project': { opciones: [], hacer: ([id]) => elProyecto(id) },
  'url project': {
    opciones: [],
    hacer: ([id]) => {
      elProyecto(id);
      return { url: `https://stitch.google.com/projects/${id}` };
    },
  },
  'find files': {
    opciones: ['project'],
    hacer: (_, { project }) => {
      elProyecto(project);
      const items = rutas(project).map((r) => ficha(project, r));
      return { resource: 'file', items, returnedCount: items.length, isTruncated: false };
    },
  },
  'get file': {
    opciones: ['project', 'out'],
    hacer: ([ruta], { project, out }) => {
      elProyecto(project);
      if (!existsSync(enDisco(project, ruta))) throw new Fallo('RESOURCE_NOT_FOUND', `File '${ruta}' not found.`);
      const bytes = readFileSync(enDisco(project, ruta));
      if (out) writeFileSync(out, bytes);
      return { ...ficha(project, ruta), content: bytes.toString('utf8'), ...(out ? { writtenTo: out } : {}) };
    },
  },
  'save file': {
    opciones: ['project', 'file', 'etag'],
    hacer: ([ruta], { project, file, etag }) => {
      elProyecto(project);
      const hay = existsSync(enDisco(project, ruta)) ? ficha(project, ruta).etag : null;
      if (etag && etag !== hay) {
        throw new Fallo('ETAG_CONFLICT', `ETag conflict while saving file(s) in project '${project}'.`, "Fetch the latest file and etag with 'stitch get file <path>' and retry.");
      }
      const bytes = readFileSync(file);
      escribir(project, ruta, estado.alterarAlGuardar ? Buffer.concat([bytes, Buffer.from('\n')]) : bytes);
      const { path, sizeBytes, mimeType, etag: nuevo } = ficha(project, ruta);
      return { path, sizeBytes, mimeType, etag: nuevo };
    },
  },
};

// `status` es la única que responde sin el envoltorio success/data.
function status() {
  if (!estado.authenticated) return { authenticated: false, experiments: estado.experiments, canvas: { present: false } };
  return {
    authenticated: true,
    user: 'persona@example.com',
    status: 'Valid',
    experiments: estado.experiments,
    canvas: { credential: 'oauth', present: estado.canvasPresent, authMethod: 'oauth' },
  };
}

// ── Entrada ──────────────────────────────────────────────────────────────

function separar(args, admitidas) {
  const sueltos = [];
  const opciones = {};
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith('--')) sueltos.push(args[i]);
    else {
      const nombre = args[i].slice(2);
      if (!SIN_VALOR.has(nombre) && !admitidas.includes(nombre)) throw new Fallo('INVALID_ARGUMENTS', `Unknown option '--${nombre}'.`);
      opciones[nombre] = SIN_VALOR.has(nombre) ? true : args[++i];
    }
  }
  return { sueltos, opciones };
}

const imprimir = (objeto) => console.log(JSON.stringify(objeto));

mkdirSync(dir, { recursive: true });
appendFileSync(join(dir, 'llamadas.jsonl'), `${JSON.stringify(argv)}\n`);

const clave = argv[0] === '--version' || argv[0] === 'status' ? argv[0] : argv.slice(0, 2).join(' ');
const fallo = estado.fallos[clave]?.shift();
const antes = estado.antes[clave]?.shift();
if (fallo !== undefined || antes !== undefined) guardarEstado();

if (fallo?.cuelga) {
  setTimeout(() => {}, fallo.cuelga);
} else if (fallo?.crudo !== undefined) {
  console.log(fallo.crudo);
  process.exitCode = fallo.salida ?? 0;
} else {
  try {
    if (fallo) throw new Fallo(fallo.code, fallo.message, fallo.remediation);
    if (clave === '--version') console.log(estado.version);
    else if (clave === 'status') imprimir(status());
    else {
      const orden = ORDENES[clave];
      if (!orden) throw new Fallo('INVALID_ARGUMENTS', `stitch-falso: orden no contemplada «${clave}».`);
      const { sueltos, opciones } = separar(argv.slice(2), orden.opciones);
      if (antes) escribir(opciones.project, antes.ruta, antes.contenido);
      const data = orden.hacer(sueltos, opciones);
      guardarEstado();
      imprimir({ success: true, data });
    }
  } catch (e) {
    if (!(e instanceof Fallo)) throw e;
    imprimir({ success: false, error: { code: e.code, message: e.message, recoverable: false, ...(e.remediation ? { remediation: e.remediation } : {}) } });
    process.exitCode = 1;
  }
}
