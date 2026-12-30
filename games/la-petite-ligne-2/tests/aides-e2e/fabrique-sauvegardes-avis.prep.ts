/**
 * Départs de l'avis des scènes (`avis-de-scene.spec.ts`), le soir de la Veillée du premier train, sur le
 * quai où tout le bourg attend: `avis-rangee`, l'appel du registre rangé derrière les leviers, un peu
 * avant 19 h; `avis-manquee`, l'appel jamais commencé, un peu avant 19 h; `geste-au-loin`, la draisine à
 * son geste, les deux joueurs près du portail, affamés, du pain en main (LB01).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { restoreWorld } from '../../src/sauvegarde/sauvegarde';
import { aimOf } from '../../src/simulation/briques/visee';
import { createSim } from '../../src/simulation/noyau/pas';
import { HOOKS } from '../../src/simulation/quetes/crochets';
import { storyOf } from '../../src/simulation/quetes/faits';
import { markLookRevealed } from '../../src/simulation/regles/apparence';
import { queueScene } from '../../src/simulation/scenes/lecteur';
import { MEMBERS } from '../aides';
import { contextOf, wait } from '../aides-l3';
import { aubruneContent, both, quiet, sceneNow } from '../aides-scenes';
import { FIXTURES } from './serveur';

const content = aubruneContent();
const { version } = JSON.parse(
  readFileSync(join(import.meta.dirname, '../../package.json'), 'utf8'),
) as { version: string };
const VIGIL = 55;
const OPENING = 'l-appel-du-registre';

it.each([
  { save: 'avis-rangee', start: 1000, end: 1130 },
  { save: 'avis-manquee', start: 1000, end: 1130 },
  { save: 'geste-au-loin', start: 700, end: 700 },
])('$save', ({ save, start, end }) => {
  const raw = JSON.parse(readFileSync(join(FIXTURES, 'aubrune-recette.json'), 'utf8')) as {
    dataSchema: number;
    data: string;
  };
  const read = restoreWorld(
    content,
    { dataSchema: raw.dataSchema, data: JSON.parse(raw.data) as unknown },
    MEMBERS,
  );
  if (!read.ok) throw new Error(read.reason);
  const sim = createSim(content, read.world);
  quiet(sim, start, VIGIL, ['acte3.fini', 'soupe.fini', 'veillee.premiere']);
  const story = storyOf(sim.world);
  both(sim, 'portail');
  // Le temps que le bourg gagne le quai.
  wait(sim, 90);
  if (save === 'avis-rangee') {
    Object.assign(story, { scene: null, queue: [] });
    queueScene(contextOf(sim), OPENING, 0, HOOKS);
    const run = sceneNow(sim);
    if (run === null) throw new Error('pas de scène');
    run.beat = 5;
    Object.assign(story, { paused: [run], scene: null });
    queueScene(contextOf(sim), 'les-leviers', 0, HOOKS);
    expect(sceneNow(sim)?.id).toBe('les-leviers');
  } else if (save === 'avis-manquee') expect(sceneNow(sim)).toBeNull();
  // Au milieu du monde, un peu à l'est du rendez-vous: l'ouverture ne se lance pas (8 m).
  const quai = content.places.aubrune?.map.points.quai;
  if (quai === undefined) throw new Error('quai');
  sim.world.players.forEach(({ body }, i) =>
    Object.assign(body, { x: quai.x + 9 + i, y: quai.y, speed: 0 }),
  );
  if (save === 'geste-au-loin') {
    Object.assign(story, { scene: null, queue: [] });
    queueScene(contextOf(sim), 'la-draisine', 0, HOOKS);
    const run = sceneNow(sim);
    if (run === null) throw new Error('pas de scène');
    Object.assign(run, { beat: 4, parts: [false, false] });
    // Deux endroits d'où rien ne se vise: la bulle « Manger » n'a pas d'objet où s'accrocher.
    const gate = content.places.aubrune?.map.points.portail;
    if (gate === undefined) throw new Error('portail');
    for (const p of [0, 1] as const) {
      const far = sim.world.players[p];
      let free = false;
      for (let i = 0; i < 400 && !free; i++) {
        const y = gate.y + Math.floor(i / 20) - 10 + p * 3;
        Object.assign(far.body, { x: gate.x + (i % 20) - 10, y });
        wait(sim, 0.1);
        free = aimOf(sim, p) === null && sceneNow(sim)?.beat === 4;
      }
      expect(free, `joueur ${String(p)}: une place sans cible`).toBe(true);
      far.toolbar[0] = { item: 'pain', count: 2 };
      far.selected = 0;
      far.needs.hunger = 30;
    }
  }
  sim.world.minutes = end;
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
