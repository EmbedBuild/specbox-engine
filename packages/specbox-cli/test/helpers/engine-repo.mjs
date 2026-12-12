// UC-16001 — un engine de juguete para las pruebas de `specbox actualizar`: un repo «origen» con dos
// etiquetas (v6.59.1 y v6.59.2) y skills que cambian, se añaden y se retiran entre las dos, y la copia
// gestionada clonada de él en la versión de antes. Todo en carpetas temporales; nunca la red.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";

export function write(root, rel, content) {
  const path = join(root, rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

export const sha = (s) => createHash("sha256").update(s).digest("hex");

const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, ...args], { stdio: ["ignore", "pipe", "ignore"] }).toString();

/**
 * Origen con v6.59.1 (skills plan, prd, vieja) y v6.59.2 (plan cambia, vieja se retira, nueva se añade;
 * con `sinCambiarPlan`, plan sigue igual y la versión solo añade una y retira otra).
 * Devuelve { origin, home, copia } con la copia gestionada en `<home>/specbox-engine` en v6.59.1.
 */
export function engineRepo({ copiaEn = "v6.59.1", sinCopia = false, sinCambiarPlan = false, changelogLargo = false } = {}) {
  const origin = mkdtempSync(join(tmpdir(), "specbox-origen-"));
  git(origin, "init", "-q");
  git(origin, "config", "user.email", "t@t");
  git(origin, "config", "user.name", "t");
  write(origin, "ENGINE_VERSION.yaml", "version: 6.59.1\ncodename: \"Uno\"\n");
  write(origin, "CHANGELOG.md", "# Changelog\n\n## [6.59.1] — Uno\n");
  write(origin, ".claude/skills/plan/SKILL.md", "plan v1\n");
  write(origin, ".claude/skills/prd/SKILL.md", "prd v1\n");
  write(origin, ".claude/skills/vieja/SKILL.md", "vieja\n");
  write(origin, "vscode-extension/package-lock.json", "{}\n");
  git(origin, "add", "-A");
  git(origin, "commit", "-qm", "6.59.1");
  git(origin, "tag", "v6.59.1");
  write(origin, "ENGINE_VERSION.yaml", "version: 6.59.2\ncodename: \"Dos\"\n");
  write(origin, "CHANGELOG.md", changelogLargo ? CHANGELOG_LARGO : "# Changelog\n\n## [6.59.2] — Dos\n\n## [6.59.1] — Uno\n");
  if (!sinCambiarPlan) write(origin, ".claude/skills/plan/SKILL.md", "plan v2\n");
  write(origin, ".claude/skills/nueva/SKILL.md", "nueva\n");
  git(origin, "rm", "-rq", ".claude/skills/vieja");
  git(origin, "add", "-A");
  git(origin, "commit", "-qm", "6.59.2");
  git(origin, "tag", "v6.59.2");

  const home = mkdtempSync(join(tmpdir(), "specbox-home-"));
  const copia = join(home, "specbox-engine");
  if (!sinCopia) {
    // Sin conversión de finales de línea: en Windows la copia queda como la etiqueta (LF).
    execFileSync("git", ["-c", "core.autocrlf=false", "clone", "-q", "-c", "core.autocrlf=false", origin, copia], { stdio: "ignore" });
    git(copia, "checkout", "-q", "--detach", copiaEn);
  }
  return { origin, home, copia };
}

/** Un CHANGELOG con trece versiones, de la 6.59.2 a la 6.49.0, con el formato del engine. */
export const VERSIONES_LARGAS = ["6.59.2", "6.59.1", "6.59.0", "6.58.0", "6.57.0", "6.56.0", "6.55.0", "6.54.0", "6.53.0", "6.52.0", "6.51.0", "6.50.0", "6.49.0"];
const CHANGELOG_LARGO = `# Changelog\n\n${VERSIONES_LARGAS.map((v, i) => `## [${v}] - 2026-12-${String(12 - Math.min(i, 11)).padStart(2, "0")} — "Nombre${i}"\n\n- algo\n`).join("\n")}`;

/** Huella de una carpeta: cada fichero con su sha y cada enlace con su destino (sin `.git`). */
export function huella(dir) {
  const out = [];
  const walk = (d) => {
    let entries;
    try {
      entries = readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (e.name === ".git") continue;
      const p = join(d, e.name);
      const st = lstatSync(p);
      if (st.isSymbolicLink()) out.push(`L ${relative(dir, p)} -> ${readlinkSync(p)}`);
      else if (st.isDirectory()) walk(p);
      else out.push(`F ${relative(dir, p)} ${sha(readFileSync(p))}`);
    }
  };
  walk(dir);
  return out.join("\n");
}

/** HEAD de un repo git, para comprobar que la copia no se movió. */
export function head(repo) {
  return git(repo, "rev-parse", "HEAD").trim();
}
