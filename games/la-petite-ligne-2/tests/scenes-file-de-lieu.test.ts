// Deux scènes d'Aubrune déclenchées au même instant, au même endroit: la seconde attend en file. Si l'on
// s'en va, elle attend qu'on revienne à son lieu, tant qu'elle a une raison, et sans gêner les autres.
import { describe, expect, it } from 'vitest';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { remember } from '../src/simulation/regles/memoire';
import { isCalling } from '../src/simulation/scenes/attente';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { contextOf, wait } from './aides-l3';
import {
  aubruneContent,
  both,
  open,
  playThrough,
  quietAubrune,
  reopen,
  sceneNow,
  seen,
} from './aides-scenes';

const content = aubruneContent();
const FIRST = 'la-baronne-mord';
const SECOND = 'le-trombone-du-bief';
const queue = (sim: Sim): readonly string[] => sim.world.common.story?.queue ?? [];
const launch = (sim: Sim, id: string): boolean => queueScene(contextOf(sim), id, 0, HOOKS);

/** Les deux à la fosse, à 20 h: la Baronne se joue, le trombone est en file. */
function together(): Sim {
  const sim = quietAubrune(content, 1200, 3);
  open(sim, 'aubrune.baronne.affut');
  open(sim, 'aubrune.fanfare.trombone');
  both(sim, 'peche-fosse');
  wait(sim, 1.2);
  expect(sceneNow(sim)?.id).toBe(FIRST);
  expect(queue(sim)).toEqual([SECOND]);
  return sim;
}
/** La première finit loin de la fosse: la seconde attend son lieu. */
function away(): Sim {
  const sim = together();
  both(sim, 'quai');
  const { story } = sim.world.common;
  if (story !== undefined) story.scene = null;
  remember(contextOf(sim), `scenes.aubrune.${FIRST}`, 3, 'duo');
  wait(sim, 1.5);
  return sim;
}

describe('une scène de lieu en file, à Aubrune', () => {
  it('restés sur place: elle suit la première, comme avant', () => {
    const sim = together();
    expect(playThrough(sim, FIRST)).toBe(true);
    wait(sim, 0.5);
    expect(sceneNow(sim)?.id).toBe(SECOND);
  });

  it('partis: elle ne se joue pas au quai, mais au retour à la fosse', () => {
    const sim = away();
    expect(sceneNow(sim)).toBeNull();
    expect(queue(sim)).toEqual([SECOND]);
    both(sim, 'peche-fosse');
    wait(sim, 1.2);
    expect(sceneNow(sim)?.id).toBe(SECOND);
    expect(seen(sim, SECOND)).toBe(false);
  });

  it('son heure passée pendant qu’on est ailleurs: elle s’oublie, et revient à son heure', () => {
    const sim = away();
    sim.world.minutes = 1290;
    wait(sim, 0.5);
    expect(queue(sim)).toEqual([]);
    both(sim, 'peche-fosse');
    wait(sim, 1.2);
    expect(sceneNow(sim)).toBeNull();
    sim.world.common.day += 1;
    sim.world.minutes = 600;
    wait(sim, 1.2);
    expect(sceneNow(sim)?.id).toBe(SECOND);
  });

  it('son étape passée: elle s’oublie', () => {
    const sim = away();
    remember(contextOf(sim), 'aubrune.fanfare.trombone', 'fait', 'duo');
    wait(sim, 0.5);
    expect(queue(sim)).toEqual([]);
    both(sim, 'peche-fosse');
    wait(sim, 1.2);
    expect(sceneNow(sim)).toBeNull();
  });

  it('file pleine: elle cède sa place à une autre, puis son déclencheur la rejoue au retour', () => {
    const sim = away();
    const others = ['la-sonnerie-de-5h12', 'la-draisine', 'les-arrosoirs-d-emile'];
    // Une scène tient la place: les suivantes attendent.
    expect(launch(sim, 'l-autorail-creme')).toBe(true);
    for (const id of others) sim.world.common.story?.queue.push(id);
    expect(queue(sim)).toHaveLength(4);
    expect(launch(sim, 'la-pose-longue')).toBe(true);
    expect(queue(sim)).toEqual([...others, 'la-pose-longue']);
    // Que des scènes qui attendent leur tour: pleine comme avant, elle refuse.
    const ready = quietAubrune(content, 600, 3);
    launch(ready, 'la-sonnerie-de-5h12');
    const full = ['la-draisine', 'la-draisine', 'la-draisine', 'la-draisine'];
    ready.world.common.story?.queue.push(...full);
    expect(launch(ready, 'l-autorail-creme')).toBe(false);
    expect(queue(ready)).toEqual(full);
    // Oubliée de la file, la scène du trombone n'est pas perdue.
    const { story } = sim.world.common;
    if (story !== undefined) Object.assign(story, { scene: null, queue: [] });
    both(sim, 'peche-fosse');
    wait(sim, 1.2);
    expect(sceneNow(sim)?.id).toBe(SECOND);
  });

  it('partie sauvée pendant qu’elle attend: elle attend encore à la reprise, et se joue au retour', () => {
    const sim = reopen(away());
    wait(sim, 1.2);
    expect(sceneNow(sim)).toBeNull();
    expect(queue(sim)).toEqual([SECOND]);
    both(sim, 'peche-fosse');
    wait(sim, 1.2);
    expect(sceneNow(sim)?.id).toBe(SECOND);
  });
});

describe('avec le dernier appel', () => {
  // « L'autorail crème » a les deux: un déclencheur de lieu (la barrière), et des rendez-vous. Rangée,
  // elle est hors de la file: la règle de la file ne la touche pas, seuls ses rendez-vous la rouvrent.
  const FINAL = 'l-autorail-creme';
  const WAITING = 'les-arrosoirs-d-emile';

  it('une scène de lieu rangée garde son appel, et se rouvre à son temps pendant qu’une autre attend', () => {
    const sim = quietAubrune(content, 311.8, 3);
    open(sim, 'aubrune.acte3.veillee');
    both(sim, 'pn-s');
    wait(sim, 1);
    playThrough(sim, FINAL, { until: 2 });
    const { story } = sim.world.common;
    const run = sceneNow(sim);
    if (story === undefined || run === null) throw new Error('scène');
    // Rangée, les joueurs partis; et une scène du jardin d'Émile attend en file qu'on y aille.
    Object.assign(story, { paused: [run], scene: null });
    both(sim, 'portail');
    expect(launch(sim, 'les-leviers')).toBe(true);
    for (const key of ['debroussailler', 'besaces', 'graines'])
      remember(contextOf(sim), `aubrune.acte1.${key}`, 'fait', 'duo');
    story.queue.push(WAITING);
    sim.world.minutes = 362;
    wait(sim, 0.5);
    expect(isCalling(run)).toBe(true);
    // Ni relancée, ni doublée par son déclencheur, ni oubliée parce qu'on est loin de la barrière.
    expect(launch(sim, FINAL)).toBe(false);
    expect(story.paused?.map((one) => one.id)).toEqual([FINAL]);
    expect(queue(sim)).toEqual([WAITING]);
    // On répond à l'appel: elle reprend là où elle en était, et l'autre attend toujours son jardin.
    both(sim, 'pn-s');
    wait(sim, 1.2);
    expect(sceneNow(sim)).toMatchObject({ id: FINAL, beat: run.beat });
    expect(isCalling(run)).toBe(false);
    expect(queue(sim)).toEqual([WAITING]);
  });

  it('sans réponse, elle s’abandonne comme avant; la file n’en garde rien', () => {
    const sim = quietAubrune(content, 311.8, 3);
    open(sim, 'aubrune.acte3.veillee');
    both(sim, 'pn-s');
    wait(sim, 1);
    playThrough(sim, FINAL, { until: 2 });
    const { story } = sim.world.common;
    if (story === undefined || story.scene === null) throw new Error('scène');
    Object.assign(story, { paused: [story.scene], scene: null });
    both(sim, 'portail');
    launch(sim, 'les-leviers');
    sim.world.minutes = 420;
    wait(sim, 0.5);
    for (let i = 0; i < 90 && story.paused !== undefined; i += 1) wait(sim, 1);
    expect(story.paused).toBeUndefined();
    expect(queue(sim)).toEqual([]);
    expect(seen(sim, FINAL)).toBe(false);
  });
});
