// Une révision part en 64 morceaux au plus (`par-cles.ts`): au-delà, l'invité la refuse entière et
// reste sur son dernier état. L'hôte le voit venir et le dit à son journal, une fois par séance
// (relecture GB02). Et un lieu dont les meubles dépassent leur garde de 65 536 octets se partage.
import { describe, expect, it } from 'vitest';
import type { PlaceState } from '../src/etat/lieu';
import { loadContent } from '../src/donnees/charger';
import { PLACE_OBJECTS_STATE_BYTES } from '../src/reseau/canaux';
import { createHost } from '../src/reseau/hote';
import { byteLength, currentPlace } from '../src/reseau/tranches';
import type { Sim } from '../src/simulation/noyau/pas';

import { gameContent, gameDataFiles, newSim } from './aides';
import { cutBench } from './aides-coupure';
import { worstPlace } from './aides-lieu-au-pire';
import { createVirtualLink, memoryLog } from './aides-reseau';
import { createPlaceState } from '../src/simulation/noyau/monde';

const content = gameContent();

/** Un hôte dont le journal se lit, sans invité: seul compte ce qu'il envoie. */
function hostOf(sim: Sim) {
  const log = memoryLog();
  const link = createVirtualLink({ latencyMs: 0, jitterMs: 0, lossPercent: 0 }, 1, () => 0);
  const host = createHost(sim, link.host, log, 0);
  const told = (): string[] =>
    log.entries
      .filter((e) => e.message.startsWith('révision'))
      .map((e) => `${e.level}: ${e.message}`);
  return { host, told };
}

const NEAR = 'warn: révision proche de son nombre de morceaux';
const OVER = 'error: révision en trop de morceaux: l’invité ne la recevra pas';

/** Des faits d'environ 1 Kio chacun: douze par morceau de 12 288 octets. */
function facts(sim: Sim, count: number): void {
  sim.world.progress.memory = Object.fromEntries(
    Array.from({ length: count }, (_, i) => [
      `essai.fait.n${String(i)}`,
      { v: 'x'.repeat(960), by: 'duo' as const, day: 1 },
    ]),
  );
}

/** Autant de coffres d'environ 1 Kio au sol du lieu. */
function chests(sim: Sim, count: number): void {
  const place = currentPlace(sim.world);
  for (let i = 0; i < count; i++)
    place.objects[`coffre-${String(i)}`] = {
      store: Array.from({ length: 32 }, () => ({ item: 'planche', count: 99 })),
    };
}

describe('l’hôte voit venir le mur des 64 morceaux (GB02)', () => {
  it.each([
    ['la progression', facts, 600, 11],
    ['le lieu', chests, 600, 12],
  ] as const)('%s: une ligne avant, une erreur au-delà, une seule fois', (_, fill, few, per) => {
    const sim = newSim(content);
    const { host, told } = hostOf(sim);
    fill(sim, few);
    host.sendAll();
    expect(told(), 'loin du mur').toEqual([]);
    fill(sim, per * 61);
    host.sendAll();
    host.sendAll();
    expect(told()).toEqual([NEAR]);
    fill(sim, per * 80);
    host.sendAll();
    host.sendAll();
    expect(told()).toEqual([NEAR, OVER]);
  });
});

describe('chaque lieu trop lourd se dit, pas seulement le premier (AJ06)', () => {
  it('un second lieu au-delà du mur a sa propre erreur', () => {
    const sim = newSim(content);
    const { host, told } = hostOf(sim);
    chests(sim, 960);
    host.sendAll();
    expect(told()).toEqual([OVER]);
    const halte = content.places['essai-halte'];
    if (halte === undefined) throw new Error('essai-halte');
    sim.world.places['essai-halte'] = createPlaceState(content, halte);
    sim.world.common.place = 'essai-halte';
    host.sendAll();
    expect(told(), 'léger').toEqual([OVER]);
    chests(sim, 960);
    host.sendAll();
    host.sendAll();
    expect(told()).toEqual([OVER, OVER]);
    // Revenir au premier lieu ne le redit pas.
    sim.world.common.place = 'essai-gare';
    host.sendAll();
    expect(told()).toEqual([OVER, OVER]);
  });
});

describe('un lieu dont les meubles dépassent leur garde', () => {
  it('Aubrune, 51 armoires pleines: l’invité voit tout, et une pile retirée ne renvoie pas le lieu', () => {
    const aubrune = loadContent(gameDataFiles());
    const def = aubrune.places.aubrune;
    if (def === undefined) throw new Error('aubrune');
    const sim = newSim(aubrune);
    const fresh = createPlaceState(aubrune, def);
    const { placed, objects } = worstPlace(aubrune, def);
    const stores = Object.fromEntries(Object.entries(objects).filter(([, o]) => o.store));
    const place: PlaceState = { ...fresh, placed, objects: { ...fresh.objects, ...stores } };
    sim.world.places.aubrune = place;
    sim.world.common.place = 'aubrune';
    const bytes = byteLength(place.objects);
    expect(bytes).toBeGreaterThan(PLACE_OBJECTS_STATE_BYTES);
    const bench = cutBench(sim, aubrune);
    bench.run(30);
    bench.expectSameState();
    const closet = placed.find((prop) => prop.type === 'armoire');
    const store = closet === undefined ? undefined : place.objects[closet.id]?.store;
    if (store === undefined) throw new Error('armoire');
    store[0] = null;
    sim.revisions.place += 1;
    bench.run(10);
    const seen = bench.guest().world()?.places.aubrune?.objects[closet?.id ?? '']?.store;
    expect(seen?.[0]).toBeNull();
    // La liaison tombe et revient: l'état complet repart, et tient.
    bench.cut();
    bench.back();
    bench.run(30);
    bench.expectSameState();
    expect(bench.errors()).toEqual([]);
    process.stdout.write(
      `Aubrune, armoires pleines: ${String(bytes)} octets de meubles, reçus entiers\n`,
    );
  });
});
