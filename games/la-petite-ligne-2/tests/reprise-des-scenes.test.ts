// Une scène qu'on laisse puis qu'on reprend (relecture de la tranche 12: AO02, AQ01, QA01, QA02):
// l'avis dit qui doit bouger, le carnet garde la clôture tant qu'elle attend, et les habitants
// reviennent à leur place au lieu de parler de loin.
import { describe, expect, it } from 'vitest';
import { pausedText } from '../src/interface/histoire/manquee';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { storyOf } from '../src/simulation/quetes/faits';
import { journal } from '../src/simulation/quetes/lecture';
import { remember } from '../src/simulation/regles/memoire';
import { sceneHold } from '../src/simulation/scenes/distribution';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { SCENE_STAGING, SCENE_WAITING } from '../src/simulation/scenes/reglages';
import { contextOf, wait } from './aides-l3';
import {
  AUBRUNE,
  alreadyPlayed,
  aubruneContent,
  both,
  gapTo,
  moveTo,
  open,
  PLAYERS,
  playThrough,
  quietAubrune,
  sceneNow,
  stationOnly,
  stepHeld,
} from './aides-scenes';

const whole = aubruneContent();
const content = stationOnly(whole);

function shelve(sim: Sim, by: string): void {
  const story = sim.world.common.story;
  if (story === undefined || story.scene === null) throw new Error('pas de scène');
  Object.assign(story, { paused: [story.scene], scene: null });
  queueScene(contextOf(sim), by, 0, HOOKS);
  expect(sceneNow(sim)?.id).toBe(by);
}

describe('l’avis d’une scène rangée dit qui doit bouger (AO02, AP05)', () => {
  /** Le final rangé derrière les leviers, son heure passée. */
  function shelved(): Sim {
    const sim = quietAubrune(content, 311.8, 3);
    open(sim, 'aubrune.acte3.veillee');
    both(sim, 'pn-s');
    wait(sim, 1);
    playThrough(sim, 'l-autorail-creme', { until: 2 });
    both(sim, 'portail');
    shelve(sim, 'les-leviers');
    // Assez tard pour que l'appel coure aussi quand l'un d'eux est à son poste.
    sim.world.minutes = 450;
    return sim;
  }
  const said = (sim: Sim, me: 0 | 1): string =>
    pausedText(content, sim.world, me, 'l-autorail-creme') ?? '';

  it('l’autre est à son poste de la scène en cours: il doit la quitter aussi', () => {
    const sim = shelved();
    const run = sceneNow(sim);
    const signal = run?.roleA === 0 ? 1 : 0;
    const me = signal === 0 ? 1 : 0;
    moveTo(sim, signal, 'pg0');
    moveTo(sim, me, me === 0 ? 'pn-s' : 'quai');
    // La règle du jeu: la scène en cours a quelqu'un à son poste, elle ne rend pas la place.
    wait(sim, 2);
    expect(sceneNow(sim)?.id).toBe('les-leviers');
    const name = sim.world.players[signal].name;
    expect(said(sim, me)).toContain(`${name} doit quitter «\u00a0Les leviers\u00a0»`);
    // Celui qui bloque a sa consigne: y aller le fait déjà partir.
    expect(said(sim, signal)).toMatch(/lanterne|manivelle/);
    expect(said(sim, signal)).not.toContain('doit quitter');
    // Il s'en va: la scène reprend, comme promis.
    moveTo(sim, signal, 'portail');
    wait(sim, 2);
    expect(sceneNow(sim)?.id).toBe('l-autorail-creme');
  });

  it('personne à son poste: rien de plus', () => {
    const sim = shelved();
    for (const me of PLAYERS) expect(said(sim, me)).not.toContain('doit quitter');
  });
});

describe('le carnet garde la clôture d’une fête tant qu’elle attend (AQ01)', () => {
  const CLOSINGS = [
    ['la-fete-des-barrieres-fleuries', 13, 'les-lisses-en-fleurs', 'la-barriere-se-leve', 1321],
    ['la-nuit-des-lumignons', 27, 'la-cire-et-la-meche', 'le-lumignon-de-la-barriere', 121],
    ['le-concours-de-la-soupe', 41, 'les-marmites-de-la-place', 'tous-premiers', 1321],
    ['la-veillee-d-hiver', 55, 'l-appel-du-registre', 'la-lanterne-et-la-cloche', 1321],
  ] as const;

  it.each(CLOSINGS)('%s', (quest, day, opening, closing, over) => {
    const sim = quietAubrune(content, 640, day, ['acte3.fini', 'soupe.fini', 'veillee.premiere']);
    remember(contextOf(sim), `scenes.${AUBRUNE}.${opening}`, day, 'duo');
    const line = content.places[AUBRUNE]?.quests[quest];
    const steps = line?.chapters.flatMap((c) => c.steps) ?? [];
    const last = steps.at(-1);
    if (last === undefined) throw new Error(quest);
    sim.world.progress.quests[quest] = {
      chapter: line?.chapters[0]?.id ?? '',
      step: last.id,
      done: false,
      passed: steps.slice(0, -1).map((s) => s.id),
    };
    const story = storyOf(sim.world);
    Object.assign(story, { scene: null, queue: [] });
    const entry = () => journal(sim.world, content, 0).find((e) => e.quest === quest);
    sim.world.minutes = over;
    expect(entry()?.resting, 'jamais lancée: c’est fini').toBe(true);
    queueScene(contextOf(sim), closing, 0, HOOKS);
    const run = sceneNow(sim);
    expect(run?.id).toBe(closing);
    expect(entry()?.resting, 'elle se joue encore').toBeUndefined();
    expect(entry()?.steps.map((s) => s.id)).toEqual([last.id]);
    Object.assign(story, { scene: null, paused: [run] });
    expect(
      entry()?.steps.map((s) => s.id),
      'rangée, elle attend encore',
    ).toEqual([last.id]);
    delete story.paused;
    expect(entry()?.resting, 'abandonnée').toBe(true);
  });
});

describe('les habitants d’une scène délaissée (QA01, QA02)', () => {
  it('la coulée, quittée le matin: Mado et les sœurs reviennent, sans bond sous les yeux', () => {
    const sim = quietAubrune(whole, 500, 3);
    open(sim, 'aubrune.robe.coulee');
    both(sim, 'mado-enclume');
    wait(sim, 0.5);
    playThrough(sim, 'la-coulee', { until: 8 });
    const cast = ['mado', 'marthe', 'honorine'];
    for (const id of cast) expect(gapTo(sim, id), id).toBeLessThan(SCENE_STAGING.sight);
    both(sim, 'portail');
    wait(sim, SCENE_WAITING.idleSeconds + 40);
    const at = whole.places[AUBRUNE]?.map.points['mado-enclume'] ?? { x: 0, y: 0 };
    const bodyOf = (id: string) => sim.world.places[AUBRUNE]?.villagers[id]?.body ?? at;
    const away = cast.filter(
      (id) => Math.hypot(bodyOf(id).x - at.x, bodyOf(id).y - at.y) > SCENE_STAGING.sight,
    );
    expect(away, 'rendus à leur journée').toContain('honorine');
    both(sim, 'mado-enclume');
    const last = new Map(cast.map((id) => [id, { ...bodyOf(id), gap: gapTo(sim, id) }]));
    for (let i = 0; i < 15 * 30; i++) {
      stepHeld(sim, []);
      // Entrer par une porte se voit et s'entend: ce n'est pas un bond.
      const doors = new Set(
        sim.events.flatMap((e) => (e.type === 'villager_door' ? [e.villager] : [])),
      );
      for (const id of cast) {
        const [was, now, gap] = [last.get(id), bodyOf(id), gapTo(sim, id)];
        if (
          was !== undefined &&
          !doors.has(id) &&
          (was.gap < SCENE_STAGING.sight || gap < SCENE_STAGING.sight)
        )
          expect(Math.hypot(now.x - was.x, now.y - was.y), `${id} ne saute pas`).toBeLessThan(0.5);
        last.set(id, { ...now, gap });
      }
    }
    expect(sceneNow(sim)?.id).toBe('la-coulee');
    for (const id of cast) expect(gapTo(sim, id), id).toBeLessThan(6);
  });

  it('qui passe près d’une scène rangée en retard continue son chemin', () => {
    const day = 55;
    const sim = quietAubrune(content, 640, day, ['acte3.fini', 'soupe.fini', 'veillee.premiere']);
    alreadyPlayed(sim, 'l-appel-du-registre');
    sim.world.minutes = 1200;
    both(sim, 'quai');
    wait(sim, 70);
    if (sceneNow(sim) === null) queueScene(contextOf(sim), 'la-lanterne-et-la-cloche', 0, HOOKS);
    playThrough(sim, 'la-lanterne-et-la-cloche', { until: 3 });
    shelve(sim, 'les-leviers');
    sim.world.minutes = 1325;
    const firmin = sim.world.places[AUBRUNE]?.villagers.firmin;
    if (firmin?.life === undefined) throw new Error('firmin');
    expect(sceneHold(contextOf(sim), 'firmin'), 'à sa place: il attend').toBe('placed');
    firmin.body.x -= 5;
    firmin.life.pose = 'walk';
    expect(sceneHold(contextOf(sim), 'firmin'), 'de passage: il passe').toBe('free');
  });
});
