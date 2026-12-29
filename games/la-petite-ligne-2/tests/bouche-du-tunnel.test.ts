// La bouche du tunnel vue de la galerie (KY01, KY02, KY05) et le contrôle de `above` (KY08).
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadContent } from '../src/donnees/charger';
import { sillObjectId } from '../src/donnees/seuils';
import { aimOf } from '../src/simulation/briques/visee';
import { createHud } from '../src/interface/hud';
import type { PromptModel } from '../src/interface/modeles';
import { azertyLabel } from '../src/interface/index';
import { UI_TUNING } from '../src/interface/reglages';
import { DECOR_MANIFEST } from '../src/rendu/lieu/decors-manifeste';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { bodyCollides, type Blockers } from '../src/simulation/noyau/grille';
import { currentBlockers } from '../src/simulation/noyau/obstacles';
import { createSim, type Sim } from '../src/simulation/noyau/pas';
import { restoreWorld } from '../src/sauvegarde/sauvegarde';
import { interiorAt } from '../src/simulation/lieux/portes';
import { dataFiles, MEMBERS, newSim } from './aides';
import { installDom, type FakeElement } from './aides-dom';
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

describe('la maçonnerie ne se traverse pas', () => {
  const ouvert = (): Blockers => {
    const sim = partie();
    sim.world.progress.memory['aubrune.verrou.v4'] = { v: true, by: 'duo', day: 1 };
    const b = currentBlockers(CONTENT, sim.world);
    if (b === null) throw new Error('obstacles absents');
    return b;
  };
  const { radius } = CONTENT.settings.movement;

  it('KB03: dans la galerie, les pieds de l’arc sont dans la paroi, qui arrête', () => {
    const largeur = DECOR_MANIFEST.models['tunnel-mouth']?.size.w ?? 0;
    expect(largeur).toBeLessThanOrEqual(5);
    const b = ouvert();
    expect(
      [-0.1, 0.2, 4.8, 5.1].every((x) => bodyCollides(b, TUNNEL.x + x, TUNNEL.y + 35.5, radius)),
    ).toBe(true);
  });

  it('KB02: dehors, on n’entre que sous l’arc', () => {
    const entre = (x: number): boolean => {
      const sim = partie();
      sim.world.players[0].body = { x, y: 53.4, facing: -SUD, speed: 0 };
      run(sim, 4, { moveY: -1 });
      const { body } = sim.world.players[0];
      return interiorAt(PLACE, body.x, body.y) === 'tunnel';
    };
    expect([361, 362, 362.5, 363.5].map(entre)).toEqual([true, true, true, true]);
    expect([359.5, 364.6, 365.5, 366.5].map(entre)).toEqual([false, false, false, false]);
  });

  it('KB01: portillon de la berge ouvert, on passe par la baie, pas à travers les murets', () => {
    const b = ouvert();
    expect([142.4, 143.5, 144.6].map((x) => bodyCollides(b, x, 124.5, radius))).toEqual([
      true,
      false,
      true,
    ]);
    // Le chemin des habitants (me - mp) suit l'axe de la baie.
    const { me, mp } = PLACE.map.graph?.nodes ?? {};
    if (me === undefined || mp === undefined) throw new Error('nœuds du moulin absents');
    for (let t = 0; t <= 1; t += 0.02)
      expect(
        bodyCollides(b, me.x + (mp.x - me.x) * t, me.y + (mp.y - me.y) * t, radius),
        `à ${t.toFixed(2)} du chemin`,
      ).toBe(false);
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

  /** Pose une pile sur le seuil, la fait prendre par `qui`, puis appuie `delai` s après. */
  const appuiApres = (
    qui: 'soi' | 'autre',
    delai: number,
  ): { events: string[]; dedans: boolean } => {
    const sim = devant({ x: seuil.x + vx * 0.2, y: seuil.y + vy * 0.2 });
    run(sim, 0.1);
    if (qui === 'soi') send(sim, 0, { type: 'act' });
    else sim.world.places.aubrune?.ground.pop();
    for (let i = 0; i < 60 && (sim.world.places.aubrune?.ground.length ?? 0) > 0; i++)
      run(sim, 1 / SIM_HZ);
    if (qui === 'autre') run(sim, 1 / SIM_HZ);
    const pris = sim.world.tick;
    run(sim, delai);
    const events = send(sim, 0, { type: 'act', tick: pris + Math.round(delai * SIM_HZ) });
    const { body } = sim.world.players[0];
    return {
      events: events.flatMap((e) => (e.type === 'refused' ? [e.reason] : [])),
      dedans: interiorAt(PLACE, body.x, body.y) !== null,
    };
  };
  for (const qui of ['soi', 'autre'] as const)
    it(`KZ01, KB04: prise par ${qui}: à 0,2 s l’appui se perd et la bulle clignote, à 0,4 s on sort`, () => {
      expect(appuiApres(qui, 0.2)).toEqual({ events: ['late'], dedans: true });
      expect(appuiApres(qui, 0.4)).toEqual({ events: [], dedans: false });
    });

  it('KB05: ramassage partiel, la pile est toujours là: la porte passe tout de suite', () => {
    const sim = devant({ x: seuil.x + vx * 0.2, y: seuil.y + vy * 0.2 });
    const actor = sim.world.players[0];
    actor.toolbar.forEach((_, i) => (actor.toolbar[i] = { item: 'journal', count: 1 }));
    actor.bag?.slots.forEach((_, i) => {
      if (actor.bag !== null) actor.bag.slots[i] = { item: 'journal', count: 1 };
    });
    actor.toolbar[0] = { item: 'bois', count: (CONTENT.items.bois?.stack ?? 1) - 1 };
    const [pile] = sim.world.places.aubrune?.ground ?? [];
    if (pile === undefined) throw new Error('pile absente');
    pile.stack.count = 5;
    send(sim, 0, { type: 'act' });
    for (let i = 0; i < 60 && pile.stack.count === 5; i++) run(sim, 1 / SIM_HZ);
    expect(sim.world.places.aubrune?.ground[0]?.stack.count).toBe(4);
    send(sim, 0, { type: 'act', tick: sim.world.tick });
    expect(interiorAt(PLACE, actor.body.x, actor.body.y)).toBeNull();
  });

  it('GARDE-03: l’appui parti pour la pile ne part pas non plus sur un habitant', () => {
    const sim = devant({ x: seuil.x - vx * 0.1, y: seuil.y - vy * 0.1 });
    run(sim, 0.1);
    const vu = sim.world.tick;
    const place = sim.world.places.aubrune;
    const achille = place?.villagers.achille;
    if (place === undefined || achille === undefined) throw new Error('Achille absent');
    place.ground.pop();
    run(sim, 0.1);
    const { body } = sim.world.players[0];
    achille.body = { ...achille.body, x: body.x + vx * 0.3, y: body.y + vy * 0.3 };
    send(sim, 0, { type: 'act', tick: vu });
    expect([sim.world.players[0].talk, sim.world.players[0].gesture]).toEqual([null, null]);
  });

  it('après une prise, une cible où l’on vient de se tourner répond tout de suite', () => {
    const sim = devant({ x: seuil.x - vx * 0.4, y: seuil.y - vy * 0.4 });
    const { body } = sim.world.players[0];
    // Dos à la porte: la prise ne découvre rien; puis on se retourne et on appuie aussitôt.
    body.facing = Math.atan2(-vy, -vx);
    const pile = sim.world.places.aubrune?.ground[0];
    if (pile === undefined) throw new Error('pile absente');
    [pile.x, pile.y] = [body.x - vx * 0.4, body.y - vy * 0.4];
    body.x -= vx * 0.4;
    body.y -= vy * 0.4;
    run(sim, 0.1);
    expect(sim.world.players[0].aim).toBe('sol-901');
    sim.world.places.aubrune?.ground.pop();
    run(sim, 1 / SIM_HZ);
    sim.world.players[0].body.facing = Math.atan2(vy, vx);
    run(sim, 1 / SIM_HZ);
    send(sim, 0, { type: 'act', tick: sim.world.tick });
    const apres = sim.world.players[0].body;
    expect(interiorAt(PLACE, apres.x, apres.y)).toBeNull();
  });

  it('KZ02: ce que l’on a posé soi-même devant sa porte ne retient pas; l’autre peut le ramasser', () => {
    const sim = devant({ x: 0, y: 0 });
    const place = sim.world.places.aubrune;
    if (place === undefined) throw new Error('état d’Aubrune absent');
    place.ground.length = 0;
    const [a, b] = sim.world.players;
    a.toolbar[0] = { item: 'bois', count: 3 };
    send(sim, 0, { type: 'drop', from: { area: 'toolbar', index: 0 } });
    expect(place.ground).toMatchObject([{ by: 0 }]);
    a.body = { ...a.body, x: a.body.x - vx * 0.3, y: a.body.y - vy * 0.3 };
    b.body = { ...a.body };
    expect(aimOf(sim, 0)).toMatchObject(porte);
    expect(aimOf(sim, 1)?.kind).toBe('ground');
    run(sim, 0.1);
    send(sim, 0, { type: 'act', tick: sim.world.tick });
    expect(interiorAt(PLACE, a.body.x, a.body.y)).toBeNull();
    expect(place.ground).toHaveLength(1);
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

describe('un appui perdu se voit', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('la bulle de la cible neuve clignote une fois, sans texte', () => {
    const page = installDom();
    const root = document.createElement('div') as unknown as FakeElement;
    page.body.append(root);
    const hud = createHud(root as unknown as HTMLElement, CONTENT, azertyLabel, undefined);
    const { world } = partie();
    const prompt = { kind: 'act', key: 'Espace', verb: 'Sortir', refusal: null } as PromptModel;
    const bulle = (now: number): { eteinte: boolean; texte: string } => {
      hud.frame({ now, world, local: 0, prompt, menu: false, yaw: 0 });
      const node = root.querySelector('.prompt');
      return {
        eteinte: node?.classList.contains('prompt--blink') === true,
        texte: root.querySelector('.prompt__why')?.textContent ?? '',
      };
    };
    expect(bulle(1000)).toEqual({ eteinte: false, texte: '' });
    hud.blink(1000);
    expect(bulle(1000 + UI_TUNING.blinkMs / 2)).toEqual({ eteinte: true, texte: '' });
    expect(bulle(1000 + UI_TUNING.blinkMs)).toEqual({ eteinte: false, texte: '' });
  });
});

describe('une pile et son auteur (`by`), à la reprise', () => {
  const lire = (piles: readonly object[], membres = MEMBERS): Sim => {
    // Une vraie partie 0.24.0; aucune de ses pareilles n'a de pile au sol, on y pose la sienne.
    const url = new URL('./donnees/sauvegardes-0.24.0/nuit-du-train.json', import.meta.url);
    const data = JSON.parse(readFileSync(url, 'utf8')) as {
      places: Record<string, { ground: object[] }>;
    };
    data.places.aubrune?.ground.push(...piles);
    const lu = restoreWorld(CONTENT, { dataSchema: 2, data }, membres);
    if (!lu.ok) throw new Error(lu.reason);
    return createSim(CONTENT, lu.world);
  };
  const PORTE = 'maison-rdc-porte';
  const seuil = PLACE.map.doors?.[PORTE] ?? { x: 0, y: 0 };
  const pile = (by?: number): object => ({
    id: 901,
    stack: { item: 'bois', count: 1 },
    x: seuil.x + 0.1,
    y: seuil.y,
    ...(by === undefined ? {} : { by }),
  });
  /** Ce que vise chaque joueur, devant la pile et la porte de la maison (à l'est). */
  const visees = (sim: Sim): (string | undefined)[] => {
    sim.world.common.phase = 'day';
    return ([0, 1] as const).map((p) => {
      const actor = sim.world.players[p];
      actor.body = { x: seuil.x - 0.5, y: seuil.y, facing: 0, speed: 0 };
      actor.gesture = null;
      actor.talk = null;
      return aimOf(sim, p)?.action;
    });
  };

  it('0.24.0, sans auteur: relue telle quelle, chacun la ramasse', () => {
    const sim = lire([pile()]);
    expect(sim.world.places.aubrune?.ground).toEqual([pile()]);
    expect(visees(sim)).toEqual(['pickup', 'pickup']);
  });

  for (const [cas, membres] of [
    ['hôte et invité inversés', [MEMBERS[1], MEMBERS[0]]],
    ['un joueur parti, remplacé', [MEMBERS[0], { id: 'membre-c', name: 'Cléo' }]],
  ] as const)
    it(`${cas}: l’auteur reste le personnage, rien n’est bloqué`, () => {
      for (const by of [0, 1] as const) {
        const sim = lire([pile(by)], membres);
        // La porte passe devant sa propre pile; l'autre la ramasse.
        expect(visees(sim)).toEqual(by === 0 ? ['passage', 'pickup'] : ['pickup', 'passage']);
        // Loin de toute porte, son auteur la reprend.
        const [item] = sim.world.places.aubrune?.ground ?? [];
        if (item === undefined) throw new Error('pile absente');
        [item.x, item.y] = [TUNNEL.x + 2.5, TUNNEL.y + 25];
        sim.world.players[by].body = { x: item.x - 0.5, y: item.y, facing: 0, speed: 0 };
        expect(aimOf(sim, by)?.action).toBe('pickup');
      }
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

  it('une porte plus large que le mur qui la porte est refusée', () => {
    const large = (width: number): string =>
      fautes((f) => {
        const room = f[piece('maison-rdc')] as { doors?: Record<string, { width?: number }> };
        const door = room.doors?.['maison-rdc-porte'];
        if (door === undefined) throw new Error('porte de la maison absente');
        door.width = width;
      });
    expect(large(1)).toBe('');
    expect(large(5)).toContain('porte maison-rdc-porte: large de 5 m, plus que le mur');
  });
});
