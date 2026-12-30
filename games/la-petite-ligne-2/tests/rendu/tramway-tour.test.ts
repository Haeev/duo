// Un tour de Ceinture vu de la rame, sur les vraies fiches: l'entrée en gare se vit à bord, la ville
// d'un tronçon ne se rebâtit pas à l'arrêt, et personne ne change de place en route.
import '../../src/rendu/tramway/emprunts';
import { InstancedMesh, MeshStandardMaterial } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../../src/donnees/charger';
import { castOf } from '../../src/rendu/tramway/equipage';
import { rideMoment } from '../../src/rendu/tramway/moment';
import { TramLayer } from '../../src/rendu/tramway/rames';
import { type RideMoment, RideScene, type Scenery } from '../../src/rendu/tramway/voyage-scene';
import { planRide, rideMotion } from '../../src/rendu/tramway/voyage-sequence';
import { RIDE_SETTINGS } from '../../src/rendu/tramway/voyage-reglages';
import { outdoors } from '../../src/rendu/tramway/voyage-ville';
import type { Sim } from '../../src/simulation/noyau/pas';
import { rideNow } from '../../src/simulation/tramway/lecture';
import { sceneryShows } from '../../src/simulation/tramway/parcours';
import { rideLine, stretchOf, textOf } from '../../src/simulation/tramway/paroles';
import { TRAMWAY } from '../../src/simulation/tramway/reglages';
import { type RamePose, secondsPerMinute } from '../../src/simulation/tramway/rames';
import { HAUTEFONTE } from '../aides-hautefonte';
import { inTown, tramContent } from '../aides-tram';

const DEPART = 10 * 60 + 12;
let content: Content;
beforeAll(async () => {
  content = await tramContent();
}, 60_000);

interface Shot {
  readonly minutes: number;
  readonly seen: (RideMoment & { readonly line: string }) | null;
  readonly rame: Pick<RamePose, 'phase' | 'open'> | null;
}

/** Le joueur 0 à bord du tour de 10 h 12, et la rue telle que l'écran la montre. */
function aboard(): { sim: Sim; shot: (minutes: number) => Shot; dispose: () => void } {
  const sim = inTown(content, DEPART);
  const place = content.places[HAUTEFONTE];
  const state = sim.world.places[HAUTEFONTE];
  const service = content.time.trams[HAUTEFONTE]?.lines.ceinture?.services[0]?.id;
  if (place === undefined || state === undefined || service === undefined) throw new Error('lieu');
  const { day } = sim.world.common;
  const trip = { line: 'ceinture', service, departure: DEPART, day, from: 0 };
  state.tramway = { rides: [{ ...trip, paid: 'cash', hurry: false }, null], meetings: {} };
  const layer = new TramLayer(
    place,
    content,
    null,
    { standIn: new MeshStandardMaterial(), ink: null },
    () => 0,
  );
  const shot = (minutes: number): Shot => {
    sim.world.minutes = minutes;
    layer.advance(1, sim.world);
    const mine = layer
      .current()
      .find((r) => [r.visit.arriving, r.visit.leaving].some((c) => c?.departure === DEPART));
    return {
      minutes,
      seen: rideMoment(content, sim.world, layer, 0),
      rame: mine === undefined ? null : { phase: mine.phase, open: mine.open },
    };
  };
  return {
    sim,
    shot,
    dispose: () => {
      layer.dispose();
    },
  };
}

/** Tout le tour, tous les vingtièmes de minute de jeu. */
function tour(): Shot[] {
  const { shot, dispose } = aboard();
  const shots = Array.from({ length: 41 * 20 }, (_, i) => shot(DEPART + i / 20));
  dispose();
  return shots;
}

describe('un tour vu de la rame', () => {
  it('l’entrée à la Gare se vit à bord jusqu’à l’arrêt; la rue revient avant les portes', () => {
    const shots = tour();
    const gone = shots.findIndex((s) => s.seen !== null);
    expect((shots[gone]?.minutes ?? 0) - DEPART).toBeCloseTo(TRAMWAY.followMinutes, 0);
    const home = shots.findIndex((s, i) => i > gone && s.seen === null);
    const last = shots[home - 1];
    const street = shots[home];
    if (last?.seen === null || last === undefined || street === undefined) throw new Error('fin');
    // Elle a fait son dernier tronçon en entier: la tour et la place de la Gare sont passées.
    expect(last.seen.stopName).toBe('Gare');
    const way = { distance: 0, speed: 0 };
    const { distance } = rideMotion(1, last.seen.seconds, way);
    rideMotion(last.seen.progress, last.seen.seconds, way);
    expect(distance - way.distance).toBeLessThan(0.5);
    // On l'a vue entrer dans la rue sans y revenir.
    expect(shots.slice(gone, home).some((s) => s.rame?.phase === 'arriving')).toBe(true);
    expect(street.rame).toEqual({ phase: 'stopped', open: 0 });
  });

  it('l’heure figée pendant l’entrée en gare: elle avance quand même, sans revenir en arrière', () => {
    const { sim, shot, dispose } = aboard();
    let at = DEPART + 35;
    while (shot(at).rame?.phase !== 'arriving') at += 0.05;
    const tramway = sim.world.places[HAUTEFONTE]?.tramway;
    if (tramway === undefined) throw new Error('réseau');
    let before = shot(at).seen?.progress ?? Number.NaN;
    const start = before;
    let ended = false;
    for (let ran = 0; ran < 6 && !ended; ran += 0.1) {
      tramway.pauses = [{ at, ran }];
      const now = shot(at);
      ended = now.rame?.phase === 'stopped';
      expect(now.seen === null).toBe(ended);
      if (now.seen === null) continue;
      expect(now.seen.progress).toBeGreaterThanOrEqual(before - 1e-9);
      before = now.seen.progress;
    }
    expect(ended).toBe(true);
    expect(before).toBeGreaterThan(start);
    dispose();
  });

  it('à l’arrêt, la même ville qu’en route: ni sa durée ni son tronçon ne changent', () => {
    const seconds = new Map<string, Set<number>>();
    let stops = 0;
    for (const { seen } of tour()) {
      if (seen === null) continue;
      if (seen.stopped) stops += 1;
      seconds.set(seen.leg, (seconds.get(seen.leg) ?? new Set()).add(seen.seconds));
    }
    expect(stops).toBeGreaterThan(10);
    expect(seconds.size).toBe(4);
    for (const [leg, all] of seconds) expect(all.size, leg).toBe(1);
  });

  it('les voyageurs changent à l’arrêt, jamais au départ ni en route', () => {
    let before: RideMoment | null = null;
    let changes = 0;
    for (const { seen } of tour()) {
      if (seen !== null && before !== null && seen.cast?.key !== before.cast?.key) {
        expect(seen.stopped).toBe(true);
        expect(before.stopped).toBe(false);
        changes += 1;
      }
      before = seen;
    }
    expect(changes).toBe(3);
  });

  it('la liste des voyageurs ne se retire pas à chaque image', () => {
    const line = content.time.trams[HAUTEFONTE]?.lines.ceinture;
    const service = line?.services[0];
    if (line === undefined || service === undefined) throw new Error('ligne');
    const call = { service, departure: DEPART };
    const first = castOf(content, HAUTEFONTE, line, call, 2);
    expect(castOf(content, HAUTEFONTE, line, call, 2)).toBe(first);
    expect(castOf(content, HAUTEFONTE, line, call, 3)).not.toBe(first);
    expect(castOf(content, HAUTEFONTE, line, call, 2, true).cars.flat()).toEqual([]);
  });
});

/** Une scène du voyage montée comme en jeu, sans les modèles livrés. */
function rideScene(): RideScene {
  const line = content.time.trams[HAUTEFONTE]?.lines.ceinture;
  return new RideScene(new MeshStandardMaterial(), true, null, line?.consist ?? []);
}

describe('les passants à la tombée de la nuit', () => {
  /** Les passants que l'on voit: leur place, et leur taille (0: absent). */
  function walkers(scene: RideScene): { x: number; size: number }[] {
    const seen: { x: number; size: number }[] = [];
    scene.root.traverse((child) => {
      if (!(child instanceof InstancedMesh)) return;
      const { array } = child.instanceMatrix;
      for (let i = 0; i < array.length; i += 16)
        seen.push({ x: array[i + 12] ?? 0, size: array[i + 5] ?? 0 });
    });
    return seen;
  }
  const moment: RideMoment = {
    leg: 'A/ceinture/2',
    scenery: ['rue'],
    progress: 1,
    seconds: 14.58,
    stopped: true,
    doorsOpen: true,
    stopName: 'Port',
    seed: 7,
    aboard: [true, true],
  };

  it.each([
    ['le soir', RIDE_SETTINGS.walkers.nightFrom, true],
    ['au matin', RIDE_SETTINGS.walkers.nightTo, false],
  ] as const)(
    '%s, rame arrêtée: aucun ne paraît, ne disparaît ni ne change de taille dans le cadre',
    (_, turn, leaving) => {
      const scene = rideScene();
      // La vue la plus large montre 17 m de part et d'autre.
      const frame = Math.max(...Object.values(RIDE_SETTINGS.widths)) / 2;
      const image = 1 / 30 / RIDE_SETTINGS.walkers.secondsPerMinute;
      const count = (): number => walkers(scene).filter((w) => w.size > 0).length;
      scene.apply(moment, 1 / 30, turn - 2);
      const start = count();
      let before = walkers(scene);
      let changed = 0;
      for (let m = turn - 2; m < turn + 45; m += image) {
        scene.apply(moment, 1 / 30, m);
        const now = walkers(scene);
        now.forEach((walker, i) => {
          const was = before[i];
          if (was === undefined || Math.abs(walker.size - was.size) < 1e-6) return;
          changed += 1;
          expect(Math.abs(walker.x), `à ${m.toFixed(1)}`).toBeGreaterThan(frame);
        });
        before = now;
      }
      expect(changed).toBeGreaterThan(8);
      expect(count() < start).toBe(leaving);
      scene.dispose();
    },
  );

  it('ils rentrent sur vingt à trente minutes, et reparaissent de même', () => {
    const { nightFrom, nightTo, nightShare } = RIDE_SETTINGS.walkers;
    const ranks = Array.from({ length: 200 }, (_, i) => (i + 0.5) / 200);
    const out = (minutes: number): number =>
      ranks.filter((rank) => outdoors(minutes, rank)).length / ranks.length;
    for (const [turn, from, to] of [
      [nightFrom, 1, nightShare],
      [nightTo, nightShare, 1],
    ] as const) {
      expect(out(turn - 0.01)).toBeCloseTo(from, 1);
      expect(Math.abs(out(turn + 12.5) - (from + to) / 2)).toBeLessThan(0.05);
      expect(Math.abs(out(turn + 20) - to)).toBeGreaterThan(0.05);
      expect(out(turn + 30)).toBeCloseTo(to, 2);
    }
    expect(out(0)).toBeCloseTo(nightShare, 2);
    expect(out(720)).toBe(1);
  });
});

describe('les voyageurs à l’arrêt', () => {
  it('descendent puis montent un par un, portes ouvertes; tous à leur place avant le départ', () => {
    const line = content.time.trams[HAUTEFONTE]?.lines.ceinture;
    const service = line?.services[0];
    if (line === undefined || service === undefined) throw new Error('ligne');
    const call = { service, departure: DEPART };
    const scene = rideScene();
    const inner = scene as unknown as {
      cars: { inside: { geometry: object } }[];
      aboard: unknown[][];
      doorOpen: number;
    };
    const image = 1 / 30;
    const at = (stopped: boolean, rank: number, progress: number): RideMoment => ({
      leg: `tour-${String(stopped ? rank - 1 : rank)}`,
      scenery: ['rue'],
      progress,
      seconds: 14.58,
      stopped,
      doorsOpen: stopped,
      stopName: 'Port',
      seed: 7,
      aboard: [true, true],
      cast: castOf(content, HAUTEFONTE, line, call, rank),
    });
    scene.apply(at(false, 1, 0.99), image, DEPART);
    const people = (): number => inner.aboard.reduce((sum, seats) => sum + seats.length, 0);
    const first = inner.aboard.map((seats) => [...seats]);
    let steps = 0;
    let before = inner.cars.map((car) => car.inside.geometry);
    let count = people();
    // L'arrêt dure trois minutes de jeu: six secondes.
    for (let t = 0; t < 6.2; t += image) {
      const open = inner.doorOpen;
      scene.apply(at(true, 2, 1), image, DEPART + 7);
      const now = inner.cars.map((car) => car.inside.geometry);
      const moved = now.filter((geometry, i) => geometry !== before[i]).length;
      before = now;
      if (moved === 0) continue;
      steps += 1;
      expect(open, 'portes ouvertes').toBe(1);
      expect(moved, 'une caisse à la fois').toBe(1);
      expect(Math.abs(people() - count), 'une personne à la fois').toBe(1);
      count = people();
    }
    expect(steps).toBeGreaterThan(2);
    expect(inner.aboard).toEqual(castOf(content, HAUTEFONTE, line, call, 2).cars);
    expect(inner.aboard).not.toEqual(first);
    // Au départ, plus rien ne bouge.
    scene.apply(at(false, 2, 0.01), image, DEPART + 10);
    expect(inner.cars.map((car) => car.inside.geometry)).toEqual(before);
    scene.dispose();
  });
});

describe('ce que l’on annonce est à l’image', () => {
  it('chaque décor de chaque tronçon, chaque phrase liée, et la rame d’en face tout entière', () => {
    const { sim, shot, dispose } = aboard();
    const network = content.time.trams[HAUTEFONTE] ?? null;
    const shownIn = new Map<string, Set<Scenery>>();
    const wanted = new Map<string, readonly Scenery[]>();
    const tied = new Map<string, Scenery>();
    for (const line of Object.values(network?.lines ?? {})) {
      const legs = line.services.flatMap((s) => s.calls.flatMap((c) => c.leg ?? []));
      const said = [
        ...line.crew.flatMap((c) => Object.values(c.towards).flat()),
        ...legs.flatMap((leg) => [...leg.riders, ...(leg.sight === undefined ? [] : [leg.sight])]),
      ];
      for (const one of said)
        if (typeof one !== 'string' && one.scenery !== undefined)
          tied.set(textOf(one), one.scenery);
    }
    let phrases = 0;
    const crossing: number[] = [];
    for (let i = 0; i < 41 * 20; i += 1) {
      const minutes = DEPART + i / 20;
      const { seen } = shot(minutes);
      const now = rideNow(sim, 0);
      if (now?.view.phase !== 'rolling') continue;
      const { view, ride } = now;
      const leg = stretchOf(
        network,
        view.service,
        view.rank,
        view.minutes * secondsPerMinute(content),
      );
      const key = String(view.rank);
      wanted.set(key, [...leg.scenery, ...(leg.ends?.slice(1) ?? [])]);
      const line = rideLine(sim, ride, view);
      const scenery = line === null ? undefined : tied.get(line.text);
      if (scenery !== undefined) {
        phrases += 1;
        expect(seen, line?.text).not.toBeNull();
        expect(sceneryShows(leg, scenery, view.progress), line?.text).toBe(true);
      }
      if (seen === null) continue;
      const shown = shownIn.get(key) ?? new Set<Scenery>();
      shownIn.set(key, shown);
      for (const one of wanted.get(key) ?? [])
        if (sceneryShows(leg, one, seen.progress)) shown.add(one);
      if (seen.crosses !== true) continue;
      const plan = planRide(seen);
      const mover = plan.traffic.find((one) => one.kind === 'rame');
      if (mover === undefined) throw new Error('rame d’en face');
      const way = rideMotion(seen.progress, seen.seconds, { distance: 0, speed: 0 });
      crossing.push((mover.at - way.distance) * (1 - mover.pace / RIDE_SETTINGS.motion.cruise));
    }
    dispose();
    expect(wanted.size).toBe(4);
    for (const [rank, sceneries] of wanted)
      for (const scenery of sceneries)
        expect([...(shownIn.get(rank) ?? [])], `tronçon ${rank}`).toContain(scenery);
    expect(phrases).toBeGreaterThan(20);
    // Elle entre d'un côté du cadre et sort de l'autre, sans coupure: 13 m de long, 17 m de vue.
    expect(Math.max(...crossing)).toBeGreaterThan(24);
    expect(Math.min(...crossing)).toBeLessThan(-24);
  });
});
