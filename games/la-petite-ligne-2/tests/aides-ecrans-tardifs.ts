// Aides des essais d'écrans à la demande: un lot tenu à la main, et une machine entière (interface,
// clavier) à qui on le donne.
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { createLot, RETRY_DELAYS_MS, type Lot } from '../src/interface/a-la-demande';
import { screenLot, type ScreenLot } from '../src/interface/ecrans-tardifs';
import { createInterface, type GameInterface, type InterfaceOptions } from '../src/interface/index';
import { aimOf } from '../src/simulation/briques/visee';
import type { Intent } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import type { FakeElement } from './aides-dom';
import { contentWith } from './aides-l3';

export const FRAME = 1 / 30;
export const SHOP = 'buvette-de-la-gare';
export const kitchenContent = contentWith((files) => {
  const objects = files['lieux/essai-gare/carte.json']?.objects as Record<string, unknown>[];
  objects.push({ id: 'cuisiniere-1', type: 'cuisiniere', x: 21.5, y: 21.5, rotation: 0 });
});

export interface HeldLot {
  readonly lot: Lot<ScreenLot>;
  /** Heure des essais de chargement (ms). */
  readonly clock: { now: number };
  /** Lectures demandées. */
  readonly reads: { count: number };
  arrive(): Promise<void>;
  fail(): Promise<void>;
  /** Rate tous les essais rapides: le lot est perdu, seuls restent les essais lents. */
  lose(frames: () => void): Promise<void>;
}

/** Un lot tenu à la main: chaque essai attend `arrive` ou `fail`; l'heure avance avec `clock`. */
export function heldLot(): HeldLot {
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
    /** Rate tous les essais rapides: le lot est perdu, seuls restent les essais lents. */
    async lose(frames: () => void) {
      for (const delay of [0, ...RETRY_DELAYS_MS]) {
        clock.now += delay;
        frames();
        await this.fail();
      }
      frames();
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
export class Keys extends EventTarget {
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

export interface Machine {
  readonly ui: GameInterface;
  readonly root: FakeElement;
  readonly keys: Keys;
  readonly sent: Intent[];
  emit(...events: GameEvent[]): void;
  frames(count?: number): void;
  key(code: string, type?: 'keydown' | 'keyup', repeat?: boolean): boolean;
  shows(selector: string): boolean;
  notice(): string;
}

/** Une machine: l'interface de ce joueur, son clavier, et le lot qu'on lui donne. */
export function machine(
  sim: Sim,
  me: PlayerIndex,
  lot: Lot<ScreenLot>,
  keys = new Keys(),
  skittles?: InterfaceOptions['skittles'],
  editorAtStart = false,
  projectToScreen?: InterfaceOptions['projectToScreen'],
): Machine {
  const root = document.createElement('div') as unknown as FakeElement;
  const sent: Intent[] = [];
  const listeners = new Set<(event: GameEvent) => void>();
  const ui = createInterface({
    storage: null,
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
    editorAtStart,
    gameMenu: {
      requestPause: () => undefined,
      openSettings: () => undefined,
      leave: () => undefined,
    },
    keyTarget: keys,
    screenLot: lot,
    ...(skittles === undefined ? {} : { skittles }),
    ...(projectToScreen === undefined ? {} : { projectToScreen }),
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
    key(code, type = 'keydown', repeat = false) {
      const event = new KeyboardEvent(type, { code, repeat });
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

export const kitchen = (player: PlayerIndex): GameEvent => ({
  type: 'kitchen_opened',
  player,
  target: 'cuisiniere-1',
  station: 'stove',
});
export const shop = (player: PlayerIndex): GameEvent => ({
  type: 'shop_opened',
  player,
  shop: SHOP,
});
