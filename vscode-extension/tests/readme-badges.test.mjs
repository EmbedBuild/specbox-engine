// UC-12925 — la cabecera del README no lleva insignias que shields.io ya no sirve.
//
// shields.io retiró las insignias del Visual Studio Marketplace (versión, instalaciones y valoración):
// cualquier URL de img.shields.io/visual-studio-marketplace/… devuelve una imagen que dice
// «visual-studio-marketplace: retired badge», y así salían en la página de la extensión.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RETIRED = /https:\/\/img\.shields\.io\/visual-studio-marketplace\/[^\s"')]+/g;

for (const readme of ['README.md', 'README.es.md']) {
	test(`${readme} no lleva insignias retiradas de shields.io`, () => {
		const text = fs.readFileSync(path.join(root, readme), 'utf-8');
		const retired = text.match(RETIRED) ?? [];
		assert.deepEqual(retired, [], `${readme} pide a shields.io insignias que salen como «retired badge»`);
	});
}
