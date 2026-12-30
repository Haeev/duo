// Écrans à la demande, lot lent ou perdu: relecture contradictoire du 28 décembre 2026 (constats
// EP01 à EP05, EA01 à EA07, ED01 à ED05). Rien ne s'achète sans avoir été vu, l'attente se voit et
// se quitte, un lot perdu ne fige personne et se retente.
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SLOW_RETRY_MS, TRY_TIMEOUT_MS } from '../src/interface/a-la-demande';
import {
  createLateScreens,
  screenLot,
  STALE_NOTICE_MS,
  type Counter,
} from '../src/interface/ecrans-tardifs';
import { createDialogueScreens } from '../src/interface/ecrans-dialogue';
import { TEXTS } from '../src/interface/textes';
import { createKeyReader } from '../src/interface/touches';
import { startTalk, type TalkView } from '../src/simulation/dialogues/conversation';
import type { Intent } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { lookRevealedKey } from '../src/simulation/regles/apparence';
import { giveEntry } from '../src/simulation/regles/recompenses';
import { remember } from '../src/simulation/regles/memoire';
import { sitIn } from '../src/simulation/musique/index';
import { createSkittlesTable, type SkittlesTable } from '../src/simulation/quilles/table';
import { loadContent } from '../src/donnees/charger';
import { createWorld } from '../src/simulation/noyau/monde';
import { createSim } from '../src/simulation/noyau/pas';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { gameContent, gameDataFiles, MEMBERS, newSim, SEED } from './aides';
import { installDom } from './aides-dom';
import {
  SHOP,
  heldLot,
  Keys,
  kitchen,
  kitchenContent,
  machine,
  shop,
  type Machine,
} from './aides-ecrans-tardifs';
import { plan } from '../outils/nouveau';
import { laneToWorld, matchOf } from '../src/simulation/quilles/index';
import { tillOf } from '../src/simulation/quilles/lecture';
import { act, contentWith, contextOf, wait } from './aides-l3';

const TEMPLATE_DIR = fileURLToPath(new URL('../donnees/_gabarits/', import.meta.url));

afterEach(() => {
  vi.unstubAllGlobals();
});

const intents = (m: Machine, type: string): Intent[] => m.sent.filter((i) => i.type === type);
const sign = (m: Machine): string =>
  m.shows('.lpl-attente') ? (m.root.querySelector('.lpl-attente')?.textContent ?? '') : '';

/** Au comptoir, assez riche pour acheter. */
function atShop(): ReturnType<typeof newSim> {
  const sim = newSim(kitchenContent);
  sim.world.minutes = 600;
  sim.world.players[0].money = 50_000;
  Object.assign(sim.world.players[0].body, { x: 20, y: 17.3 });
  return sim;
}

describe('écrans à la demande: l’écran vient de paraître', () => {
  it('EP02, EA02, EA05: la garde part de l’arrivée, une touche tenue ne remplit pas le panier', async () => {
    installDom();
    const held = heldLot();
    const m = machine(atShop(), 0, held.lot);
    m.frames(2);
    m.emit(shop(0));
    m.frames(12);
    m.key('KeyD');
    for (let i = 0; i < 30; i++) {
      m.frames();
      m.key('KeyD', 'keydown', true);
    }
    await held.arrive();
    m.frames();
    expect(m.shows('.shop-layer')).toBe(true);
    m.key('Space');
    m.frames();
    expect(intents(m, 'shop_buy'), 'appui d’impatience').toEqual([]);
    m.frames(12);
    m.key('Space');
    expect(intents(m, 'shop_buy')).toHaveLength(1);
    // L'appui neuf sur D compte (deux exemplaires), pas ses trente répétitions.
    expect(intents(m, 'shop_buy')[0]).toMatchObject({ count: 2 });
  });

  it('EA06: une touche qui engage, propre à un écran, n’est pas rejouée', async () => {
    installDom();
    const held = heldLot();
    const pressed: string[] = [];
    const sim = newSim(kitchenContent);
    const layer = document.createElement('div');
    const late = createLateScreens({
      lot: held.lot,
      layer,
      now: () => 0,
      world: () => sim.world,
      local: () => 0,
      pad: createKeyReader(undefined, (code) => code),
      openGuardMs: 0,
      onTrouble: () => undefined,
    });
    const counter: Counter<undefined> = late.counter({
      name: 'la commande',
      create: () => ({
        isOpen: () => true,
        onEvent: () => undefined,
        frame: () => undefined,
        key: (code) => pressed.push(code) > 0,
        dispose: () => undefined,
      }),
      opening: ['order_opened'],
      engages: ['KeyT'],
      early: () => undefined,
    });
    late.frame();
    late.frame();
    counter.onEvent({ type: 'order_opened', player: 0, place: 'aubrune' }, 0, 0);
    for (const code of ['KeyT', 'Space', 'Enter', 'KeyS']) counter.key(code, 0);
    await held.arrive();
    late.frame();
    expect(pressed).toEqual(['KeyS']);
  });

  it('EP04: au cahier de musique, le choix fait pendant l’attente est gardé', async () => {
    installDom();
    const sim = newSim(gameContent());
    sim.world.players[0].toolbar[0] = { item: 'cornet', count: 1 };
    sim.world.players[0].selected = 0;
    for (const air of ['air-canon-de-la-repetition', 'air-marche-de-la-halte'])
      giveEntry(contextOf(sim), 0, air);
    const opened = {
      type: 'music_opened',
      player: 0,
      target: 'x',
      leader: 0,
      airs: ['air-canon-de-la-repetition', 'air-marche-de-la-halte'],
    } as unknown as GameEvent;
    const chosen = (m: Machine): number =>
      (m.root.querySelector('.lpl-mus-book')?.querySelectorAll('li') ?? []).findIndex(
        (li) => li.classList.contains('on') || li.classList.contains('sel'),
      );
    const direct = machine(sim, 0, screenLot);
    direct.frames(2);
    direct.emit(opened);
    direct.frames(15);
    const first = chosen(direct);
    direct.key('KeyS');
    direct.frames();

    const held = heldLot();
    const m = machine(sim, 0, held.lot);
    m.frames(2);
    m.emit(opened);
    m.frames(30);
    m.key('KeyS');
    await held.arrive();
    m.frames();
    expect(chosen(direct)).not.toBe(first);
    expect(chosen(m)).toBe(chosen(direct));
  });
});

describe('écrans à la demande: l’attente se voit et se quitte', () => {
  it('EA04, ED04: un signe après 300 ms, sans bulle d’action; Échap rend la main', async () => {
    installDom();
    for (const event of [
      shop(0),
      kitchen(0),
      { type: 'mirror_opened', player: 0 } as unknown as GameEvent,
    ]) {
      const held = heldLot();
      const sim = newSim(kitchenContent);
      remember(contextOf(sim), lookRevealedKey(0), true, 0);
      const m = machine(sim, 0, held.lot);
      m.frames(2);
      m.emit(event);
      m.frames(3);
      expect(sign(m), 'pas de clignotement').toBe('');
      m.frames(9);
      expect(sign(m), event.type).toContain(TEXTS.notices.screen.waiting);
      expect(m.shows('.prompt')).toBe(false);
      expect(m.ui.capturing()).toBe(true);
      m.ui.escape();
      m.frames();
      expect(m.ui.capturing(), event.type).toBe(false);
      expect(sign(m)).toBe('');
      await held.arrive();
      m.frames(15);
      expect(m.ui.capturing(), 'rien après coup').toBe(false);
    }
  });

  it('ED04: un chargement sans réponse compte comme un échec, et peut encore aboutir', async () => {
    installDom();
    const held = heldLot();
    const m = machine(newSim(kitchenContent), 0, held.lot);
    m.frames(2);
    held.clock.now += TRY_TIMEOUT_MS + 1;
    m.frames(2);
    expect(held.lot.failures()).toBe(1);
    await held.arrive();
    expect(held.lot.get()).not.toBeNull();
  });

  it('EA07: l’échec dit quoi, et que la partie continue', async () => {
    installDom();
    const held = heldLot();
    const m = machine(newSim(kitchenContent), 0, held.lot);
    m.frames(2);
    m.emit(kitchen(0));
    await held.lose(() => {
      m.frames();
    });
    expect(m.notice()).toContain(TEXTS.notices.screen.names.kitchen);
    expect(m.notice()).toContain('La partie continue');
  });
});

describe('écrans à la demande: lot perdu', () => {
  async function lost(m: Machine, held: ReturnType<typeof heldLot>): Promise<void> {
    await held.lose(() => {
      m.frames();
    });
    expect(held.lot.lost()).toBe(true);
  }

  it('EP01: lot perdu, rien ne se charge si personne ne demande; attendu, il se retente lentement', async () => {
    installDom();
    const held = heldLot();
    const m = machine(newSim(kitchenContent), 0, held.lot);
    m.frames(2);
    await lost(m, held);
    const before = held.reads.count;
    for (let i = 0; i < 10; i++) {
      held.clock.now += SLOW_RETRY_MS;
      m.frames();
    }
    expect(held.reads.count, 'aucune requête pour personne').toBe(before);

    // Un avis à montrer: une série rapide, puis un essai par attente lente.
    m.emit({ type: 'wish_noted', player: 1, item: 'pomme', on: true } as unknown as GameEvent);
    await lost(m, held);
    const after = held.reads.count;
    expect(after).toBe(before + 3);
    for (let i = 1; i <= 3; i++) {
      m.frames(5);
      expect(held.reads.count).toBe(after + i - 1);
      held.clock.now += SLOW_RETRY_MS;
      m.frames();
      expect(held.reads.count).toBe(after + i);
      if (i < 3) await held.fail();
    }
    await held.arrive();
    m.frames(13);
    m.emit(shop(0));
    m.frames();
    expect(m.shows('.shop-layer')).toBe(true);
  });

  it('EP01: un avis de rue né lot perdu relance le lot et se lit à son arrivée', async () => {
    installDom();
    const held = heldLot();
    const m = machine(newSim(kitchenContent), 0, held.lot);
    m.frames(2);
    await lost(m, held);
    const before = held.reads.count;
    m.emit({ type: 'wish_noted', player: 1, item: 'pomme', on: true } as unknown as GameEvent);
    m.frames();
    expect(held.reads.count).toBe(before + 1);
    await held.arrive();
    m.frames(13);
    expect(m.notice()).not.toBe('');
  });

  const started = (players: readonly (number | null)[]): GameEvent =>
    ({
      type: 'skittles_started',
      game: 'quilles-de-la-halte',
      players,
      slope: 0,
      help: false,
      till: 1000,
      stakes: [100, 100],
      honor: false,
    }) as unknown as GameEvent;
  const ended = {
    type: 'skittles_ended',
    game: 'quilles-de-la-halte',
    players: [0, 1],
    total: 0,
    prize: 0,
    shares: [0, 0],
    refund: true,
    honor: false,
    record: null,
    reward: null,
    offerHelp: false,
  } as unknown as GameEvent;

  async function lostAtSkittles(): Promise<{
    m: Machine;
    table: SkittlesTable;
    held: ReturnType<typeof heldLot>;
  }> {
    installDom();
    const sim = newSim(gameContent());
    const table = createSkittlesTable(sim.content, () => 0);
    const held = heldLot();
    const m = machine(sim, 0, held.lot, new Keys(), { table, input: null });
    m.frames(2);
    await lost(m, held);
    return { m, table, held };
  }

  it('EA01, ED01: quilles sans écran: le lot repart, la mise est rendue, la caméra aussi', async () => {
    const { m, table, held } = await lostAtSkittles();
    const before = held.reads.count;
    m.emit(started([0, 1]));
    m.frames();
    expect(held.reads.count, 'relancé').toBe(before + 1);
    expect(intents(m, 'skittles_quit'), 'on attend d’abord l’écran').toEqual([]);
    await held.fail();
    for (let i = 0; i < 2; i++) {
      held.clock.now += 3000;
      m.frames();
      await held.fail();
    }
    m.frames(5);
    expect(m.notice()).toContain(TEXTS.notices.screen.names.skittles);
    expect(intents(m, 'skittles_quit'), 'rendue une seule fois').toHaveLength(1);
    m.emit(ended);
    m.frames();
    expect(table.holdsCamera(0)).toBe(false);
    // L'écran arrivé plus tard, avec une autre demande, n'ouvre pas la carte d'une vieille partie.
    m.emit(shop(0));
    m.frames();
    await held.arrive();
    m.frames(13);
    m.key('Backspace');
    m.frames();
    expect(m.ui.capturing()).toBe(false);
  });

  const quilles = contentWith((files) => {
    for (const file of plan(TEMPLATE_DIR, 'jeu-de-cafe', 'quilles-essai', 'essai-gare'))
      files[file.path] = file.value;
    files['commun/meubles/tonneau-essai.json'] = {
      schema: 1,
      id: 'tonneau-essai',
      name: 'Tonneau',
      model: 'barrel',
      size: { w: 1, h: 1 },
      solid: true,
      placeable: false,
      series: null,
      bricks: [{ brick: 'skittles', game: 'quilles-essai' }],
    };
    const objects = files['lieux/essai-gare/carte.json']?.objects as Record<string, unknown>[];
    objects.push({ id: 'tonneau-essai', type: 'tonneau-essai', x: 20, y: 21.5, rotation: 0 });
  });

  /** Les deux machines au tonneau, sur la vraie simulation: chacune avec le lot qu'on lui donne. */
  function skittlesDuo(
    lots: readonly [typeof screenLot, typeof screenLot],
    money: readonly [number, number] = [500, 301],
    /** Touches tenues par l'invité. */
    down = new Set<string>(),
    /** Touches tenues par l'hôte. */
    hostDown = new Set<string>(),
  ) {
    installDom();
    const sim = newSim(quilles);
    const game = sim.content.places['essai-gare']?.games['quilles-essai'];
    if (game === undefined) throw new Error('jeu factice absent');
    Object.assign(sim.world.players[0].body, { x: 19.4, y: 20.6, facing: Math.PI / 2 });
    Object.assign(sim.world.players[1].body, { x: 20.6, y: 20.6, facing: Math.PI / 2 });
    const purses = (): number[] => sim.world.players.map((player) => player.money);
    sim.world.players[0].money = money[0];
    sim.world.players[1].money = money[1];
    const tables = [
      createSkittlesTable(sim.content, () => 0),
      createSkittlesTable(sim.content, () => 1),
    ] as const;
    const screens = [
      machine(sim, 0, lots[0], new Keys(), {
        table: tables[0],
        input: {
          isDown: (action) => hostDown.has(action),
          keysOf: () => [],
          pointer: { x: 0, y: 0, left: false },
        },
      }),
      machine(sim, 1, lots[1], new Keys(), {
        table: tables[1],
        input: {
          isDown: (action) => down.has(action),
          keysOf: () => [],
          pointer: { x: 0, y: 0, left: false },
        },
      }),
    ] as const;
    const ended: GameEvent[] = [];
    const tell = (events: readonly GameEvent[]): void => {
      ended.push(...events.filter((e) => e.type === 'skittles_ended'));
      for (const m of screens) m.emit(...events);
    };
    const play = (p: 0 | 1, ...list: Intent[]): void => {
      tell(act(sim, p, ...list));
    };
    /** Une image partout; les intentions vont à l'hôte. */
    const turn = (): void => {
      for (const p of [0, 1] as const) {
        screens[p].frames();
        play(p, ...screens[p].sent.splice(0));
      }
    };
    const turns = (count: number): void => {
      for (let n = 0; n < count; n++) turn();
    };
    return {
      ...{ sim, screens, tables, ended, tell, play, turn, turns, purses },
      till: () => tillOf(sim.world, game),
      start(): void {
        play(0, { type: 'skittles_start', game: 'quilles-essai', pair: true });
        play(1, { type: 'skittles_join' });
      },
    };
  }
  const SAYS = TEXTS.notices.screen.skittles;
  const THROW: Intent = { type: 'skittles_throw', aimTenths: 0, spin: 0, forceMilli: 700 };

  it('mise des quilles rendue au centime, une fois, et dite aux deux: lot perdu chez l’hôte, puis chez l’invité', async () => {
    for (const without of [0, 1] as const) {
      const held = heldLot();
      const duo = skittlesDuo(without === 0 ? [held.lot, screenLot] : [screenLot, held.lot]);
      const till = duo.till();
      duo.turns(2);
      await held.lose(duo.turn);
      duo.start();
      expect(duo.purses(), 'mises prises').toEqual([400, 201]);
      duo.turn();
      await held.lose(duo.turn);
      duo.turns(10);
      expect(duo.ended).toHaveLength(1);
      expect(duo.ended[0]).toMatchObject({ refund: true });
      expect(duo.purses()).toEqual([500, 301]);
      expect(duo.till()).toBe(till);
      expect(matchOf(duo.sim.world)).toBeNull();
      // Chacun apprend pourquoi, sans carte de fin sous les doigts de celui qui attendait.
      const mate = without === 0 ? 1 : 0;
      expect(duo.screens[without].notice()).toBe(SAYS.refundedHere);
      expect(duo.screens[mate].notice()).toBe(
        SAYS.refundedThere.replace('{nom}', duo.sim.world.players[without].name),
      );
      expect(duo.screens[mate].ui.capturing()).toBe(false);
      vi.unstubAllGlobals();
    }
  });

  it('EQ02: l’écran manque aux deux, à des moments différents: chacun apprend que sa mise est rendue', async () => {
    const [first, second] = [heldLot(), heldLot()];
    const duo = skittlesDuo([first.lot, second.lot]);
    duo.turns(2);
    await first.lose(duo.turn);
    // Le second n'a encore aucune réponse: son lot n'est pas perdu.
    duo.start();
    duo.turn();
    await first.lose(duo.turn);
    duo.turns(5);
    expect(second.lot.lost()).toBe(false);
    expect(duo.purses()).toEqual([500, 301]);
    for (const p of [0, 1] as const) {
      expect(duo.screens[p].notice(), String(p)).toBe(
        p === 0
          ? SAYS.refundedHere
          : SAYS.refundedThere.replace('{nom}', duo.sim.world.players[0].name),
      );
      expect(duo.tables[p].holdsCamera(p), 'caméra rendue').toBe(false);
    }
    // L'écran venu après coup ne redit pas la fin.
    await second.arrive();
    duo.turns(15);
    expect(duo.screens[1].ui.capturing()).toBe(false);
  });

  it('l’autre quitte pendant les essais: la mise rendue se dit quand même', () => {
    const held = heldLot();
    const duo = skittlesDuo([screenLot, held.lot]);
    duo.turns(2);
    duo.start();
    duo.turn();
    duo.play(0, { type: 'skittles_quit' });
    duo.turns(3);
    expect(duo.purses()).toEqual([500, 301]);
    expect(duo.screens[1].notice()).toBe(SAYS.refunded);
    expect(duo.tables[1].holdsCamera(1)).toBe(false);
  });

  it('qui n’a rien misé ne lit pas que sa mise est rendue', () => {
    const held = heldLot();
    // L'invité n'a pas un sou: l'hôte paie l'entrée entière.
    const duo = skittlesDuo([screenLot, held.lot], [500, 0]);
    duo.turns(2);
    duo.start();
    expect(duo.purses()).toEqual([300, 0]);
    duo.turn();
    duo.play(0, { type: 'skittles_quit' });
    duo.turns(3);
    expect(duo.purses()).toEqual([500, 0]);
    expect(duo.screens[1].notice()).toBe(SAYS.stopped);
  });

  it('EQ01: première boule lancée puis lot perdu: il sort, sa mise reste en jeu, on le lui dit', async () => {
    const held = heldLot();
    const duo = skittlesDuo([screenLot, held.lot]);
    duo.turns(2);
    duo.start();
    // Boule partie avant que l'hôte sache l'invité sans écran (le temps du réseau).
    duo.play(0, THROW);
    duo.turn();
    await held.lose(duo.turn);
    duo.turns(5);
    expect(duo.ended, 'l’autre continue').toEqual([]);
    expect(duo.purses(), 'mise ni rendue ni reprise').toEqual([400, 201]);
    expect(matchOf(duo.sim.world)?.present).toEqual([true, false]);
    expect(duo.screens[1].notice()).toBe(SAYS.leftStaked);
    expect(duo.tables[1].holdsCamera(1)).toBe(false);
    // Fini par l'autre: il l'apprend, avec sa part s'il y en a une.
    duo.tell([FINISHED]);
    duo.turns(2);
    expect(duo.screens[1].notice()).toContain('1,50');
  });

  const FINISHED = {
    ...{ type: 'skittles_ended', game: 'quilles-essai', players: [0, 1], total: 40, balls: 6 },
    ...{ prize: 300, shares: [150, 150], record: null, recordScore: 0, till: 700 },
    ...{ refund: false, honor: false, offerHelp: false, reward: null },
  } as unknown as GameEvent;

  /** L'invité est sorti faute d'écran, après une première boule; l'hôte joue encore. */
  async function leftOut(): Promise<{
    duo: ReturnType<typeof skittlesDuo>;
    held: ReturnType<typeof heldLot>;
  }> {
    const held = heldLot();
    const duo = skittlesDuo([screenLot, held.lot]);
    duo.turns(2);
    duo.start();
    duo.play(0, THROW);
    duo.turn();
    await held.lose(duo.turn);
    duo.turns(5);
    expect(matchOf(duo.sim.world)?.present).toEqual([true, false]);
    return { duo, held };
  }

  it('ER01: sorti, il demande la boutique (le lot repart), l’autre finit: sa part se dit, sa caméra reste', async () => {
    const { duo, held } = await leftOut();
    const guest = duo.screens[1];
    duo.tell([{ type: 'shop_opened', player: 1, shop: SHOP }]);
    duo.turn();
    expect(held.lot.lost(), 'série relancée').toBe(false);
    duo.tell([FINISHED]);
    expect(duo.tables[1].holdsCamera(1)).toBe(false);
    duo.turn();
    expect(guest.notice()).toContain('1,50');
  });

  it('ER02: sorti, son écran arrive ensuite: rien ne le saisit à la fin', async () => {
    const { duo, held } = await leftOut();
    const guest = duo.screens[1];
    const before = held.reads.count;
    held.clock.now += SLOW_RETRY_MS;
    duo.turns(2);
    expect(held.reads.count, 'plus rien à charger pour lui').toBe(before);
    duo.tell([{ type: 'shop_opened', player: 1, shop: SHOP }]);
    duo.turn();
    await held.arrive();
    duo.turns(14);
    guest.key('Backspace');
    duo.turns(2);
    duo.tell([FINISHED]);
    duo.turns(2);
    expect(guest.ui.capturing()).toBe(false);
    expect(duo.tables[1].holdsCamera(1)).toBe(false);
    expect(guest.notice()).toContain('1,50');
    // La partie suivante, elle, se joue et se termine comme d'habitude.
    duo.tell([started([0, 1]), FINISHED]);
    duo.turns(2);
    expect(guest.ui.capturing()).toBe(true);
  });

  it('ER05: la partie que l’autre joue seul ne charge rien et ne dit rien', async () => {
    const { m, held } = await lostAtSkittles();
    m.frames(200);
    const before = held.reads.count;
    m.emit(started([1, null]));
    for (let i = 0; i < 8; i++) {
      held.clock.now += SLOW_RETRY_MS;
      m.frames();
    }
    expect(held.reads.count).toBe(before);
    expect(m.notice()).toBe('');
  });

  it('ER07: la purge d’un écran que personne n’a demandé reste muette', async () => {
    installDom();
    const held = heldLot();
    const m = machine(newSim(kitchenContent), 0, held.lot);
    m.frames(2);
    await lost(m, held);
    m.emit({ type: 'music_started', voices: [null, 'solo'] } as unknown as GameEvent);
    await lost(m, held);
    for (let i = 0; i < 320; i++)
      m.emit({ type: 'music_note', player: 1, index: i, verdict: 'just' });
    m.frames(2);
    expect(m.notice()).toBe('');
  });

  it('EQ04: le musicien range son instrument, ou l’on change de lieu: plus rien ne se charge', async () => {
    for (const settle of ['music_closed', 'voyage'] as const) {
      installDom();
      const held = heldLot();
      const sim = newSim(kitchenContent);
      const m = machine(sim, 0, held.lot);
      m.frames(2);
      await lost(m, held);
      m.emit({ type: 'music_started', voices: [null, 'solo'] } as unknown as GameEvent);
      await lost(m, held);
      if (settle === 'music_closed') m.emit({ type: 'music_closed', player: 1, target: 'x' });
      else sim.world.common.place = 'essai-halte';
      m.frames(2);
      const before = held.reads.count;
      for (let i = 0; i < 8; i++) {
        held.clock.now += SLOW_RETRY_MS;
        m.frames();
      }
      expect(held.reads.count, settle).toBe(before);
      vi.unstubAllGlobals();
    }
  });

  it('quilles: qui attend son écran le voit, et peut laisser tomber', () => {
    const held = heldLot();
    const duo = skittlesDuo([screenLot, held.lot]);
    const guest = duo.screens[1];
    duo.turns(2);
    duo.start();
    duo.turns(3);
    expect(sign(guest), 'pas de clignotement').toBe('');
    duo.turns(9);
    expect(sign(guest)).toContain(TEXTS.notices.screen.waiting);
    expect(sign(duo.screens[0]), 'pas chez l’autre').toBe('');
    guest.key('Backspace');
    duo.turns(3);
    expect(duo.purses()).toEqual([500, 301]);
    expect(sign(guest)).toBe('');
  });

  it('ES01: il a marché en attendant: l’écran venu, chacun est à la ligne', async () => {
    const held = heldLot();
    const duo = skittlesDuo([screenLot, held.lot]);
    duo.turns(2);
    duo.start();
    duo.turns(3);
    expect(duo.screens[1].ui.capturing(), 'il tient sa place en attendant').toBe(true);
    const places = duo.sim.world.players.map(({ body }) => ({ x: body.x, y: body.y }));
    duo.sim.world.players[1].body.x += 4;
    duo.sim.world.players[0].body.y += 3;
    await held.arrive();
    duo.turns(4);
    expect(duo.sim.world.players.map(({ body }) => ({ x: body.x, y: body.y }))).toEqual(places);
  });

  it('ES02: invité sans écran: l’invitation se dit, avec ce qu’il faut faire', async () => {
    const held = heldLot();
    const duo = skittlesDuo([screenLot, held.lot]);
    duo.turns(2);
    duo.play(0, { type: 'skittles_start', game: 'quilles-essai', pair: true });
    duo.turn();
    const text = duo.screens[1].notice();
    expect(text).toContain(`${duo.sim.world.players[0].name} lance une partie de quilles`);
    expect(text).toContain('Espace');
    expect(duo.screens[0].notice(), 'pas chez qui invite').not.toContain('lance une partie');
    // Un essai raté ne recouvre pas l'invitation.
    await held.fail();
    duo.turns(3);
    expect(duo.screens[1].notice()).toBe(text);
  });

  it('ES03: la carte de fin ne prend pas l’Espace tapé pour lancer', async () => {
    installDom();
    const sim = newSim(gameContent());
    const table = createSkittlesTable(sim.content, () => 0);
    const down = new Set<string>();
    const m = machine(sim, 0, screenLot, new Keys(), {
      table,
      input: {
        isDown: (action) => down.has(action),
        keysOf: () => [],
        pointer: { x: 0, y: 0, left: false },
      },
    });
    m.frames(2);
    m.emit(started([0, 1]));
    m.frames(2);
    m.emit(ended);
    m.frames();
    down.add('act');
    m.frames(15);
    expect(intents(m, 'skittles_start')).toEqual([]);
    expect(m.shows('.lpl-quilles-carte')).toBe(true);
    down.clear();
    m.frames(2);
    down.add('act');
    m.frames(2);
    expect(intents(m, 'skittles_start')).toHaveLength(1);
    await Promise.resolve();
  });

  it('ES04: boule partie avant de savoir: l’autre voit quand même l’attente, et le prix d’y renoncer', () => {
    const held = heldLot();
    const duo = skittlesDuo([screenLot, held.lot]);
    duo.turns(2);
    duo.start();
    duo.play(0, THROW);
    duo.turns(12);
    expect(duo.tables[0].waiting()).toBe(1);
    expect(duo.screens[0].root.querySelector('.lpl-quilles-consigne')?.textContent).toContain(
      'Ça arrive chez',
    );
    expect(sign(duo.screens[1])).toContain('ta mise reste en jeu');
  });

  it('ET01: le joueur attendu sort après la première boule: celui qui reste lance la suite', async () => {
    for (const gone of ['renonce', 'lot perdu'] as const) {
      const held = heldLot();
      const down = new Set<string>();
      const duo = skittlesDuo([screenLot, held.lot], undefined, new Set(), down);
      const [host, guest] = duo.screens;
      const says = (): string =>
        host.root.querySelector('.lpl-quilles-consigne')?.textContent ?? '';
      duo.turns(2);
      duo.start();
      duo.play(0, THROW);
      duo.turns(12);
      expect(says(), gone).toContain('Ça arrive chez');
      if (gone === 'renonce') guest.key('Backspace');
      else await held.lose(duo.turn);
      duo.turns(3);
      expect(matchOf(duo.sim.world)?.present, gone).toEqual([true, false]);
      expect(matchOf(duo.sim.world)?.waiting, gone).toEqual([false, false]);
      expect(duo.tables[0].waiting(), gone).toBeNull();
      expect(says(), gone).not.toContain('Ça arrive');
      expect(says(), 'le départ se dit').toContain(duo.sim.world.players[1].name);
      // La boule d'avant finit de rouler, chez l'hôte comme à l'écran.
      wait(duo.sim, 12);
      duo.turns(300);
      expect(duo.tables[0].ball(), gone).toBe(1);
      down.add('act');
      duo.turns(8);
      down.clear();
      duo.turns(3);
      expect(duo.tables[0].ball(), `${gone}: deuxième boule partie`).toBe(2);
      vi.unstubAllGlobals();
    }
  });

  it('ET02: partie arrêtée pendant qu’on dose: après « Rejouer », rien ne part tout seul', () => {
    installDom();
    const sim = newSim(gameContent());
    const table = createSkittlesTable(sim.content, () => 0);
    const down = new Set<string>();
    const m = machine(sim, 0, screenLot, new Keys(), {
      table,
      input: {
        isDown: (action) => down.has(action),
        keysOf: () => [],
        pointer: { x: 0, y: 0, left: false },
      },
    });
    m.frames(2);
    m.emit(started([0, 1]));
    m.frames(3);
    down.add('act');
    m.frames(6);
    expect(table.gauge(), 'il dose').not.toBeNull();
    m.emit(ended);
    m.frames(2);
    down.clear();
    m.frames(20);
    down.add('act');
    m.frames();
    expect(intents(m, 'skittles_start'), 'Rejouer').toHaveLength(1);
    m.emit(started([0, 1]));
    m.frames(2);
    down.clear();
    m.frames(5);
    expect(intents(m, 'skittles_throw'), 'aucune boule').toEqual([]);
    expect(table.gauge()).toBeNull();
    // Une vraie boule, elle, part.
    down.add('act');
    m.frames(6);
    down.clear();
    m.frames(2);
    expect(intents(m, 'skittles_throw')).toHaveLength(1);
  });

  it('ET02: une partie qui enchaîne sans une image entre les deux ne garde pas la jauge non plus', () => {
    installDom();
    const sim = newSim(gameContent());
    const table = createSkittlesTable(sim.content, () => 0);
    const down = new Set<string>();
    const m = machine(sim, 0, screenLot, new Keys(), {
      table,
      input: {
        isDown: (action) => down.has(action),
        keysOf: () => [],
        pointer: { x: 0, y: 0, left: false },
      },
    });
    m.frames(2);
    m.emit(started([0, 1]));
    m.frames(3);
    down.add('act');
    m.frames(6);
    m.emit(ended, started([0, 1]));
    m.frames(2);
    down.clear();
    m.frames(3);
    expect(intents(m, 'skittles_throw')).toEqual([]);
  });

  it('ET03: dernier à renoncer sans avoir vu son écran: un avis, la caméra rendue, pas de carte en retard', async () => {
    const held = heldLot();
    const down = new Set<string>();
    const duo = skittlesDuo([screenLot, held.lot], undefined, new Set(), down);
    const guest = duo.screens[1];
    duo.turns(2);
    duo.start();
    duo.play(0, THROW);
    duo.turns(12);
    down.add('back');
    duo.turns(2);
    down.clear();
    expect(matchOf(duo.sim.world)?.present).toEqual([false, true]);
    guest.key('Backspace');
    duo.turns(3);
    expect(matchOf(duo.sim.world)).toBeNull();
    expect(duo.tables[1].holdsCamera(1), 'caméra rendue').toBe(false);
    expect(guest.notice()).not.toBe('');
    await held.arrive();
    duo.turns(14);
    expect(guest.root.querySelector('.lpl-quilles-carte')?.textContent ?? '').toBe('');
    expect(guest.ui.capturing()).toBe(false);
  });

  /** Une machine dont l'écran est là, et les touches qu'elle tient. */
  function alone(): { m: Machine; table: SkittlesTable; down: Set<string> } {
    installDom();
    const sim = newSim(gameContent());
    const table = createSkittlesTable(sim.content, () => 0);
    const down = new Set<string>();
    const m = machine(sim, 0, screenLot, new Keys(), {
      table,
      input: {
        isDown: (action) => down.has(action),
        keysOf: (action) => (action === 'act' ? ['Space'] : []),
        pointer: { x: 0, y: 0, left: false },
      },
    });
    m.frames(2);
    return { m, table, down };
  }
  const consigne = (m: Machine): string =>
    m.root.querySelector('.lpl-quilles-consigne')?.textContent ?? '';
  const PAUSED = { type: 'session_paused', reason: 'link' } as unknown as GameEvent;

  it('EU01: une pause pendant le dosage ne lance rien à la reprise, et l’autre ne voit plus la jauge', () => {
    const { m, table, down } = alone();
    m.emit(started([0, 1]));
    m.frames(3);
    down.add('act');
    m.frames(12);
    expect(table.gauge(), 'il dose').not.toBeNull();
    const aims = (): Intent[] => intents(m, 'skittles_aim');
    expect(aims().at(-1)).not.toMatchObject({ gauge: null });
    m.emit(PAUSED);
    // Le SDK relâche tout à la pause.
    down.clear();
    m.frames(5);
    expect(intents(m, 'skittles_throw')).toEqual([]);
    expect(aims().at(-1), 'jauge retombée chez le guetteur').toMatchObject({ gauge: null });
    down.add('act');
    m.frames(6);
    down.clear();
    m.frames(2);
    expect(intents(m, 'skittles_throw'), 'une vraie boule part').toHaveLength(1);
  });

  it('la fenêtre perd le focus pendant le dosage: rien ne part, la jauge retombe chez les deux', () => {
    const { m, table, down } = alone();
    m.emit(started([0, 1]));
    m.frames(3);
    down.add('act');
    m.frames(12);
    expect(table.gauge(), 'il dose').not.toBeNull();
    const aims = (): Intent[] => intents(m, 'skittles_aim');
    expect(aims().at(-1)).not.toMatchObject({ gauge: null });
    // Alt+Tab: le SDK relâche tout, puis la page l'apprend (ou l'inverse).
    down.clear();
    m.keys.dispatchEvent(new Event('blur'));
    m.frames(5);
    expect(intents(m, 'skittles_throw')).toEqual([]);
    expect(table.gauge()).toBeNull();
    expect(aims().at(-1), 'jauge retombée chez le guetteur').toMatchObject({ gauge: null });
    down.add('act');
    m.frames(6);
    down.clear();
    m.frames(2);
    expect(intents(m, 'skittles_throw'), 'une vraie boule part').toHaveLength(1);
  });

  it('EX01: touches relâchées par Duo (carnet de séance, pause en retard): la boule ne part pas', () => {
    const { m, table, down } = alone();
    const real = (type: 'keydown' | 'keyup'): void => {
      if (type === 'keydown') down.add('act');
      else down.delete('act');
      m.keys.dispatchEvent(new KeyboardEvent(type, { code: 'Space' }));
    };
    m.emit(started([0, 1]));
    m.frames(3);
    real('keydown');
    m.frames(12);
    expect(table.gauge(), 'il dose').not.toBeNull();
    // Ctrl+N: le SDK relâche tout, sans touche levée, ni pause, ni perte de focus.
    down.clear();
    m.frames(5);
    expect(intents(m, 'skittles_throw')).toEqual([]);
    expect(table.gauge()).toBeNull();
    // La touche levée plus tard, sous le carnet, ne lance rien non plus.
    m.keys.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
    m.frames(3);
    expect(intents(m, 'skittles_throw')).toEqual([]);
    real('keydown');
    m.frames(6);
    real('keyup');
    m.frames(2);
    expect(intents(m, 'skittles_throw'), 'une vraie boule part').toHaveLength(1);
  });

  const rolledBall = (ball: number): GameEvent =>
    ({
      ...{ type: 'skittles_rolled', game: 'quilles-de-la-halte', ball, player: ball % 2 },
      ...{ announced: null, aimTenths: 0, spin: 0, forceMilli: 700, fallenMask: 1, points: 1 },
      ...{ total: ball + 1, special: [] },
    }) as unknown as GameEvent;
  const announcedPin = (player: 0 | 1, pin: string | null): GameEvent =>
    ({ type: 'skittles_announced', player, pin }) as unknown as GameEvent;

  it('EX02: annoncer, changer ou retirer son annonce se lit, chez les deux, boule en route ou non', () => {
    const { m, table, down } = alone();
    m.emit(started([1, 0]));
    m.frames(3);
    const tap = (action: string): void => {
      down.add(action);
      m.frames(1);
      down.delete(action);
      m.frames(1);
    };
    // Guetteur: il choisit pendant que rien ne roule, puis fait le tour jusqu'à « aucune ».
    tap('up');
    expect(consigne(m)).toMatch(/^Annoncée: quille /);
    tap('down');
    expect(consigne(m)).toBe('Aucune annonce');
    // L'annonce de l'autre se lit aussi, même pendant que la boule roule.
    m.emit(rolledBall(0));
    m.frames(2);
    expect(table.ready(), 'elle roule encore').toBe(false);
    m.emit(announcedPin(1, '3'));
    m.frames();
    expect(consigne(m)).toBe('Annoncée: quille devant à droite');
  });

  it('EZ03: deux appuis, ou une touche reprise par répétition: Ctrl+N ne lance pas non plus', () => {
    for (const cas of ['deux appuis', 'répétition'] as const) {
      const { m, table, down } = alone();
      const touche = (type: 'keydown' | 'keyup', repeat = false): void => {
        m.keys.dispatchEvent(new KeyboardEvent(type, { code: 'Space', repeat }));
      };
      const souris = (type: string): void => {
        m.keys.dispatchEvent(Object.assign(new Event(type), { button: 0 }));
      };
      m.emit(started([0, 1]));
      m.frames(3);
      if (cas === 'répétition') {
        // Tenue, vidée par Duo, puis reprise par le clavier qui répète.
        down.add('act');
        touche('keydown');
        m.frames(3);
        down.clear();
        m.frames(2);
        down.add('act');
        touche('keydown', true);
      } else {
        down.add('act');
        touche('keydown');
        m.frames(6);
        // Un clic fait et levé pendant qu'Espace dose.
        souris('pointerdown');
        souris('pointerup');
      }
      m.frames(6);
      down.clear();
      m.frames(5);
      expect(intents(m, 'skittles_throw'), cas).toEqual([]);
      expect(table.gauge(), cas).toBeNull();
      touche('keyup');
      m.frames(2);
      down.add('act');
      touche('keydown');
      m.frames(6);
      down.clear();
      touche('keyup');
      m.frames(2);
      expect(intents(m, 'skittles_throw'), `${cas}: une vraie boule part`).toHaveLength(1);
      vi.unstubAllGlobals();
    }
  });

  /** Ctrl+N: le carnet de séance prend le clavier dans la même page. */
  const carnet = (): Event =>
    Object.defineProperty(new Event('focusin'), 'target', {
      value: document.createElement('textarea'),
    });

  it('FA05, FA06: Espace levé dans le carnet de séance, la souris dose; le lancer perdu se dit', () => {
    const { m, table, down } = alone();
    m.emit(started([0, 1]));
    m.frames(3);
    down.add('act');
    m.keys.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    m.frames(12);
    expect(table.gauge(), 'il dose').not.toBeNull();
    // Duo vide les actions, puis la note prend le clavier: la levée d'Espace n'arrive jamais.
    down.clear();
    m.keys.dispatchEvent(carnet());
    m.frames(3);
    expect(intents(m, 'skittles_throw')).toEqual([]);
    expect(consigne(m)).toBe('Lancer annulé: dose de nouveau');
    down.add('click');
    m.keys.dispatchEvent(Object.assign(new Event('pointerdown'), { button: 0 }));
    m.frames(6);
    expect(table.gauge(), 'la souris dose').not.toBeNull();
    down.clear();
    m.keys.dispatchEvent(Object.assign(new Event('pointerup'), { button: 0 }));
    m.frames(2);
    expect(intents(m, 'skittles_throw')).toHaveLength(1);
  });

  it('FC01, FC03: le clic qui ramène dans la fenêtre ne lance rien, et « Lancer annulé » se lit au retour', () => {
    const { m, table, down } = alone();
    const bouton = (type: 'pointerdown' | 'pointerup'): void => {
      if (type === 'pointerdown') down.add('click');
      else down.delete('click');
      m.keys.dispatchEvent(Object.assign(new Event(type), { button: 0 }));
    };
    const fenetre = (on: boolean): void => {
      Object.assign(document, { focused: on });
      m.keys.dispatchEvent(new Event(on ? 'focus' : 'blur'));
    };
    m.emit(started([0, 1]));
    m.frames(3);
    down.add('act');
    m.keys.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    m.frames(12);
    down.clear();
    fenetre(false);
    m.frames(30 * 20);
    fenetre(true);
    bouton('pointerdown');
    m.frames(3);
    expect(table.gauge(), 'le clic du retour ne dose pas').toBeNull();
    bouton('pointerup');
    m.frames(2);
    expect(intents(m, 'skittles_throw')).toEqual([]);
    expect(m.shows('.lpl-quilles-consigne')).toBe(true);
    expect(consigne(m)).toBe('Lancer annulé: dose de nouveau');
    m.frames(15);
    bouton('pointerdown');
    m.frames(6);
    expect(table.gauge(), 'le clic suivant dose').not.toBeNull();
    bouton('pointerup');
    m.frames(2);
    expect(intents(m, 'skittles_throw')).toHaveLength(1);
  });

  it('FF07: l’annonce du guetteur n’écrase pas « Lancer annulé », elle se lit après', () => {
    const { m, down } = alone();
    m.emit(started([0, 1]));
    m.frames(3);
    down.add('act');
    m.keys.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    m.frames(12);
    down.clear();
    m.keys.dispatchEvent(new Event('blur'));
    m.emit(announcedPin(1, '3'));
    m.frames(2);
    expect(consigne(m)).toBe('Lancer annulé: dose de nouveau');
    m.frames(30 * 8);
    expect(consigne(m)).toBe('Annoncée: quille devant à droite');
  });

  it('FH05: au retour du lanceur, l’annonce du guetteur n’attend que le temps de lire « Lancer annulé »', () => {
    const { m, down } = alone();
    m.emit(started([0, 1]));
    m.frames(3);
    down.add('act');
    m.keys.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    m.frames(12);
    down.clear();
    Object.assign(document, { focused: false });
    m.keys.dispatchEvent(new Event('blur'));
    m.emit(announcedPin(1, '3'));
    m.frames(30 * 20);
    expect(consigne(m), 'il attend le retour').toBe('Lancer annulé: dose de nouveau');
    Object.assign(document, { focused: true });
    m.frames(30);
    expect(consigne(m), 'une seconde après').toBe('Lancer annulé: dose de nouveau');
    m.frames(45);
    expect(consigne(m)).toBe('Annoncée: quille devant à droite');
  });

  it.each([0, 1])(
    'FH05: une annonce déjà affichée quand le lancer se perd revient après, %i autre en attente',
    (more) => {
      const { m, down } = alone();
      m.emit(started([0, 1]));
      m.frames(3);
      down.add('act');
      m.keys.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
      m.frames(12);
      m.emit(announcedPin(1, '3'));
      m.frames(6);
      expect(consigne(m)).toBe('Annoncée: quille devant à droite');
      down.clear();
      m.keys.dispatchEvent(new Event('blur'));
      m.frames(3);
      expect(consigne(m)).toBe('Lancer annulé: dose de nouveau');
      // Retirée entre-temps: c'est la dernière nouvelle qui se lit.
      if (more > 0) m.emit(announcedPin(1, null));
      m.frames(75);
      expect(consigne(m)).toBe(more > 0 ? 'Aucune annonce' : 'Annoncée: quille devant à droite');
      m.frames(30 * 7);
      expect(m.shows('.lpl-quilles-consigne'), 'une fois').toBe(false);
    },
  );

  it('pause pendant le dosage: « Lancer annulé » se dit aussi', () => {
    const { m, down } = alone();
    m.emit(started([0, 1]));
    m.frames(3);
    down.add('act');
    m.frames(12);
    m.emit(PAUSED);
    down.clear();
    m.frames(2);
    expect(consigne(m)).toBe('Lancer annulé: dose de nouveau');
  });

  it('FC01: un clic dans la note du carnet de séance ne lance rien non plus', () => {
    const { m, table, down } = alone();
    m.emit(started([0, 1]));
    m.frames(3);
    const note = document.createElement('textarea');
    Object.assign(document, { activeElement: note });
    m.keys.dispatchEvent(carnet());
    m.frames(30);
    down.add('click');
    m.keys.dispatchEvent(Object.assign(new Event('pointerdown'), { button: 0 }));
    m.frames(6);
    expect(table.gauge()).toBeNull();
    down.delete('click');
    m.keys.dispatchEvent(Object.assign(new Event('pointerup'), { button: 0 }));
    m.frames(2);
    expect(intents(m, 'skittles_throw')).toEqual([]);
  });

  /** Seul sur la planche, le pointeur sur une quille annonçable. */
  function surUneQuille(): ReturnType<typeof alone> {
    installDom();
    const sim = newSim(gameContent());
    const table = createSkittlesTable(sim.content, () => 0);
    const down = new Set<string>();
    const pointer = { x: 0, y: 0, left: false };
    const m = machine(
      sim,
      0,
      screenLot,
      new Keys(),
      {
        table,
        input: {
          isDown: (action) => down.has(action),
          keysOf: (action) => (action === 'act' ? ['Space'] : []),
          pointer,
        },
      },
      false,
      (x, y) => ({ x: x * 100, y: y * 100 }),
    );
    m.frames(2);
    m.emit(started([0, null]));
    m.frames(3);
    const game = table.game;
    const pin = game?.pins.layout.find((p) => game.scoring.announceable.includes(p.id));
    if (game === null || pin === undefined) throw new Error('aucune quille à annoncer');
    const at = laneToWorld(game, pin.u, pin.v);
    Object.assign(pointer, { x: at.x * 100, y: at.y * 100 });
    return { m, table, down };
  }

  it('FA06: en solo, relâcher Espace pendant qu’on clique une quille lance la boule', () => {
    const { m, table, down } = surUneQuille();
    down.add('act');
    m.keys.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    m.frames(12);
    down.add('click');
    m.keys.dispatchEvent(Object.assign(new Event('pointerdown'), { button: 0 }));
    m.frames(2);
    expect(table.announced(), 'le clic annonce').toBeGreaterThanOrEqual(0);
    expect(table.gauge(), 'il dose toujours').not.toBeNull();
    down.delete('act');
    m.keys.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
    m.frames(2);
    expect(intents(m, 'skittles_throw')).toHaveLength(1);
  });

  it('EX02, EZ01: le clic annonce une quille et le dit, la reprend, et plus rien après la dernière boule', () => {
    const { m, table, down } = surUneQuille();
    const clic = (): void => {
      down.add('click');
      m.frames(1);
      down.delete('click');
      m.frames(1);
    };
    const annonces = (): Intent[] => intents(m, 'skittles_announce');
    clic();
    expect(annonces()).toHaveLength(1);
    expect(consigne(m)).toMatch(/^Annoncée: quille /);
    clic();
    expect(annonces().at(-1)).toMatchObject({ pin: null });
    expect(consigne(m)).toBe('Aucune annonce');
    const balls = table.game?.balls ?? 0;
    for (let ball = 0; ball < balls; ball++)
      m.emit({ ...rolledBall(ball), player: 0 } as GameEvent);
    clic();
    expect(annonces()).toHaveLength(2);
  });

  it('EZ01: après la dernière boule, plus rien à annoncer', () => {
    const { m, table, down } = alone();
    // Un nombre pair de boules: à la suivante, qui n'existe pas, il serait guetteur.
    m.emit(started([1, 0]));
    const balls = table.game?.balls ?? 0;
    for (let ball = 0; ball < balls; ball++) m.emit(rolledBall(ball));
    m.frames(3);
    down.add('up');
    m.frames(2);
    expect(intents(m, 'skittles_announce')).toEqual([]);
    expect(table.announced()).toBe(-1);
    expect(consigne(m)).not.toContain('Annoncée');
    expect(m.root.querySelector('.lpl-quilles-touches')?.textContent).not.toContain('annoncer');
  });

  it('EZ04: l’écho en retard de sa propre annonce ne ramène pas le choix en arrière', () => {
    const { m, table, down } = alone();
    m.emit(started([1, 0]));
    m.frames(3);
    const tap = (): number => {
      down.add('up');
      m.frames(1);
      down.clear();
      m.frames(1);
      return table.announced();
    };
    const pins = [tap(), tap(), tap()];
    expect(new Set(pins).size).toBe(3);
    const ids = pins.map((pin) => table.game?.pins.layout[pin]?.id ?? '');
    for (const id of ids) {
      m.emit(announcedPin(0, id));
      expect(table.announced(), `écho de ${id}`).toBe(pins[2]);
    }
    // Sans choix en attente, ce que dit l'hôte s'applique.
    m.emit(announcedPin(0, null));
    expect(table.announced()).toBe(-1);
  });

  it('EX03: le lanceur sort, l’annonce de celui qui reste tient, chez l’hôte comme à l’écran', () => {
    const duo = skittlesDuo([screenLot, screenLot]);
    duo.turns(2);
    duo.start();
    duo.turns(2);
    duo.play(0, THROW);
    wait(duo.sim, 12);
    duo.turns(300);
    // Boule 2: l'invité lance, l'hôte annonce, puis l'invité sort.
    duo.play(0, { type: 'skittles_announce', pin: '3' });
    const index = duo.tables[0].announced();
    expect(index).toBeGreaterThanOrEqual(0);
    duo.play(1, { type: 'skittles_quit' });
    duo.turns(2);
    expect(matchOf(duo.sim.world)?.present).toEqual([true, false]);
    expect(matchOf(duo.sim.world)?.announced).toBe(index);
    expect(duo.tables[0].announced()).toBe(index);
  });

  it('EX04: boule lâchée au moment où l’autre quitte: elle revient sur la ligne', () => {
    const { m, table } = alone();
    m.emit(started([0, 1]));
    m.frames();
    table.localThrow({ aimTenths: 0, spin: 0, forceMilli: 700 });
    expect(table.show()).not.toBeNull();
    m.emit(ended);
    m.frames(2);
    expect(table.show()).toBeNull();
    expect(table.ready()).toBe(true);
  });

  it('EX06: la consigne en attente ne survit pas à la partie', () => {
    const { m } = alone();
    m.emit({ ...started([0, 1]), honor: true } as unknown as GameEvent);
    m.frames(3);
    expect(consigne(m)).toContain('sonne creux');
    m.emit(ended);
    m.frames(20);
    m.key('Backspace');
    m.emit(started([0, 1]));
    m.frames(3);
    expect(consigne(m), 'tronc regarni').not.toContain('sonne creux');
    m.emit(ended, {
      type: 'skittles_invited',
      game: 'quilles-de-la-halte',
      by: 1,
      seconds: 60,
    } as unknown as GameEvent);
    m.frames(2);
    expect(m.shows('.lpl-quilles-consigne')).toBe(false);
  });

  it('EU03: le guetteur sorti emporte son annonce', () => {
    const { m, table } = alone();
    m.emit(started([0, 1]));
    m.emit({ type: 'skittles_announced', player: 1, pin: '3' } as unknown as GameEvent);
    expect(table.announced()).toBeGreaterThanOrEqual(0);
    m.emit({ type: 'skittles_left', game: 'quilles-de-la-halte', player: 1 } as never);
    expect(table.announced()).toBe(-1);
  });

  it('EU04: sorti pendant la dernière boule, l’autre ne lit pas qu’il finit les boules', () => {
    const { m, table } = alone();
    const left = { type: 'skittles_left', game: 'quilles-de-la-halte', player: 1 } as never;
    const rolled = (ball: number): GameEvent =>
      ({
        ...{ type: 'skittles_rolled', game: 'quilles-de-la-halte', ball, player: ball % 2 },
        ...{ announced: null, aimTenths: 0, spin: 0, forceMilli: 700, fallenMask: 1, points: 1 },
        ...{ total: ball + 1, special: [] },
      }) as unknown as GameEvent;
    m.emit(started([0, 1]), rolled(0), left);
    m.frames();
    expect(consigne(m)).toContain('tu finis les boules');
    m.emit(started([0, 1]));
    const balls = table.game?.balls ?? 0;
    for (let ball = 0; ball < balls; ball++) m.emit(rolled(ball));
    m.emit(left);
    m.frames();
    expect(consigne(m)).toContain('a quitté la partie');
    expect(consigne(m)).not.toContain('tu finis');
  });

  it('EU05: le tronc vide se lit d’abord, la consigne du rôle ensuite', () => {
    const { m } = alone();
    m.emit({ ...started([0, 1]), honor: true } as unknown as GameEvent);
    m.frames(3);
    expect(consigne(m)).toContain('Le tronc sonne creux');
    m.frames(220);
    expect(consigne(m)).not.toContain('sonne creux');
    expect(consigne(m)).not.toBe('');
    expect(m.shows('.lpl-quilles-consigne')).toBe(true);
  });

  it('EU06: renoncer juste quand l’écran arrive: un avis, et pas de carte de fin plus loin', async () => {
    const held = heldLot();
    const duo = skittlesDuo([screenLot, held.lot]);
    const guest = duo.screens[1];
    duo.turns(2);
    duo.start();
    duo.play(0, THROW);
    duo.turns(12);
    // Il renonce; l'écran arrive avant que l'hôte n'ait répondu.
    guest.key('Backspace');
    const quit = guest.sent.splice(0);
    await held.arrive();
    guest.frames(2);
    guest.sent.splice(0);
    duo.play(1, ...quit);
    duo.turns(2);
    expect(matchOf(duo.sim.world)?.present).toEqual([true, false]);
    expect(guest.notice()).toBe(SAYS.leftStaked);
    duo.tell([FINISHED]);
    duo.turns(3);
    expect(guest.ui.capturing()).toBe(false);
    expect(duo.tables[1].holdsCamera(1)).toBe(false);
    expect(guest.notice()).toContain('1,50');
    // La partie suivante, elle, a sa carte.
    duo.tell([started([0, 1]), FINISHED]);
    duo.turns(2);
    expect(guest.ui.capturing()).toBe(true);
  });

  it('ES05, ES06: à l’arrivée de l’écran, Retour quitte tout de suite, et nul ne s’attend soi-même', async () => {
    const held = heldLot();
    const down = new Set<string>();
    const duo = skittlesDuo([screenLot, held.lot], [500, 301], down);
    duo.turns(2);
    duo.start();
    duo.turns(3);
    await held.arrive();
    const guest = duo.screens[1];
    guest.frames();
    // Le verdict de l'hôte n'est pas encore revenu: sa table le dit toujours attendu.
    expect(duo.tables[1].waiting()).toBe(1);
    const own = guest.root.querySelector('.lpl-quilles-consigne');
    expect(own?.textContent).not.toContain('Ça arrive');
    down.add('back');
    duo.turns(2);
    expect(duo.purses()).toEqual([500, 301]);
  });

  it('ER04: Duo quitté avant la première boule: la reprise rend les mises, une fois', () => {
    const resume = (duo: ReturnType<typeof skittlesDuo>): ReturnType<typeof newSim>['world'] => {
      const { dataSchema, data } = snapshotOf(duo.sim.world, duo.sim.content);
      const loaded = { dataSchema, data: JSON.parse(JSON.stringify(data)) as unknown };
      const restored = restoreWorld(duo.sim.content, loaded, MEMBERS);
      if (!restored.ok) throw new Error(restored.reason);
      return restored.world;
    };
    const held = heldLot();
    const duo = skittlesDuo([screenLot, held.lot]);
    const game = duo.sim.content.places['essai-gare']?.games['quilles-essai'];
    if (game === undefined) throw new Error('jeu factice absent');
    const till = duo.till();
    duo.turns(2);
    duo.start();
    duo.turns(2);
    expect(duo.purses()).toEqual([400, 201]);
    const world = resume(duo);
    expect(world.players.map((p) => p.money)).toEqual([500, 301]);
    expect(tillOf(world, game)).toBe(till);
    // Reprise de nouveau, sans rejouer: rien de plus.
    duo.sim.world.players[0].money = 400;
    const again = restoreWorld(
      duo.sim.content,
      {
        ...snapshotOf(world, duo.sim.content),
        data: JSON.parse(JSON.stringify(world)) as unknown,
      },
      MEMBERS,
    );
    if (!again.ok) throw new Error(again.reason);
    expect(again.world.players.map((p) => p.money)).toEqual([500, 301]);
    vi.unstubAllGlobals();

    // Première boule partie: la partie est perdue avec ses mises, comme avant.
    const other = skittlesDuo([screenLot, screenLot]);
    other.turns(2);
    other.start();
    other.play(0, THROW);
    expect(resume(other).players.map((p) => p.money)).toEqual([400, 201]);
  });

  it('ER05: invitation laissée sans réponse, l’autre joue seul: plus rien ne se charge', async () => {
    const { m, held } = await lostAtSkittles();
    m.emit({
      type: 'skittles_invited',
      game: 'quilles-de-la-halte',
      by: 1,
      seconds: 60,
    } as unknown as GameEvent);
    await lost(m, held);
    m.emit(started([1, null]));
    m.frames(2);
    const before = held.reads.count;
    for (let i = 0; i < 8; i++) {
      held.clock.now += SLOW_RETRY_MS;
      m.frames();
    }
    expect(held.reads.count).toBe(before);
  });

  it('la première boule attend l’écran de l’autre: cela se lit, puis la partie commence', async () => {
    for (const without of [0, 1] as const) {
      const held = heldLot();
      const mate = without === 0 ? 1 : 0;
      const duo = skittlesDuo(without === 0 ? [held.lot, screenLot] : [screenLot, held.lot]);
      const thrower = 0;
      duo.turns(2);
      duo.start();
      duo.turns(3);
      const sign = (): string =>
        duo.screens[mate].root.querySelector('.lpl-quilles-consigne')?.textContent ?? '';
      const awaited = duo.sim.world.players[without].name;
      expect(sign(), String(without)).toBe(`Ça arrive chez ${awaited}…`);
      expect(duo.tables[mate].waiting()).toBe(without);
      // Une boule lâchée au même instant n'est ni perdue ni jouée: elle part avec l'écran.
      duo.play(thrower, THROW);
      duo.turns(3);
      expect(matchOf(duo.sim.world)?.ball).toBe(0);
      await held.arrive();
      duo.turns(4);
      expect(sign()).not.toContain('Ça arrive');
      expect(duo.tables[mate].waiting()).toBeNull();
      expect(matchOf(duo.sim.world)?.ball).toBe(1);
      expect(duo.purses()).toEqual([400, 201]);
      vi.unstubAllGlobals();
    }
  });

  it('l’écran qui n’arrive jamais: la partie attendue s’arrête, tout est rendu', async () => {
    const held = heldLot();
    const duo = skittlesDuo([screenLot, held.lot]);
    const till = duo.till();
    duo.turns(2);
    duo.start();
    duo.turns(2);
    duo.play(0, THROW);
    await held.lose(duo.turn);
    duo.turns(5);
    expect(duo.ended).toHaveLength(1);
    expect(duo.purses()).toEqual([500, 301]);
    expect(duo.till()).toBe(till);
    expect(duo.tables[0].waiting()).toBeNull();
  });

  it('écran des quilles à peine arrivé: un Espace déjà en route ne rejoint ni ne relance', async () => {
    installDom();
    const sim = newSim(gameContent());
    const table = createSkittlesTable(sim.content, () => 0);
    const down = new Set<string>();
    const held = heldLot();
    const m = machine(sim, 0, held.lot, new Keys(), {
      table,
      input: {
        isDown: (action) => down.has(action),
        keysOf: () => [],
        pointer: { x: 0, y: 0, left: false },
      },
    });
    m.frames(2);
    m.emit({
      type: 'skittles_invited',
      game: 'quilles-de-la-halte',
      by: 1,
      seconds: 60,
    } as unknown as GameEvent);
    m.frames(2);
    await held.arrive();
    m.frames();
    expect(m.shows('.lpl-quilles-invitation')).toBe(true);
    down.add('act');
    m.frames(12);
    expect(intents(m, 'skittles_join')).toEqual([]);
    down.clear();
    m.frames(2);
    down.add('act');
    m.frames(2);
    expect(intents(m, 'skittles_join')).toHaveLength(1);
  });

  it('EP01: une invitation tombée ne fait plus rien charger', async () => {
    const { m, held } = await lostAtSkittles();
    m.emit({
      type: 'skittles_invited',
      game: 'quilles-de-la-halte',
      by: 1,
      seconds: 60,
    } as unknown as GameEvent);
    m.frames();
    await held.lose(() => {
      m.frames();
    });
    m.emit({ type: 'refused', player: 0, reason: 'gone', target: null });
    m.frames(2);
    const before = held.reads.count;
    for (let i = 0; i < 8; i++) {
      held.clock.now += SLOW_RETRY_MS;
      m.frames();
    }
    expect(held.reads.count).toBe(before);
  });

  it('EQ04: l’air joué par l’autre est fini, plus rien ne se charge', async () => {
    installDom();
    const held = heldLot();
    const m = machine(newSim(kitchenContent), 0, held.lot);
    m.frames(2);
    await lost(m, held);
    m.emit({ type: 'music_started', voices: [null, 'solo'] } as unknown as GameEvent);
    await lost(m, held);
    const during = held.reads.count;
    held.clock.now += SLOW_RETRY_MS;
    m.frames();
    expect(held.reads.count, 'pendant l’air, on essaie encore').toBe(during + 1);
    await held.fail();
    m.emit({ type: 'music_finished', results: [null, null] } as unknown as GameEvent);
    m.frames();
    const before = held.reads.count;
    for (let i = 0; i < 8; i++) {
      held.clock.now += SLOW_RETRY_MS;
      m.frames();
    }
    expect(held.reads.count).toBe(before);
  });

  it('EP01: un avis de rue trop vieux ne se dit plus et ne fait plus rien charger', async () => {
    installDom();
    const held = heldLot();
    const m = machine(newSim(kitchenContent), 0, held.lot);
    m.frames(2);
    await lost(m, held);
    m.emit({ type: 'wish_noted', player: 1, item: 'pomme', on: true } as unknown as GameEvent);
    await lost(m, held);
    m.frames(Math.ceil(STALE_NOTICE_MS / 33) + 5);
    const before = held.reads.count;
    held.clock.now += SLOW_RETRY_MS;
    m.frames();
    expect(held.reads.count).toBe(before);
  });

  it('EP01: au-delà de 300 appels gardés, tout est oublié, et cela se dit', async () => {
    const { m, held } = await lostAtSkittles();
    m.emit(started([0, 1]));
    await lost(m, held);
    m.frames(200);
    expect(m.notice()).toBe('');
    for (let i = 0; i < 300; i++)
      m.emit({ type: 'skittles_line', game: 'quilles-de-la-halte' } as unknown as GameEvent);
    m.frames();
    expect(m.notice()).toContain(TEXTS.notices.screen.names.skittles);
    const before = held.reads.count;
    held.clock.now += SLOW_RETRY_MS;
    m.frames();
    expect(held.reads.count).toBe(before);
  });

  it('EA01: l’invitation reçue lot perdu paraît à son arrivée', async () => {
    const { m, held } = await lostAtSkittles();
    m.emit({
      type: 'skittles_invited',
      game: 'quilles-de-la-halte',
      by: 1,
      seconds: 60,
    } as unknown as GameEvent);
    m.frames();
    await held.arrive();
    m.frames(13);
    expect(m.shows('.lpl-quilles-invitation')).toBe(true);
  });

  it('EA03, ED02: nommé à l’épuisette sans écran, le joueur marche encore et le lot repart', async () => {
    installDom();
    const sim = newSim(gameContent());
    const held = heldLot();
    const m = machine(sim, 0, held.lot);
    m.frames(2);
    await lost(m, held);
    const before = held.reads.count;
    const place = sim.world.places[sim.world.common.place];
    if (place === undefined) throw new Error('lieu absent');
    place.fishing = {
      lines: [null, { pair: { netter: 0 } }],
      taken: [],
    } as unknown as NonNullable<typeof place.fishing>;
    m.frames(2);
    expect(m.ui.capturing()).toBe(false);
    expect(held.reads.count).toBe(before + 1);
    await held.fail();
    for (let i = 0; i < 2; i++) {
      held.clock.now += 3000;
      m.frames();
      await held.fail();
    }
    m.frames(2);
    expect(m.notice()).toContain(TEXTS.notices.screen.names.fishing);
  });
});

describe('écrans à la demande: ce que l’attente ne doit pas défaire', () => {
  it('EP03, ED03: l’éditeur jamais arrivé ne fait pas avancer le dialogue, et se redemande', () => {
    const sent: Intent[] = [];
    const state = { open: false, missed: false, asked: 0 };
    const page = {
      villager: 'controleur',
      node: 'photo',
      opens: 'character-editor',
    } as unknown as TalkView;
    const screens = createDialogueScreens(
      {
        'character-editor': {
          open: () => {
            state.open = true;
            state.missed = false;
            state.asked += 1;
            return true;
          },
          isOpen: () => state.open,
          missed: () => state.missed,
        },
      },
      () => page,
      (intent) => sent.push(intent),
    );
    screens.send({ type: 'talk_next' });
    state.open = false;
    state.missed = true;
    screens.frame();
    expect(sent).toEqual([]);
    screens.send({ type: 'talk_next' });
    expect(state.asked).toBe(2);
    state.open = false;
    screens.frame();
    expect(sent).toEqual([{ type: 'talk_next' }]);
  });

  it('EP03: dans le vrai dialogue, l’éditeur perdu laisse la réplique, la touche le redemande', async () => {
    installDom();
    // Le vrai lieu de départ: le train de nuit et son contrôleur.
    const content = loadContent(gameDataFiles());
    const sim = createSim(content, createWorld(content, SEED, MEMBERS));
    wait(sim, 0.5);
    let node: string | null = null;
    let villager = '';
    for (const dialogue of content.places[sim.world.common.place]?.dialogues ?? [])
      for (const [id, def] of Object.entries(dialogue.nodes))
        if (def.kind === 'line' && def.opens === 'character-editor') {
          node = id;
          villager = dialogue.villager;
        }
    if (node === null) throw new Error('aucune réplique n’ouvre l’éditeur');
    startTalk(contextOf(sim), 0, villager);
    for (let i = 0; i < 8 && sim.world.players[0].talk?.node !== node; i++)
      act(sim, 0, { type: 'talk_next' });
    const held = heldLot();
    const m = machine(sim, 0, held.lot);
    m.frames(200);
    m.key('Space');
    m.frames(20);
    m.key('Space');
    m.frames();
    await held.lose(() => {
      m.frames();
    });
    m.frames(3);
    expect(intents(m, 'talk_next')).toEqual([]);
    m.key('Space');
    m.frames();
    await held.arrive();
    m.frames(2);
    expect(m.shows('.lpl-ed')).toBe(true);
  });

  it('EP03: au début de la séance, l’éditeur attend son lot sans figer, puis s’ouvre', async () => {
    installDom();
    const sim = newSim(kitchenContent);
    remember(contextOf(sim), lookRevealedKey(0), true, 0);
    sim.world.players[0].look = null;
    const held = heldLot();
    const m = machine(sim, 0, held.lot, new Keys(), undefined, true);
    m.frames(2);
    await held.lose(() => {
      m.frames();
    });
    expect(m.ui.capturing()).toBe(false);
    held.clock.now += SLOW_RETRY_MS;
    m.frames();
    await held.arrive();
    m.frames(15);
    expect(m.shows('.lpl-ed')).toBe(true);
  });

  it('EP05: chantier en attente, l’avis d’une autre pièce se dit tout de suite', () => {
    installDom();
    const held = heldLot();
    const m = machine(newSim(kitchenContent), 0, held.lot);
    m.frames(2);
    m.emit({ type: 'worksite_opened', player: 0, housing: 'maison', room: 'chambre' } as GameEvent);
    m.emit({
      type: 'room_supplied',
      player: 1,
      housing: 'maison',
      room: 'cuisine',
      item: 'planche',
      count: 2,
    } as unknown as GameEvent);
    m.frames();
    expect(m.notice()).toContain('Planche');
  });

  it('ED05: le meneur ne lance pas l’air tant que l’autre attend son écran', async () => {
    installDom();
    const sim = newSim(gameContent());
    for (const player of sim.world.players) {
      player.toolbar[0] = { item: 'cornet', count: 1 };
      player.selected = 0;
    }
    giveEntry(contextOf(sim), 0, 'air-canon-de-la-repetition');
    const at = { id: 'pupitre', x: 20, y: 20 };
    for (const p of [0, 1] as const) Object.assign(sim.world.players[p].body, { x: 20, y: 20 });
    const held = heldLot();
    const guest = machine(sim, 1, held.lot);
    guest.frames(2);
    sitIn(contextOf(sim), 0, at);
    sim.events.length = 0;
    sitIn(contextOf(sim), 1, at);
    guest.emit(...sim.events);
    const go = (): readonly GameEvent[] =>
      act(sim, 0, { type: 'music_go', air: 'air-canon-de-la-repetition', startAtMs: 4000 });
    act(sim, 1, ...guest.sent.splice(0));
    expect(go()).toContainEqual(
      expect.objectContaining({ type: 'refused', player: 0, reason: 'partner-loading' }),
    );
    await held.arrive();
    guest.frames();
    act(sim, 1, ...guest.sent.splice(0));
    expect(go().some((e) => e.type === 'music_started')).toBe(true);
  });
});
