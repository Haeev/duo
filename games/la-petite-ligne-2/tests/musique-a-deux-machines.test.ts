// Deux machines côte à côte, par la vraie régie et par `createGameMusic` (relecture du temps 3:
// IC02, IE01, IE05, IE06, IE08): même air, même endroit, mêmes silences.
import type { Audio } from '@duo/sdk';
import { createRandom } from '@duo/sdk';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGameMusic, type GameMusicOptions } from '../src/audio/musique/index';
import { loadMusicTable } from '../src/audio/musique/table';
import type { WorldState } from '../src/etat/monde';
import { gameContent, newSim } from './aides';
import { fakeAudio, fakeLoad, machine, type FakeAudio } from './aides-regie';

const content = gameContent();
const table = loadMusicTable();
const { timing } = table;
const hold = timing.arrivalHoldSeconds + 2;

function aubrune(minutes: number, day = 1): WorldState {
  const { world } = newSim(content);
  Object.assign(world.common, { place: 'aubrune', phase: 'day', weather: 'clear', day });
  world.minutes = minutes;
  world.progress.memory['aubrune.acte3.fini'] = { v: true, by: 'duo', day: 1 };
  for (const player of world.players)
    Object.assign(player.body, { x: 208, y: 113.5 }, { speed: 0 });
  return world;
}
const seconds = (track: string | null): number => table.tracks[track ?? '']?.seconds ?? 0;
/** Où en est l'air de cette machine (s dans la boucle). */
function position(audio: FakeAudio, track: string | null): number {
  const last = audio.starts.at(-1);
  if (last === undefined) throw new Error('aucun départ');
  return (last.offset - timing.preroll + audio.now() - last.at) % seconds(track);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('deux machines côte à côte', () => {
  // Un seul monde et une seule annonce pour les deux: prouve que la zone d'un joueur ne change pas les
  // silences, pas que deux machines qui reçoivent l'état en retard restent ensemble. Cela, c'est
  // `musique-decalage.test.ts`, et sur le vrai réseau d'essai `ambiance-partagee` et `musique-descente`.
  it('se taisent et reprennent ensemble, même après la promenade de l’une', async () => {
    const world = aubrune(15 * 60);
    const START = 1_798_000_000;
    const pair = [0, 1].map((local) =>
      machine(content, world, local as 0 | 1, table, (elapsed) => START + elapsed),
    );
    for (const { director } of pair) await director.ready();
    let quiet = 0;
    let apart = 0;
    for (let t = 0; t < 1500; t += 0.5) {
      // L'une passe dix minutes à la rivière, de l'autre côté du silence.
      if (t === 100) Object.assign(world.players[0].body, { x: 132.5, y: 131.5 });
      if (t === 700) Object.assign(world.players[0].body, { x: 208, y: 113.5 });
      for (const { wait } of pair) await wait(0.5);
      const [a, b] = pair.map(({ director }) => director.state());
      if (a === undefined || b === undefined) throw new Error('machine');
      if (a.quiet) quiet += 1;
      if (t > 760 && (a.quiet !== b.quiet || a.track !== b.track)) apart += 1;
    }
    expect(quiet).toBeGreaterThan(200);
    expect(apart).toBe(0);
    for (const { director } of pair) director.dispose();
  }, 20_000);

  // Même limite que ci-dessus: un seul monde, une seule annonce.
  it('revenir à la veillée ne relance pas une plage entière: on retrouve celle de l’autre', async () => {
    const world = aubrune(18 * 60 + 31, 9);
    const pair = [0, 1].map((local) => machine(content, world, local as 0 | 1));
    for (const { director } of pair) await director.ready();
    let apart = 0;
    for (let t = 0; t < 420; t += 0.5) {
      world.minutes = 18 * 60 + 31 + (t * 60) / content.settings.clock.secondsPerHour;
      if (t === 60) Object.assign(world.players[0].body, { x: 136, y: 111 });
      if (t === 180) Object.assign(world.players[0].body, { x: 208, y: 113.5 });
      for (const { wait } of pair) await wait(0.5);
      const [a, b] = pair.map(({ director }) => director.state());
      if (t > 200 && a?.quiet !== b?.quiet) apart += 1;
    }
    expect(apart).toBe(0);
    for (const { director } of pair) director.dispose();
  }, 20_000);

  it('createGameMusic passe l’heure de session: les deux airs sont au même endroit (IC02)', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) }),
    );
    vi.stubGlobal(
      'OfflineAudioContext',
      class {
        decodeAudioData = fakeLoad;
      },
    );
    const world = aubrune(15 * 60);
    let now = 1_798_000_000;
    const made = [0, 1].map((local) => {
      const audio = fakeAudio();
      const music = createGameMusic({
        audio: audio.host as unknown as Audio,
        view: {
          content,
          localIndex: () => local,
          world: () => world,
          onEvent: () => () => undefined,
        } as unknown as GameMusicOptions['view'],
        random: createRandom(3),
        storage: null,
        sessionNow: () => now * 1000,
      });
      return { audio, music };
    });
    const live = async (which: typeof made, time: number): Promise<void> => {
      for (let t = 0; t < time; t += 0.5) {
        now += 0.5;
        for (const { audio } of made) audio.advance(0.5);
        for (const { music } of which) music.frame(0.5);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    };
    // L'une démarre bien après l'autre.
    await live(made.slice(0, 1), hold + 17);
    await live(made, hold + 1);
    const [a, b] = made.map(({ audio, music }) => position(audio, music.state().track));
    expect(a).toBeCloseTo(b ?? Number.NaN, 2);
    expect(a).toBeCloseTo(now % seconds(made[0]?.music.state().track ?? null), 1);
    for (const { music } of made) music.dispose();
  });
});

describe('fondus et mémoire', () => {
  it('un recalage coupe court: l’air ne s’entend pas sur lui-même (IE06, IE07)', async () => {
    const world = aubrune(15 * 60);
    let skipped = 0;
    const { director, audio, wait } = machine(content, world, 0, table, (e) => e + skipped);
    await director.ready();
    await wait(hold);
    const [starts, stops] = [audio.starts.length, audio.stops.length];
    skipped = 0.05; // sous le seuil: rien
    await wait(4);
    expect(audio.starts.length).toBe(starts);
    skipped = 0.2;
    await wait(4);
    expect(audio.starts.length).toBe(starts + 2);
    for (const { at, until } of audio.stops.slice(stops)) expect(until - at).toBeLessThan(0.5);
    director.dispose();
  });

  it('une fête entre en 2 s (IE05)', async () => {
    const world = aubrune(9 * 60 + 59, 13);
    const { director, audio, wait } = machine(content, world);
    await director.ready();
    await wait(hold);
    const stops = audio.stops.length;
    world.minutes = 10 * 60;
    await wait(1);
    expect(director.state().track).toBe('air-marche-de-la-halte');
    const [out] = audio.stops.slice(stops);
    expect((out?.until ?? 0) - (out?.at ?? 0)).toBeCloseTo(1.5 * timing.entranceFadeSeconds);
    director.dispose();
  });

  it('garde deux morceaux décodés, trois pendant un fondu (IE08)', async () => {
    const world = aubrune(7 * 60);
    const { director, wait } = machine(content, world);
    await director.ready();
    await wait(hold);
    for (const hour of [10, 15, 19]) {
      world.minutes = hour * 60;
      await wait(1);
      expect(director.state().decoded.length).toBeLessThanOrEqual(3);
      await wait(12);
      expect(director.state().decoded.length).toBeLessThanOrEqual(2);
    }
    director.dispose();
  });
});
