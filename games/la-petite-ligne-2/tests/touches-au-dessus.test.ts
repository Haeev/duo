// C25, C65 et C73 de l'audit du 28 décembre 2026: aucune touche ne fait deux choses à la fois. La
// vraie interface (`createInterface`) et les vraies commandes de la boucle tournent sur un DOM
// d'essai: chaque écran qui s'ouvre au-dessus d'une activité reçoit toutes les touches du
// manifeste, et l'activité dessous n'en voit passer aucune.
import { afterEach, describe, expect, it, vi } from 'vitest';
import manifest from '../duo-game.json';
import type { GameAction } from '../src/actions';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { createControls } from '../src/entrees/commandes';
import { createInterface, type GameInterface } from '../src/interface/index';
import { notebookCue } from '../src/interface/sons-carnet';
import type { GameView } from '../src/session';
import { aimOf } from '../src/simulation/briques/visee';
import type { Intent } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { step, type Sim } from '../src/simulation/noyau/pas';
import { createSkittlesTable, type SkittlesTable } from '../src/simulation/quilles/table';
import { wait } from './aides-l3';
import { gameContent, newSim } from './aides';
import { installDom, type FakePage } from './aides-dom';

const content = gameContent();
const ME: PlayerIndex = 0;
const FRAME = 1 / 30;
const KEYS = new Map<string, readonly string[]>(manifest.actions.map((a) => [a.id, a.keys]));
/** Toutes les touches du manifeste, et celles que les écrans lisent en plus. */
const ALL_KEYS = [
  ...new Set([
    ...[...KEYS.values()].flat(),
    ...['ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'KeyP', 'KeyT', 'KeyV', 'KeyR', 'KeyN'],
  ]),
];

interface Bench {
  readonly sim: Sim;
  readonly ui: GameInterface;
  readonly table: SkittlesTable;
  readonly page: FakePage;
  readonly sent: Intent[];
  readonly cues: string[];
  emit(...events: GameEvent[]): void;
  frames(count?: number): void;
  down(code: string): void;
  up(code: string): void;
  tap(code: string): void;
  /** Ce que Duo donne au jeu quand on appuie sur Échap (jamais par la page). */
  escape(): void;
  menuOpen(): boolean;
  bookOpen(): boolean;
  fishingPhase(): string;
}

/** Une machine de l'hôte: simulation, interface et commandes, avec un clavier d'essai. */
function bench(sim: Sim = newSim(content)): Bench {
  const page = installDom();
  const sent: Intent[] = [];
  const cues: string[] = [];
  const listeners = new Set<(event: GameEvent) => void>();
  const held = new Set<string>();
  const pressed = new Set<string>();
  const emit = (...events: GameEvent[]): void => {
    for (const event of events) for (const listener of [...listeners]) listener(event);
  };
  const queue: Intent[] = [];
  const send = (intent: Intent): void => {
    sent.push(intent);
    queue.push(intent);
  };
  const view: Pick<GameView, 'content' | 'world' | 'localIndex' | 'aim' | 'onEvent' | 'send'> = {
    content: sim.content,
    world: () => sim.world,
    localIndex: () => ME,
    aim: (player) => aimOf(sim, player),
    onEvent(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    send,
  };
  const codes = (action: GameAction): readonly string[] => KEYS.get(action) ?? [];
  const input = {
    isDown: (action: GameAction) => codes(action).some((c) => held.has(c)),
    wasPressed: (action: GameAction) => codes(action).some((c) => pressed.has(c)),
    keysOf: codes,
    pointer: { x: 0, y: 0, left: false, right: false, wheel: 0, movementX: 0, movementY: 0 },
  };
  const table = createSkittlesTable(sim.content, () => ME);
  const ui = createInterface({
    root: page.body as unknown as HTMLElement,
    view,
    send,
    cameraYaw: () => 0,
    editorAtStart: false,
    skittles: { table, input },
    gameMenu: {
      requestPause: () => undefined,
      openSettings: () => undefined,
      leave: () => undefined,
    },
    onCue: (cue) => cues.push(cue),
  });
  const controls = createControls({
    input: input as unknown as Parameters<typeof createControls>[0]['input'],
    view: view as GameView,
    captured: () => ui.capturing(),
    now: () => sim.world.tick * 33,
  });
  const frames = (count = 1): void => {
    for (let i = 0; i < count; i++) {
      ui.frame(FRAME);
      const mine = controls.step();
      pressed.clear();
      step(
        sim,
        [mine, { seq: mine.seq, moveX: 0, moveY: 0, run: false, act: false }],
        queue.splice(0).map((intent) => ({ player: ME, intent })),
      );
      emit(...sim.events);
    }
  };
  const down = (code: string): void => {
    // Le SDK lit la touche avant la page (écouteur en capture), même si le jeu l'arrête.
    held.add(code);
    pressed.add(code);
    page.key('keydown', code);
  };
  const up = (code: string): void => {
    held.delete(code);
    page.key('keyup', code);
  };
  const shown = (selector: string): boolean => {
    const node = page.body.querySelector(selector);
    return node !== null && !node.hidden;
  };
  frames(2);
  return {
    sim,
    ui,
    table,
    page,
    sent,
    cues,
    emit,
    frames,
    down,
    up,
    tap(code) {
      down(code);
      frames();
      up(code);
      frames();
    },
    escape: () => void ui.escape(),
    menuOpen: () => shown('.lpl-gmenu-layer'),
    bookOpen: () => shown('.carnet-layer'),
    fishingPhase: () => page.body.querySelector('.lpl-peche')?.dataset.phase ?? '',
  };
}

/** Au bord de l'étang de la gare d'essai, canne en main (comme `peche.test.ts`). */
function atThePond(): Sim {
  const sim = newSim(content);
  sim.world.common.day = 15;
  sim.world.minutes = 600;
  sim.world.common.weather = 'clear';
  const me = sim.world.players[ME];
  // Pas dans la première case, celle qu'ouvre le carnet: « Poser » (P) y poserait la canne.
  me.toolbar[1] = { item: 'canne', count: 1, wear: 60 };
  me.selected = 1;
  me.body = { x: 6.5, y: 28.2, facing: Math.PI / 2, speed: 0 };
  wait(sim, 0.1);
  return sim;
}

function started(pair: boolean): GameEvent {
  return {
    type: 'skittles_started',
    game: 'quilles-de-la-halte',
    players: [ME, pair ? 1 : null],
    slope: 0,
    help: false,
    till: 1000,
    stakes: [100, pair ? 100 : 0],
    honor: false,
  };
}

const ENDED: GameEvent = {
  type: 'skittles_ended',
  game: 'quilles-de-la-halte',
  players: [ME, 1],
  total: 30,
  prize: 0,
  shares: [0, 0],
  refund: false,
  honor: false,
  record: null,
  reward: null,
  offerHelp: false,
} as unknown as GameEvent;

const INVITED: GameEvent = {
  type: 'skittles_invited',
  game: 'quilles-de-la-halte',
  by: 1,
  seconds: 60,
};

interface Activity {
  readonly name: string;
  start(): Bench;
  /** L'activité est toujours là, dans le même état. */
  state(b: Bench): unknown;
  /** Une intention de l'activité: aucune ne doit partir. */
  readonly mine: RegExp;
  /** Une touche par partie neuve: l'activité finit d'elle-même si on la laisse (poisson parti). */
  readonly brief?: true;
}

/** Les activités par-dessus lesquelles le menu du jeu ou le carnet peut s'ouvrir. */
const ACTIVITIES: readonly Activity[] = [
  {
    name: 'canne en main, ligne pas encore sortie',
    start: () => bench(atThePond()),
    state: (b) => [b.fishingPhase(), b.sim.world.players[ME].aim],
    mine: /^(fish_|act$|eat$)/,
  },
  {
    name: 'pêche, visée',
    start() {
      const b = bench(atThePond());
      b.tap('Space');
      expect(b.fishingPhase()).toBe('aim');
      return b;
    },
    state: (b) => b.fishingPhase(),
    mine: /^(fish_|act$)/,
  },
  {
    name: 'pêche, bouchon à l’eau',
    start() {
      const b = bench(atThePond());
      b.tap('Space');
      b.tap('Space');
      expect(b.fishingPhase()).toMatch(/cast|bite/);
      return b;
    },
    // Une feinte ou un plongeon continue sans nous: seule compte la ligne, toujours à l'eau.
    state: (b) => /cast|bite/.test(b.fishingPhase()),
    mine: /^(fish_|act$)/,
    brief: true,
  },
  {
    name: 'quilles, au lancer',
    start() {
      const b = bench();
      b.emit(started(false));
      b.frames(40);
      return b;
    },
    state: (b) => [b.table.active(), b.table.announced(), b.table.ball(), b.table.gauge()],
    mine: /^(skittles_|act$)/,
  },
  {
    name: 'quilles, carte de fin',
    start() {
      const b = bench();
      b.emit(started(true), ENDED);
      b.frames(3);
      return b;
    },
    state: (b) => b.table.ended() !== null,
    mine: /^(skittles_|act$)/,
  },
  {
    name: 'invitation aux quilles',
    start() {
      const b = bench();
      b.emit(INVITED);
      b.frames(3);
      return b;
    },
    state: (b) => b.table.invited() !== null,
    mine: /^(skittles_|act$)/,
  },
];

interface Above {
  readonly name: string;
  open(b: Bench): void;
  isOpen(b: Bench): boolean;
}

const MENU: Above = {
  name: 'menu du jeu',
  open: (b) => {
    b.escape();
  },
  isOpen: (b) => b.menuOpen(),
};
const BOOK: Above = {
  name: 'carnet',
  open: (b) => {
    b.tap('KeyC');
  },
  isOpen: (b) => b.bookOpen(),
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('aucune touche n’atteint l’activité sous un écran ouvert', () => {
  for (const activity of ACTIVITIES)
    for (const above of activity.name.includes('quilles') ? [MENU] : [MENU, BOOK])
      it(`${above.name} au-dessus de: ${activity.name}`, () => {
        let b = activity.start();
        const before = activity.state(b);
        for (const code of ALL_KEYS) {
          if (activity.brief === true) {
            b.ui.dispose();
            b = activity.start();
          }
          if (!above.isOpen(b)) {
            above.open(b);
            // Au-delà de la garde d'ouverture: la touche agit vraiment sur l'écran.
            b.frames(12);
          }
          expect(above.isOpen(b), `ouvert avant ${code}`).toBe(true);
          b.sent.length = 0;
          b.down(code);
          b.frames(3);
          b.page.key('keydown', code, true);
          b.frames(2);
          b.up(code);
          b.frames(2);
          const leaked = b.sent.map((i) => i.type).filter((t) => activity.mine.test(t));
          expect(leaked, `${code} sous ${above.name}`).toEqual([]);
          expect(activity.state(b), `${code} sous ${above.name}`).toEqual(before);
        }
      });

  it('écran refermé, l’activité retrouve ses touches', () => {
    const fishing = ACTIVITIES[1]?.start();
    if (fishing === undefined) throw new Error('pêche');
    fishing.escape();
    fishing.frames(12);
    fishing.tap('Backspace');
    expect(fishing.menuOpen()).toBe(false);
    expect(fishing.fishingPhase()).toBe('aim');
    fishing.tap('Backspace');
    fishing.frames(2);
    expect(fishing.fishingPhase()).toBe('closed');

    const skittles = ACTIVITIES[3]?.start();
    if (skittles === undefined) throw new Error('quilles');
    skittles.escape();
    skittles.frames(12);
    // Espace sur « Reprendre »: le menu se ferme, la boule ne part pas; un nouvel appui la dose.
    skittles.tap('Space');
    expect(skittles.menuOpen()).toBe(false);
    expect(skittles.sent.some((i) => i.type === 'skittles_throw')).toBe(false);
    skittles.down('Space');
    skittles.frames(10);
    skittles.up('Space');
    skittles.frames(2);
    expect(skittles.sent.some((i) => i.type === 'skittles_throw')).toBe(true);
  });

  it('une boule en cours de dosage est reposée quand le menu s’ouvre', () => {
    const b = ACTIVITIES[3]?.start();
    if (b === undefined) throw new Error('quilles');
    b.down('Space');
    b.frames(5);
    expect(b.table.gauge()).not.toBeNull();
    b.escape();
    b.frames(2);
    b.up('Space');
    b.frames(4);
    expect(b.table.gauge()).toBeNull();
    expect(b.sent.some((i) => i.type === 'skittles_throw')).toBe(false);
  });

  it('une invitation aux quilles reçue carnet ouvert laisse les touches au carnet', () => {
    const b = bench();
    b.tap('KeyC');
    b.frames(12);
    b.emit(INVITED);
    b.frames(2);
    b.sent.length = 0;
    b.tap('Space');
    expect(b.sent.some((i) => i.type === 'skittles_join')).toBe(false);
    b.tap('Backspace');
    expect(b.bookOpen()).toBe(false);
    expect(b.table.invited()).not.toBeNull();
    b.tap('Space');
    expect(b.sent.some((i) => i.type === 'skittles_join')).toBe(true);
  });
});

/** Écrans pleins: rien ne s'ouvre par-dessus, et ils ont seuls le clavier. */
const HOME = Object.values(content.places['essai-gare']?.housings ?? {})[0];
const SCREENS: readonly { name: string; root: string; open: (b: Bench) => void }[] = [
  {
    name: 'cuisine',
    root: '.lpl-cook',
    open: (b) => {
      b.emit({
        type: 'kitchen_opened',
        player: ME,
        target: 'cuisiniere',
        station: 'kitchen',
      } as unknown as GameEvent);
    },
  },
  {
    name: 'cuisine, recette en cours',
    root: '.lpl-cook',
    open: (b) => {
      b.emit({
        type: 'cook_started',
        player: ME,
        target: 'cuisiniere',
        recipe: 'gratin-de-pommes-de-terre',
        part: 0,
        seed: 1,
      } as unknown as GameEvent);
    },
  },
  {
    name: 'mode déco',
    root: '.deco',
    open: (b) => {
      const room = HOME?.rooms[0]?.area;
      if (room === undefined) throw new Error('logement d’essai');
      const body = b.sim.world.players[ME].body;
      body.x = room.x + room.w / 2;
      body.y = room.y + room.h / 2;
      b.frames();
      b.tap('KeyB');
    },
  },
];

describe('cuisine et mode déco: aucun autre écran, aucun geste du monde', () => {
  for (const screen of SCREENS)
    it(screen.name, () => {
      for (const code of ALL_KEYS) {
        const b = bench();
        b.sim.world.players[ME].toolbar[0] = { item: 'pain', count: 2 };
        b.sim.world.players[ME].selected = 0;
        screen.open(b);
        b.frames(12);
        expect(b.ui.capturing(), screen.name).toBe(true);
        b.sent.length = 0;
        const at = { ...b.sim.world.players[ME].body };
        b.down(code);
        b.frames(3);
        expect(b.bookOpen(), `${code}: carnet`).toBe(false);
        expect(b.menuOpen(), `${code}: menu`).toBe(false);
        b.up(code);
        b.frames(2);
        const world = b.sent.map((i) => i.type).filter((t) => /^(act|eat|select_slot)$/.test(t));
        expect(world, code).toEqual([]);
        expect(b.sim.world.players[ME].body, code).toMatchObject({ x: at.x, y: at.y });
        b.ui.dispose();
        vi.unstubAllGlobals();
      }
      // Échap ferme l'écran, sans ouvrir le menu du même appui.
      const b = bench();
      screen.open(b);
      b.frames(12);
      b.escape();
      expect(b.menuOpen()).toBe(false);
    });
});

describe('C73: sons du carnet et du rangement', () => {
  it('un coffre s’ouvre avec le seul son de son événement et se referme avec le sien', () => {
    const b = bench();
    b.emit({ type: 'store_opened', player: ME, target: 'coffre-de-gare' });
    b.frames(12);
    expect(b.bookOpen()).toBe(true);
    expect(b.cues).toEqual([]);
    b.tap('Backspace');
    expect(b.cues).toEqual(['rangement-ferme']);
  });

  it('le carnet garde les siens', () => {
    const b = bench();
    b.tap('KeyC');
    b.frames(12);
    b.tap('KeyC');
    expect(b.cues).toEqual(['carnet-ouvre', 'carnet-ferme']);
    expect(notebookCue('notebook', 'store')).toBeNull();
  });
});
