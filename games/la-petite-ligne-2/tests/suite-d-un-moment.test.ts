// Suite d'un moment (`until`): une suite factice tirée du gabarit se range à l'aube, sans avis ni
// récompense, et rien ne s'ajoute à la sauvegarde. Sans le champ, une suite attend comme avant.
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { plan } from '../outils/nouveau';
import type { Content } from '../src/donnees/charger';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import type { Sim } from '../src/simulation/noyau/pas';
import { journal } from '../src/simulation/quetes/lecture';
import { remember } from '../src/simulation/regles/memoire';
import { countItem } from '../src/simulation/sac/inventaire';
import { MEMBERS, newSim } from './aides';
import { act, contentWith, contextOf, wait } from './aides-l3';

type Json = Record<string, unknown>;
const TEMPLATE_DIR = fileURLToPath(new URL('../donnees/_gabarits/', import.meta.url));
const Q = 'essai-du-moment';
const OPENED = 'essai.moment.ouvert';
const GESTURE = 'essai.moment.geste';
const UNTIL = [{ type: 'days_since', key: OPENED, atLeast: 1 }];

/** Le jeu, et cette suite à une étape: un geste à faire, une pomme et un souvenir à la clé. */
function withMoment(until?: readonly Json[]): Content {
  return contentWith((files) => {
    const [file] = plan(TEMPLATE_DIR, 'quete', Q, 'essai-gare');
    if (file === undefined) throw new Error('gabarit de suite');
    const line = file.value as { chapters: { steps: Json[] }[] };
    const chapter = line.chapters[0];
    const step = chapter?.steps[0];
    if (chapter === undefined || step === undefined) throw new Error('gabarit de suite');
    chapter.steps = [
      {
        ...step,
        done: [{ type: 'remembered', key: GESTURE }],
        onStart: [{ type: 'remember', key: OPENED, value: true, by: 'duo' }],
        onDone: [{ type: 'give_item', item: 'pomme', count: 1 }],
      },
    ];
    files[file.path] = { ...line, ...(until === undefined ? {} : { until }) };
  });
}

/** La suite ouverte et suivie par les deux, à dix heures. */
function opened(content: Content): Sim {
  const sim = newSim(content);
  wait(sim, 0.5);
  for (const p of [0, 1] as const) act(sim, p, { type: 'quest_track', quest: Q });
  wait(sim, 0.5);
  return sim;
}
/** L'aube passe, par l'horloge du jeu. */
function dawn(sim: Sim): Sim['events'] {
  const day = sim.world.common.day;
  sim.world.minutes = sim.content.settings.clock.dayStart - 1;
  const events: Sim['events'] = [];
  for (let i = 0; i < 40 && sim.world.common.day === day; i++) events.push(...wait(sim, 0.5));
  expect(sim.world.common.day).toBe(day + 1);
  return [...events, ...wait(sim, 1)];
}
const apples = (sim: Sim): number =>
  countItem(sim.world.players[0], 'pomme') + countItem(sim.world.players[1], 'pomme');
const saved = (sim: Sim): string => JSON.stringify(snapshotOf(sim.world, sim.content));
/** Tous les chemins de champs d'une sauvegarde. */
function paths(value: unknown, at = ''): string[] {
  if (typeof value !== 'object' || value === null) return [at];
  return Object.entries(value).flatMap(([k, x]) => paths(x, `${at}.${k}`));
}
const QUEST_NEWS = ['quest_step_done', 'quest_done', 'reward_given', 'chapter_ended'];

describe('une suite d’un moment (`until`)', () => {
  const timed = withMoment(UNTIL);
  const plain = withMoment();

  it('l’aube passée, elle se range sans avis ni récompense, et personne ne la suit plus', () => {
    const sim = opened(timed);
    expect(sim.world.common.story?.tracked).toEqual([Q, Q]);
    expect(journal(sim.world, timed, 0).map((e) => e.quest)).toContain(Q);
    const before = apples(sim);
    const news = dawn(sim).filter((e) => QUEST_NEWS.includes(e.type));
    expect(news).toEqual([]);
    expect(sim.world.progress.quests[Q]?.done).toBe(true);
    expect(sim.world.common.story?.tracked).toEqual([null, null]);
    // Rien ne reste ouvert: ni réplique qui lit ce fait, ni ligne au carnet.
    expect(OPENED in sim.world.progress.memory).toBe(false);
    expect(journal(sim.world, timed, 0).map((e) => e.quest)).not.toContain(Q);
    // Le geste fait trop tard ne donne plus rien.
    remember(contextOf(sim), GESTURE, true, 'duo');
    expect(wait(sim, 1).filter((e) => QUEST_NEWS.includes(e.type))).toEqual([]);
    expect(apples(sim)).toBe(before);
  });

  it('avant l’heure dite, elle se joue et récompense comme une autre, au même état du monde', () => {
    const [a, b] = [opened(timed), opened(plain)];
    expect(saved(a)).toBe(saved(b));
    const before = apples(a);
    const news = [a, b].map((sim) => {
      remember(contextOf(sim), GESTURE, true, 'duo');
      return wait(sim, 1);
    });
    expect(news[0]).toEqual(news[1]);
    expect(news[0]?.some((e) => e.type === 'quest_done')).toBe(true);
    expect(apples(a)).toBe(before + 1);
    expect(saved(a)).toBe(saved(b));
  });

  it('sans le champ, elle attend toujours le lendemain', () => {
    const sim = opened(plain);
    dawn(sim);
    expect(sim.world.progress.quests[Q]?.done).toBe(false);
    expect(sim.world.common.story?.tracked).toEqual([Q, Q]);
  });

  it('la sauvegarde ne gagne aucun champ, et se relit rangée', () => {
    const [a, b] = [opened(timed), opened(plain)];
    dawn(a);
    dawn(b);
    const known = new Set(paths(JSON.parse(saved(b))));
    expect(paths(JSON.parse(saved(a))).filter((x) => !known.has(x))).toEqual([]);
    expect(snapshotOf(a.world).dataSchema).toBe(snapshotOf(b.world).dataSchema);
    const { dataSchema, data } = snapshotOf(a.world, a.content);
    const back = restoreWorld(
      timed,
      { dataSchema, data: JSON.parse(JSON.stringify(data)) as unknown },
      MEMBERS,
    );
    if (!back.ok) throw new Error(back.reason);
    expect(back.world.progress.quests[Q]).toEqual(a.world.progress.quests[Q]);
  });

  it('le chargement refuse un `until` vide ou vers une étape inconnue', () => {
    expect(() => withMoment([])).toThrow(/until/);
    expect(() => withMoment([{ type: 'quest_step', quest: Q, step: 'jamais-ecrite' }])).toThrow(
      /jamais-ecrite/,
    );
  });
});
