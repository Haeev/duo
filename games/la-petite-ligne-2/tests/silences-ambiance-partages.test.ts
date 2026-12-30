// Les silences de l'ambiance écrits pour une scène (`hush`), dans la vraie simulation et sur le vrai
// réseau d'essai: la sauvegarde ne les garde jamais, et l'invité qui revient seul se tait avec l'hôte.
import { describe, expect, it, vi } from 'vitest';
import { isCalm, type Calm } from '../src/audio/musique/calme';
import type { WorldState } from '../src/etat/monde';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { bindSessionClock } from '../src/simulation/noyau/heure-session';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { gameContent, MEMBERS, newSim } from './aides';
import { cutBench, type CutBench } from './aides-coupure';
import { contextOf } from './aides-l3';

const QUIET = vi.hoisted(() => ({ scene: 'sonnerie', afterSeconds: 2, seconds: 60 }));
/** Aucun lieu livré n'en déclare: la gare d'essai reçoit le sien, comme par ses données. */
vi.mock('../src/audio/donnees/ambiances.json', async (original) => {
  const { default: raw } = await original<{ default: { places: object } }>();
  const gare = { layers: ['jour', 'nuit'], silences: [QUIET] };
  return { default: { ...raw, places: { ...raw.places, 'essai-gare': gare } } };
});

const content = gameContent();
const SESSION_MS = 1_798_000_000_000;
const hushOf = (world: WorldState | null): Calm => world?.places[world.common.place]?.hush ?? [];

function morning(): ReturnType<typeof newSim> {
  const sim = newSim(content);
  Object.assign(sim.world.common, { place: 'essai-gare', phase: 'day', weather: 'clear', day: 3 });
  sim.world.minutes = 9 * 60;
  return sim;
}

/** Un hôte et son invité, dont la scène vient de faire annoncer le silence. */
function announced(): { bench: CutBench; now: () => number; quiet: readonly [number, number] } {
  const sim = morning();
  const clock = { read: (): number => 0 };
  bindSessionClock(sim.world, () => SESSION_MS + clock.read());
  const bench = cutBench(sim);
  clock.read = () => bench.now();
  bench.run(SIM_HZ);
  expect(hushOf(sim.world)).toEqual([]);
  expect(queueScene(contextOf(sim), QUIET.scene, 0, HOOKS)).toBe(true);
  expect(bench.until(() => hushOf(sim.world).length > 0, undefined, 10)).toBe(true);
  const [quiet = [0, 0]] = hushOf(sim.world);
  return { bench, now: () => (SESSION_MS + bench.now()) / 1000, quiet };
}

/** Pendant `seconds`, les deux se taisent et reprennent ensemble; rend les secondes de silence. */
function together(bench: CutBench, now: () => number, seconds: number): number {
  let silent = 0;
  for (let s = 0; s < seconds; s++) {
    bench.run(SIM_HZ);
    const host = isCalm(hushOf(bench.sim.world), now());
    expect(isCalm(hushOf(bench.guest().world()), now()), `à ${String(s)} s`).toBe(host);
    if (host) silent += 1;
  }
  return silent;
}

describe('l’invité qui revient seul', () => {
  it('pendant un silence: il se tait avec l’hôte, et reprend avec lui', () => {
    const { bench, now, quiet } = announced();
    expect(bench.until(() => now() > quiet[0] + 5)).toBe(true);
    bench.pause();
    bench.relaunchGuest();
    expect(bench.guest().world()).toBeNull();
    bench.back();
    bench.run(SIM_HZ);
    // Le silence entamé a couru pendant la pause: sa fin n'a pas bougé.
    expect(hushOf(bench.sim.world)).toEqual([quiet]);
    expect(hushOf(bench.guest().world())).toEqual([quiet]);
    const left = quiet[1] - now();
    expect(left).toBeGreaterThan(20);
    expect(Math.abs(together(bench, now, 50) - left)).toBeLessThanOrEqual(1);
    expect(hushOf(bench.guest().world())).toEqual([]);
    expect(bench.errors()).toEqual([]);
  });

  it('avant un silence annoncé: les deux le reçoivent repoussé de la pause', () => {
    const { bench, now, quiet } = announced();
    expect(now()).toBeLessThan(quiet[0]);
    bench.pause();
    bench.relaunchGuest();
    bench.back();
    bench.run(SIM_HZ);
    const [[from] = [0]] = hushOf(bench.sim.world);
    expect(from - quiet[0]).toBeGreaterThanOrEqual(20);
    expect(hushOf(bench.guest().world())).toEqual(hushOf(bench.sim.world));
    expect(together(bench, now, 70)).toBeGreaterThanOrEqual(QUIET.seconds - 1);
  });

  it('après une coupure plus longue que le silence: plus personne ne se tait', () => {
    const { bench, now, quiet } = announced();
    expect(bench.until(() => now() > quiet[1] - 10)).toBe(true);
    bench.cut();
    bench.relaunchGuest();
    bench.back();
    bench.run(SIM_HZ);
    expect([hushOf(bench.sim.world), hushOf(bench.guest().world())]).toEqual([[], []]);
    expect(together(bench, now, 5)).toBe(0);
  });
});

describe('la sauvegarde et les silences de l’ambiance', () => {
  const HUSH: [number, number][] = [[1_798_000_000, 1_798_000_060]];

  it('n’en garde aucun, ni ici ni dans un lieu quitté, et l’état en cours garde le sien', () => {
    const { world } = morning();
    const halte = structuredClone(world.places['essai-gare']);
    if (halte === undefined) throw new Error('essai-gare');
    world.places['essai-halte'] = halte;
    for (const place of Object.values(world.places)) place.hush = HUSH;
    for (const given of [content, undefined])
      expect(JSON.stringify(snapshotOf(world, given))).not.toContain('"hush"');
    expect(Object.values(world.places).map(({ hush }) => hush)).toEqual([HUSH, HUSH]);
  });

  it('une sauvegarde qui en porterait un est nettoyée dès la lecture', () => {
    const { world } = morning();
    const { dataSchema } = snapshotOf(world, content);
    for (const place of Object.values(world.places)) place.hush = HUSH;
    const data = JSON.parse(JSON.stringify(world)) as unknown;
    const back = restoreWorld(content, { data, dataSchema }, MEMBERS);
    if (!back.ok) throw new Error(back.reason);
    expect(Object.values(back.world.places).map(({ hush }) => hush)).toEqual([undefined]);
  });
});
