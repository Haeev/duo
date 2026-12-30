/**
 * Deux machines qui ne voient pas le monde au même instant (relecture du temps 5: IJ01, IJ03 à IJ06):
 * chacune a son propre état, reçu avec un retard, et sa propre heure de lancement. Vraie régie,
 * vraies graines, heure de session commune. L'hôte annonce les silences; l'invité lit la même
 * annonce, avec le même retard que le reste. Les cas se jouent sur quelques graines dans la suite
 * rapide (`musique-decalage.test.ts`) et sur quarante-cinq dans `longues/musique-decalage.longue.ts`.
 */
import { createRandom } from '@duo/sdk';
import { describe, expect, it } from 'vitest';
import type { Calm } from '../src/audio/musique/calme';
import { createMusicDirector } from '../src/audio/musique/regie';
import { loadMusicTable } from '../src/audio/musique/table';
import type { WorldState } from '../src/etat/monde';
import { createPlaceState } from '../src/simulation/noyau/monde';
import { HostCalm } from '../src/simulation/ambiance/index';
import { gameContent, newSim } from './aides';
import { fakeAudio, fakeLoad } from './aides-regie';

const content = gameContent();
const table = loadMusicTable();
const place = content.places.aubrune;
if (place === undefined) throw new Error('Aubrune absente');
const AUBRUNE = createPlaceState(content, place);
const { secondsPerHour } = content.settings.clock;
const SESSION = 1_798_000_000;
const STEP = 0.25;

interface Story {
  readonly day: number;
  /** Heure du jeu (min) au départ de l'hôte. */
  readonly minutes: number;
  /** Scène jouée de `from` à `to` (s depuis le départ de l'hôte): l'horloge du jeu s'arrête. */
  readonly scene?: { readonly id: string; readonly from: number; readonly to: number };
  /** Pause de Duo de `from` à `to`: plus un pas chez l'hôte, la musique et la session continuent. */
  readonly pause?: { readonly from: number; readonly to: number };
  readonly seconds: number;
}

interface Lag {
  /** Lancement de chaque machine (s): la première est l'hôte, dont la boucle fait avancer l'heure. */
  readonly start: readonly [number, number];
  /** Retard (s) avec lequel l'invité voit l'état de l'hôte. */
  readonly state: number;
}

/** Remet dans `world` l'état de l'hôte `t` secondes après son départ (avant: figé). */
function show(world: WorldState, story: Story, t: number): void {
  const { pause } = story;
  const real = Math.max(0, t);
  const lived =
    pause === undefined
      ? real
      : real - Math.max(0, Math.min(real, pause.to) - Math.min(real, pause.from));
  const { scene } = story;
  const frozen =
    scene === undefined ? 0 : Math.max(0, Math.min(lived, scene.to) - Math.min(lived, scene.from));
  world.minutes = (story.minutes + ((lived - frozen) * 60) / secondsPerHour) % 1440;
  const on = scene !== undefined && lived >= scene.from && lived < scene.to;
  Object.assign(world.common, {
    story: { tracked: [null, null], queue: [], scene: on ? { id: scene.id, beat: 0 } : null },
  });
}

function worldOf(story: Story): WorldState {
  const { world } = newSim(content);
  Object.assign(world.common, { place: 'aubrune', phase: 'day', weather: 'clear', day: story.day });
  world.progress.memory['aubrune.acte3.fini'] = { v: true, by: 'duo', day: 1 };
  for (const { body } of world.players) Object.assign(body, { x: 208, y: 113.5, speed: 0 });
  return world;
}
const sessionAt = (seed: number, t: number): number => SESSION + seed * 17 + t;

/** Ce que l'hôte annonce à chaque pas depuis son départ, dans l'ordre. */
function announcements(story: Story, seed: number, start: number): readonly Calm[] {
  const world = worldOf(story);
  const host = new HostCalm(table, content, seed);
  const line: Calm[] = [];
  for (let t = start; t < story.seconds; t += STEP) {
    const { pause } = story;
    const stopped = pause !== undefined && t - start >= pause.from && t - start < pause.to;
    if (stopped) {
      line.push(line.at(-1) ?? []);
      continue;
    }
    show(world, story, t - start);
    line.push(host.look(world, sessionAt(seed, t)));
  }
  return line;
}

/** Une machine: son état à elle, sa régie; rend un pas, qui dit si elle se tait. */
function machineOf(
  story: Story,
  seed: number,
  local: 0 | 1,
  announced: readonly Calm[],
): (t: number, seen: number) => boolean {
  const world = worldOf(story);
  const audio = fakeAudio();
  let now = 0;
  const director = createMusicDirector({
    host: audio.host,
    view: {
      content,
      localIndex: () => local,
      world: () => world,
      onEvent: () => () => undefined,
    } as never,
    table,
    assetUrl: (file) => `/${file}`,
    random: createRandom(seed),
    load: fakeLoad,
    sessionNow: () => sessionAt(seed, now) * 1000,
  });
  return (t, seen) => {
    now = t;
    show(world, story, seen);
    // L'annonce arrive avec le reste de l'état, donc en retard comme lui; rien avant l'hôte.
    const calm = announced[Math.floor(seen / STEP)] ?? [];
    world.places.aubrune = { ...AUBRUNE, calm: calm.map(([from, to]) => [from, to]) };
    audio.advance(STEP);
    director.frame(STEP);
    return director.state().quiet;
  };
}

/** Le plus long désaccord de suite (s) entre les deux machines, une fois les deux lancées. */
function longestGap(story: Story, lag: Lag, seed: number): number {
  const [hostStart, guestStart] = lag.start;
  const announced = announcements(story, seed, hostStart);
  const host = machineOf(story, seed, 0, announced);
  const guest = machineOf(story, seed, 1, announced);
  let longest = 0;
  let gap = 0;
  let silent = 0;
  for (let t = 0; t < story.seconds; t += STEP) {
    const a = t >= hostStart ? host(t, t - hostStart) : null;
    const b = t >= guestStart ? guest(t, t - hostStart - lag.state) : null;
    if (a === true) silent += STEP;
    gap = a !== null && b !== null && a !== b ? gap + STEP : 0;
    longest = Math.max(longest, gap);
  }
  expect(silent, `graine ${String(seed)}: aucun silence, l'essai ne prouve rien`).toBeGreaterThan(
    30,
  );
  return longest;
}

const FEAST: Story = { day: 13, minutes: 14 * 60, seconds: 700 };
const EVENING: Story = { day: 3, minutes: 19 * 60, seconds: 1100 };
const SCENE: Story = {
  day: 3,
  minutes: 21 * 60 + 30,
  scene: { id: 'la-felee-sonne', from: 100, to: 130 },
  seconds: 1000,
};
const PAUSED: Story = { ...EVENING, pause: { from: 180, to: 480 }, seconds: 1400 };
const PAUSED_EARLY: Story = { ...EVENING, pause: { from: 3, to: 420 }, seconds: 1200 };
const PAUSED_SCENE: Story = { ...SCENE, pause: { from: 129, to: 330 }, seconds: 1200 };
const together = (state: number): Lag => ({ start: [0, 0], state });

/** Les mêmes cas, sur ces graines. */
export function decalages(seeds: readonly number[]): void {
  describe('deux machines décalées se taisent ensemble, à un tic près', () => {
    it('sans aucun décalage, elles sont d’accord', () => {
      for (const story of [FEAST, EVENING, SCENE])
        for (const seed of seeds) expect(longestGap(story, together(0), seed)).toBe(0);
    });

    it.each<[string, Story, Lag]>([
      ['fin de scène vue un tic plus tard', SCENE, together(0.5)],
      ['fin de scène vue 2 s plus tard', SCENE, together(2)],
      ['changement de rythme de 21 h vu un tic plus tard', EVENING, together(0.5)],
      ['l’invité charge 2 s de plus', EVENING, { start: [0, 2], state: 0.1 }],
      ['fête rouverte, l’hôte charge 15 s de plus', FEAST, { start: [15, 0], state: 0.1 }],
      ['pause de cinq minutes en soirée', PAUSED, together(0.1)],
      ['pause dès la troisième seconde', PAUSED_EARLY, together(0.1)],
      ['pause à cheval sur la fin d’une scène', PAUSED_SCENE, together(0.5)],
      ['fête rouverte, l’invité charge 15 s de plus', FEAST, { start: [0, 15], state: 0.1 }],
    ])('%s', (_name, story, lag) => {
      for (const seed of seeds)
        expect(longestGap(story, lag, seed), `graine ${String(seed)}`).toBeLessThanOrEqual(
          lag.state + table.timing.tickSeconds,
        );
    });
  });
}
