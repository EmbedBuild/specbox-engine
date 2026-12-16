// UC-12924 — la página de la extensión en el Marketplace no tiene imágenes ni enlaces rotos.
//
// El Marketplace enseña el README que vsce mete en el VSIX, no el del repositorio. Al empaquetar,
// vsce convierte cada ruta relativa en un enlace a GitHub con la raíz del repo como base, y la
// extensión vive en vscode-extension/: el banner, el icono y la captura de la 6.61.0 apuntaban a
// github.com/EmbedBuild/specbox-engine/raw/HEAD/media/… (404). Los enlaces relativos de las etiquetas
// <a> de HTML, vsce no los toca, y en el Marketplace no llevan a ninguna parte.
//
// La prueba pasa el README por el mismo procesador de vsce, con las opciones que toma la publicación
// (el workflow no pasa ninguna: las lee de la clave «vsce» de package.json), y comprueba contra el
// disco que cada enlace a este repositorio lleva a un fichero que existe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { ReadmeProcessor } = require('@vscode/vsce/out/package.js');
const { patchOptionsWithManifest } = require('@vscode/vsce/out/util.js');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(root, '..');
const THIS_REPO = /^https:\/\/github\.com\/EmbedBuild\/specbox-engine\/(?:raw|blob)\/[^/]+\/([^?#]+)/;

/** El README tal como lo publica `vsce package --out <vsix>` (la orden del workflow). */
async function publishedReadme() {
	const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf-8'));
	const options = {};
	patchOptionsWithManifest(options, manifest);
	const processor = new ReadmeProcessor(manifest, options);
	const file = await processor.onFile({ path: 'extension/README.md', localPath: path.join(root, 'README.md') });
	return Buffer.isBuffer(file.contents) ? file.contents.toString('utf-8') : String(file.contents);
}

/** Las URL de las imágenes y los enlaces, en HTML y en markdown. */
function urls(markdown) {
	const found = [];
	for (const m of markdown.matchAll(/\b(?:src|href)="([^"]+)"/g)) found.push(m[1]);
	for (const m of markdown.matchAll(/\]\(\s*<?([^)\s>]+)/g)) found.push(m[1]);
	return found;
}

test('el README publicado no lleva imágenes ni enlaces que el Marketplace no pueda abrir', async () => {
	const readme = await publishedReadme();
	const all = urls(readme);
	assert.ok(all.some((u) => /banner\.png$/.test(u)), 'el README publicado lleva el banner');

	const broken = [];
	for (const url of all) {
		if (/^(?:https?:|mailto:|#)/.test(url)) {
			const m = THIS_REPO.exec(url);
			if (m && !fs.existsSync(path.join(repoRoot, decodeURIComponent(m[1])))) {
				broken.push(`${url} (no existe ${decodeURIComponent(m[1])} en el repositorio)`);
			}
		} else {
			broken.push(`${url} (ruta relativa: el Marketplace no la resuelve)`);
		}
	}
	assert.deepEqual(broken, [], `enlaces rotos en la página del Marketplace:\n${broken.join('\n')}`);
});
