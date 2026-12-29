// Un tour de Ceinture vu de la rame, sur les vraies fiches: l'entrée en gare se vit à bord, la ville
// d'un tronçon ne se rebâtit pas à l'arrêt, et personne ne change de place en route.
import '../../src/rendu/tramway/emprunts';
import { MeshStandardMaterial } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../../src/donnees/charger';
import { castOf } from '../../src/rendu/tramway/equipage';
import { rideMoment } from '../../src/rendu/tramway/moment';
import { TramLayer } from '../../src/rendu/tramway/rames';
import type { RideMoment } from '../../src/rendu/tramway/voyage-scene';
import { rideMotion } from '../../src/rendu/tramway/voyage-sequence';
import { RIDE_SETTINGS } from '../../src/rendu/tramway/voyage-reglages';
import { outdoorShare } from '../../src/rendu/tramway/voyage-ville';
import type { Sim } from '../../src/simulation/noyau/pas';
import { TRAMWAY } from '../../src/simulation/tramway/reglages';
import type { RamePose } from '../../src/simulation/tramway/rames';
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

describe('les passants à la tombée de la nuit', () => {
  it('rentrent et reparaissent un par un, sur vingt à trente minutes, jamais d’un coup', () => {
    const { nightFrom, nightTo, nightShare } = RIDE_SETTINGS.walkers;
    const ranks = Array.from({ length: 200 }, (_, i) => (i + 0.5) / 200);
    const out = (minutes: number): number =>
      ranks.reduce((sum, rank) => sum + outdoorShare(minutes, rank), 0) / ranks.length;
    for (const [turn, from, to] of [
      [nightFrom, 1, nightShare],
      [nightTo, nightShare, 1],
    ] as const) {
      expect(out(turn - 0.01)).toBeCloseTo(from, 2);
      expect(out(turn + 20)).not.toBeCloseTo(to, 2);
      expect(out(turn + 30)).toBeCloseTo(to, 2);
      // À l'image (un trentième de seconde): personne ne saute, et peu de monde bouge à la fois.
      const image = 1 / 30 / RIDE_SETTINGS.walkers.secondsPerMinute;
      for (let m = turn - 1; m < turn + 27; m += image)
        for (const rank of [0.2, 0.36, 0.5, 0.7, 0.99])
          expect(Math.abs(outdoorShare(m + image, rank) - outdoorShare(m, rank))).toBeLessThan(
            0.02,
          );
      const moving = ranks.filter((rank) => {
        const share = outdoorShare(turn + 12, rank);
        return share > 0 && share < 1;
      });
      expect(moving.length / ranks.length).toBeLessThan(0.1);
    }
    expect(out(0)).toBeCloseTo(nightShare, 2);
    expect(out(720)).toBe(1);
  });
});
