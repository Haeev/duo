// Passages d'une pièce sans bâtiment (`passages` d'un intérieur, `dans` d'un nœud du plan): le
// tunnel d'Aubrune, à pied, de la bouche à l'escalier de service, et les refus de la chaîne.
import { describe, expect, it } from 'vitest';
import { chargerContexte, dossierPlan, lirePlan } from '../outils/lieu/source';
import type { PlanSource } from '../outils/lieu/schema';
import { validerPlan } from '../outils/lieu/valider';
import { playerInterior } from '../src/simulation/lieux/index';
import type { Sim } from '../src/simulation/noyau/pas';
import { gameContent, newSim } from './aides';
import { contentWith } from './aides-l3';
import { NORTH, put, run } from './aides-noyau';

/** Une partie à Aubrune, scène d'accueil passée, avec ces verrous levés. */
function aubrune(verrous: readonly string[]): Sim {
  const sim = newSim(
    contentWith((files) => {
      const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
      settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
    }),
  );
  run(sim, 0.5);
  if (sim.world.common.story !== undefined) sim.world.common.story.scene = null;
  for (const id of verrous)
    sim.world.progress.memory[`aubrune.verrou.${id}`] = { v: true, by: 'duo', day: 1 };
  return sim;
}

describe('le tunnel à pied', () => {
  it('on entre par la bouche, on sort par l’escalier, et la chaîne ferme encore le belvédère', () => {
    const sim = aubrune(['v8']);
    put(sim, 0, 362.5, 53, NORTH);
    run(sim, 3, { moveY: -1 });
    expect(playerInterior(sim, 0)).toBe('tunnel');
    // De la bouche à l'éboulis, la galerie est libre: 28 m à pied.
    run(sim, 24, { moveY: -1 });
    expect(sim.world.players[0].body.y).toBeLessThan(210 + 5);
    put(sim, 0, 220.5, 224.5, Math.PI);
    run(sim, 3, { moveX: -1 });
    const { body } = sim.world.players[0];
    expect(playerInterior(sim, 0)).toBeNull();
    // Dans la courette, derrière l'édicule (x 356): V10 fermé, on n'ira pas plus loin.
    run(sim, 3, { moveX: -1 });
    expect(body.x).toBeGreaterThan(357);
  });

  it('chaîne ôtée, la courette mène au belvédère', () => {
    const sim = aubrune(['v8', 'v10']);
    put(sim, 0, 358, 30.5, Math.PI);
    run(sim, 5, { moveX: -1 });
    expect(sim.world.players[0].body.x).toBeLessThan(354);
  });
});

describe('les nœuds souterrains', () => {
  it('sont dans la carte livrée, à leur place dans la pièce, reliés aux deux passages', () => {
    const map = gameContent().places.aubrune?.map;
    const { nodes = {}, edges = [] } = map?.graph ?? {};
    for (const id of ['tu1', 'tu2', 'tu3']) {
      expect(nodes[id]?.y, id).toBeGreaterThan(210);
      expect(edges.some((e) => e.a === 'tunnel-bouche' && e.b === id)).toBe(true);
    }
    expect(edges).toContainEqual({ a: 'es', b: 'bv', kind: 'sentier', lock: 'v10' });
    expect([map?.interests?.niche?.node, map?.interests?.cachette?.node]).toEqual(['tu1', 'tu3']);
    expect(Object.keys(map?.interests ?? {})).toHaveLength(68);
  });
});

describe('la chaîne du plan', () => {
  const plan = lirePlan(dossierPlan('aubrune'));
  const fautes = (edit: (p: PlanSource) => PlanSource): string => {
    try {
      validerPlan(edit(plan), chargerContexte('aubrune'));
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
    return '';
  };
  const tunnel = plan.interieurs.tunnel;
  if (tunnel === undefined) throw new Error('tunnel absent du plan');

  it('accepte le plan livré, refuse un passage vers un nœud inconnu et un nœud souterrain sans point', () => {
    expect(fautes((p) => p)).toBe('');
    const passages = (tunnel.passages ?? []).map((p) => ({ ...p, noeud: 'nulle-part' }));
    expect(
      fautes((p) => ({ ...p, interieurs: { ...p.interieurs, tunnel: { ...tunnel, passages } } })),
    ).toContain('mène à un nœud inconnu « nulle-part »');
    expect(
      fautes((p) => ({ ...p, interieurs: { ...p.interieurs, tunnel: { ...tunnel, points: [] } } })),
    ).toContain('nœud « tu1 »');
  });
});
