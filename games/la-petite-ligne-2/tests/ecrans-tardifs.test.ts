// Les douze écrans d'activité arrivent après la première image, dans un seul lot (ADR 0029). Ici le
// lot est tenu à la main: il tarde, il rate, il n'arrive que chez l'un des deux. Un écran demandé
// trop tôt s'ouvre quand même, aucune touche ne part ailleurs, un échec se dit et se retente un
// nombre borné de fois.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { createLot, RETRY_DELAYS_MS, type Lot } from '../src/interface/a-la-demande';
import { screenLot, type ScreenLot } from '../src/interface/ecrans-tardifs';
import { createInterface, type GameInterface, type InterfaceOptions } from '../src/interface/index';
import { TEXTS } from '../src/interface/textes';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { aimOf } from '../src/simulation/briques/visee';
import type { Intent } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { SIM_DT } from '../src/simulation/noyau/constantes';
import type { Sim } from '../src/simulation/noyau/pas';
import { createLocalFishing } from '../src/simulation/peche/local';
import { createSkittlesTable } from '../src/simulation/quilles/table';
import { gameContent, MEMBERS, newSim } from './aides';
import { installDom, type FakeElement } from './aides-dom';
import { act, contentWith, wait } from './aides-l3';
import { rodInHand } from './aides-peche-a-deux';

const FRAME = 1 / 30;
const SHOP = 'buvette-de-la-gare';
const kitchenContent = contentWith((files) => {
  const objects = files['lieux/essai-gare/carte.json']?.objects as Record<string, unknown>[];
  objects.push({ id: 'cuisiniere-1', type: 'cuisiniere', x: 21.5, y: 21.5, rotation: 0 });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Un lot tenu à la main: chaque essai attend `arrive` ou `fail`; l'heure avance avec `clock`. */
function heldLot() {
  const clock = { now: 0 };
  let settle: { yes: (lot: ScreenLot) => void; no: (reason: Error) => void } | null = null;
  const reads = { count: 0 };
  const lot = createLot<ScreenLot>(
    () => {
      reads.count += 1;
      return new Promise((yes, no) => {
        settle = { yes, no };
      });
    },
    () => clock.now,
  );
  const flush = async (): Promise<void> => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };
  return {
    lot,
    clock,
    reads,
    async arrive() {
      const real = screenLot.get();
      if (real === null || settle === null) throw new Error('aucun chargement en cours');
      settle.yes(real);
      await flush();
    },
    async fail() {
      if (settle === null) throw new Error('aucun chargement en cours');
      settle.no(new Error('fichier absent'));
      settle = null;
      await flush();
    },
  };
}

/** Compte les écouteurs posés: une partie quittée n'en laisse aucun. */
class Keys extends EventTarget {
  listening = 0;
  override addEventListener(...args: Parameters<EventTarget['addEventListener']>): void {
    this.listening += 1;
    super.addEventListener(...args);
  }
  override removeEventListener(...args: Parameters<EventTarget['removeEventListener']>): void {
    this.listening -= 1;
    super.removeEventListener(...args);
  }
}

interface Machine {
  readonly ui: GameInterface;
  readonly root: FakeElement;
  readonly keys: Keys;
  readonly sent: Intent[];
  emit(...events: GameEvent[]): void;
  frames(count?: number): void;
  key(code: string, type?: 'keydown' | 'keyup'): boolean;
  shows(selector: string): boolean;
  notice(): string;
}

/** Une machine: l'interface de ce joueur, son clavier, et le lot qu'on lui donne. */
function machine(
  sim: Sim,
  me: PlayerIndex,
  lot: Lot<ScreenLot>,
  keys = new Keys(),
  skittles?: InterfaceOptions['skittles'],
): Machine {
  const root = document.createElement('div') as unknown as FakeElement;
  const sent: Intent[] = [];
  const listeners = new Set<(event: GameEvent) => void>();
  const ui = createInterface({
    root: root as unknown as HTMLElement,
    view: {
      content: sim.content,
      world: () => sim.world,
      localIndex: () => me,
      aim: (player) => aimOf(sim, player),
      onEvent(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    send: (intent) => sent.push(intent),
    cameraYaw: () => 0,
    editorAtStart: false,
    keyTarget: keys,
    screenLot: lot,
    ...(skittles === undefined ? {} : { skittles }),
  });
  return {
    ui,
    root,
    keys,
    sent,
    emit(...events) {
      for (const event of events) for (const listener of [...listeners]) listener(event);
    },
    frames(count = 1) {
      for (let i = 0; i < count; i++) ui.frame(FRAME);
    },
    key(code, type = 'keydown') {
      const event = new KeyboardEvent(type, { code });
      keys.dispatchEvent(event);
      return event.defaultPrevented;
    },
    shows(selector) {
      const node = root.querySelector(selector);
      return node !== null && !node.hidden;
    },
    notice() {
      const node = root.querySelector('.notice');
      return node === null || node.hidden ? '' : node.textContent;
    },
  };
}

const kitchen = (player: PlayerIndex): GameEvent => ({
  type: 'kitchen_opened',
  player,
  target: 'cuisiniere-1',
  station: 'stove',
});
const shop = (player: PlayerIndex): GameEvent => ({ type: 'shop_opened', player, shop: SHOP });

describe('écrans à la demande', () => {
  it('le lot part après la première image, une seule fois, et les écrans se créent un par image', async () => {
    installDom();
    const held = heldLot();
    const m = machine(newSim(kitchenContent), 0, held.lot);
    expect(held.reads.count).toBe(0);
    m.frames();
    expect(held.reads.count).toBe(0);
    m.frames(3);
    expect(held.reads.count).toBe(1);
    await held.arrive();
    m.frames();
    expect(m.root.querySelector('.shop-layer')).not.toBeNull();
    expect(m.root.querySelector('.lpl-cook')).toBeNull();
    m.frames(12);
    // Même ordre que si tout avait été là: c'est lui qui dit quel écran passe devant.
    const order = (one: Machine): string[] =>
      one.root.children[0]?.children.map((n) => n.className) ?? [];
    expect(order(m)).toEqual(order(machine(newSim(kitchenContent), 0, screenLot)));
    expect(m.ui.capturing()).toBe(false);
  });

  it('boutique et cuisine demandées avant le lot: elles se disent ouvertes, puis s’ouvrent', async () => {
    installDom();
    for (const [event, selector] of [
      [shop(0), '.shop-layer'],
      [kitchen(0), '.lpl-cook'],
    ] as const) {
      const held = heldLot();
      const m = machine(newSim(kitchenContent), 0, held.lot);
      m.frames(2);
      m.emit(event);
      m.frames(2);
      // Rien à voir encore, mais le personnage ne part pas et le carnet ne s'ouvre pas dessous.
      expect(m.ui.capturing(), selector).toBe(true);
      expect(m.root.querySelector(selector), selector).toBeNull();
      expect(m.root.querySelector('.lpl-ui--menu'), selector).toBeNull();
      m.key('KeyC');
      await held.arrive();
      m.frames(2);
      expect(m.shows(selector), selector).toBe(true);
      expect(m.shows('.carnet-layer'), selector).toBe(false);
      expect(m.ui.capturing(), selector).toBe(true);
      m.frames(20);
      m.key('Backspace');
      m.frames();
      expect(m.shows(selector), selector).toBe(false);
      expect(m.ui.capturing(), selector).toBe(false);
    }
  });

  it('les touches de l’attente: rejouées à l’écran, sauf celle qui validerait sans avoir vu', async () => {
    installDom();
    const selected = (m: Machine): string =>
      m.root.querySelector('.lpl-cook-card.sel')?.textContent ?? '';
    const direct = machine(newSim(kitchenContent), 0, screenLot);
    direct.frames(2);
    direct.emit(kitchen(0));
    direct.frames();
    const first = selected(direct);
    direct.key('KeyD');
    direct.frames();

    const held = heldLot();
    const m = machine(newSim(kitchenContent), 0, held.lot);
    m.frames(2);
    m.emit(kitchen(0));
    m.frames();
    m.key('KeyD');
    m.key('Space');
    m.key('Space', 'keyup');
    await held.arrive();
    m.frames();
    expect(selected(m)).toBe(selected(direct));
    expect(selected(m)).not.toBe(first);
    expect(m.sent.filter((i) => i.type.startsWith('cook_'))).toEqual([]);
  });

  it('renoncer pendant l’attente libère le joueur, et rien ne s’ouvre après coup', async () => {
    installDom();
    for (const event of [shop(0), kitchen(0)]) {
      const held = heldLot();
      const m = machine(newSim(kitchenContent), 0, held.lot);
      m.frames(2);
      m.emit(event);
      m.key('Backspace');
      expect(m.ui.capturing()).toBe(false);
      await held.arrive();
      m.frames(15);
      expect(m.ui.capturing()).toBe(false);
      expect(m.shows('.shop-layer') || m.shows('.lpl-cook')).toBe(false);
      m.emit(event);
      m.frames();
      expect(m.ui.capturing()).toBe(true);
    }
  });

  it('un échec se dit, se retente, et l’écran s’ouvre au bon essai', async () => {
    installDom();
    const held = heldLot();
    const m = machine(newSim(kitchenContent), 0, held.lot);
    m.frames(2);
    m.emit(shop(0));
    await held.fail();
    m.frames();
    expect(m.notice()).toContain(TEXTS.notices.screen.retry);
    expect(m.ui.capturing()).toBe(true);
    m.frames(5);
    expect(held.reads.count).toBe(1);
    held.clock.now += RETRY_DELAYS_MS[0] ?? 0;
    m.frames();
    expect(held.reads.count).toBe(2);
    await held.arrive();
    m.frames();
    expect(m.shows('.shop-layer')).toBe(true);
  });

  it('tous les essais ratés: le joueur l’apprend et repart; une nouvelle demande relance', async () => {
    installDom();
    const held = heldLot();
    const m = machine(newSim(kitchenContent), 0, held.lot);
    m.frames(2);
    m.emit({ type: 'music_opened', player: 0 } as unknown as GameEvent);
    for (const delay of [0, ...RETRY_DELAYS_MS]) {
      held.clock.now += delay;
      m.frames();
      await held.fail();
    }
    m.frames();
    expect(held.reads.count).toBe(RETRY_DELAYS_MS.length + 1);
    expect(m.ui.capturing()).toBe(false);
    // L'hôte croyait ce joueur au cahier de musique: on lui dit qu'il l'a quitté.
    expect(m.sent).toEqual([{ type: 'music_leave' }]);
    held.clock.now += 60_000;
    expect(m.notice()).toContain(TEXTS.notices.screen.lost);
    m.frames(200);
    expect(held.reads.count, 'essais bornés').toBe(RETRY_DELAYS_MS.length + 1);

    m.emit(shop(0));
    m.frames();
    expect(held.reads.count).toBe(RETRY_DELAYS_MS.length + 2);
    await held.arrive();
    m.frames();
    expect(m.shows('.shop-layer')).toBe(true);
  });

  it('à deux, un seul a le lot: chacun ouvre le sien, l’autre n’en voit rien', async () => {
    installDom();
    for (const [ready, late] of [
      [0, 1],
      [1, 0],
    ] as const) {
      const sim = newSim(kitchenContent);
      const held = heldLot();
      const a = machine(sim, ready, screenLot);
      const b = machine(sim, late, held.lot);
      const both = [a, b];
      for (const m of both) m.frames(2);
      for (const m of both) m.emit(kitchen(ready), shop(late));
      for (const m of both) m.frames();
      expect(a.shows('.lpl-cook')).toBe(true);
      expect(a.shows('.shop-layer')).toBe(false);
      expect(b.ui.capturing()).toBe(true);
      await held.arrive();
      b.frames(13);
      expect(b.shows('.shop-layer')).toBe(true);
      expect(b.shows('.lpl-cook')).toBe(false);
    }
  });

  it('les avis de la rue nés pendant l’attente se lisent à l’arrivée du lot', async () => {
    installDom();
    const held = heldLot();
    const m = machine(newSim(kitchenContent), 0, held.lot);
    m.frames(2);
    m.emit({
      type: 'wish_noted',
      player: 1,
      item: 'pomme',
      on: true,
    } as unknown as GameEvent);
    m.frames();
    expect(m.notice()).toBe('');
    await held.arrive();
    m.frames(13);
    expect(m.notice()).not.toBe('');
  });

  it('canne en main: l’appui qui sort la ligne attend le lot, un appui sous un écran ne compte pas', async () => {
    installDom();
    const pond = (): Sim => {
      const sim = newSim(gameContent());
      sim.world.common.day = 15;
      sim.world.minutes = 600;
      sim.world.common.weather = 'clear';
      rodInHand(sim, 0, { x: 6.5, y: 28.2, facing: Math.PI / 2 });
      wait(sim, 0.1);
      return sim;
    };
    const phase = (m: Machine): string => m.root.querySelector('.lpl-peche')?.dataset.phase ?? '';

    const held = heldLot();
    const m = machine(pond(), 0, held.lot);
    m.frames(2);
    m.key('Space');
    m.key('Space', 'keyup');
    expect(m.ui.capturing()).toBe(true);
    await held.arrive();
    m.frames(2);
    expect(phase(m)).toBe('aim');

    const covered = heldLot();
    const n = machine(pond(), 0, covered.lot);
    n.frames(2);
    n.key('KeyC');
    n.key('Space');
    n.frames(20);
    n.key('Backspace');
    n.frames();
    expect(n.ui.capturing()).toBe(false);
    await covered.arrive();
    n.frames(15);
    expect(phase(n)).toBe('closed');
  });

  it('quilles: une partie commencée et finie avant le lot laisse une carte de fin qui se referme', async () => {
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
    const match = { game: 'quilles-de-la-halte', players: [0, 1], honor: false };
    m.frames(2);
    for (const event of [
      { ...match, type: 'skittles_started', slope: 0, help: false, till: 1000, stakes: [100, 100] },
      {
        ...match,
        ...{ type: 'skittles_ended', total: 30, prize: 0, shares: [0, 0], refund: false },
        ...{ record: null, reward: null, offerHelp: false },
      },
    ] as unknown as GameEvent[]) {
      m.emit(event);
    }
    await held.arrive();
    m.frames(15);
    expect(m.shows('.lpl-quilles-carte')).toBe(true);
    expect(m.ui.capturing()).toBe(true);
    down.add('back');
    m.frames(2);
    expect(m.shows('.lpl-quilles-carte')).toBe(false);
    expect(m.ui.capturing()).toBe(false);
  });

  it('partie enregistrée écran ouvert (boutique, cuisine, pêche en combat): reprise nette', async () => {
    installDom();
    const sim = newSim(kitchenContent);
    sim.world.common.day = 15;
    sim.world.minutes = 600;
    sim.world.common.weather = 'clear';
    rodInHand(sim, 1, { x: 6.5, y: 28.2, facing: Math.PI / 2 });
    wait(sim, 0.1);
    const before = machine(sim, 0, screenLot);
    before.frames(2);
    act(sim, 1, { type: 'fish_cast', x: 6.5, y: 30.7 });
    const line = sim.world.places['essai-gare']?.fishing?.lines[1];
    expect(line, 'ligne à l’eau').not.toBeNull();
    for (const event of [kitchen(0), shop(0)]) {
      before.emit(event);
      before.frames();
      expect(before.ui.capturing()).toBe(true);

      const { dataSchema, data } = snapshotOf(sim.world, sim.content);
      const loaded = { dataSchema, data: JSON.parse(JSON.stringify(data)) as unknown };
      const restored = restoreWorld(sim.content, loaded, MEMBERS);
      if (!restored.ok) throw new Error(restored.reason);
      const resumed: Sim = { ...sim, world: restored.world };
      for (const me of [0, 1] as const) {
        const held = heldLot();
        const m = machine(resumed, me, held.lot);
        m.frames(3);
        expect(m.ui.capturing(), 'rien d’ouvert avant le lot').toBe(false);
        await held.arrive();
        m.frames(15);
        expect(m.ui.capturing(), 'rien d’ouvert à moitié après').toBe(false);
        m.emit({ ...event, player: me } as GameEvent);
        m.frames();
        expect(m.ui.capturing()).toBe(true);
      }
      before.key('Backspace');
      before.frames(20);
      before.key('Backspace');
      before.frames();
    }
  });

  it('partie enregistrée en plein combat de pêche: reprise sans ligne fantôme, la canne resert', async () => {
    installDom();
    const sim = newSim(gameContent());
    sim.world.common.day = 15;
    sim.world.minutes = 600;
    sim.world.common.weather = 'clear';
    rodInHand(sim, 0, { x: 6.5, y: 28.2, facing: Math.PI / 2 });
    wait(sim, 0.1);
    // La partie du pêcheur, jouée jusqu'au ferrage: un appui pour lancer, un quand ça plonge.
    const fishing = createLocalFishing(sim.content, 0);
    fishing.press();
    for (let i = 0; i < 1500 && fishing.phase().kind !== 'fight'; i++) {
      const phase = fishing.phase();
      if (phase.kind === 'bite' && phase.plunge) fishing.press();
      act(sim, 0, ...fishing.update(SIM_DT, sim.world));
    }
    expect(fishing.phase().kind).toBe('fight');
    expect(sim.world.places['essai-gare']?.fishing?.lines[0], 'ligne chez l’hôte').not.toBeNull();

    const { dataSchema, data } = snapshotOf(sim.world, sim.content);
    const loaded = { dataSchema, data: JSON.parse(JSON.stringify(data)) as unknown };
    const restored = restoreWorld(sim.content, loaded, MEMBERS);
    if (!restored.ok) throw new Error(restored.reason);
    const resumed: Sim = { ...sim, world: restored.world };
    wait(resumed, 0.1);
    const held = heldLot();
    const m = machine(resumed, 0, held.lot);
    const phase = (): string => m.root.querySelector('.lpl-peche')?.dataset.phase ?? '';
    m.frames(3);
    expect(m.ui.capturing(), 'le pêcheur est libre avant le lot').toBe(false);
    m.key('Space');
    m.key('Space', 'keyup');
    expect(m.ui.capturing(), 'la canne resert').toBe(true);
    await held.arrive();
    m.frames(2);
    expect(phase()).toBe('aim');
    expect(m.sent.filter((i) => i.type.startsWith('fish_'))).toEqual([]);
  });

  it('retour au salon puis nouvelle partie: aucun écouteur en double, rien ne naît après coup', async () => {
    installDom();
    const keys = new Keys();
    const sim = newSim(kitchenContent);
    const held = heldLot();
    const first = machine(sim, 0, held.lot, keys);
    const listening = keys.listening;
    first.frames(2);
    first.emit(kitchen(0));
    first.ui.dispose();
    expect(keys.listening, 'partie quittée').toBe(0);
    await held.arrive();
    first.frames();
    expect(first.root.querySelector('.lpl-cook')).toBeNull();
    expect(keys.listening).toBe(0);

    // Le lot est resté: la deuxième partie a ses écrans tout de suite, et un seul de chaque.
    const second = machine(sim, 0, held.lot, keys);
    expect(keys.listening).toBe(listening);
    expect(second.root.querySelectorAll('.lpl-cook')).toHaveLength(1);
    second.frames(2);
    second.emit(kitchen(0));
    second.frames();
    expect(second.shows('.lpl-cook')).toBe(true);
    second.ui.dispose();
    expect(keys.listening).toBe(0);
  });
});
