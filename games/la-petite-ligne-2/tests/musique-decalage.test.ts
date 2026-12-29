// Deux machines qui ne voient pas le monde au même instant (relecture du temps 5: IJ01, IJ03 à IJ06):
// chacune a son propre état, reçu avec un retard, et sa propre heure de lancement. Vraie régie,
// vraies graines, heure de session commune.
//
// Cinq cas sont des DÉFAUTS CONNUS: l'origine des silences est l'instant où chaque machine voit un
// changement. L'essai exige aujourd'hui que l'écart existe, et rien d'autre: une erreur, un délai ou
// une partie sans silence le font rougir. Quand l'hôte annoncera les silences, ils passeront à
// `agree`, comme le dernier.
import { createRandom } from '@duo/sdk';
import { describe, expect, it } from 'vitest';
import { createMusicDirector } from '../src/audio/musique/regie';
import { loadMusicTable } from '../src/audio/musique/table';
import type { WorldState } from '../src/etat/monde';
import { gameContent, newSim } from './aides';
import { fakeAudio, fakeLoad } from './aides-regie';

const content = gameContent();
const table = loadMusicTable();
const { secondsPerHour } = content.settings.clock;
const SESSION = 1_798_000_000;
const STEP = 0.25;
/** Les défauts se voient dès les graines 1, 3, 17, 40 et 43. */
const SEEDS = Array.from({ length: 45 }, (_, i) => i + 1);

interface Story {
  readonly day: number;
  /** Heure du jeu (min) au départ de l'hôte. */
  readonly minutes: number;
  /** Scène jouée de `from` à `to` (s depuis le départ de l'hôte): l'horloge du jeu s'arrête. */
  readonly scene?: { readonly id: string; readonly from: number; readonly to: number };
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
  const lived = Math.max(0, t);
  const { scene } = story;
  const frozen =
    scene === undefined ? 0 : Math.max(0, Math.min(lived, scene.to) - Math.min(lived, scene.from));
  world.minutes = (story.minutes + ((lived - frozen) * 60) / secondsPerHour) % 1440;
  const on = scene !== undefined && lived >= scene.from && lived < scene.to;
  Object.assign(world.common, {
    story: { tracked: [null, null], queue: [], scene: on ? { id: scene.id, beat: 0 } : null },
  });
}

/** Une machine: son état à elle, sa régie; `see` avance d'un pas et dit si elle se tait. */
function machineOf(story: Story, seed: number, local: 0 | 1): (t: number, seen: number) => boolean {
  const { world } = newSim(content);
  Object.assign(world.common, { place: 'aubrune', phase: 'day', weather: 'clear', day: story.day });
  world.progress.memory['aubrune.acte3.fini'] = { v: true, by: 'duo', day: 1 };
  for (const { body } of world.players) Object.assign(body, { x: 208, y: 113.5, speed: 0 });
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
    sessionNow: () => (SESSION + seed * 17 + now) * 1000,
  });
  return (t, seen) => {
    now = t;
    show(world, story, seen);
    audio.advance(STEP);
    director.frame(STEP);
    return director.state().quiet;
  };
}

/** Le plus long désaccord de suite (s) entre les deux machines, une fois les deux lancées. */
function longestGap(story: Story, lag: Lag, seed: number): number {
  const [host, guest] = [machineOf(story, seed, 0), machineOf(story, seed, 1)];
  const [hostStart, guestStart] = lag.start;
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
const together = (state: number): Lag => ({ start: [0, 0], state });

describe('deux machines décalées se taisent ensemble, à un tic près', () => {
  it('sans aucun décalage, elles sont d’accord', () => {
    for (const story of [FEAST, EVENING, SCENE])
      for (const seed of SEEDS) expect(longestGap(story, together(0), seed)).toBe(0);
  });

  const worst = (story: Story, lag: Lag): number =>
    Math.max(...SEEDS.map((seed) => longestGap(story, lag, seed)));
  const allowed = (lag: Lag): number => lag.state + table.timing.tickSeconds;

  it.each<[string, Story, Lag]>([
    ['fin de scène vue un tic plus tard', SCENE, together(0.5)],
    ['fin de scène vue 2 s plus tard', SCENE, together(2)],
    ['changement de rythme de 21 h vu un tic plus tard', EVENING, together(0.5)],
    ['l’invité charge 2 s de plus', EVENING, { start: [0, 2], state: 0.1 }],
    ['fête rouverte, l’hôte charge 15 s de plus', FEAST, { start: [15, 0], state: 0.1 }],
  ])('DÉFAUT CONNU, %s: elles se séparent', (_name, story, lag) => {
    expect(worst(story, lag)).toBeGreaterThan(20 + allowed(lag));
  });

  it('fête rouverte, l’invité charge 15 s de plus', () => {
    const lag: Lag = { start: [0, 15], state: 0.1 };
    expect(worst(FEAST, lag)).toBeLessThanOrEqual(allowed(lag));
  });
});
