// La pêche quand un joueur quitte son clavier (autre fenêtre, carnet de séance, pause): seul, la
// ligne attend son premier appui et l'hôte qui la range le dit; à deux, l'autre est prévenu, et ce qui
// s'est passé pendant l'absence se lit au retour (FF01 à FF06).
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { screenLot } from '../src/interface/ecrans-tardifs';
import { FISHING_TEXTS } from '../src/interface/peche/textes';
import { SIM_DT } from '../src/simulation/noyau/constantes';
import { idleInput } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { step, type AuthoredIntent, type Sim } from '../src/simulation/noyau/pas';
import { pairPhase } from '../src/simulation/peche/a-deux';
import { FISHING } from '../src/simulation/peche/reglages';
import { remember } from '../src/simulation/regles/memoire';
import { countItem } from '../src/simulation/sac/inventaire';
import { gameContent, newSim } from './aides';
import { installDom, type FakeElement, type FakePage } from './aides-dom';
import { machine, type Machine } from './aides-ecrans-tardifs';
import { contentWith, contextOf, wait } from './aides-l3';
import { rodInHand } from './aides-peche-a-deux';

afterEach(() => {
  vi.unstubAllGlobals();
});

const paused = { type: 'session_paused' } as unknown as GameEvent;
const BANK = { x: 6.5, y: 28.2, facing: Math.PI / 2 };

interface Table {
  readonly page: FakePage;
  readonly sim: Sim;
  readonly sides: readonly [Machine, Machine];
  readonly events: GameEvent[];
  /** Des images chez les deux; leurs gestes passent par l'hôte, qui avance d'autant. */
  frames(count: number, until?: () => boolean): void;
  /** L'hôte avance seul (écrans figés): une longue absence, sans dessiner chaque image. */
  hostOnly(seconds: number): void;
  tap(player: PlayerIndex, code?: string): void;
}

function table(sim: Sim): Table {
  const page = installDom();
  const sides = [machine(sim, 0, screenLot), machine(sim, 1, screenLot)] as const;
  const told = [0, 0];
  const events: GameEvent[] = [];
  return {
    ...{ page, sim, sides, events },
    frames(count, until) {
      for (let i = 0; i < count && until?.() !== true; i++) {
        const intents = sides.flatMap((side, at): AuthoredIntent[] => {
          const player = at === 0 ? 0 : 1;
          side.frames();
          const fresh = side.sent.slice(told[at]);
          told[at] = side.sent.length;
          return fresh.map((intent) => ({ player, intent }));
        });
        step(sim, [idleInput(sim.world.tick), idleInput(sim.world.tick)], intents);
        const born = [...sim.events];
        events.push(...born);
        for (const side of sides) side.emit(...born);
      }
    },
    hostOnly(seconds) {
      const born = wait(sim, seconds);
      events.push(...born);
      for (const side of sides) side.emit(...born);
    },
    tap(player, code = 'Space') {
      sides[player].key(code);
      sides[player].key(code, 'keyup');
    },
  };
}

function pond(content = gameContent()): Sim {
  const sim = newSim(content);
  sim.world.common.day = 15;
  sim.world.minutes = 630;
  sim.world.common.weather = 'clear';
  rodInHand(sim, 0, BANK);
  wait(sim, 0.1);
  return sim;
}

const overlay = (side: Machine): FakeElement | null => side.root.querySelector('.lpl-peche');
const phase = (side: Machine): string | undefined => overlay(side)?.dataset.phase;
const says = (side: Machine): string =>
  side.root.querySelector('.lpl-peche__consigne')?.textContent ?? '';
const line = (sim: Sim) => sim.world.places[sim.world.common.place]?.fishing?.lines[0] ?? null;

/** Le clavier de ce joueur part; il ne revient qu'à `back`. */
function leave(at: Table, player: PlayerIndex): void {
  at.page.focus(false);
  at.sides[player].keys.dispatchEvent(new Event('blur'));
}
function back(at: Table): void {
  at.page.focus(true);
}

describe('pêche seul', () => {
  /** Visée, lancer, ferrage par les touches; `bait`: une pomme amorcée. */
  function cast(sim = pond()): Table {
    const at = table(sim);
    at.frames(2);
    at.tap(0);
    at.frames(1);
    at.tap(0);
    at.frames(40, () => phase(at.sides[0]) === 'bite');
    expect(phase(at.sides[0])).toBe('bite');
    return at;
  }
  function hooked(sim?: Sim): Table {
    const at = cast(sim);
    at.frames(1500, () => {
      if (overlay(at.sides[0])?.classList.contains('lpl-peche--plonge') === true) at.tap(0);
      return phase(at.sides[0]) === 'fight';
    });
    expect(phase(at.sides[0]), 'ferré').toBe('fight');
    return at;
  }
  const needle = (at: Table): string =>
    at.sides[0].root.querySelector('.lpl-peche__aiguille')?.getAttribute('transform') ?? '';

  it.each(['fenêtre', 'pause'])(
    'FF01: %s en plein combat: la ligne attend le premier appui, même revenu depuis longtemps',
    (how) => {
      const at = hooked();
      const [me] = at.sides;
      me.key('Space');
      at.frames(5);
      if (how === 'pause') me.emit(paused);
      else leave(at, 0);
      at.frames(1);
      const still = needle(at);
      at.frames(60);
      back(at);
      at.frames(150);
      expect(needle(at), 'cinq secondes après le retour, elle attend').toBe(still);
      expect(says(me)).toBe(FISHING_TEXTS.dropped);
      expect(line(at.sim), 'rien de perdu').not.toBeNull();
      me.key('Space', 'keyup');
      me.key('Space');
      at.frames(10);
      expect(needle(at), 'repris').not.toBe(still);
      expect(overlay(me)?.classList.contains('lpl-peche--lache')).toBe(false);
    },
  );

  it('FF01: parti sans rien tenir, la touche attendue: l’appui du retour reprend et ne ferre pas', () => {
    const at = cast();
    const [me] = at.sides;
    leave(at, 0);
    at.frames(30);
    back(at);
    at.frames(30);
    expect(says(me)).toBe(FISHING_TEXTS.waiting);
    expect(overlay(me)?.classList.contains('lpl-peche--lache')).toBe(true);
    at.tap(0);
    at.frames(3);
    expect(phase(me), 'ni ferré ni raté').toBe('bite');
    expect(at.events.filter((e) => e.type === 'fish_lost')).toEqual([]);
    expect(overlay(me)?.classList.contains('lpl-peche--lache')).toBe(false);
  });

  it('FF02: absent trop longtemps, l’hôte range la ligne: cela se lit au retour, appât rendu', () => {
    const sim = pond(
      contentWith((files) => {
        for (const file of Object.values(files))
          if (file.kind === 'fish') file.baits = [{ item: 'pomme', factor: 5 }];
      }),
    );
    sim.world.players[0].toolbar[0] = { item: 'pomme', count: 1 };
    const at = table(sim);
    const [me] = at.sides;
    at.frames(2);
    at.tap(0);
    at.frames(1);
    at.tap(0, 'KeyS');
    at.frames(1);
    at.tap(0);
    at.frames(1500, () => {
      if (overlay(me)?.classList.contains('lpl-peche--plonge') === true) at.tap(0);
      return phase(me) === 'fight';
    });
    expect(line(sim)?.bait, 'amorcée').toBe('pomme');
    expect(countItem(sim.world.players[0], 'pomme'), 'mangée à la touche').toBe(0);
    const taken = sim.world.places[sim.world.common.place]?.fishing?.taken.length;
    leave(at, 0);
    at.frames(3);
    at.hostOnly(120);
    expect(line(sim), 'rangée').toBeNull();
    expect(countItem(sim.world.players[0], 'pomme'), 'rendue').toBe(1);
    expect(sim.world.places[sim.world.common.place]?.fishing?.taken, 'l’ombre reste').toHaveLength(
      taken ?? -1,
    );
    at.frames(30 * 8);
    back(at);
    at.frames(2);
    expect(phase(me)).toBe('avis');
    expect(says(me)).toBe(FISHING_TEXTS.putAway);
    at.frames(30 * 8);
    expect(phase(me), 'lu').toBe('closed');
  });
});

describe('pêche à deux', () => {
  /** La carpe à deux est ferrée: l'hôte à la canne, l'invité à l'épuisette. */
  function pair(bait: string | null = null, leftEarly = false): Table {
    const sim = pond(
      contentWith((files) => {
        files['commun/prises/vieille-carpe.json'] = {
          ...{ schema: 1, id: 'vieille-carpe', kind: 'fish', item: 'carpe' },
          ...{ places: ['essai-gare'], hours: { from: 600, to: 720 }, weathers: [], seasons: [] },
          ...{ rarity: 'rare', difficulty: 4 },
          fish: {
            ...{ force: 0.8, nervousness: 0.4, rhythm: { pull: 2, rest: 1.2 }, stamina: 15 },
            ...{ feints: 1, sizeCm: { min: 60, max: 70 }, shadow: 'huge' },
          },
          unique: {
            ...{ spot: 'etang', when: [], bait, crew: 'pair' },
            ...{ fact: 'essai-gare.carpe.sortie', toBag: true },
          },
        };
      }),
    );
    rodInHand(sim, 1, { ...BANK, x: BANK.x + 2 });
    if (bait !== null) sim.world.players[0].toolbar[0] = { item: bait, count: 1 };
    remember(contextOf(sim), 'essai-gare.carpe.affut', true, 'duo');
    const at = table(sim);
    at.frames(2);
    at.tap(0);
    at.frames(1);
    at.tap(0);
    at.frames(5);
    if (leftEarly) leave(at, 0);
    at.frames(1500, () => phase(at.sides[1]) === 'pair-epuisette');
    at.frames(2);
    expect(phase(at.sides[0])).toBe('pair-canne');
    return at;
  }
  const name = (at: Table, player: PlayerIndex): string => at.sim.world.players[player].name;

  it('FF03: celui de la canne part: l’autre le lit, jusqu’à son retour', () => {
    const at = pair();
    const [rod, net] = at.sides;
    const hint = says(net);
    rod.key('Space');
    at.frames(3);
    leave(at, 0);
    at.frames(5);
    expect(line(at.sim)?.pair?.down, 'la canne n’est plus tenue').toBe(false);
    expect(says(net)).toBe(FISHING_TEXTS.mateAway.rod.replace('{nom}', name(at, 0)));
    at.frames(60);
    back(at);
    at.frames(3);
    expect(says(net)).toBe(hint);
    expect(says(rod)).toBe(FISHING_TEXTS.dropped);
    rod.key('Space');
    at.frames(2);
    expect(says(rod)).not.toBe(FISHING_TEXTS.dropped);
  });

  it('FF03, FF06: celui de l’épuisette part: l’autre le lit; on ne lui parle pas de canne', () => {
    const at = pair();
    const [rod, net] = at.sides;
    const hint = says(net);
    net.key('KeyA');
    at.frames(2);
    leave(at, 1);
    at.frames(5);
    expect(says(rod)).toBe(FISHING_TEXTS.mateAway.net.replace('{nom}', name(at, 1)));
    back(at);
    at.frames(3);
    expect(says(net)).toBe(hint);
    expect(overlay(net)?.classList.contains('lpl-peche--lache')).toBe(false);
  });

  it.each([0, 1] as const)(
    'FF04: elle file pendant l’absence du joueur %i: « Elle a filé » se lit au retour',
    (player) => {
      const at = pair();
      leave(at, player);
      at.frames(3);
      at.hostOnly(FISHING.pair.maxSeconds + 5);
      expect(line(at.sim)).toBeNull();
      at.frames(30 * 6);
      back(at);
      at.frames(2);
      expect(phase(at.sides[player])).toBe('avis');
      expect(says(at.sides[player])).toBe(FISHING_TEXTS.pairEscaped);
      at.frames(30 * 5);
      expect(phase(at.sides[player])).toBe('closed');
    },
  );

  it('FF05: un plongeon raté pendant l’absence ne masque pas « Canne lâchée »', () => {
    const at = pair();
    const [rod, net] = at.sides;
    rod.key('Space');
    at.frames(3);
    leave(at, 0);
    at.frames(2);
    // L'épuisette plonge au fond: raté, dit aux deux.
    at.frames(300, () => {
      const l = line(at.sim);
      return (
        l?.pair !== undefined && pairPhase(l, l.pair, at.sim.world.tick * SIM_DT).kind !== 'rise'
      );
    });
    at.tap(1);
    at.frames(3);
    expect(says(net)).toBe(FISHING_TEXTS.netMissed.deep);
    expect(says(rod)).toBe(FISHING_TEXTS.dropped);
    back(at);
    at.frames(30 * 3);
    expect(says(rod)).toBe(FISHING_TEXTS.dropped);
    rod.key('Space', 'keyup');
    rod.key('Space');
    at.frames(2);
    expect(says(rod), 'la consigne revient').toContain('Tiens');
  });

  it('FF03: parti avant la touche: le combat commence sans lui, l’autre le lit aussi', () => {
    const at = pair(null, true);
    at.frames(5);
    expect(says(at.sides[1])).toBe(FISHING_TEXTS.mateAway.rod.replace('{nom}', name(at, 0)));
  });

  const LONG = FISHING.pair.awaySeconds + 2;
  it.each([
    ['la canne absente longtemps', 0, LONG, 1],
    ['l’épuisette absente longtemps', 1, LONG, 1],
    ['une absence d’un instant', 0, 2, 0],
    ['personne d’absent', null, 0, 0],
  ] as const)(
    'appât d’une prise ratée, %s: rendu seulement si c’est l’absence',
    (_, who, seconds, back1) => {
      const at = pair('pomme');
      const mine = (): number => countItem(at.sim.world.players[0], 'pomme');
      expect(mine(), 'mangé à la touche').toBe(0);
      if (who !== null) leave(at, who);
      at.frames(3);
      at.hostOnly(seconds);
      back(at);
      at.frames(3);
      at.hostOnly(FISHING.pair.maxSeconds);
      at.frames(2);
      expect(line(at.sim)).toBeNull();
      expect(mine()).toBe(back1);
      const word = back1 === 1 ? FISHING_TEXTS.pairEscapedAway : FISHING_TEXTS.pairEscaped;
      for (const side of at.sides) expect(says(side)).toBe(word);
    },
  );

  it('pause: la canne se dit lâchée, personne n’est donné pour absent', () => {
    const at = pair();
    const [rod, net] = at.sides;
    const hint = says(net);
    rod.key('Space');
    at.frames(3);
    for (const side of at.sides) side.emit(paused);
    at.frames(3);
    expect(says(rod)).toBe(FISHING_TEXTS.dropped);
    expect(says(net)).toBe(hint);
  });
});
