// Sauvegardes de départ du parcours « scènes à deux » (`tests/e2e/scenes-a-deux.spec.ts`): la
// recette d'Aubrune, histoire écartée, l'étape d'une seule scène ouverte et les joueurs à côté.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import type { WorldState } from '../../src/etat/monde';
import { SIM_DT } from '../../src/simulation/noyau/constantes';
import { createSim } from '../../src/simulation/noyau/pas';
import { HOOKS } from '../../src/simulation/quetes/crochets';
import { markLookRevealed } from '../../src/simulation/regles/apparence';
import { queueScene } from '../../src/simulation/scenes/lecteur';
import { contextOf } from '../aides-l3';
import { aubruneContent, moveTo, open, quiet, reopen, sceneNow } from '../aides-scenes';
import { FIXTURES } from './serveur';

const { version } = JSON.parse(
  readFileSync(join(import.meta.dirname, '../../package.json'), 'utf8'),
) as { version: string };
const content = aubruneContent();

interface Start {
  readonly save: string;
  readonly minutes: number;
  readonly fact: string;
  /** Où attend chaque joueur, loin assez pour que la scène ne parte pas sans eux. */
  readonly at: readonly [string, string];
  readonly without?: readonly string[];
  /** Scène lancée par une étape: déjà ouverte dans la sauvegarde, par le joueur 1. */
  readonly play?: string;
  /** Scène dont le premier regard dure une minute: le rendu logiciel met des secondes à s'ouvrir. */
  readonly look?: string;
}

const STARTS: readonly Start[] = [
  { save: 'scene-autorail', minutes: 311, fact: 'acte3.veillee', at: ['quai', 'pn-s'] },
  {
    save: 'scene-pendule',
    minutes: 600,
    fact: 'acte2.le-train',
    at: ['pl', 'pl'],
    without: ['acte2.fini', 'acte2.train', 'acte3.train2'],
  },
  {
    save: 'scene-cinq',
    minutes: 600,
    fact: 'acte3.train-des-cinq',
    at: ['pl', 'pl'],
    without: ['acte3.train2'],
  },
  { save: 'scene-concert', minutes: 900, fact: 'fanfare.concert', at: ['pl', 'pl'] },
  { save: 'scene-coulee', minutes: 1125, fact: 'robe.coulee', at: ['gr4', 'gr4'] },
  { save: 'scene-fanfare', minutes: 800, fact: 'fanfare.repetition', at: ['gr1', 'gr1'] },
  {
    save: 'scene-leviers',
    minutes: 700,
    fact: 'essai',
    at: ['pg', 'pg'],
    play: 'les-leviers',
  },
  { save: 'scene-trappe', minutes: 700, fact: 'essai', at: ['hd', 'hd'], play: 'la-trappe' },
  {
    save: 'cadre-wagon',
    minutes: 700,
    fact: 'essai',
    at: ['wagon-vue', 'wagon-vue'],
    look: 'le-wagon-oublie',
  },
  {
    save: 'cadre-semaphore',
    minutes: 700,
    fact: 'essai',
    at: ['pg0', 'pg0'],
    look: 'le-semaphore-manchot',
  },
  {
    save: 'cadre-maison',
    minutes: 700,
    fact: 'essai',
    at: ['hd', 'hd'],
    look: 'la-maison-en-ruine',
  },
  { save: 'scene-geant', minutes: 1395, fact: 'fantome.premier-guet', at: ['me', 'me'] },
];

it.each(STARTS)('fabrique « $save »', ({ save, minutes, fact, at, without, play, look }) => {
  const raw = JSON.parse(readFileSync(join(FIXTURES, 'aubrune-recette.json'), 'utf8')) as {
    data: string;
  };
  const world = JSON.parse(raw.data) as WorldState;
  const first = createSim(content, world);
  // La recette les avait déjà: ceux que ce fait amène ne sont pas encore descendus du train.
  const silenced = new Set((without ?? []).map((key) => `aubrune.${key}`));
  world.progress.memory = Object.fromEntries(
    Object.entries(world.progress.memory).filter(([key]) => !silenced.has(key)),
  );
  quiet(first, minutes, 3, [], without);
  open(first, `aubrune.${fact}`);
  for (const p of [0, 1] as const) moveTo(first, p, at[p]);
  // Rouverte, la partie pose chacun à son poste.
  const sim = reopen(first);
  const opened = play ?? look;
  if (opened !== undefined) queueScene(contextOf(sim), opened, 1, HOOKS);
  const run = sceneNow(sim);
  expect(run?.id).toBe(opened);
  if (look !== undefined) {
    if (!run?.camera) throw new Error(`${look}: aucun regard`);
    run.camera.until = sim.world.tick + 60 / SIM_DT;
  }
  for (const p of [0, 1] as const) markLookRevealed(sim.world, p);
  mkdirSync(FIXTURES, { recursive: true });
  writeFileSync(
    join(FIXTURES, `${save}.json`),
    JSON.stringify({
      slot: 1,
      label: save,
      dataSchema: sim.world.schema,
      gameVersion: version,
      moment: 'jour',
      savedAt: new Date().toISOString(),
      data: JSON.stringify(sim.world),
    }),
  );
});
