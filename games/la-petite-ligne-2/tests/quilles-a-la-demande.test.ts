// CJ04 (revue du lot C): l'écran des quilles arrive après la partie, ou son chargement échoue. Les
// événements se rejouent sans laisser de carte impossible à fermer, et l'essai se refait plus tard.
// Joué sur le lot commun des écrans tardifs (`late.skittles`).
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameAction } from '../src/actions';
import { createLot, RETRY_DELAYS_MS } from '../src/interface/a-la-demande';
import { createLateScreens, screenLot, type ScreenLot } from '../src/interface/ecrans-tardifs';
import { createKeyReader } from '../src/interface/touches';
import type { SkittlesOverlay } from '../src/interface/quilles/index';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Intent } from '../src/simulation/noyau/entrees';
import { createSkittlesTable, type SkittlesTable } from '../src/simulation/quilles/table';
import { gameContent, newSim } from './aides';
import { installDom, type FakePage } from './aides-dom';

const content = gameContent();
const GAME = 'quilles-de-la-halte';
const STARTED: GameEvent = {
  type: 'skittles_started',
  game: GAME,
  players: [0, 1],
  slope: 0,
  help: false,
  till: 1000,
  stakes: [100, 100],
  honor: false,
};
const ENDED = {
  type: 'skittles_ended',
  game: GAME,
  players: [0, 1],
  total: 30,
  prize: 0,
  shares: [0, 0],
  refund: false,
  honor: false,
  record: null,
  reward: null,
  offerHelp: false,
} as unknown as GameEvent;

interface Bench {
  readonly page: FakePage;
  readonly table: SkittlesTable;
  readonly screen: SkittlesOverlay;
  readonly sent: Intent[];
  tries(): number;
  emit(...events: GameEvent[]): void;
  /** Une image, puis le temps au lot d'arriver. */
  frame(seconds?: number): Promise<void>;
  tap(action: GameAction): Promise<void>;
}

/** `failures`: chargements qui échouent avant le bon. */
function bench(failures = 0): Bench {
  const page = installDom();
  const sim = newSim(content);
  const sent: Intent[] = [];
  let down: GameAction | null = null;
  let tries = 0;
  const table = createSkittlesTable(content, () => 0);
  const clock = { now: 0 };
  const layer = page.body as unknown as HTMLElement;
  const label = (code: string): string => code;
  const late = createLateScreens({
    lot: createLot<ScreenLot>(
      () => {
        tries += 1;
        return tries <= failures ? Promise.reject(new Error('lot absent')) : screenLot.load();
      },
      () => clock.now,
    ),
    layer,
    now: () => clock.now,
    world: () => sim.world,
    local: () => 0,
    pad: createKeyReader(undefined, label),
    onTrouble: () => undefined,
  });
  const screen = late.skittles(table, (lot) =>
    lot.createSkittlesOverlay({
      layer,
      content,
      world: () => sim.world,
      local: () => 0,
      table,
      input: {
        isDown: (action) => action === down,
        keysOf: () => [],
        pointer: { x: 0, y: 0, left: false },
      },
      send: (intent) => sent.push(intent),
      keyLabel: label,
    }),
  );
  const frame = async (seconds = 0.1): Promise<void> => {
    clock.now += seconds * 1000;
    late.frame();
    screen.frame(seconds);
    await vi.dynamicImportSettled();
  };
  return {
    page,
    table,
    screen,
    sent,
    tries: () => tries,
    emit(...events) {
      // Comme l'interface: la table en direct, l'écran par le relais.
      for (const event of events) {
        table.onEvent(event);
        screen.onEvent(event);
      }
    },
    frame,
    async tap(action) {
      down = action;
      await frame();
      down = null;
      await frame();
    },
  };
}

const card = (b: Bench): boolean =>
  b.page.body.querySelector('.lpl-quilles-carte')?.textContent !== '' && b.screen.capturing();

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('écran des quilles à la demande', () => {
  it('partie commencée et finie avant le lot: la carte de fin paraît et se ferme', async () => {
    const b = bench();
    b.emit(STARTED, ENDED);
    for (let i = 0; i < 4; i++) await b.frame();
    expect(card(b)).toBe(true);
    expect(b.table.ended()).not.toBeNull();
    await b.tap('back');
    expect(b.screen.capturing()).toBe(false);
    expect(b.table.ended()).toBeNull();
  });

  it('partie en cours à l’arrivée du lot: l’écran la reprend, sans carte', async () => {
    const b = bench();
    b.emit(STARTED, ENDED, STARTED);
    for (let i = 0; i < 4; i++) await b.frame();
    expect(b.table.active()).toBe(true);
    expect(b.table.ended()).toBeNull();
    expect(b.screen.capturing()).toBe(true);
    await b.tap('back');
    expect(b.sent).toContainEqual({ type: 'skittles_quit' });
  });

  it('chargement raté: la partie avance, un seul nouvel essai après l’attente', async () => {
    const b = bench(1);
    b.emit(STARTED);
    await b.frame();
    await b.frame();
    expect(b.tries()).toBe(1);
    const steps = (RETRY_DELAYS_MS[0] ?? 0) / 100;
    for (let i = 0; i < steps - 2; i++) await b.frame();
    expect(b.tries()).toBe(1);
    expect(b.screen.capturing()).toBe(false);
    expect(b.table.active()).toBe(true);
    for (let i = 0; i < 5; i++) await b.frame();
    expect(b.tries()).toBe(2);
    expect(b.screen.capturing()).toBe(true);
  });
});
