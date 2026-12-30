/**
 * Le lieu figé des essais (`tests/figes/lieu-plat/`): sans étage, avec une rive, une façade, une
 * pièce, une longue diagonale et deux habitants. Sa marche a ses propres réglages: ni une retouche
 * d'un vrai lieu ni un réglage du jeu ne font rougir ses références.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Content, loadContent } from '../src/donnees/charger';
import { gameDataFiles } from './aides';

export const FLAT = 'lieu-plat';

const FOLDER = fileURLToPath(new URL('./figes/lieu-plat/', import.meta.url));

function readJson(name: string): unknown {
  return JSON.parse(readFileSync(path.join(FOLDER, name), 'utf8')) as unknown;
}

export function openFlatPlace(): Content {
  const files = gameDataFiles();
  for (const name of ['carte.json', 'lieu.json']) files[`lieux/${FLAT}/${name}`] = readJson(name);
  for (const folder of ['habitants', 'interieurs'])
    for (const name of readdirSync(path.join(FOLDER, folder)))
      files[`lieux/${FLAT}/${folder}/${name}`] = readJson(`${folder}/${name}`);
  const settings = files['commun/reglages.json'] as Record<string, unknown>;
  settings.movement = readJson('marche.json');
  return loadContent(files);
}
