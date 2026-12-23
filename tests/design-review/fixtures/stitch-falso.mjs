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
//           Un fallo también puede ser {"crudo": "texto", "salida": 1} o {"cuelga": <ms>}. Con
//           {"code": "TIMEOUT", "hecho": true} la orden se hace y lo que se corta es la respuesta.
//   antes:  {"save file": [{"ruta": "DESIGN.md", "contenido": "…"}]}   alguien guarda justo antes.
//
// Turnos del agente (UC-16802), en cola, uno por `create message`. Sin guion, el agente guarda una página en
// la ruta del encargo y contesta:
//   turnos: [{"ficheros": {"screens/f/x.html": "…"}, "respuesta": "…", "error": "…",
//             "falla": "TIMEOUT", "consultas": 2, "llega": false}]
//   `falla` corta la espera con el turno en marcha: sigue ACTIVE durante `consultas` lecturas de la
//   conversación y después guarda y contesta. Con `llega: false`, el mensaje no llega a Stitch.
//   Un fichero a null es uno que el agente borra, con su marco.
//
// Comentarios del lienzo (UC-16803), por proyecto:
//   comentarios: {"88": [{"id": "T1", "anchorId": "node_1", "authorId": "1001", "content": "…", "resolved": false,
//                         "replies": [{"authorId": "1002", "agentId": "ext-…", "content": "…"}]}]}
//   Sin `anchorId`, no está sobre un marco. `comentariosCortados: true` pone isTruncated, y
//   `repliesTruncated: true` en un hilo, que ni `get comment` las da todas.
//
// Loop (UC-16901), con las formas del paquete: nadie las ha visto aún con datos reales.
//   espacios: {"w1": {"displayName": "…", "repositories": ["o/r"], "isDefault": false, "loops": []}}
//   `loopAcceso: false` es una cuenta sin acceso: no ve espacios, y solo falla al crear uno.
//   `espaciosCortados` y `loopsCortados` ponen isTruncated. `reposSinApp: ["o/r"]` son los que la app de GitHub
//   de Stitch no puede leer: añadirlos da el mismo código que no tener acceso. Con `altaCallada: true`, añadir
//   un repo dice que sí y no lo añade. `autonomiaDelServidor` es la que deja Stitch, se pida la que se pida.
//
// Mejoras de Loop (UC-16902), por espacio:
//   espacios: {"w1": {…, "mejoras": [{"id": "i1", "title": "…", "description": {"segments": [{"text": "…"}]},
//                                     "state": "ACTIVE", "priority": {"value": "P1"}, "severity": {"value": "S2"}}]}}
//   Se puede dar otro `name`. Una descartada no sale en la lista, salvo con `verDescartadas: true`, que es una opción
//   de la herramienta. `mejorasCortadas: ["w1"]` pone isTruncated. Como en la de verdad, un campo que Stitch no
//   conoce tumba la lista, y descartar una que no existe da PARTIAL_FAILURE, sin decir por qué.
//
// Para una orden nueva: su fila en ORDENES, con las opciones que admite y la función que devuelve `data`.

import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
  conversaciones: {},
  turnos: [],
  nodos: {},
  comentarios: {},
  comentariosCortados: false,
  loopAcceso: true,
  espacios: {},
  espaciosCortados: false,
  loopsCortados: false,
  verDescartadas: false,
  mejorasCortadas: [],
  reposSinApp: [],
  altaCallada: false,
  autonomiaDelServidor: null,
  plantillas: [
    { templateId: 'menos-friccion', title: 'Menos fricción', description: 'Pasos de más.', objective: 'Quitar pasos al hacer un pedido', autonomyLevel: 'SUBMIT_ASSETS', emoji: 'x' },
    { templateId: 'accesible', title: 'Para todo el mundo', description: 'Accesibilidad.', objective: 'Que se pueda usar con teclado', autonomyLevel: 'CREATE_ASSETS', emoji: 'y' },
  ],
  fallos: {},
  antes: {},
};
const MIME = { '.md': 'text/markdown', '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.txt': 'text/plain' };
const SIN_VALOR = new Set(['json', 'wait', 'templates', 'no-cache']);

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

// ── Conversaciones, turnos y marcos (UC-16802) ───────────────────────────

function laConversacion(id, proyecto) {
  elProyecto(proyecto);
  const c = estado.conversaciones[id];
  if (!c || c.projectId !== proyecto) throw new Fallo('RESOURCE_NOT_FOUND', `Conversation '${id}' not found.`);
  return c;
}

function apuntarMensaje(c, sender, type, text) {
  const id = `m-${estado.siguiente++}`;
  c.mensajes.push({ id, messageId: id, conversationId: c.id, projectId: c.projectId, sender, type, text, createTime: new Date(1.8e12 + estado.siguiente * 1000).toISOString() });
}

function ponerMarco(proyecto, ruta, { size, title, after, at }) {
  enDisco(proyecto, ruta);
  const nodos = (estado.nodos[proyecto] ??= []);
  let nodo = nodos.find((n) => n.sourceUri === ruta);
  if (!nodo) {
    const [width, height] = size.split('x').map(Number);
    const [x, y] = at?.split(',').map(Number) ?? [];
    nodo = { id: `node_${estado.siguiente++}`, sourceUri: ruta, type: 'screen', title, width, height, ...(at ? { x, y } : {}), ...(after ? { after } : {}) };
    nodos.push(nodo);
  }
  return nodo;
}

// Lo que hace el agente al acabar el turno.
function terminarTurno(c) {
  const { ficheros, respuesta = 'Hecho.', error } = c.turno;
  for (const [ruta, texto] of Object.entries(ficheros)) {
    if (texto === null) {
      rmSync(enDisco(c.projectId, ruta), { force: true });
      estado.nodos[c.projectId] = (estado.nodos[c.projectId] ?? []).filter((n) => n.sourceUri !== ruta);
      continue;
    }
    escribir(c.projectId, ruta, texto);
    if (ruta.endsWith('.html')) ponerMarco(c.projectId, ruta, { size: '1440x1024', title: 'Del agente' });
  }
  apuntarMensaje(c, 'AGENT', error ? 'error' : 'message_completed', error ?? respuesta);
  Object.assign(c, { state: 'IDLE', turno: null });
  return respuesta;
}

Object.assign(ORDENES, {
  'create conversation': {
    opciones: ['title', 'project'],
    hacer: (_, { title, project }) => {
      elProyecto(project);
      const id = String(estado.siguiente++);
      estado.conversaciones[id] = { id, projectId: project, title, state: 'IDLE', mensajes: [], turno: null };
      return { resource: 'conversation', name: `projects/${project}/conversations/${id}`, title, state: 'IDLE', id, conversationId: id, projectId: project };
    },
  },
  'get conversation': {
    opciones: ['project'],
    hacer: ([id], { project }) => {
      const c = laConversacion(id, project);
      if (c.turno && c.turno.consultas-- <= 0) terminarTurno(c);
      return { id, title: c.title, state: c.state };
    },
  },
  'find messages': {
    opciones: ['conversation', 'project'],
    hacer: (_, { conversation, project }) => ({ resource: 'message', items: laConversacion(conversation, project).mensajes }),
  },
  'create message': {
    opciones: ['conversation', 'wait-timeout', 'project'],
    hacer: ([texto], { conversation, project }) => {
      const c = laConversacion(conversation, project);
      if (c.state !== 'IDLE') throw new Fallo('CONVERSATION_BUSY', 'stitch-falso: hay un turno en marcha.');
      const ruta = /`(screens\/[^`]+\.html)`/.exec(texto)?.[1];
      const guion = estado.turnos.shift() ?? {};
      if (guion.llega === false) throw new Fallo(guion.falla);
      apuntarMensaje(c, 'USER', 'user_input', texto);
      const n = c.mensajes.length;
      c.turno = { consultas: 0, ficheros: { [ruta]: `<!doctype html><html><head><title>P</title></head><body>${ruta} v${n}</body></html>` }, ...guion };
      c.state = 'ACTIVE';
      if (guion.falla) throw new Fallo(guion.falla);
      const responseText = terminarTurno(c);
      return { resource: 'message', id: `m-${n}`, conversationId: conversation, sender: 'USER', waited: true, responseText, screens: [] };
    },
  },
  'add node': {
    opciones: ['type', 'size', 'title', 'after', 'at', 'project'],
    hacer: ([ruta], { project, ...o }) => {
      elProyecto(project);
      if (!existsSync(enDisco(project, ruta))) throw new Fallo('RESOURCE_NOT_FOUND', `File '${ruta}' not found.`);
      return ponerMarco(project, ruta, o);
    },
  },
});

// ── Comentarios (UC-16803) ───────────────────────────────────────────────

const EN_LA_LISTA = 5; // respuestas que trae `find comments`

function comentario(hilo, { id, authorId, agentId, content, createTime }) {
  return { id, commentId: id, name: `${hilo}/comments/${id}`, threadId: hilo.split('/').pop(), authorId, ...(agentId ? { agentId } : {}), content, createTime, updateTime: createTime };
}

// Las respuestas que prepara una prueba pueden venir sin id ni fecha.
const respuestasDe = (h) => (h.replies ?? []).map((r, i) => ({ id: `${h.id}-r${i + 1}`, createTime: new Date(1.8e12 + (i + 1) * 60_000).toISOString(), ...r }));

function hilo(proyecto, h, tope = Infinity) {
  const name = `projects/${proyecto}/threads/${h.id}`;
  const todas = respuestasDe(h).map((r) => comentario(name, r));
  const replies = todas.slice(Math.max(0, todas.length - tope));
  const createTime = new Date(1.8e12).toISOString();
  return {
    id: h.id, threadId: h.id, name, projectId: proyecto, ...(h.anchorId ? { anchorId: h.anchorId } : {}), coordinateX: 12, coordinateY: 24,
    resolved: h.resolved ?? false, replyCount: todas.length, rootComment: comentario(name, { createTime, ...h, id: `${h.id}-0` }),
    recentReplies: todas.slice(-EN_LA_LISTA), replies, createTime, updateTime: createTime,
  };
}

function elHilo(id, proyecto) {
  elProyecto(proyecto);
  const h = estado.comentarios[proyecto]?.find((x) => x.id === id);
  if (!h) throw new Fallo('RESOURCE_NOT_FOUND', `Comment '${id}' not found.`);
  return h;
}

Object.assign(ORDENES, {
  'find nodes': {
    opciones: ['type', 'project'],
    hacer: (_, { type, project }) => {
      elProyecto(project);
      const items = (estado.nodos[project] ?? []).filter((n) => !type || n.type === type);
      return { resource: 'node', items, returnedCount: items.length, isTruncated: false };
    },
  },
  'find comments': {
    opciones: ['filter', 'project'],
    hacer: (_, { filter, project }) => {
      elProyecto(project);
      const items = (estado.comentarios[project] ?? []).filter((h) => filter !== 'active' || !h.resolved).map((h) => hilo(project, h, EN_LA_LISTA));
      return { resource: 'comment', items, returnedCount: items.length, isTruncated: estado.comentariosCortados, filter };
    },
  },
  'get comment': {
    opciones: ['project'],
    hacer: ([id], { project }) => {
      const h = elHilo(id, project);
      return { resource: 'comment', ...hilo(project, h), ...(h.repliesTruncated ? { repliesTruncated: true } : {}) };
    },
  },
  'reply comment': {
    opciones: ['content', 'project'],
    hacer: ([id, texto], { content = texto, project }) => {
      const h = elHilo(id, project);
      if (!content) throw new Fallo('INVALID_ARGUMENTS', 'Missing reply content.');
      h.replies = respuestasDe(h);
      const n = estado.siguiente++;
      h.replies.push({ id: `c-${n}`, authorId: '1001', agentId: 'ext-claude-code-v1', content, createTime: new Date(1.8e12 + n * 1e6).toISOString() });
      return { resource: 'comment', ...comentario(`projects/${project}/threads/${id}`, h.replies.at(-1)) };
    },
  },
  'resolve comment': {
    opciones: ['project'],
    hacer: ([id], { project }) => {
      const h = elHilo(id, project);
      h.resolved = true;
      return { resource: 'comment', ...hilo(project, h) };
    },
  },
});

// ── Loop: espacios, plantillas y loops (UC-16901) ────────────────────────

function elEspacio(id) {
  if (!id) throw new Fallo('MISSING_WORKSPACE', 'Workspace required.', "Run 'stitch find workspaces' to list them.");
  const e = estado.espacios[id];
  if (!e) throw new Fallo('RESOURCE_NOT_FOUND', `Workspace '${id}' not found.`);
  return e;
}

function espacio(id) {
  const { displayName, repositories = [], isDefault = false } = elEspacio(id);
  return {
    name: `workspaces/${id}`, id, displayName, isDefault, description: 'Larga.',
    repositories: repositories.map((r, i) => ({ id: `${id}-${i}`, url: `https://github.com/${r}`, displayName: r.split('/')[1], owner: r.split('/')[0] })),
  };
}

const conCampos = (o, fields) => (fields ? Object.fromEntries(fields.split(',').filter((f) => f in o).map((f) => [f, o[f]])) : o);

// Probado con la cuenta real el 2026-12-23 (0.14.1): en loops y mejoras, un campo que Stitch no admite tumba la
// lista entera, y `id` no lo admite. En los espacios sí.
const CAMPOS_LOOP = new Set(['name', 'objective', 'autonomyLevel']);
function soloCampos(fields, admitidos) {
  if (fields?.split(',').some((f) => !admitidos.has(f))) throw new Fallo('VALIDATION_ERROR', 'Request contains an invalid argument.');
}

Object.assign(ORDENES, {
  'find workspaces': {
    opciones: ['fields', 'limit'],
    // La guía del paquete dice que el espacio por defecto no sale; aquí sale, que es el peor caso.
    hacer: (_, { fields }) => {
      const items = estado.loopAcceso ? Object.keys(estado.espacios).map((id) => conCampos(espacio(id), fields)) : [];
      return { resource: 'workspaces', items, returnedCount: items.length, isTruncated: estado.espaciosCortados };
    },
  },
  'get workspace': { opciones: ['fields'], hacer: ([id], { fields }) => conCampos(espacio(id), fields) },
  'create workspace': {
    opciones: ['name'],
    hacer: (_, { name }) => {
      if (!name) throw new Fallo('VALIDATION_ERROR', 'displayName is required.');
      if (!estado.loopAcceso) throw new Fallo('PERMISSION_DENIED', 'The caller does not have permission.');
      const id = `w${estado.siguiente++}`;
      estado.espacios[id] = { displayName: name, repositories: [], loops: [] };
      return espacio(id);
    },
  },
  'edit workspace': {
    opciones: ['add-repo'],
    hacer: ([id], { 'add-repo': repo }) => {
      const e = elEspacio(id);
      if (estado.reposSinApp.includes(repo)) throw new Fallo('PERMISSION_DENIED', 'The caller does not have permission.');
      if (!estado.altaCallada) (e.repositories ??= []).push(repo);
      return espacio(id);
    },
  },
  'find loops': {
    opciones: ['workspace', 'fields', 'limit'],
    hacer: (_, { workspace, fields }) => {
      soloCampos(fields, CAMPOS_LOOP);
      const items = (elEspacio(workspace).loops ?? []).map((l) => conCampos(l, fields));
      return { resource: 'loops', items, returnedCount: items.length, isTruncated: estado.loopsCortados };
    },
  },
  'create loop': {
    opciones: ['workspace', 'template', 'autonomy-level'],
    hacer: (_, { workspace, templates, template, 'autonomy-level': pedida }) => {
      const e = elEspacio(workspace);
      if (templates) return { templates: estado.plantillas };
      const p = estado.plantillas.find((x) => x.templateId === template);
      if (!p) throw new Fallo('VALIDATION_ERROR', `Unknown template '${template}'.`);
      const id = `g${estado.siguiente++}`;
      const loop = { name: `workspaces/${workspace}/goals/${id}`, id, objective: p.objective, autonomyLevel: estado.autonomiaDelServidor ?? pedida ?? p.autonomyLevel };
      (e.loops ??= []).push(loop);
      return loop;
    },
  },
});

// ── Loop: mejoras (UC-16902) ─────────────────────────────────────────────

const CAMPOS_MEJORA = new Set(['name','title', 'description', 'state', 'priority', 'severity', 'gapNature', 'evidence', 'goals', 'createTime', 'updateTime']);

const lasMejoras = (espacioId) => (elEspacio(espacioId).mejoras ?? []).map((m) => ({ name: `workspaces/${espacioId}/insights/${m.id}`, state: 'ACTIVE', ...m }));

Object.assign(ORDENES, {
  'find insights': {
    opciones: ['workspace', 'fields', 'limit'],
    hacer: (_, { workspace, fields, limit }) => {
      soloCampos(fields, CAMPOS_MEJORA);
      const todas = lasMejoras(workspace).filter((m) => estado.verDescartadas || m.state !== 'DISMISSED');
      // `url` no es un campo que se pueda pedir: si Stitch la da algún día, llega sin pedirla.
      const items = todas.slice(0, Number(limit)).map((m) => ({ ...conCampos(m, fields), ...(m.url ? { url: m.url } : {}) }));
      return { resource: 'insights', items, returnedCount: items.length, isTruncated: todas.length > items.length || estado.mejorasCortadas.includes(workspace) };
    },
  },
  'get insight': {
    opciones: ['workspace'],
    hacer: ([id], { workspace }) => {
      const m = lasMejoras(workspace).find((x) => x.id === id);
      if (!m) throw new Fallo('RESOURCE_NOT_FOUND', `Insight '${id}' not found.`);
      return m;
    },
  },
  'dismiss insights': {
    opciones: ['workspace'],
    hacer: ([id], { workspace }) => {
      const m = (elEspacio(workspace).mejoras ?? []).find((x) => x.id === id);
      if (!m) throw new Fallo('PARTIAL_FAILURE', 'Failed to dismiss 1 of 1 insights.');
      m.state = 'DISMISSED';
      return { success: true, dismissed: [id], failed: [], count: 1, workspace };
    },
  },
});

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
      const [, nombre, , pegado] = /^--([^=]+)(=([^]*))?$/.exec(args[i]);
      if (!SIN_VALOR.has(nombre) && !admitidas.includes(nombre)) throw new Fallo('INVALID_ARGUMENTS', `Unknown option '--${nombre}'.`);
      opciones[nombre] = SIN_VALOR.has(nombre) ? true : pegado ?? args[++i];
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
    if (fallo && !fallo.hecho) throw new Fallo(fallo.code, fallo.message, fallo.remediation);
    if (clave === '--version') console.log(estado.version);
    else if (clave === 'status') imprimir(status());
    else {
      const orden = ORDENES[clave];
      if (!orden) throw new Fallo('INVALID_ARGUMENTS', `stitch-falso: orden no contemplada «${clave}».`);
      const { sueltos, opciones } = separar(argv.slice(2), orden.opciones);
      if (antes) escribir(opciones.project, antes.ruta, antes.contenido);
      const data = orden.hacer(sueltos, opciones);
      if (fallo) throw new Fallo(fallo.code, fallo.message, fallo.remediation);
      guardarEstado();
      imprimir({ success: true, data });
    }
  } catch (e) {
    if (!(e instanceof Fallo)) throw e;
    guardarEstado(); // un turno cortado sigue en el servidor
    imprimir({ success: false, error: { code: e.code, message: e.message, recoverable: false, ...(e.remediation ? { remediation: e.remediation } : {}) } });
    process.exitCode = 1;
  }
}
