// L'appui nommé par l'écran qui l'envoie (KC01, KC02): ce que l'écran nomme, ce que l'hôte en fait.
import { describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { createShownTarget, type ShownTarget } from '../src/entrees/cible-montree';
import { judgePress, type Verdict } from '../src/simulation/briques/appui';
import { aimOf } from '../src/simulation/briques/visee';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import type { Sim } from '../src/simulation/noyau/pas';
import { newSim } from './aides';
import { contentWith } from './aides-l3';
import { run, send } from './aides-noyau';

const CONTENT = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
  settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
});
const seuil = CONTENT.places.aubrune?.map.doors?.['maison-rdc-porte'] ?? { x: 0, y: 0 };
const PORTE = 's-maison-rdc-porte';
const PILE = 'sol-901';

/** Les deux joueurs devant la porte, une pile à portée des deux. */
function devantLaPile(): Sim {
  const sim = newSim(CONTENT);
  if (sim.world.common.story !== undefined) sim.world.common.story.scene = null;
  for (const player of [0, 1] as const)
    sim.world.players[player].body = {
      x: seuil.x - (player === 0 ? 0.4 : 1),
      y: seuil.y,
      facing: 0,
      speed: 0,
    };
  sim.world.places.aubrune?.ground.push({
    id: 901,
    stack: { item: 'bois', count: 1 },
    x: seuil.x - 0.1,
    y: seuil.y,
  });
  run(sim, 0.1);
  expect(sim.world.players.map((p) => p.aim)).toEqual([PILE, PILE]);
  return sim;
}
/** Le joueur 0 ramasse la pile, jusqu'au pas où elle n'est plus là; `chaque`: à chaque pas. */
function ramasse(sim: Sim, chaque: () => void = () => undefined): void {
  send(sim, 0, { type: 'act', tick: sim.world.tick });
  chaque();
  for (let i = 0; i < 60 && (sim.world.places.aubrune?.ground.length ?? 0) > 0; i++) {
    run(sim, 1 / SIM_HZ);
    chaque();
  }
  expect(sim.world.places.aubrune?.ground).toEqual([]);
}
const ecran = (sim: Sim, player: PlayerIndex): ShownTarget =>
  createShownTarget({
    content: CONTENT,
    world: () => sim.world,
    localIndex: () => player,
    aim: (who) => aimOf(sim, who),
  });
const juge = (sim: Sim, player: PlayerIndex, target?: string): Verdict =>
  judgePress(sim, player, { shown: sim.world.tick, target }, aimOf(sim, player));
const dit = (verdict: Verdict): string =>
  verdict.act ? `agit sur ${verdict.aim?.id ?? 'rien'}` : (verdict.refusal?.reason ?? 'silence');

describe('ce que nomme l’écran', () => {
  it.each([0, 1] as const)(
    'joueur %i: la pile, même pendant le geste, puis 0,3 s encore après sa disparition, puis la porte',
    (player) => {
      const sim = devantLaPile();
      const cible = ecran(sim, player);
      expect(cible.step()).toBe(PILE);
      ramasse(sim, () => {
        expect(cible.step()).toBe(PILE);
      });
      expect(aimOf(sim, player)?.id).toBe(PORTE);
      const grace = Math.ceil(CONTENT.settings.gestures.pickGraceSeconds * SIM_HZ);
      const suite = Array.from({ length: grace + 3 }, () => {
        run(sim, 1 / SIM_HZ);
        return cible.step();
      });
      expect(suite.lastIndexOf(PILE)).toBe(grace - 2);
      expect(suite.at(-1)).toBe(PORTE);
    },
  );

  it('se détourner de la pile sans qu’elle disparaisse ne retient rien', () => {
    const sim = devantLaPile();
    const cible = ecran(sim, 0);
    cible.step();
    sim.world.players[0].body.facing = Math.PI;
    run(sim, 1 / SIM_HZ);
    expect(cible.step()).not.toBe(PILE);
  });

  it('la porte montrée après la pile, on se tourne ailleurs: le délai tombe', () => {
    const sim = devantLaPile();
    const cible = ecran(sim, 1);
    cible.step();
    ramasse(sim, () => cible.step());
    sim.world.players[1].body.facing = Math.PI;
    run(sim, 1 / SIM_HZ);
    expect(cible.step()).not.toBe(PILE);
  });
});

describe('ce qu’en fait l’hôte', () => {
  it('KC01: « Plus là » pour l’autre, la bulle qui clignote pour celui qui a pris', () => {
    const sim = devantLaPile();
    ramasse(sim);
    // Bien après les 0,3 s de l'hôte: seul compte ce que l'écran nommait.
    run(sim, 1);
    expect([dit(juge(sim, 0, PILE)), dit(juge(sim, 1, PILE))]).toEqual(['late', 'gone']);
  });

  it('KC02: un appui nommé pour la porte agit, même dans les 0,3 s de l’hôte', () => {
    const sim = devantLaPile();
    ramasse(sim);
    expect(dit(juge(sim, 1, PORTE))).toBe(`agit sur ${PORTE}`);
    expect(dit(juge(sim, 1))).toBe('late');
  });

  it('la cible nommée, même si la visée de l’hôte en préfère une autre', () => {
    const sim = devantLaPile();
    expect(aimOf(sim, 0)?.id).toBe(PILE);
    expect(dit(juge(sim, 0, PORTE))).toBe(`agit sur ${PORTE}`);
  });

  it.each(['inconnue', 'sol-', 'sol-999', '__proto__'])(
    'cible « %s », inconnue ou disparue: « Plus là »',
    (target) => {
      expect(dit(juge(devantLaPile(), 0, target))).toBe('gone');
    },
  );

  it('cible qui existe, hors de portée: « Trop loin »', () => {
    expect(dit(juge(devantLaPile(), 0, 's-porte-fournil'))).toBe('too-far');
  });

  it('à portée mais plus proposée: la bulle d’aujourd’hui clignote; sans bulle, silence', () => {
    const sim = devantLaPile();
    const { body } = sim.world.players[0];
    body.facing = Math.PI;
    expect(aimOf(sim, 0)).toBeNull();
    expect(dit(juge(sim, 0, PORTE))).toBe('silence');
    const [pile] = sim.world.places.aubrune?.ground ?? [];
    if (pile === undefined) throw new Error('pile absente');
    pile.x = body.x - 0.5;
    expect(aimOf(sim, 0)?.id).toBe(PILE);
    expect(dit(juge(sim, 0, PORTE))).toBe('late');
  });

  it('KF02: la porte que l’on vient de franchir: silence', () => {
    const sim = devantLaPile();
    send(sim, 0, { type: 'act', target: PORTE });
    const { x, y } = sim.world.players[0].body;
    expect(Math.hypot(x - seuil.x, y - seuil.y)).toBeGreaterThan(3);
    expect(dit(juge(sim, 0, PORTE))).toBe('silence');
  });

  it('hors de la journée, une cible nommée n’ouvre rien et ne dit rien', () => {
    const sim = devantLaPile();
    sim.world.common.phase = 'arrival';
    expect(dit(juge(sim, 0, PORTE))).toBe('silence');
  });
});
