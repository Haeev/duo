// La circulation (cahier d'Hautefonte, plan 5.7): un tour factice, sans aucun lieu.
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { TrafficSchema, type TrafficDef } from '../src/donnees/schemas/circulation';
import {
  clearance,
  prepareTraffic,
  touches,
  Traffic,
  TRAFFIC,
  trafficProblems,
  type TrafficPoint,
} from '../src/simulation/circulation';
import { SIM_DT } from '../src/simulation/noyau/constantes';

const DT = TRAFFIC.everyTicks * SIM_DT;
const SECONDS_PER_HOUR = 120;
const DAY = 24 * SECONDS_PER_HOUR;
const pourquoi = 'essai';

/** Un pâté de maisons de 40 m sur 24: trois fiacres, qui roulent de 6 h à 22 h. */
const TOWN: TrafficDef = v.parse(TrafficSchema, {
  schema: 1,
  pourquoi,
  cycle: 70,
  cars: { fiacre: { prop: 'fiacre', length: 4.9, width: 1.7, speed: 2.4, pourquoi } },
  tours: {
    ilot: {
      car: 'fiacre',
      turn: 4,
      start: 0,
      corners: [
        { x: 0, y: 0, side: 0 },
        { x: 40, y: 0, side: 0 },
        { x: 40, y: 24, side: 0 },
        { x: 0, y: 24, side: 0 },
      ],
      stops: [{ corner: 0, shift: 12, aside: 0, share: 1, pourquoi }],
      rests: [
        { corner: 2, shift: 2, aside: 3, pourquoi },
        { corner: 2, shift: 14, aside: 3, pourquoi },
        { corner: 2, shift: 26, aside: 3, pourquoi },
      ],
      hours: [
        { minute: 0, cars: 0 },
        { minute: 360, cars: 2 },
        { minute: 480, cars: 3 },
        { minute: 1320, cars: 0 },
      ],
      pourquoi,
    },
  },
});

const hour = (h: number): number => h * SECONDS_PER_HOUR;
const nobody = (): TrafficPoint[] => [];

function town(footpaths: TrafficPoint[] = []): Traffic {
  return new Traffic(prepareTraffic(TOWN, SECONDS_PER_HOUR), footpaths);
}

interface Scene {
  readonly people?: (t: number) => TrafficPoint[];
  readonly walkers?: (t: number) => TrafficPoint[];
  readonly each?: (t: number) => void;
}

/** Fait tourner `traffic` de `from` à `to`; rend la dernière heure. */
function run(traffic: Traffic, from: number, to: number, scene: Scene = {}): number {
  let now = from;
  for (let k = 0; from + k * DT <= to; k++) {
    now = from + k * DT;
    const at = now;
    traffic.step({
      now,
      dt: DT,
      people: (scene.people?.(now) ?? []).map((p) => ({ ...p, player: true })),
      walkers: (ahead) => scene.walkers?.(at + ahead) ?? nobody(),
    });
    scene.each?.(now);
  }
  return now;
}

/** La plus petite distance libre entre deux véhicules. */
function closest(traffic: Traffic): number {
  const { cars } = traffic.plan;
  let least = Infinity;
  cars.forEach((a, i) => {
    cars.slice(i + 1).forEach((b, k) => {
      const p = traffic.poses[i];
      const q = traffic.poses[i + 1 + k];
      if (p !== undefined && q !== undefined)
        least = Math.min(least, clearance(p, a.tour.car, q, b.tour.car));
    });
  });
  return least;
}

const lates = (traffic: Traffic): number[] => traffic.plan.cars.map((_, i) => traffic.late(i));
const places = (traffic: Traffic): number[][] => traffic.poses.map(({ x, y }) => [x, y]);

/** Le plus grand écart (s de route) entre les mêmes véhicules de deux machines. */
function apart(a: Traffic, b: Traffic): number {
  return Math.max(
    ...a.poses.map((p, i) => {
      const q = b.poses[i];
      return q === undefined ? Infinity : Math.hypot(p.x - q.x, p.y - q.y) / 2.4;
    }),
  );
}

describe('circulation: l’horaire', () => {
  it('sans personne sur la voie, chacun est à l’heure et tourne', () => {
    const traffic = town();
    const seen = new Set<string>();
    run(traffic, hour(9), hour(9) + 180, {
      each: () => {
        expect(Math.max(...lates(traffic).map(Math.abs))).toBeLessThan(1e-6);
        expect(closest(traffic)).toBeGreaterThan(0.5);
        for (const [x = 0, y = 0] of places(traffic))
          seen.add(`${String(Math.round(x / 20))}:${String(Math.round(y / 12))}`);
      },
    });
    expect(seen.size).toBeGreaterThanOrEqual(6);
  });

  it('ne naît ni ne disparaît: sur deux jours, jamais un saut, et la nuit chacun est à sa place', () => {
    const traffic = town();
    let before: number[][] = [];
    let jump = 0;
    const night: number[][][] = [];
    run(traffic, hour(0), 2 * DAY, {
      each: (t) => {
        const now = places(traffic);
        now.forEach(([x = 0, y = 0], i) => {
          const [px = x, py = y] = before[i] ?? [];
          jump = Math.max(jump, Math.hypot(x - px, y - py));
        });
        before = now;
        if (Math.abs((t % DAY) - hour(3)) < DT / 2) night.push(now);
      },
    });
    // Au plus vite: l'allure de rattrapage, un peu plus quand il se range de côté.
    expect(jump).toBeLessThan(2.4 * TRAFFIC.catchUp * DT * 1.6);
    expect(night).toHaveLength(2);
    expect(night[1]).toEqual(night[0]);
    expect(new Set(night[0]?.map(String)).size).toBe(3);
  });

  it('une nuit sautée ou un voyage les replace d’un coup, comme si l’heure avait coulé', () => {
    const jumped = town();
    run(jumped, hour(3), hour(3) + 2);
    run(jumped, hour(9), hour(9) + 4);
    const waited = town();
    run(waited, hour(6), hour(9) + 4);
    expect(apart(jumped, waited)).toBeLessThan(0.01);
  });
});

describe('circulation: les contrôles du plan', () => {
  const change = (patch: (def: TrafficDef) => void): string => {
    const def = structuredClone(TOWN);
    patch(def);
    return trafficProblems(def, SECONDS_PER_HOUR, [{ x: 30, y: 0 }]).join('\n');
  };
  const tour = (def: TrafficDef): TrafficDef['tours'][string] => {
    const found = def.tours.ilot;
    if (found === undefined) throw new Error('tour absent');
    return found;
  };

  it('accepte le tour factice', () => {
    expect(change(() => undefined)).toBe('');
  });

  it('refuse deux véhicules trop près, un arrêt sur un passage, un cycle trop court, un modèle absent', () => {
    expect(
      change((def) => {
        const second = tour(def).rests[1];
        if (second !== undefined) second.shift = 5;
      }),
    ).toMatch(/ilot-0 et ilot-1: -?\d+\.\d+ m libres/);
    expect(
      change((def) => {
        const [stop] = tour(def).stops;
        if (stop !== undefined) stop.shift = 25;
      }),
    ).toMatch(/tours\.ilot: arrêt 1 sur un passage de piétons/);
    expect(
      change((def) => {
        def.cycle = 40;
      }),
    ).toMatch(/ne tiennent pas dans le cycle/);
    expect(
      change((def) => {
        tour(def).car = 'omnibus';
      }),
    ).toMatch(/véhicule « omnibus » absent/);
  });
});

describe('circulation: céder', () => {
  const ON_ROAD = { x: 20, y: 24 };

  it('un joueur planté 60 s: la file s’arrête, personne n’est touché, le retard se résorbe', () => {
    const traffic = town();
    const until = hour(9) + 80;
    let held = 0;
    let least = Infinity;
    const player = (t: number): TrafficPoint[] => (t >= hour(9) + 20 && t < until ? [ON_ROAD] : []);
    let inside = 0;
    run(traffic, hour(9), hour(10) + 240, {
      people: player,
      each: (t) => {
        least = Math.min(least, closest(traffic));
        held = Math.max(held, lates(traffic).filter((late) => late > 5).length);
        for (const p of player(t))
          traffic.poses.forEach((pose, i) => {
            const size = traffic.plan.cars[i]?.tour.car;
            if (size !== undefined && touches(pose, size, p, 0)) inside++;
          });
      },
    });
    expect(held).toBeGreaterThanOrEqual(2);
    expect(inside).toBe(0);
    expect(least).toBeGreaterThan(0.1);
    expect(Math.max(...lates(traffic))).toBeLessThan(0.5);
  });

  it('un joueur qui ne part jamais ne casse rien: les véhicules attendent', () => {
    const traffic = town();
    run(traffic, hour(9), hour(12), { people: () => [ON_ROAD] });
    expect(traffic.holds).toContain('person');
    expect(closest(traffic)).toBeGreaterThan(0.1);
  });

  it('laisse passer les passants, et ne s’arrête jamais sur leur passage', () => {
    // Un passant toutes les 9 s traverse la rue du nord, à 1,5 m/s.
    const walkers = (t: number): TrafficPoint[] => [{ x: 30, y: -6 + ((t % 9) / 9) * 13.5 }];
    const path = Array.from({ length: 55 }, (_, k) => ({ x: 30, y: -6 + k * 0.25 }));
    const traffic = town(path);
    let hit = 0;
    let waited = 0;
    run(traffic, hour(9), hour(12), {
      walkers,
      each: (t) => {
        if (traffic.holds.includes('crossing')) waited++;
        const [p] = walkers(t);
        if (p === undefined) return;
        traffic.poses.forEach((pose, i) => {
          const size = traffic.plan.cars[i]?.tour.car;
          if (size !== undefined && touches(pose, size, p, 0)) hit++;
        });
      },
    });
    expect(waited).toBeGreaterThan(0);
    expect(hit).toBe(0);
    expect(Math.max(...lates(traffic))).toBeLessThan(20);
  });

  it('l’heure figée (scène d’histoire): personne ne reste en pleine rue, et tout repart à l’heure', () => {
    const traffic = town();
    const frozen = hour(9) + 33;
    run(traffic, hour(9), frozen);
    const freeze = (seconds: number): void => {
      for (let k = 0; k * DT < seconds; k++)
        traffic.step({ now: frozen, dt: DT, people: [], walkers: nobody });
    };
    expect(traffic.moments.some((m) => m.moving)).toBe(true);
    freeze(120);
    const parked = places(traffic);
    freeze(30);
    expect(places(traffic)).toEqual(parked);
    expect(closest(traffic)).toBeGreaterThan(0.1);
    run(traffic, frozen, frozen + 200);
    expect(Math.max(...lates(traffic).map(Math.abs))).toBeLessThan(0.5);
  });
});

describe('circulation: deux machines', () => {
  it('les mêmes positions donnent les mêmes images, au bit près', () => {
    const player = (t: number): TrafficPoint[] => [{ x: 20 + 18 * Math.sin(t / 7), y: 24 }];
    const [a, b] = [town(), town()];
    for (const machine of [a, b]) run(machine, hour(9), hour(11), { people: player });
    expect(places(a)).toEqual(places(b));
  });

  it('un invité qui arrive pendant un arrêt voit le véhicule arrêté, puis suit l’hôte', () => {
    const leaves = hour(9) + 80;
    const player = (t: number): TrafficPoint[] =>
      t >= hour(9) + 30 && t < leaves ? [{ x: 20, y: 24 }] : [];
    const host = town();
    const guest = town();
    const arrives = hour(9) + 60;
    run(host, hour(8.5), arrives, { people: player });
    const held = host.holds.indexOf('person');
    expect(held).toBeGreaterThanOrEqual(0);
    run(guest, arrives, arrives, { people: player });
    const [a, b] = [host.poses[held], guest.poses[held]];
    expect(Math.hypot((a?.x ?? 0) - (b?.x ?? 99), (a?.y ?? 0) - (b?.y ?? 99))).toBeLessThan(2.4);
    for (const machine of [host, guest])
      run(machine, arrives + DT, leaves + 150, { people: player });
    expect(apart(host, guest)).toBeLessThan(1);
  });
});
