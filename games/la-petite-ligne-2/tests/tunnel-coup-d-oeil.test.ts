// Le tunnel d'Aubrune a deux sorties: le coup d'œil et les trajets prennent la plus proche du but
// (KM01, 2026-12-28), et rien d'autre ne change dans le lieu.
import { describe, expect, it } from 'vitest';
import { doorChain } from '../src/simulation/lieux/traversee';
import { glanceTarget } from '../src/simulation/quetes/lecture';
import { gameContent, newSim } from './aides';
import { contentWith } from './aides-l3';
import { put, run } from './aides-noyau';

const FOND = { x: 220.5, y: 215.5 };
const QUETE = 'ceux-qui-partent';

describe('sortir du tunnel', () => {
  const place = gameContent().places.aubrune;
  const at = (id: string): { x: number; y: number } => {
    const p = place?.map.points[id];
    if (p === undefined) throw new Error(`point ${id} absent`);
    return p;
  };
  const porte = (
    a: { x: number; y: number },
    b: { x: number; y: number },
    shut?: ReadonlySet<string>,
  ): string | undefined =>
    place === undefined ? undefined : doorChain(place, a.x, a.y, b.x, b.y, shut)?.[0]?.door;

  it('du fond: l’escalier vers le belvédère, la bouche vers le portail', () => {
    expect(porte(FOND, at('bv'))).toBe('tunnel-escalier');
    expect(porte(FOND, at('portail'))).toBe('tunnel-bouche');
    expect(porte(FOND, at('bv'), new Set(['tunnel-escalier']))).toBe('tunnel-bouche');
  });

  it('on y entre toujours par la bouche: l’escalier peut être verrouillé', () => {
    for (const id of ['quai', 'portail', 'bv'])
      expect(porte(at(id), FOND)).toBe('passage-tunnel-bouche');
  });

  it('étape « belvédère »: le coup d’œil montre la porte de l’escalier', () => {
    const sim = newSim(
      contentWith((files) => {
        const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
        settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
      }),
    );
    run(sim, 0.5);
    const line = sim.content.places.aubrune?.quests[QUETE];
    const steps = line?.chapters.flatMap((c) => c.steps.map((s) => ({ chapter: c.id, id: s.id })));
    const here = steps?.findIndex((s) => s.id === 'belvedere') ?? -1;
    const step = steps?.[here];
    if (step === undefined || steps === undefined) throw new Error('étape belvedere absente');
    sim.world.progress.quests[QUETE] = {
      chapter: step.chapter,
      step: step.id,
      done: false,
      passed: steps.slice(0, here).map((s) => s.id),
    };
    const { story } = sim.world.common;
    if (story === undefined) throw new Error('récit absent');
    story.tracked[0] = QUETE;
    put(sim, 0, FOND.x, FOND.y, 0);
    const target = glanceTarget(sim.world, sim.content, 0)?.target;
    expect(target).toMatchObject({ kind: 'point', id: 'bv' });
    expect(Math.hypot((target?.x ?? 0) - 222, (target?.y ?? 0) - 224.5)).toBeLessThan(1);
  });
});
