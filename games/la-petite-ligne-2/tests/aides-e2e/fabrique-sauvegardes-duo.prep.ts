// Sauvegardes de départ des parcours « trophée », « demande du jour » et « miroir » (nouveau
// fichier: `fabrique-sauvegardes.prep.ts` reste à son auteur). Elles partent de « aubrune-recette »,
// fabriquée avant par `globalSetup`; `preparer.ts` lance ce fichier avant les parcours concernés.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { createSim } from '../../src/simulation/noyau/pas';
import { SEASONS } from '../../src/donnees/schemas/temps';
import type { WorldState } from '../../src/etat/monde';
import { markLookRevealed } from '../../src/simulation/regles/apparence';
import { recordFind } from '../../src/simulation/collections/registre';
import { openRequest } from '../../src/simulation/demandes/lecture';
import { remember } from '../../src/simulation/regles/memoire';
import { offeredAlarm } from '../../src/simulation/scenes/reveil';
import { addItem } from '../../src/simulation/sac/inventaire';
import { contentWith, contextOf, wait } from '../aides-l3';
import { FIXTURES } from './serveur';

type Json = Record<string, unknown>;

const version = (
  JSON.parse(readFileSync(join(import.meta.dirname, '../../package.json'), 'utf8')) as {
    version: string;
  }
).version;

const content = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Json };
  settings.start = { ...settings.start, place: 'aubrune', minute: 6 * 60 + 10 };
});

function recette(): WorldState {
  const raw = JSON.parse(readFileSync(join(FIXTURES, 'aubrune-recette.json'), 'utf8')) as {
    data: string;
  };
  return JSON.parse(raw.data) as WorldState;
}

function write(name: string, label: string, world: WorldState): void {
  mkdirSync(FIXTURES, { recursive: true });
  for (const player of [0, 1] as const) markLookRevealed(world, player);
  writeFileSync(
    join(FIXTURES, `${name}.json`),
    JSON.stringify({
      slot: 1,
      label,
      dataSchema: world.schema,
      gameVersion: version,
      moment: 'jour',
      savedAt: new Date().toISOString(),
      data: JSON.stringify(world),
    }),
  );
}

/** Le dernier objet du carnet des trésors d'Aubrune, par terre devant l'hôte (place du bourg). */
const TROPHY = { item: 'ammonite', x: 199.5, y: 114.5 } as const;

it('fabrique « aubrune-trophee » (trésors d’Aubrune tous trouvés sauf l’ammonite, posée par terre)', () => {
  const world = recette();
  const sim = createSim(content, world);
  const ctx = contextOf(sim);
  const entries = Object.values(sim.content.book.entries).filter(
    (e) => e.category === 'tresors' && e.place === 'aubrune',
  );
  expect(entries.length).toBeGreaterThan(2);
  for (const entry of entries) if (entry.id !== TROPHY.item) recordFind(ctx, 0, entry.id);
  expect(world.progress.album?.t ?? []).not.toContain('tresors');
  const ground = world.places.aubrune?.ground;
  if (ground === undefined) throw new Error('sol d’Aubrune absent');
  ground.push({ id: 900, stack: { item: TROPHY.item, count: 1 }, x: TROPHY.x, y: TROPHY.y });
  wait(sim, 0.2);
  write('aubrune-trophee', 'Aubrune, dernier trésor', world);
});

/** La demande que joue `demande-du-jour.spec.ts`: le tirage change avec le nombre de fiches. */
const REQUEST = 'armand-galet';

it('fabrique « aubrune-demande » (la demande d’Armand ouverte, l’objet dans le sac de l’hôte)', () => {
  const world = recette();
  const sim = createSim(content, world);
  const first = 3;
  const year = SEASONS.length * content.settings.clock.seasonDays;
  const seen: string[] = [];
  for (let day = first; day < first + year; day++) {
    world.common.day = day;
    world.minutes = (day - 1) * 1440 + 600;
    const story = world.common.story;
    if (story !== undefined) {
      story.scene = null;
      story.queue = [];
    }
    wait(sim, 1.1);
    const open = openRequest(sim.content, world);
    seen.push(`${String(day)}:${open?.request.id ?? '-'}`);
    if (open?.request.id !== REQUEST) continue;
    expect(addItem(sim.content, world.players[0], open.request.item, open.request.count)).toBe(0);
    write('aubrune-demande', `Aubrune, demande ${open.request.id}`, world);
    return;
  }
  throw new Error(`« ${REQUEST} » ne sort aucun jour de l’année: ${seen.join(' ')}`);
});

it('fabrique « aubrune-depart » (dernière étape de l’histoire: le train de 5 h 12 attend le duo)', () => {
  const world = recette();
  const sim = createSim(content, world);
  const quest = 'ceux-qui-partent';
  const steps = sim.content.places.aubrune?.quests[quest]?.chapters.flatMap((c) => c.steps) ?? [];
  const at = steps.findIndex((s) => s.id === 'depart');
  expect(at).toBeGreaterThan(0);
  world.progress.quests[quest] = {
    chapter: '',
    step: 'depart',
    done: false,
    passed: steps.slice(0, at).map((s) => s.id),
  };
  const chapter = sim.content.places.aubrune?.quests[quest]?.chapters.at(-1);
  world.progress.quests[quest].chapter = chapter?.id ?? '';
  remember(contextOf(sim), 'aubrune.acte3.depart', 'ouvert', 'duo');
  wait(sim, 0.2);
  expect(world.progress.quests[quest].done).toBe(false);
  expect(offeredAlarm(sim)).toBe(5 * 60);
  write('aubrune-depart', 'Aubrune, le départ', world);
});
