/**
 * Combe-Veilleuse dans les essais (prototype du relief en étages, ADR 0028): le lieu n'est pas
 * dans le jeu, sa carte se fabrique en mémoire depuis `donnees-src/lieux/combe-veilleuse/`.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fabriquer, type Fabrication } from '../outils/lieu/chaine';
import { chargerContexte, dossierPlan, lirePlan } from '../outils/lieu/source';
import { type Content, loadContent, type PlaceContent } from '../src/donnees/charger';
import { gameDataFiles } from './aides';

export const COMBE = 'combe-veilleuse';

export interface Combe {
  readonly content: Content;
  readonly place: PlaceContent;
  readonly made: Fabrication;
}

let making: Promise<Fabrication> | null = null;

/** Le lieu fabriqué; `extra`: fichiers d'essai de plus (un habitant), par chemin de `donnees/`. */
export async function buildCombe(extra: Record<string, unknown> = {}): Promise<Combe> {
  // Une fabrication par fichier d'essais: elle ne dépend que du plan. Le contenu, lui, est neuf.
  const made = await (making ??= fabriquer(lirePlan(dossierPlan(COMBE)), chargerContexte(COMBE)));
  const files: Record<string, unknown> = { ...gameDataFiles() };
  for (const [file, text] of made.fichiers)
    files[`lieux/${COMBE}/${file}`] = JSON.parse(text) as unknown;
  files[`lieux/${COMBE}/lieu.json`] = JSON.parse(
    readFileSync(path.join(dossierPlan(COMBE), '..', 'lieu-du-jeu.json'), 'utf8'),
  ) as unknown;
  files[`lieux/${COMBE}/climat.json`] = JSON.parse(
    readFileSync(path.join(dossierPlan(COMBE), '..', 'climat.json'), 'utf8'),
  ) as unknown;
  Object.assign(files, extra);
  const content = loadContent(files);
  const place = content.places[COMBE];
  if (place === undefined) throw new Error('Combe-Veilleuse absente du contenu');
  return { content, place, made };
}
