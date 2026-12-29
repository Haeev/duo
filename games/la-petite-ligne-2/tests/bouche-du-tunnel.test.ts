// La bouche du tunnel vue de la galerie (KY01, KY02, KY05) et le contrôle de `above` (KY08).
import { describe, expect, it } from 'vitest';
import { loadContent } from '../src/donnees/charger';
import { sillObjectId } from '../src/donnees/seuils';
import { aimOf } from '../src/simulation/briques/visee';
import type { Sim } from '../src/simulation/noyau/pas';
import { interiorAt } from '../src/simulation/lieux/portes';
import { dataFiles, newSim } from './aides';
import { contentWith } from './aides-l3';
import { run, send } from './aides-noyau';

const CONTENT = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
  settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
});
const PLACE = CONTENT.places.aubrune;
if (PLACE === undefined) throw new Error('Aubrune absente');
const TUNNEL = PLACE.interiors.find((r) => r.id === 'tunnel')?.at ?? { x: 0, y: 0 };
const SUD = Math.PI / 2;

function partie(): Sim {
  const sim = newSim(CONTENT);
  const { story } = sim.world.common;
  if (story !== undefined) story.scene = null;
  for (const id of ['v8', 'v10'])
    sim.world.progress.memory[`aubrune.verrou.${id}`] = { v: true, by: 'duo', day: 1 };
  return sim;
}
const debout = (sim: Sim, x: number, y: number, facing: number): void => {
  sim.world.players[0].body = { x: TUNNEL.x + x, y: TUNNEL.y + y, facing, speed: 0 };
};

describe('la bouche du tunnel', () => {
  it('KY01: à peine entré, la touche ne propose pas de sortir; retourné, si', () => {
    const sim = partie();
    const dehors = PLACE.map.doors?.['passage-tunnel-bouche'] ?? { x: 0, y: 0 };
    sim.world.players[0].body = { x: dehors.x, y: dehors.y + 0.5, facing: -SUD, speed: 0 };
    send(sim, 0, { type: 'act' });
    const { body } = sim.world.players[0];
    expect(interiorAt(PLACE, body.x, body.y)).toBe('tunnel');
    expect(aimOf(sim, 0)?.id).not.toBe('tunnel-sortie');
    body.facing = SUD;
    expect(aimOf(sim, 0)).toMatchObject({ id: 'tunnel-sortie', verb: 'Sortir' });
  });

  it('KY02: une pile devant la sortie se ramasse, d’où qu’on la regarde', () => {
    for (const [y, pile] of [
      [34.6, 35.3],
      [35, 35.7],
      [35.4, 35.6],
    ] as const) {
      const sim = partie();
      debout(sim, 2.5, y, SUD);
      sim.world.places.aubrune?.ground.push({
        id: 901,
        stack: { item: 'bois', count: 1 },
        x: TUNNEL.x + 2.5,
        y: TUNNEL.y + pile,
      });
      expect(aimOf(sim, 0)?.kind, String(pile)).toBe('ground');
    }
  });

  it('KA01: on sort à pied et par la touche sur toute la largeur, parois comprises', () => {
    for (const x of [0.3, 1.2, 2.5, 3.8, 4.7]) {
      const sim = partie();
      debout(sim, x, 34, SUD);
      run(sim, 1);
      expect(sim.world.players[0].body.x - TUNNEL.x, 'rien ne pousse').toBeCloseTo(x, 1);
      debout(sim, x, 34.9, SUD);
      expect(aimOf(sim, 0), String(x)).toMatchObject({ id: 'tunnel-sortie', verb: 'Sortir' });
      run(sim, 2, { moveY: 1 });
      const { body } = sim.world.players[0];
      expect(interiorAt(PLACE, body.x, body.y), `à pied, x ${String(x)}`).toBeNull();
    }
  });
});

describe('KY02: un objet au sol et la porte d’une maison', () => {
  const PORTE = 'maison-rdc-porte';
  const seuil = PLACE.map.doors?.[PORTE] ?? { x: 0, y: 0, facing: 0 };
  /** Vers la porte: l'inverse du regard de qui entre. */
  const [vx, vy] = (
    [
      [0, -1],
      [-1, 0],
      [0, 1],
      [1, 0],
    ] as const
  )[seuil.facing];
  const devant = (pile: { x: number; y: number }): Sim => {
    const sim = partie();
    sim.world.players[0].body = {
      x: seuil.x - vx * 0.4,
      y: seuil.y - vy * 0.4,
      facing: Math.atan2(vy, vx),
      speed: 0,
    };
    sim.world.places.aubrune?.ground.push({ id: 901, stack: { item: 'bois', count: 1 }, ...pile });
    return sim;
  };
  const porte = { id: sillObjectId(PORTE), verb: 'Sortir' };

  it('posé sur le seuil et regardé: on le ramasse, puis la porte redevient la cible', () => {
    const sim = devant({ x: seuil.x + vx * 0.2, y: seuil.y + vy * 0.2 });
    expect(aimOf(sim, 0)?.kind).toBe('ground');
    send(sim, 0, { type: 'act' });
    run(sim, 2);
    expect(sim.world.places.aubrune?.ground).toEqual([]);
    expect(aimOf(sim, 0)).toMatchObject(porte);
  });

  it('posé à côté, hors du regard: la porte reste la cible', () => {
    const sim = devant({ x: seuil.x - vx * 0.4 - vy * 0.6, y: seuil.y - vy * 0.4 + vx * 0.6 });
    expect(aimOf(sim, 0)).toMatchObject(porte);
  });

  it('poches pleines: la pile se refuse, la porte reste la cible', () => {
    const sim = devant({ x: seuil.x + vx * 0.2, y: seuil.y + vy * 0.2 });
    const actor = sim.world.players[0];
    const plein = { item: 'journal', count: 1 };
    actor.toolbar.forEach((_, i) => (actor.toolbar[i] = { ...plein }));
    actor.bag?.slots.forEach((_, i) => {
      if (actor.bag !== null) actor.bag.slots[i] = { ...plein };
    });
    expect(aimOf(sim, 0)).toMatchObject(porte);
  });

  it('KZ01: l’appui parti pour la pile que l’autre vient de prendre ne fait pas sortir', () => {
    const sim = devant({ x: seuil.x + vx * 0.2, y: seuil.y + vy * 0.2 });
    run(sim, 0.1);
    expect(sim.world.players[0].aim).toBe('sol-901');
    const vu = sim.world.tick;
    sim.world.places.aubrune?.ground.pop();
    run(sim, 0.1);
    const dedans = (): boolean =>
      interiorAt(PLACE, sim.world.players[0].body.x, sim.world.players[0].body.y) !== null;
    expect(send(sim, 0, { type: 'act', tick: vu })).toContainEqual(
      expect.objectContaining({ type: 'refused', reason: 'gone' }),
    );
    expect(dedans()).toBe(true);
    run(sim, 0.5);
    send(sim, 0, { type: 'act', tick: sim.world.tick });
    expect(dedans()).toBe(false);
  });

  it('KZ03: un habitant dans l’embrasure se vise de même, que la pile soit là ou non lue avant', () => {
    const fournil = PLACE.map.doors?.['porte-fournil'] ?? { x: 0, y: 0 };
    const vise = (pile: number | null): string | undefined => {
      const sim = partie();
      sim.world.players[0].body = { x: fournil.x, y: fournil.y - 0.1, facing: SUD, speed: 0 };
      const place = sim.world.places.aubrune;
      if (place === undefined) throw new Error('état d’Aubrune absent');
      for (const v of Object.values(place.villagers)) v.body.x = -50;
      const achille = place.villagers.achille;
      if (achille === undefined) throw new Error('Achille absent');
      achille.body = { ...achille.body, x: fournil.x, y: fournil.y + 0.5 };
      if (pile !== null)
        place.ground.push({
          id: 901,
          stack: { item: 'bois', count: 1 },
          x: fournil.x,
          y: fournil.y + pile,
        });
      return aimOf(sim, 0)?.kind;
    };
    // Sans pile, la porte où l'on se tient; pile devant, le mieux placé des deux, jamais la porte.
    expect([vise(null), vise(0.1), vise(0.7)]).toEqual(['prop', 'ground', 'villager']);
  });
});

describe('KY08: « above » est contrôlé au chargement', () => {
  const fautes = (edit: (rooms: Record<string, { above?: object }>) => void): string => {
    const files = structuredClone(dataFiles()) as Record<string, { above?: object }>;
    edit(files);
    try {
      loadContent(files);
      return '';
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  };
  const piece = (id: string): string => `lieux/aubrune/interieurs/${id}.json`;
  const poser = (files: Record<string, { above?: object }>, id: string, above: object): void => {
    const room = files[piece(id)];
    if (room === undefined) throw new Error(`pièce ${id} absente`);
    room.above = above;
  };

  it('accepté tel que livré; hors du dehors ou à cheval sur un autre, refusé', () => {
    expect(fautes(() => undefined)).toBe('');
    expect(
      fautes((f) => {
        poser(f, 'tunnel', { x: 357, y: 190, w: 11, h: 38 });
      }),
    ).toContain('« above » sort du dehors');
    expect(
      fautes((f) => {
        poser(f, 'halte', { x: 360, y: 40, w: 4, h: 4 });
      }),
    ).toMatch(/« above » recoupe celui de/);
  });
});
