// Une scène d'histoire fige l'horloge tout de suite: chaque rame finit son mouvement, attend à quai,
// et l'heure la rattrape. Aucune ne part, aucune n'entre, et l'horaire affiché reste vrai.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { PlaceStateSchema } from '../src/etat/lieu';
import * as v from 'valibot';
import type { Sim } from '../src/simulation/noyau/pas';
import { ramesNow, type TrainPose } from '../src/simulation/monde/trains';
import { TRAMWAY } from '../src/simulation/tramway/reglages';
import { boardOf } from '../src/simulation/tramway/lecture';
import { type RamePose, surprisedLead } from '../src/simulation/tramway/rames';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { clockStands, sceneHolds } from '../src/simulation/scenes/tenue';
import { contextOf, wait } from './aides-l3';
import { HAUTEFONTE, resumed } from './aides-hautefonte';
import { inTown, tramContent, until } from './aides-tram';

let content: Content;
beforeAll(async () => {
  content = await tramContent();
}, 60_000);
const h = (hours: number, minutes = 0): number => hours * 60 + minutes;

const SCENE = 'quatre-visas';

/** L'heure ne bouge plus pendant `seconds`, le reste du jeu continue (ce que fait une scène). */
function freeze(sim: Sim, seconds: number): ReturnType<typeof wait> {
  // Le pas ajoute son temps: on le retire avant, l'état garde la même heure d'un pas à l'autre.
  const before = sim.world.minutes - (1 / 30) * (60 / sim.content.settings.clock.secondsPerHour);
  const events: ReturnType<typeof wait> = [];
  for (let i = 0; i < seconds * 30; i += 1) {
    sim.world.minutes = before;
    events.push(...wait(sim, 1 / 30));
  }
  return events;
}
const town = (sim: Sim) => {
  const place = sim.content.places[HAUTEFONTE];
  if (place === undefined) throw new Error('lieu');
  return place;
};
interface Seen {
  readonly key: string;
  readonly phase: RamePose['phase'];
  readonly head: number;
  readonly open: number;
}
const rames = (sim: Sim): Seen[] =>
  ramesNow(sim, town(sim)).map((r) => ({
    key: `${r.line} ${String(r.visit.arrive)}`,
    phase: r.phase,
    head: r.head,
    open: r.open,
  }));
const pauses = (sim: Sim) => sim.world.places[HAUTEFONTE]?.tramway?.pauses;
/** Une minute où deux lignes bougent en même temps, l'une au moins en arrivant. */
function busy(): number {
  for (let at = h(9); at < h(12); at += 0.1) {
    const seen = rames(inFrame(at));
    const lines = new Set(
      seen.filter((r) => r.phase !== 'stopped').map((r) => r.key.split(' ')[0]),
    );
    if (lines.size === 2 && seen.some((r) => r.phase === 'arriving')) return at;
  }
  throw new Error('aucun croisement');
}
let probe: Sim | null = null;
function inFrame(at: number): Sim {
  probe ??= inTown(content, h(9));
  probe.world.minutes = at;
  return probe;
}

describe('l’horloge figée par une scène', () => {
  it('deux lignes en mouvement: chacune finit et attend, aucune ne part, aucune n’entre', () => {
    const at = busy();
    const sim = inTown(content, at);
    wait(sim, 0.1);
    sim.world.minutes = at;
    const before = rames(sim);
    const moving = before.filter((r) => r.phase === 'arriving').map((r) => r.key);
    const known = new Set(before.map((r) => r.key));
    const stopped = before.filter((r) => r.phase === 'stopped').map((r) => r.key);
    const boards = JSON.stringify(boardOf(sim, 'gare'));
    const heard = freeze(sim, 1);
    // Tout de suite: aucune pose ne retient l'horloge, et la rame avance sans elle.
    const poses: readonly TrainPose[] = ramesNow(sim, town(sim));
    expect(poses.every((pose) => pose.ownClock === true)).toBe(true);
    const rolling = rames(sim).find((r) => r.key === moving[0]);
    expect(rolling?.head).not.toBe(before.find((r) => r.key === moving[0])?.head);
    // Une scène de plus de 22 minutes de jeu: 125 s par heure, donc 46 s et davantage.
    heard.push(...freeze(sim, 60));
    const after = rames(sim);
    for (const key of [...moving, ...stopped]) {
      const rame = after.find((r) => r.key === key);
      expect(rame?.phase, key).toBe('stopped');
    }
    for (const key of moving) expect(after.find((r) => r.key === key)?.open).toBeCloseTo(1, 6);
    // Celles qui partaient sont parties; personne de neuf.
    expect(after.every((r) => known.has(r.key) && r.phase === 'stopped')).toBe(true);
    expect(heard.some((e) => e.type === 'tram_moved' && e.what === 'stopped')).toBe(true);
    expect(heard.some((e) => e.type === 'tram_moved' && e.what === 'leaves')).toBe(false);
    // Le panneau et l'Indicateur lisent l'horaire: rien n'y a bougé.
    expect(JSON.stringify(boardOf(sim, 'gare'))).toBe(boards);
    // Au repos, l'état ne s'écrit plus.
    const rest = JSON.stringify(pauses(sim));
    freeze(sim, 5);
    expect(JSON.stringify(pauses(sim))).toBe(rest);
  });

  it('la scène finie, l’heure rattrape: chacune repart à la sienne, sans un saut', () => {
    const at = busy();
    const sim = inTown(content, at);
    wait(sim, 0.1);
    sim.world.minutes = at;
    freeze(sim, 40);
    expect(pauses(sim)).toHaveLength(1);
    const heads = new Map(rames(sim).map((r) => [r.key, r.head]));
    const left: number[] = [];
    while (sim.world.minutes < at + 30) {
      for (const e of wait(sim, 0.1))
        if (e.type === 'tram_moved' && e.what === 'leaves') left.push(sim.world.minutes);
      for (const rame of rames(sim)) {
        const last = heads.get(rame.key);
        // 7 m/s au plus: jamais plus d'un mètre en un dixième de seconde.
        if (last !== undefined) expect(Math.abs(rame.head - last)).toBeLessThan(1);
        heads.set(rame.key, rame.head);
      }
    }
    expect(pauses(sim)).toBeUndefined();
    // Les départs de cette demi-heure, à l'heure dite de chaque ligne.
    const due = boardOf({ content, world: { ...sim.world, minutes: at } }, 'gare', 9)
      .flatMap((b) => b.next)
      .filter((minutes) => minutes < at + 29.8)
      .sort((a, b) => a - b);
    expect(due.length).toBeGreaterThan(2);
    expect(left).toHaveLength(due.length);
    due.forEach((minutes, i) => {
      expect(left[i]).toBeCloseTo(minutes, 0);
    });
  });

  it('une seconde scène avant que l’heure ait rattrapé la première: rien ne saute ni ne recule', () => {
    const at = busy();
    const sim = inTown(content, at);
    wait(sim, 0.1);
    sim.world.minutes = at;
    freeze(sim, 12);
    const heads = new Map(rames(sim).map((r) => [r.key, r.head]));
    const check = (): void => {
      for (const rame of rames(sim)) {
        const last = heads.get(rame.key);
        if (last !== undefined) expect(Math.abs(rame.head - last)).toBeLessThan(1);
        heads.set(rame.key, rame.head);
      }
    };
    for (let i = 0; i < 20; i += 1) {
      wait(sim, 0.1);
      check();
    }
    for (let i = 0; i < 200; i += 1) {
      freeze(sim, 0.1);
      check();
    }
    expect(rames(sim).every((r) => r.phase === 'stopped')).toBe(true);
    until(sim, at + 30);
    expect(pauses(sim)).toBeUndefined();
  });

  it('une rame entrée entre deux scènes rapprochées: elle finit son mouvement, sans hériter de l’avance', () => {
    // Une première scène, puis l'heure reprend juste assez pour qu'une autre rame paraisse.
    const found = ((): { sim: Sim; fresh: string } => {
      for (let at = h(9); at < h(11); at += 0.5) {
        const sim = inTown(content, at);
        wait(sim, 0.1);
        freeze(sim, 14);
        const before = new Set(rames(sim).map((r) => r.key));
        for (let i = 0; i < 40 && pauses(sim) !== undefined; i += 1) {
          wait(sim, 0.1);
          const fresh = rames(sim).find((r) => !before.has(r.key) && r.phase === 'arriving');
          if (fresh !== undefined && pauses(sim) !== undefined) return { sim, fresh: fresh.key };
        }
      }
      throw new Error('aucune rame entre deux scènes');
    })();
    const { sim, fresh } = found;
    // Elle est à l'heure du jeu, quelle que soit l'avance des autres.
    expect(surprisedLead(sim.world.minutes, pauses(sim))).toBeGreaterThan(0);
    const own = ramesNow(sim, town(sim)).find(
      (r) => `${r.line} ${String(r.visit.arrive)}` === fresh,
    );
    expect(own?.time).toBeCloseTo(sim.world.minutes, 6);
    let head = rames(sim).find((r) => r.key === fresh)?.head ?? Number.NaN;
    for (let i = 0; i < 300; i += 1) {
      freeze(sim, 0.1);
      const now = rames(sim).find((r) => r.key === fresh);
      expect(Math.abs((now?.head ?? Number.NaN) - head)).toBeLessThan(1);
      head = now?.head ?? Number.NaN;
    }
    expect(rames(sim).find((r) => r.key === fresh)?.phase).toBe('stopped');
  });

  // TA01: l'horloge repart avant que la rame ait fini. Elle garde son avance et son allure.
  for (const way of ['leaving', 'arriving'] as const)
    it(`figée 3 s puis 6 s pendant ${way === 'leaving' ? 'une sortie' : 'une approche'}: elle roule sans arrêt ni saut`, () => {
      const start = ((): { sim: Sim; key: string } => {
        for (let at = h(9); at < h(12); at += 0.1) {
          const seen = ramesNow(inFrame(at), town(inFrame(at))).find(
            (r) => r.phase === way && (way === 'leaving' ? r.run > 4 && r.run < 9 : r.run > 15),
          );
          if (seen === undefined) continue;
          // La pose est réécrite au pas suivant: sa clé d'abord.
          const key = `${seen.line} ${String(seen.visit.arrive)}`;
          return { sim: inTown(content, at), key };
        }
        throw new Error('aucune rame en mouvement');
      })();
      const { sim, key } = start;
      const now = () =>
        ramesNow(sim, town(sim)).find((r) => `${r.line} ${String(r.visit.arrive)}` === key);
      const first = now();
      if (first === undefined) throw new Error('rame');
      let { run, speed } = first;
      const until = sim.world.minutes + 40;
      let halted = 0;
      let steps = 0;
      while (sim.world.minutes < until) {
        // 3 s d'arrêt, 1,5 s de marche, 6 s d'arrêt, puis l'heure court.
        const t = steps / 10;
        if (t < 3 || (t >= 4.5 && t < 10.5)) freeze(sim, 0.1);
        else wait(sim, 0.1);
        steps += 1;
        const rame = now();
        if (rame === undefined) break;
        if (rame.phase !== way) {
          expect(way).toBe('arriving');
          expect(rame.phase).toBe('stopped');
          expect(run).toBeLessThan(1);
          break;
        }
        // Surprise par la scène, elle a toute l'avance; l'heure de la rame est la sienne.
        const lead = surprisedLead(sim.world.minutes, pauses(sim));
        expect(sim.world.minutes + lead).toBeCloseTo(rame.time, 6);
        const moved = Math.abs(rame.run - run);
        // À son allure: ce que dit sa vitesse, au dixième de seconde près.
        expect(moved, `à ${t.toFixed(1)} s`).toBeLessThan(
          (Math.max(speed, rame.speed) + 0.2) * 0.2,
        );
        if (rame.speed > 0.6 && moved < speed * 0.02) halted += 1;
        ({ run, speed } = rame);
      }
      expect(steps).toBeGreaterThan(30);
      expect(halted).toBe(0);
    });

  it('dix scènes à la suite: la liste reste courte, puis se vide', () => {
    const sim = inTown(content, busy());
    let longest = 0;
    for (let scene = 0; scene < 10; scene += 1) {
      freeze(sim, 8);
      wait(sim, 1.5);
      longest = Math.max(longest, pauses(sim)?.length ?? 0);
    }
    expect(longest).toBeGreaterThan(0);
    expect(longest).toBeLessThanOrEqual(TRAMWAY.pause.most);
    until(sim, sim.world.minutes + 30);
    expect(pauses(sim)).toBeUndefined();
  });

  it('une vraie scène d’Hautefonte: l’heure s’arrête aussitôt, la rame en route arrive et attend', () => {
    const at = busy();
    const sim = inTown(content, at);
    wait(sim, 0.1);
    sim.world.minutes = at;
    const arriving = rames(sim).filter((r) => r.phase === 'arriving');
    expect(arriving.length).toBeGreaterThan(0);
    expect(queueScene(contextOf(sim), SCENE, 0, HOOKS)).toBe(true);
    wait(sim, 0.1);
    expect(sceneHolds(contextOf(sim))).toBe(true);
    expect(clockStands(contextOf(sim))).toBe(true);
    const { minutes } = sim.world;
    wait(sim, 5);
    expect(sim.world.common.story?.scene?.id).toBe(SCENE);
    expect(sim.world.minutes).toBe(minutes);
    // La scène est courte: on la rejoue aussitôt, le temps que la rame la plus lente soit à quai.
    for (let i = 0; i < 350; i += 1) {
      wait(sim, 0.1);
      if ((sim.world.common.story?.scene ?? null) === null)
        queueScene(contextOf(sim), SCENE, 0, HOOKS);
    }
    expect(sim.world.minutes - minutes).toBeLessThan(0.5);
    for (const { key } of arriving)
      expect(rames(sim).find((r) => r.key === key)?.phase, key).toBe('stopped');
    expect(rames(sim).every((r) => r.phase === 'stopped')).toBe(true);
    // La scène finie, l'heure repart et rattrape les rames.
    Object.assign(sim.world.common.story ?? {}, { scene: null, queue: [] });
    until(sim, minutes + 25);
    expect(sim.world.minutes).toBeGreaterThan(minutes + 24);
    expect(pauses(sim)).toBeUndefined();
  });

  it('sauvée au milieu d’une scène, la partie reprend les rames où elles étaient', () => {
    const at = busy();
    const sim = inTown(content, at);
    wait(sim, 0.1);
    sim.world.minutes = at;
    freeze(sim, 4);
    const state = sim.world.places[HAUTEFONTE];
    const kept = v.parse(PlaceStateSchema, JSON.parse(JSON.stringify(state)));
    expect(kept.tramway?.pauses).toEqual(pauses(sim));
    expect(kept.tramway?.pauses).toHaveLength(1);
    const again = resumed(sim);
    expect(rames(again)).toEqual(rames(sim));
    freeze(sim, 30);
    freeze(again, 30);
    const place = (s: Sim) => rames(s).map(({ key, phase, open }) => [key, phase, open]);
    expect(place(again)).toEqual(place(sim));
  });
});
