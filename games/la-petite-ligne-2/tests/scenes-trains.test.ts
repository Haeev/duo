// Les trains que l'histoire annonce sont sur la voie (audit du 28 décembre 2026): le premier train,
// celui des cinq, celui du concert (C04), l'autorail crème à toute heure de sa scène (C05), et
// Rosalie reste tant que son train du samedi est à quai (C44).
import { describe, expect, it } from 'vitest';
import type { BeatDef, SceneRun } from '../src/donnees/schemas/scene';
import { trainPoses, type TrainPose } from '../src/simulation/monde/trains';
import type { Sim } from '../src/simulation/noyau/pas';
import { evaluate } from '../src/simulation/regles/conditions';
import { remember } from '../src/simulation/regles/memoire';
import { contextOf, wait } from './aides-l3';
import {
  AUBRUNE,
  aubruneContent,
  both,
  moveTo,
  open,
  playThrough,
  pointOf,
  quietAubrune,
  reopen,
  sceneNow,
  seen,
  stepHeld,
  obstaclesOnly,
} from './aides-scenes';

const content = obstaclesOnly(aubruneContent());
const WEDNESDAY = 3;
const SATURDAY = 6;

function trains(sim: Sim, minutes = sim.world.minutes): TrainPose[] {
  const pool: TrainPose[] = [];
  const count = trainPoses(sim, AUBRUNE, minutes, pool);
  return pool.slice(0, count);
}

function onTrack(sim: Sim): string {
  return trains(sim)
    .map((t) => `${t.event}:${t.phase}`)
    .join(' ');
}

/** Ce qu'il y a sur la voie à l'entrée de chaque réplique qui contient ces mots. */
function trackWhen(sim: Sim, id: string, words: string): string {
  let found = 'réplique jamais dite';
  const beats: readonly BeatDef[] = sim.content.places[AUBRUNE]?.scenes[id]?.beats ?? [];
  const visit = (run: SceneRun): void => {
    const beat = beats[run.beat];
    if (beat?.do === 'say' && beat.text.includes(words)) found = onTrack(sim);
  };
  expect(playThrough(sim, id, { visit })).toBe(true);
  return found;
}

describe('trains de l’histoire', () => {
  it.each([WEDNESDAY, SATURDAY])('le premier train entre en gare et y reste (jour %i)', (day) => {
    const sim = quietAubrune(content, 540, day, [], ['acte2.fini', 'acte2.train']);
    open(sim, 'aubrune.acte2.le-train');
    both(sim, 'quai-e');
    wait(sim, 0.5);
    expect(onTrack(sim)).toBe('');
    expect(trackWhen(sim, 'la-pendule-repart', "il s'arrête")).toBe('train-du-samedi:stopped');
    // Rosalie attend sur le quai: son train aussi, le lendemain et après une reprise.
    wait(sim, 20);
    expect(onTrack(sim)).toBe('train-du-samedi:stopped');
    const later = reopen(sim);
    later.world.common.day += 1;
    wait(later, 0.5);
    expect(onTrack(later)).toBe('train-du-samedi:stopped');
    // La fin de l'acte la rappelle à la ligne: il l'attend, elle monte, il repart (AZ01).
    remember(contextOf(later), 'aubrune.train.en-gare', false, 'duo');
    const aboard = (): boolean =>
      later.world.places[AUBRUNE]?.villagers.rosalie?.life?.presence === 'away';
    for (let i = 0; i < 900 && !aboard(); i++) {
      expect(onTrack(later)).toBe('train-du-samedi:stopped');
      stepHeld(later, []);
    }
    expect(aboard(), 'montée').toBe(true);
    wait(later, 0.5);
    expect(onTrack(later)).toBe('train-du-samedi:leaving');
    wait(later, 25);
    expect(onTrack(later)).toBe('');
    expect(later.world.common.story?.train).toBeUndefined();
  });

  it('les trois voyageurs descendent quand on le dit, sous les yeux des joueurs', () => {
    const sim = quietAubrune(content, 540, WEDNESDAY, [], ['acte2.fini', 'acte2.train']);
    open(sim, 'aubrune.acte2.le-train');
    both(sim, 'quai-e');
    wait(sim, 0.5);
    const beats = content.places[AUBRUNE]?.scenes['la-pendule-repart']?.beats ?? [];
    const last = beats.findIndex((b) => b.do === 'say' && b.text.startsWith('Trois voyageurs'));
    playThrough(sim, 'la-pendule-repart', { lineSeconds: 6, until: last });
    for (let i = 0; i < 90; i++) stepHeld(sim, []);
    const platform = pointOf(sim, 'quai');
    for (const id of ['lucie', 'colette', 'armand']) {
      const body = sim.world.places[AUBRUNE]?.villagers[id]?.body ?? { x: 0, y: 0 };
      expect(Math.hypot(body.x - platform.x, body.y - platform.y), id).toBeLessThan(6);
    }
  });

  it('il arrive en roulant, à la même place chez les deux joueurs', () => {
    const sim = quietAubrune(content, 540, WEDNESDAY, [], ['acte2.fini', 'acte2.train']);
    open(sim, 'aubrune.acte2.le-train');
    both(sim, 'quai-e');
    wait(sim, 0.5);
    const heads: number[] = [];
    for (let i = 0; i < 3000 && !onTrack(sim).endsWith('stopped'); i++) {
      stepHeld(sim, i % 90 < 80 ? [0, 1] : [], true);
      const pose = trains(sim)[0];
      if (pose?.phase === 'arriving') heads.push(pose.head);
    }
    expect(heads.length).toBeGreaterThan(10);
    for (let i = 1; i < heads.length; i++)
      expect(heads[i] ?? 0).toBeGreaterThanOrEqual((heads[i - 1] ?? 0) - 1e-6);
    // L'invité lit l'état reçu, sans rien d'autre: même rame, même place.
    const guest = { content, world: JSON.parse(JSON.stringify(sim.world)) as typeof sim.world };
    const pool: TrainPose[] = [];
    trainPoses(guest, AUBRUNE, sim.world.minutes, pool);
    expect(pool[0]).toEqual(trains(sim)[0]);
  });

  it.each([WEDNESDAY, SATURDAY])(
    'le train des cinq est là quand ils descendent (jour %i)',
    (day) => {
      const sim = quietAubrune(content, 610, day, [], ['acte3.train2']);
      open(sim, 'aubrune.acte3.train-des-cinq');
      both(sim, 'quai');
      wait(sim, 0.5);
      expect(trackWhen(sim, 'le-train-des-cinq', 'Descendent')).toBe('train-du-samedi:stopped');
      wait(sim, 25);
      expect(onTrack(sim)).toBe(day === SATURDAY ? 'train-du-samedi:stopped' : '');
    },
  );

  it.each([590, 597, 600])(
    'un samedi, la scène finie à %d ne fait pas repartir le train qui arrive (AR03)',
    (minute) => {
      const sim = quietAubrune(content, 540, SATURDAY, [], ['acte3.train2']);
      open(sim, 'aubrune.acte3.train-des-cinq');
      both(sim, 'quai');
      wait(sim, 0.5);
      const beats = content.places[AUBRUNE]?.scenes['le-train-des-cinq']?.beats ?? [];
      playThrough(sim, 'le-train-des-cinq', { until: beats.length - 1 });
      sim.world.minutes = minute;
      playThrough(sim, 'le-train-des-cinq');
      const states = new Set<string>();
      for (let i = 0; i < 40 * 30; i++) {
        stepHeld(sim, []);
        states.add(onTrack(sim));
      }
      expect(sim.world.minutes).toBeGreaterThan(604);
      expect([...states]).toEqual(['train-du-samedi:stopped']);
      expect(sim.world.common.story?.train).toBeUndefined();
    },
  );

  it('la fanfare joue face à la locomotive, puis le train repart (C04)', () => {
    const sim = quietAubrune(content, 900, WEDNESDAY);
    open(sim, 'aubrune.fanfare.concert');
    both(sim, 'quai');
    wait(sim, 0.5);
    expect(trackWhen(sim, 'le-concert-du-quai', 'La fanfare de la halte')).toBe(
      'train-du-samedi:stopped',
    );
    wait(sim, 25);
    expect(onTrack(sim)).toBe('');
  });

  it('un concert le samedi laisse Rosalie et son train à quai (C44)', () => {
    const sim = quietAubrune(content, 600, SATURDAY);
    wait(sim, 30);
    const rosalie = (): string | undefined =>
      sim.world.places[AUBRUNE]?.villagers.rosalie?.life?.presence;
    open(sim, 'aubrune.fanfare.concert');
    both(sim, 'quai');
    wait(sim, 0.5);
    expect(sceneNow(sim)?.id).toBe('le-concert-du-quai');
    expect(rosalie()).toBe('here');
    playThrough(sim, 'le-concert-du-quai');
    wait(sim, 20);
    expect(onTrack(sim)).toBe('train-du-samedi:stopped');
    expect(sim.world.progress.memory['aubrune.train.en-gare']?.v).toBe(true);
    expect(rosalie()).toBe('here');
  });
});

describe('l’autorail crème (C05)', () => {
  function vigil(minutes: number): Sim {
    const sim = quietAubrune(content, minutes, WEDNESDAY);
    open(sim, 'aubrune.acte3.veillee');
    return sim;
  }

  it('ne part ni au réveil, ni après la fin de la veille', () => {
    for (const minutes of [356, 360, 366]) {
      const sim = vigil(minutes);
      both(sim, 'pn-s');
      wait(sim, 2);
      expect(sceneNow(sim)?.id ?? null, String(minutes)).toBeNull();
    }
  });

  it('part avec chacun à son poste, comme l’objectif le demande, sans échanger les postes', () => {
    const sim = vigil(311.8);
    // Joueur 1 à la barrière, joueur 0 à la lanterne.
    moveTo(sim, 1, 'pn-s');
    moveTo(sim, 0, 'quai');
    wait(sim, 1);
    expect(sceneNow(sim)).toMatchObject({ id: 'l-autorail-creme', roleA: 1 });
  });

  it('le Contrôleur est remonté quand l’autorail repart', () => {
    const sim = vigil(311.8);
    both(sim, 'pn-s');
    wait(sim, 1);
    const anatole = (): string | undefined =>
      sim.world.places[AUBRUNE]?.villagers.anatole?.life?.presence;
    const beats = content.places[AUBRUNE]?.scenes['l-autorail-creme']?.beats ?? [];
    const leave = beats.findIndex((b) => b.do === 'train' && b.move === 'leave');
    playThrough(sim, 'l-autorail-creme', { until: leave - 1 });
    expect(['here', 'arriving', 'leaving']).toContain(anatole());
    // Il va au marchepied, au bord de la voie, et n'est plus là quand la rame s'ébranle.
    let last = 0;
    for (let i = 0; i < 150 && anatole() !== 'away'; i++) {
      last = sim.world.places[AUBRUNE]?.villagers.anatole?.body.y ?? 0;
      stepHeld(sim, []);
      if (anatole() !== 'away') expect(onTrack(sim)).toBe('autorail-de-la-veillee:stopped');
    }
    expect(anatole()).toBe('away');
    expect(last).toBeLessThan(100.3);
  });

  it.each([311.8, 353])(
    'la rame est là jusqu’à ses derniers mots, même lus lentement (%d)',
    (at) => {
      const sim = vigil(at);
      both(sim, 'pn-s');
      wait(sim, 1);
      const seenOn = new Set<string>();
      const beats = content.places[AUBRUNE]?.scenes['l-autorail-creme']?.beats ?? [];
      const done = playThrough(sim, 'l-autorail-creme', {
        lineSeconds: 9,
        visit: (run) => {
          const beat = beats[run.beat];
          if (beat?.do === 'say' && beat.who === 'anatole') seenOn.add(onTrack(sim));
        },
      });
      expect(done).toBe(true);
      expect([...seenOn]).toEqual(['autorail-de-la-veillee:stopped']);
      wait(sim, 25);
      expect(onTrack(sim)).toBe('');
      expect(seen(sim, 'l-autorail-creme')).toBe(true);
      const ctx = { world: sim.world, content, actor: null };
      expect(
        evaluate(ctx, { type: 'remembered', key: 'aubrune.autorail.en-gare', equals: false }),
      ).toBe(true);
    },
  );
});
