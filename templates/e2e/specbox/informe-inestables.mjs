// Informe de pruebas inestables de SpecBox (UC-14804): las que fallan y pasan al repetirlas.
//
// Un reportero de Playwright (configBase de paralelo.mjs lo añade). Al terminar escribe
// `.quality/e2e/inestables.json` en la raíz del repositorio (o donde diga la opción `salida`) con cada
// inestable por su nombre, y lo cuenta en el resumen. No cambia el resultado: Playwright ya da por
// buena una prueba que pasa en el reintento, así que no bloquea la entrega; una que falla también en
// el reintento sigue en rojo y no sale aquí.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

/** La raíz del repositorio (la carpeta con .git) desde `dir`; si no hay, `dir`. */
export function raizDelRepo(dir) {
  let actual = dir;
  for (;;) {
    if (existsSync(join(actual, '.git'))) return actual;
    const padre = dirname(actual);
    if (padre === actual) return dir;
    actual = padre;
  }
}

const posix = (p) => p.split(sep).join('/');

export default class InformeInestables {
  constructor({ salida } = {}) {
    this.salida = salida ?? null;
    this.pruebas = new Map();
  }

  printsToStdio() {
    return false;
  }

  onBegin(config) {
    this.base = config.configFile ? dirname(config.configFile) : config.rootDir;
  }

  onTestEnd(test, result) {
    this.pruebas.set(test.id, { test, intentos: result.retry + 1 });
  }

  onEnd() {
    const inestables = [];
    for (const { test, intentos } of this.pruebas.values()) {
      if (test.outcome() !== 'flaky') continue;
      const titulo = test.titlePath().slice(3).join(' › ') || test.title;
      inestables.push({
        titulo,
        fichero: posix(relative(this.base, test.location.file)),
        linea: test.location.line,
        proyecto: test.parent?.project()?.name ?? '',
        intentos,
      });
    }
    inestables.sort((a, b) => a.fichero.localeCompare(b.fichero) || a.linea - b.linea);
    const destino = this.salida ?? join(raizDelRepo(this.base), '.quality', 'e2e', 'inestables.json');
    mkdirSync(dirname(destino), { recursive: true });
    writeFileSync(destino, `${JSON.stringify({ generado: new Date().toISOString(), total: inestables.length, inestables }, null, 2)}\n`);
    if (inestables.length) {
      const lineas = inestables.map((p) => `  · ${p.titulo} (${p.fichero}:${p.linea}${p.proyecto ? `, ${p.proyecto}` : ''})`);
      process.stdout.write(`\nInestables (fallan y pasan al repetirlas; no bloquean): ${inestables.length}\n${lineas.join('\n')}\n`);
    }
  }
}
