// Silences annoncés par l'hôte, dans la vraie simulation et sur le vrai réseau d'essai (IL01, IL03,
// IJ01, IJ03, IJ04): l'invité les lit dans l'état, la sauvegarde ne les garde jamais.
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { isCalm, type Calm } from '../src/audio/musique/calme';
import { loadMusicTable } from '../src/audio/musique/table';
import type { WorldState } from '../src/etat/monde';
import { WorldSchema } from '../src/etat/monde';
import type { Net } from '@duo/sdk';
import { BUDGET_BYTES, CHANNEL } from '../src/reseau/canaux';
import { createHost } from '../src/reseau/hote';
import { keyedParts } from '../src/reseau/par-cles';
import { byteLength, sliceMessage } from '../src/reseau/tranches';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { CALM_AHEAD } from '../src/simulation/ambiance/index';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { idleInput } from '../src/simulation/noyau/entrees';
import { bindSessionClock } from '../src/simulation/noyau/heure-session';
import { createSim, step, type Sim } from '../src/simulation/noyau/pas';
import { gameContent, MEMBERS, newSim } from './aides';
import { createLiaisonLink, cutBench, type CutBench } from './aides-coupure';
import { memoryLog } from './aides-reseau';

const content = gameContent();
const { timing } = loadMusicTable();
const SESSION_MS = 1_798_000_000_000;

function morning(): Sim {
  const sim = newSim(content);
  Object.assign(sim.world.common, { place: 'essai-gare', phase: 'day', weather: 'clear', day: 3 });
  sim.world.minutes = 9 * 60;
  return sim;
}
const calmOf = (world: WorldState | null): Calm => world?.places[world.common.place]?.calm ?? [];

/** Un hôte et son invité, à l'heure de session du banc. */
function pair(): { bench: CutBench; now: () => number } {
  const sim = morning();
  const clock = { read: (): number => 0 };
  bindSessionClock(sim.world, () => SESSION_MS + clock.read());
  const bench = cutBench(sim);
  clock.read = () => bench.now();
  return { bench, now: () => (SESSION_MS + bench.now()) / 1000 };
}

/** Avance jusqu'à ce que l'hôte soit en plein silence, commencé depuis 5 s. */
function untilQuiet(bench: CutBench, now: () => number): void {
  const inside = (): boolean =>
    calmOf(bench.sim.world).some(([from, to]) => now() > from + 5 && now() < to);
  expect(bench.until(inside, undefined, 700)).toBe(true);
}

describe('silences annoncés aux deux machines', () => {
  it('l’invité a l’annonce de l’hôte, cinq silences d’avance, toujours renouvelée avant le dernier', () => {
    const { bench, now } = pair();
    bench.run((timing.arrivalHoldSeconds + 2) * SIM_HZ);
    let changes = 0;
    let before = '';
    for (let s = 0; s < 900; s++) {
      bench.run(SIM_HZ);
      const calm = calmOf(bench.sim.world);
      expect(calm).toHaveLength(CALM_AHEAD);
      // Tous les silences annoncés sauf un, entiers, restent à venir: l'annonce n'attend jamais le dernier.
      expect(calm.filter(([from]) => from > now()).length).toBeGreaterThanOrEqual(CALM_AHEAD - 1);
      if (JSON.stringify(calm) !== before) changes += 1;
      before = JSON.stringify(calm);
    }
    expect(changes).toBeGreaterThanOrEqual(3);
    expect(changes).toBeLessThan(12);
    expect(calmOf(bench.expectSameState())).toEqual(calmOf(bench.sim.world));
    expect(bench.errors()).toEqual([]);
  }, 60_000);

  it('l’invité relancé au milieu d’un silence se tait avec l’hôte', () => {
    const { bench, now } = pair();
    untilQuiet(bench, now);
    bench.pause();
    bench.relaunchGuest();
    bench.back();
    bench.run(SIM_HZ);
    const seen = calmOf(bench.guest().world());
    expect(seen).toEqual(calmOf(bench.sim.world));
    for (let s = 0; s < 120; s++) {
      bench.run(SIM_HZ);
      expect(isCalm(calmOf(bench.guest().world()), now())).toBe(
        isCalm(calmOf(bench.sim.world), now()),
      );
    }
  }, 60_000);

  it('à la pause, l’invité reçoit tout ce qui n’était pas parti, sans attendre la reprise', () => {
    const { bench } = pair();
    bench.run(20 * SIM_HZ);
    const { sim } = bench;
    const { world } = sim;
    const place = world.places[world.common.place];
    if (place === undefined) throw new Error('lieu');
    // Une tranche vient de partir: la suivante attendrait six pas (quinze pour la progression).
    for (const slice of ['place', 'progress'] as const) sim.revisions[slice] += 1;
    bench.step();
    place.calm = [[1_798_009_000, 1_798_009_060]];
    world.common.chest = 1234;
    world.progress.bonds['cheffe-de-gare'] = 7;
    for (const slice of ['place', 'common', 'progress'] as const) sim.revisions[slice] += 1;
    bench.pause();
    const seen = bench.guest().world();
    expect(calmOf(seen)).toEqual(place.calm);
    expect(seen?.common.chest).toBe(1234);
    expect(seen?.progress.bonds['cheffe-de-gare']).toBe(7);
    expect(bench.errors()).toEqual([]);
  });

  it('à la pause, rien de neuf: aucune tranche ne repart', () => {
    const sim = morning();
    const link = createLiaisonLink(() => 0);
    const sent: number[] = [];
    const net: Net = {
      ...link.host,
      channel: (id, options) => {
        const channel = link.host.channel(id, options);
        return {
          ...channel,
          send(message) {
            sent.push(id);
            channel.send(message);
          },
        };
      },
    };
    const host = createHost(sim, net, memoryLog(), 0, { advance: step });
    host.sendAll();
    for (let i = 0; i < 20 * SIM_HZ; i++) host.step(idleInput(i));
    // Tout est parti: on attend le tour de la tranche la plus lente.
    sent.length = 0;
    host.pause('request');
    expect(sent.filter((id) => id !== CHANNEL.events)).toEqual([]);
  });

  it('en pause, les deux gardent la même annonce', () => {
    const { bench, now } = pair();
    untilQuiet(bench, now);
    const held = calmOf(bench.sim.world);
    bench.pause();
    expect(calmOf(bench.sim.world)).toEqual(held);
    expect(calmOf(bench.guest().world())).toEqual(held);
  }, 60_000);
});

describe('sauvegarde et reprise (IL03)', () => {
  function quietSim(): Sim {
    const sim = morning();
    let now = SESSION_MS;
    bindSessionClock(sim.world, () => now);
    for (let i = 0; i < 60 * SIM_HZ; i++) {
      now += 1000 / SIM_HZ;
      step(sim, [idleInput(i), idleInput(i)], []);
    }
    expect(calmOf(sim.world)).toHaveLength(CALM_AHEAD);
    return sim;
  }

  it('la sauvegarde ne garde aucun silence, et l’état en cours garde les siens', () => {
    const sim = quietSim();
    // Un lieu quitté juste avant l'enregistrement aurait encore le sien.
    const other = structuredClone(sim.world.places['essai-gare']);
    if (other === undefined) throw new Error('essai-gare');
    sim.world.places['essai-halte'] = other;
    const saved = JSON.stringify(snapshotOf(sim.world, content));
    expect(saved).not.toContain('"calm"');
    expect(calmOf(sim.world)).toHaveLength(CALM_AHEAD);
    expect(sim.world.places['essai-halte'].calm).toHaveLength(CALM_AHEAD);
  });

  it('une sauvegarde qui en porterait un est nettoyée; la partie reprise annonce les siens', () => {
    const { dataSchema } = snapshotOf(morning().world, content);
    const data = JSON.parse(JSON.stringify(quietSim().world)) as unknown;
    expect(v.safeParse(WorldSchema, data).success).toBe(true);
    const back = restoreWorld(content, { data, dataSchema }, MEMBERS);
    if (!back.ok) throw new Error(back.reason);
    expect(calmOf(back.world)).toEqual([]);
    // Une autre séance, des jours plus tard: l'annonce repart de cette heure-là.
    const later = SESSION_MS + 5 * 86_400_000;
    let now = later;
    const sim = createSim(content, back.world);
    bindSessionClock(sim.world, () => now);
    for (let i = 0; i < 20 * SIM_HZ; i++) {
      now += 1000 / SIM_HZ;
      step(sim, [idleInput(i), idleInput(i)], []);
    }
    const calm = calmOf(sim.world);
    expect(calm).toHaveLength(CALM_AHEAD);
    // Et laisse la musique garantie à l'arrivée.
    expect(calm[0]?.[0]).toBeGreaterThanOrEqual(later / 1000 + timing.arrivalPlaySeconds);
  });
});

describe('poids de l’annonce', () => {
  it('au pire: 130 octets dans l’état, 230 par changement', () => {
    const place = sliceMessage(morning().world, 'place').place;
    const calm = (from: number): [number, number][] =>
      Array.from({ length: CALM_AHEAD }, (_, i) => [from + i * 300, from + i * 300 + 145]);
    const bare = byteLength(place);
    const now = { ...place, calm: calm(1_798_000_000) };
    expect(byteLength(now) - bare).toBeLessThanOrEqual(130);
    const head = { target: 'essai-gare', rev: 99_999, baseRev: 99_998, tick: 9_999_999 };
    const { parts } = keyedParts(now, { ...place, calm: calm(1_798_000_300) }, head, 12_000);
    expect(parts).toHaveLength(1);
    expect(byteLength(parts[0])).toBeLessThanOrEqual(230);
    expect(byteLength(parts[0])).toBeLessThan(BUDGET_BYTES.placePart / 50);
  });
});
