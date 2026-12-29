// Le tunnel d'Aubrune a deux sorties: le coup d'œil, la carte du carnet et les trajets prennent la
// plus courte parmi celles qui s'ouvrent (KM01, KP02 à KP04, KT01, KT02, KT05, KT06).
import { describe, expect, it } from 'vitest';
import { worldSources } from '../src/interface/carnet/lectures';
import type { PlanRead } from '../src/interface/carnet/plan';
import { ClosedWays, closedWays, doorChain } from '../src/simulation/lieux/traversee';
import type { Sim } from '../src/simulation/noyau/pas';
import { glanceTarget } from '../src/simulation/quetes/lecture';
import { gameContent, newSim } from './aides';
import { contentWith } from './aides-l3';
import { put, run } from './aides-noyau';

const FOND = { x: 220.5, y: 215.5 };
const BOUCHE = { x: 220.5, y: 244.5 };
const QUETE = 'ceux-qui-partent';
const CONTENT = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
  settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
});
const PLACE = gameContent().places.aubrune;
const at = (id: string): { x: number; y: number } => {
  const p = PLACE?.map.points[id];
  if (p === undefined) throw new Error(`point ${id} absent`);
  return p;
};
interface Point {
  readonly x: number;
  readonly y: number;
}
const portes = (a: Point, b: Point, shut?: ReadonlySet<string>): string[] | undefined =>
  PLACE === undefined ? undefined : doorChain(PLACE, a.x, a.y, b.x, b.y, shut)?.map((h) => h.door);
const TOUT_OUVERT = new ClosedWays();
const V10 = new ClosedWays(['tunnel-escalier', 'passage-tunnel-escalier', 'v10']);

/** Une partie dont le joueur 0 suit `quete`, à cette étape, avec ces verrous levés. */
function partie(quete: string, etape: string, verrous: readonly string[]): Sim {
  const sim = newSim(CONTENT);
  run(sim, 0.5);
  for (const id of verrous)
    sim.world.progress.memory[`aubrune.verrou.${id}`] = { v: true, by: 'duo', day: 1 };
  const line = sim.content.places.aubrune?.quests[quete];
  const steps = (line?.chapters ?? []).flatMap((c) =>
    c.steps.map((s) => ({ chapter: c.id, id: s.id })),
  );
  const here = steps.findIndex((s) => s.id === etape);
  const step = steps[here];
  if (step === undefined) throw new Error(`étape ${etape} absente`);
  sim.world.progress.quests[quete] = {
    chapter: step.chapter,
    step: step.id,
    done: false,
    passed: steps.slice(0, here).map((s) => s.id),
  };
  const { story } = sim.world.common;
  if (story === undefined) throw new Error('récit absent');
  story.scene = null;
  story.tracked[0] = quete;
  return sim;
}
/** Où pointe le coup d'œil du joueur 0 posé là. */
function vise(sim: Sim, from: Point): Point {
  put(sim, 0, from.x, from.y, 0);
  const target = glanceTarget(sim.world, sim.content, 0)?.target;
  if (target === undefined) throw new Error('aucun repère');
  return target;
}
const pres = (a: Point, b: Point): boolean => Math.hypot(a.x - b.x, a.y - b.y) < 2;
const ESCALIER = { x: 222, y: 224.5 };
const DEVANT_LA_BOUCHE = { x: 362.5, y: 51.5 };

describe('les portes d’une pièce à deux sorties', () => {
  it('du fond: l’escalier vers le belvédère, la bouche vers le portail', () => {
    expect(portes(FOND, at('bv'), TOUT_OUVERT)).toEqual(['tunnel-escalier']);
    expect(portes(FOND, at('portail'), TOUT_OUVERT)).toEqual(['tunnel-bouche']);
    expect(portes(FOND, at('bv'), V10)).toEqual(['tunnel-bouche']);
  });

  it('qui ne dit pas ce qui est fermé garde l’ordre des portes', () => {
    expect(portes(FOND, at('bv'))).toEqual(['tunnel-bouche']);
    for (const id of ['quai', 'portail', 'bv'])
      expect(portes(at(id), FOND)).toEqual(['passage-tunnel-bouche']);
  });

  it('KT06: un but dans la halte et un but devant sa porte donnent la même sortie', () => {
    const galerie = { x: 220.5, y: 233 };
    const comptoir = { x: 4.5, y: 212.5 };
    const devant = PLACE?.map.doors?.['porte-halte'];
    if (devant === undefined) throw new Error('porte de la halte absente');
    expect(portes(galerie, devant, TOUT_OUVERT)?.[0]).toBe('tunnel-bouche');
    expect(portes(galerie, comptoir, TOUT_OUVERT)?.[0]).toBe('tunnel-bouche');
  });

  it('KP04: du portail au belvédère, on rentre dans le tunnel si l’escalier s’ouvre', () => {
    expect(portes(at('portail'), at('bv'), TOUT_OUVERT)).toEqual([
      'passage-tunnel-bouche',
      'tunnel-escalier',
    ]);
    expect(portes(at('portail'), at('bv'), V10)).toEqual([]);
    // Un habitant ne coupe pas par la galerie: il donne des portes, pas l'état des verrous.
    expect(portes(at('portail'), at('bv'), new Set())).toEqual([]);
    expect(portes(at('quai'), at('siege-banc-place'), TOUT_OUVERT)).toEqual([]);
  });

  it('KT05: cent coups d’œil depuis le tunnel ne refont pas la recherche de chemin', () => {
    portes(FOND, at('bv'), TOUT_OUVERT);
    const t0 = performance.now();
    for (let i = 0; i < 100; i++) portes(FOND, { x: 340 + i / 50, y: 30 }, TOUT_OUVERT);
    // Large: 100 recherches complètes prenaient plus de 200 ms, le cache en prend moins de 10.
    expect(performance.now() - t0).toBeLessThan(60);
  });
});

describe('le coup d’œil', () => {
  it('étape « belvédère », V10 ouvert: la porte de l’escalier, du fond comme du portail', () => {
    const sim = partie(QUETE, 'belvedere', ['v8', 'v10']);
    expect(pres(vise(sim, FOND), ESCALIER)).toBe(true);
    expect(pres(vise(sim, at('portail')), DEVANT_LA_BOUCHE)).toBe(true);
  });

  it('V10 fermé: la bouche, seule sortie ouverte', () => {
    const sim = partie(QUETE, 'belvedere', ['v8']);
    expect(pres(vise(sim, FOND), BOUCHE)).toBe(true);
  });
});

describe('la carte du carnet', () => {
  const plan = {} as PlanRead;
  const montre = (sim: Sim): { joueur: Point; but: Point } => {
    const sources = worldSources(sim.content, { plans: { aubrune: plan } });
    const joueur = sources.map(sim.world, 0)?.players[0];
    const but = sources.mapSpot?.(sim.world, FOND.x, FOND.y);
    if (joueur === undefined || but === undefined) throw new Error('carte absente');
    return { joueur, but };
  };

  it('V10 fermé: qui est au fond du tunnel, et le but, se montrent au portail', () => {
    const sim = partie(QUETE, 'cachette', ['v8']);
    put(sim, 0, FOND.x, FOND.y, 0);
    const { joueur, but } = montre(sim);
    expect(pres(joueur, DEVANT_LA_BOUCHE)).toBe(true);
    expect(pres(but, DEVANT_LA_BOUCHE)).toBe(true);
  });

  it('KV02: étape « belvédère », le but est au belvédère, d’où qu’on regarde', () => {
    const sim = partie(QUETE, 'belvedere', ['v8', 'v10']);
    const sources = worldSources(sim.content, { plans: { aubrune: plan } });
    for (const from of [at('portail'), at('quai'), FOND]) {
      put(sim, 0, from.x, from.y, 0);
      const but = sources.quests(sim.world, 0).find((q) => q.id === QUETE)?.target;
      expect(but).toEqual({ x: at('bv').x, y: at('bv').y });
    }
  });

  it('les portes et verrous fermés viennent du monde', () => {
    const sim = partie(QUETE, 'cachette', ['v8']);
    if (sim.content.places.aubrune === undefined) throw new Error('Aubrune absente');
    const shut = closedWays(sim, sim.content.places.aubrune);
    expect([shut.has('tunnel-escalier'), shut.has('v10'), shut.has('v8')]).toEqual([
      true,
      true,
      false,
    ]);
  });
});
