/**
 * El texto entero de una skill: su SKILL.md y sus referencias (UC-15802, US-158).
 *
 * Desde US-158 una skill grande es un núcleo (SKILL.md) y unas referencias (reference/*.md) que
 * cada paso nombra. Las pruebas que buscan una frase de la skill la buscan aquí: si la frase cambia
 * de fichero, la prueba sigue valiendo; si desaparece, falla. Mismo orden que tests/_skill_text.py:
 * el SKILL.md y las referencias en el orden en que las nombra; las demás al final, por nombre.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(import.meta.url), '../../../..');

export function skillFiles(name, root = ROOT) {
  const base = join(root, '.claude', 'skills', name);
  const core = join(base, 'SKILL.md');
  const refsDir = join(base, 'reference');
  const refs = existsSync(refsDir) ? readdirSync(refsDir).filter((f) => f.endsWith('.md')).sort() : [];
  const named = [];
  for (const m of readFileSync(core, 'utf8').matchAll(/reference\/([A-Za-z0-9._-]+\.md)/g)) {
    if (!named.includes(m[1])) named.push(m[1]);
  }
  const ordered = named.filter((n) => refs.includes(n));
  for (const r of refs) if (!ordered.includes(r)) ordered.push(r);
  return [core, ...ordered.map((r) => join(refsDir, r))];
}

export function skillText(name, root = ROOT) {
  return skillFiles(name, root).map((p) => readFileSync(p, 'utf8')).join('\n');
}
