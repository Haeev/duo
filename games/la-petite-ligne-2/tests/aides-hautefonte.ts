/**
 * Hautefonte dans les tests: le lieu n'est pas livré, on l'assemble en mémoire comme le jeu le
 * lira. La carte sort du plan (la chaîne de `pnpm lieu`), l'histoire du dossier
 * `donnees-src/lieux/hautefonte/` (un sous-dossier par type de contenu, comme dans `donnees/`).
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fabriquer } from '../outils/lieu/chaine';
import { chargerContexte, dossierPlan, lirePlan, PAQUET } from '../outils/lieu/source';
import { loadContent, type Content } from '../src/donnees/charger';
import { gameDataFiles } from './aides';

export const HAUTEFONTE = 'hautefonte';
/** L'autorail de nuit dépose ses voyageurs à 6 h 30 (cahier 4.1 bis). */
export const ARRIVAL_MINUTE = 390;

const SOURCE = path.join(PAQUET, 'donnees-src', 'lieux', HAUTEFONTE);

type Json = Record<string, unknown>;

function readJson(file: string): Json {
  return JSON.parse(readFileSync(file, 'utf8')) as Json;
}

/** Les fichiers d'histoire du lieu (tout sous-dossier sauf le plan), par chemin de `donnees/`. */
export function storyFiles(): Record<string, Json> {
  const files: Record<string, Json> = {};
  for (const dir of readdirSync(SOURCE, { withFileTypes: true })) {
    if (!dir.isDirectory() || dir.name === 'plan') continue;
    for (const name of readdirSync(path.join(SOURCE, dir.name)))
      if (name.endsWith('.json'))
        files[`lieux/${HAUTEFONTE}/${dir.name}/${name}`] = readJson(
          path.join(SOURCE, dir.name, name),
        );
  }
  return files;
}

interface TravelEffect {
  type?: string;
  place?: string;
  arrival?: unknown;
}

/**
 * Le jeu avec Hautefonte ouvert, au départ d'Aubrune au matin de « En voiture ». L'effet
 * `travel_to` de cette scène n'a pas encore d'heure d'arrivée dans les données livrées (sans elle,
 * le trajet prend 2 h): le test y met celle du cahier.
 */
export async function openHautefonte(): Promise<Content> {
  const files = gameDataFiles() as Record<string, Json>;
  const { fichiers, rapport } = await fabriquer(
    lirePlan(dossierPlan(HAUTEFONTE)),
    chargerContexte(HAUTEFONTE),
  );
  if (rapport.erreurs.length > 0) throw new Error(rapport.erreurs.join('\n'));
  for (const [chemin, texte] of fichiers)
    files[`lieux/${HAUTEFONTE}/${chemin}`] = JSON.parse(texte) as Json;
  Object.assign(files, storyFiles());
  files[`lieux/${HAUTEFONTE}/lieu.json`] = {
    ...readJson(path.join(SOURCE, 'lieu-du-jeu.json')),
    open: true,
  };
  const scene = files['lieux/aubrune/scenes/en-voiture.json'] as {
    beats: { effects?: TravelEffect[] }[];
  };
  for (const effect of scene.beats.flatMap((beat) => beat.effects ?? []))
    if (effect.type === 'travel_to' && effect.place === HAUTEFONTE)
      effect.arrival = { kind: 'at', minute: ARRIVAL_MINUTE };
  const settings = files['commun/reglages.json'] as { start: Json };
  settings.start = { ...settings.start, place: 'aubrune', minute: 313 };
  return loadContent(files);
}
