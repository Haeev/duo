// Le thème d'arrivée part à la même heure sur les deux machines (VQ01), et la minute de musique
// garantie se compte de là (VQ02): deux oreilles dans la même pièce, sur le banc du réseau.
import { describe, expect, it } from 'vitest';
import { LISTENING } from '../src/audio/musique/contexte';
import { loadMusicTable } from '../src/audio/musique/table';
import { createPictureTeller } from '../src/plateforme/image-dite';
import { byteLength, sliceMessage } from '../src/reseau/tranches';
import { HostCalm } from '../src/simulation/ambiance/index';
import { HostTheme } from '../src/simulation/ambiance/theme';
import { SIM_DT, SIM_HZ } from '../src/simulation/noyau/constantes';
import type { Intent } from '../src/simulation/noyau/entrees';
import { bindSessionClock } from '../src/simulation/noyau/heure-session';
import { gameContent, newSim } from './aides';
import { cutBench, type CutBench } from './aides-coupure';
import { ears, type Ears } from './aides-oreille';

const content = gameContent();
const table = loadMusicTable();
const { timing } = table;
const { darkWaitSeconds } = LISTENING.table;
const THEME = table.jingles['arrivee-aubrune']?.file ?? '';
const JINGLES = new Set(Object.values(table.jingles).map(({ file }) => file));
const FRAME = 1 / SIM_HZ;
const SESSION_MS = 1_798_000_000_000;

interface Room {
  readonly bench: CutBench;
  readonly ears: readonly [Ears, Ears];
  /** Image éclairée de chaque machine, dite à l'hôte comme dans `main.ts`. */
  readonly lit: [boolean, boolean];
  now(): number;
  live(seconds: number, each?: () => void): Promise<void>;
  travelTo(place: string): Promise<void>;
}

/** Les deux machines, au pied du quai de la gare d'essai. */
async function room(lit: [boolean, boolean] = [true, true]): Promise<Room> {
  const sim = newSim(content);
  const { world } = sim;
  Object.assign(world.common, { place: 'essai-gare', phase: 'day', weather: 'clear', day: 3 });
  world.minutes = 10 * 60;
  world.progress.opened = ['essai-gare', 'essai-halte'];
  const clock = { extra: 0, read: (): number => 0 };
  const now = (): number => SESSION_MS + clock.extra + clock.read();
  bindSessionClock(world, now);
  const bench = cutBench(sim);
  clock.read = () => bench.now();
  const paused = (): boolean => bench.paused();
  const pair = await Promise.all(
    ([0, 1] as const).map((local) =>
      ears(content, () => (local === 0 ? world : bench.guest().world()), {
        local,
        now,
        paused,
        lit: () => lit[local],
      }),
    ),
  );
  const [host, guest] = pair;
  if (host === undefined || guest === undefined) throw new Error('oreilles');
  bench.onHostEvent((event) => {
    host.send(event);
  });
  bench.onGuestEvent((event) => {
    guest.send(event);
  });
  const said: [Intent[], Intent[]] = [[], []];
  const tellers = ([0, 1] as const).map((local) =>
    createPictureTeller((intent) => said[local].push(intent)),
  );
  const loaded: Intent = { type: 'place_loaded', place: 'essai-halte' };
  const made: Room = {
    bench,
    ears: [host, guest],
    lit,
    now: () => now() / 1000,
    async live(seconds, each) {
      for (let i = 0; i < Math.round(seconds * SIM_HZ); i++) {
        each?.();
        if (bench.paused()) clock.extra += 1000 / SIM_HZ;
        else {
          tellers[0]?.step(world, !lit[0]);
          tellers[1]?.step(bench.guest().world(), !lit[1]);
          bench.step({ host: said[0].splice(0), guest: said[1].splice(0) });
        }
        await host.frame();
        await guest.frame();
      }
    },
    async travelTo(to) {
      world.common.story = {
        tracked: [null, null],
        scene: null,
        queue: [],
        departure: { to, since: world.tick, ending: null },
      };
      for (let i = 0; i < 100 && world.common.phase !== 'travel'; i++) await made.live(0.1);
      said[0].push(loaded);
      said[1].push(loaded);
      const start = world.common.travel?.since ?? 0;
      const left = content.settings.travel.minSeconds * SIM_HZ;
      while (world.tick - start < left - 3) await made.live(FRAME);
      expect(world.common.phase).toBe('travel');
    },
  };
  return made;
}

const themes = (one: Ears): readonly { from: number }[] => one.heard(THEME);
/** Instants (s) où une musique de lieu joue à plein: départs et fins des tiges, hors petits airs. */
const airs = (one: Ears): readonly { from: number; to: number }[] =>
  one.parts
    .filter(({ file }) => file.startsWith('musique/') && !JINGLES.has(file))
    .map(({ from, to }) => ({ from, to: to ?? Infinity }));

function together(one: Room, count: number): number {
  const [a, b] = one.ears.map(themes);
  expect([a?.length, b?.length]).toEqual([count, count]);
  const [from, other] = [a?.at(-1)?.from ?? 0, b?.at(-1)?.from ?? 0];
  expect(Math.abs(from - other)).toBeLessThanOrEqual(FRAME + 1e-6);
  // Aucun air de lieu, chez l'un ou l'autre, ne commence pendant le thème.
  const end = from + timing.arrivalHoldSeconds - 0.1;
  for (const ear of one.ears)
    for (const air of airs(ear)) expect(air.from < from - 1 || air.from >= end).toBe(true);
  return from;
}

describe('ouverture d’une partie, deux machines qui ne s’éclairent pas ensemble', () => {
  it.each([
    [1.5, 6],
    [6, 1.5],
    [0.5, 0.5],
  ])(
    'à %d s et %d s: un seul départ, au plus 2 s après la seconde image',
    async (mac, pc) => {
      const one = await room([false, false]);
      await one.live(mac < pc ? mac : pc);
      one.lit[mac < pc ? 0 : 1] = true;
      await one.live(Math.abs(mac - pc));
      expect(one.ears.map((ear) => themes(ear).length)).toEqual([0, 0]);
      one.lit[0] = true;
      one.lit[1] = true;
      const seen = one.ears[0].clock();
      await one.live(4);
      const from = together(one, 1);
      expect(from - seen).toBeGreaterThan(0);
      expect(from - seen).toBeLessThanOrEqual(2.1);
      await one.live(8);
      const [a, b] = one.ears.map((ear) => ear.director.state().track);
      expect(a).not.toBeNull();
      expect(b).toBe(a);
      for (const ear of one.ears) ear.dispose();
    },
    60_000,
  );

  it('l’image de l’un ne revient jamais: les deux partent à la borne', async () => {
    const one = await room([true, false]);
    await one.live(darkWaitSeconds - 1);
    expect(one.ears.map((ear) => themes(ear).length)).toEqual([0, 0]);
    await one.live(4);
    together(one, 1);
    for (const ear of one.ears) ear.dispose();
  }, 60_000);
});

describe('descente d’un vrai trajet', () => {
  it('le PC reste au noir 6 s de plus que le train ne freine: un seul départ', async () => {
    const one = await room();
    await one.live(8);
    await one.travelTo('essai-halte');
    // Au noir avant l'arrivée, le trajet attendrait: ici, chacune construit le lieu où l'on descend.
    while (one.bench.sim.world.common.phase === 'travel') await one.live(FRAME);
    one.lit[0] = false;
    one.lit[1] = false;
    await one.live(1.5);
    one.lit[0] = true;
    await one.live(timing.trainStopSeconds + 2);
    expect(one.ears.map((ear) => themes(ear).length)).toEqual([1, 1]);
    one.lit[1] = true;
    await one.live(3);
    together(one, 2);
    for (const ear of one.ears) ear.dispose();
  }, 60_000);

  it('coupure à la descente: après la reprise, un seul départ, freinage de l’invité fini', async () => {
    const one = await room();
    await one.live(8);
    await one.travelTo('essai-halte');
    one.bench.cut();
    expect(one.bench.guest().world()?.common.phase).toBe('travel');
    await one.live(30);
    expect(one.ears.map((ear) => themes(ear).length)).toEqual([1, 1]);
    one.bench.back();
    const back = one.ears[0].clock();
    await one.live(timing.trainStopSeconds + 3);
    const from = together(one, 2);
    expect(from - back).toBeGreaterThanOrEqual(timing.trainStopSeconds - 0.1);
    for (const ear of one.ears) ear.dispose();
  }, 60_000);
});

describe('l’hôte et son annonce', () => {
  it('coûte 19 octets à la tranche « lieu », le temps de l’arrivée', () => {
    const { world } = newSim(content);
    const place = world.places[world.common.place];
    if (place === undefined) throw new Error('lieu');
    const size = (): number => byteLength(sliceMessage(world, 'place'));
    const without = size();
    place.theme = SESSION_MS / 1000;
    process.stdout.write(`annonce du thème: ${String(size() - without)} octets\n`);
    expect(size() - without).toBeLessThanOrEqual(19);
  });

  /** L'hôte seul: aucune machine ne dit rien de son image. */
  it('personne d’autre: le thème n’attend pas, 2 s au plus', () => {
    const { world } = newSim(content);
    Object.assign(world.common, { place: 'essai-gare', phase: 'day' });
    const host = new HostTheme(table);
    const start = SESSION_MS / 1000 + 0.3;
    let first: number | null = null;
    for (let t = start; t < start + 4; t += SIM_DT) {
      host.step(world, t);
      expect(host.told === 0 || (host.told ?? 0) >= start).toBe(true);
      if (first === null && host.at !== null) first = host.at;
    }
    expect((first ?? Infinity) - start).toBeLessThanOrEqual(2);
    // Toujours annoncé d'avance, puis effacé une fois joué.
    for (let t = start + 4; t < start + 12; t += SIM_DT) host.step(world, t);
    expect(host.told).toBeUndefined();
  });

  it('un lieu sans thème: aucune annonce', () => {
    const { world } = newSim(content);
    Object.assign(world.common, { place: 'train-de-nuit', phase: 'day' });
    const host = new HostTheme(table);
    for (let t = 0; t < 5; t += SIM_DT) host.step(world, SESSION_MS / 1000 + t);
    expect(host.told).toBeUndefined();
  });

  it('la minute de musique se compte du départ commun, même après 8 s de noir (VQ02)', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { world } = newSim(content);
      Object.assign(world.common, { place: 'essai-gare', phase: 'day', weather: 'clear', day: 3 });
      world.minutes = 15 * 60;
      const host = new HostCalm(table, content, seed);
      const start = SESSION_MS / 1000 + seed * 17.3;
      let at: number | null = null;
      for (let t = 0; t < 20; t += SIM_DT) {
        world.tick += 1;
        if (t < 8) world.common.dark = [null, world.tick];
        else delete world.common.dark;
        const calm = host.look(world, start + t);
        const { theme } = host;
        if (theme !== undefined && theme > 0) at = theme;
        if (at === null || t < 12) continue;
        const [quiet = Infinity] = calm[0] ?? [];
        expect(quiet, `graine ${String(seed)}`).toBeGreaterThanOrEqual(
          at + timing.arrivalHoldSeconds + timing.arrivalPlaySeconds - 1,
        );
      }
      expect(at).not.toBeNull();
      expect((at ?? 0) - start).toBeGreaterThan(8);
    }
  });
});
