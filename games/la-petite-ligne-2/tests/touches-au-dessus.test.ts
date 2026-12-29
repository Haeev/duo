// C25, C65 et C73 de l'audit du 28 décembre 2026: aucune touche ne fait deux choses à la fois. La
// vraie interface (`createInterface`) et les vraies commandes de la boucle tournent sur un DOM
// d'essai: chaque écran qui s'ouvre au-dessus d'une activité reçoit toutes les touches du
// manifeste, et l'activité dessous n'en voit passer aucune.
import { afterEach, describe, expect, it, vi } from 'vitest';
import manifest from '../duo-game.json';
import type { GameAction } from '../src/actions';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { createControls } from '../src/entrees/commandes';
import { COOP_TEXTS } from '../src/interface/basse-cour/textes';
import { createInterface, type GameInterface } from '../src/interface/index';
import { notebookCue } from '../src/interface/sons-carnet';
import type { GameView } from '../src/session';
import { aimOf } from '../src/simulation/briques/visee';
import type { Intent } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { step, type Sim } from '../src/simulation/noyau/pas';
import { remember } from '../src/simulation/regles/memoire';
import { createSkittlesTable, type SkittlesTable } from '../src/simulation/quilles/table';
import { act, contentWith, contextOf, wait } from './aides-l3';
import { rodInHand } from './aides-peche-a-deux';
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
    storage: null,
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

/** Les touches que la ligne lit, et celles qui referment ou valident l'écran au-dessus. */
const LINE_KEYS = ['Space', 'KeyA', 'KeyD', 'KeyS', 'Backspace', 'Enter', 'KeyC', 'KeyQ'];

/** Touches de la ligne montrées enfoncées (gauche, droite, moulinet, épuisette). */
function steering(b: Bench): number {
  return b.page.body.querySelectorAll('.lpl-peche .lpl-peche--appui').length;
}

/** Ferre le poisson: un appui quand le bouchon plonge, comme un joueur qui le voit. */
function hooked(): Bench {
  const b = bench(atThePond());
  b.tap('Space');
  b.tap('Space');
  const plunging = (): boolean =>
    b.page.body.querySelector('.lpl-peche')?.classList.contains('lpl-peche--plonge') === true;
  for (let i = 0; i < 900 && !plunging(); i++) b.frames();
  b.tap('Space');
  expect(b.fishingPhase()).toBe('fight');
  return b;
}

/** Une carpe unique de l'étang, à la pomme, à deux (comme `peche-a-deux-machine-lente.test.ts`). */
function withOldCarp(files: Record<string, Record<string, unknown>>): void {
  files['commun/prises/vieille-carpe.json'] = {
    schema: 1,
    id: 'vieille-carpe',
    kind: 'fish',
    item: 'carpe',
    places: ['essai-gare'],
    hours: { from: 600, to: 720 },
    weathers: [],
    seasons: [],
    rarity: 'rare',
    difficulty: 4,
    fish: {
      force: 0.8,
      nervousness: 0.4,
      rhythm: { pull: 2, rest: 1.2 },
      stamina: 15,
      feints: 1,
      sizeCm: { min: 60, max: 70 },
      shadow: 'huge',
    },
    unique: {
      spot: 'etang',
      when: [{ type: 'remembered', key: 'essai-gare.carpe.affut' }],
      bait: 'pomme',
      crew: 'pair',
      fact: 'essai-gare.carpe.sortie',
      toBag: true,
    },
  };
}
const carpContent = contentWith(withOldCarp);

/** Pêche à deux en cours, ce joueur à la canne (0) ou à l'épuisette (1). */
function paired(angler: PlayerIndex): Bench {
  const sim = newSim(carpContent);
  sim.world.common.day = 15;
  sim.world.minutes = 630;
  sim.world.common.weather = 'clear';
  rodInHand(sim, 0, { x: 6.5, y: 28.2, facing: Math.PI / 2 });
  rodInHand(sim, 1, { x: 8.5, y: 28.2, facing: Math.PI / 2 });
  remember(contextOf(sim), 'essai-gare.carpe.affut', true, 'duo');
  sim.world.players[angler].toolbar[1] = { item: 'pomme', count: 1 };
  wait(sim, 0.1);
  const line = (): unknown => sim.world.places['essai-gare']?.fishing?.lines[angler]?.pair;
  const at = sim.world.players[angler].body;
  const cast = { x: at.x, y: at.y + 2.5 };
  if (angler === 1) act(sim, 1, { type: 'fish_cast', ...cast, bait: 'pomme' });
  const b = bench(sim);
  if (angler === 0) {
    b.tap('Space');
    b.tap('Space');
  }
  for (let i = 0; i < 1500 && line() === undefined; i++) b.frames();
  b.frames(3);
  expect(b.fishingPhase()).toBe(angler === 0 ? 'pair-canne' : 'pair-epuisette');
  return b;
}

/** L'écran des quilles est un lot à la demande: une image le réclame, puis il arrive. */
async function loaded(b: Bench): Promise<void> {
  b.frames();
  await vi.dynamicImportSettled();
}

interface Activity {
  readonly name: string;
  start(): Bench | Promise<Bench>;
  /** L'activité est toujours là, dans le même état. */
  state(b: Bench): unknown;
  /** Une intention de l'activité: aucune ne doit partir. */
  readonly mine: RegExp;
  /** Seulement ces touches (partie longue à mettre en place); absent: toutes. */
  readonly keys?: readonly string[];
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
    name: 'pêche, poisson ferré',
    start: hooked,
    state: (b) => b.fishingPhase(),
    mine: /^(fish_|act$)/,
    brief: true,
    keys: LINE_KEYS,
  },
  {
    name: 'pêche à deux, à la canne',
    start: () => paired(0),
    state: (b) => b.fishingPhase(),
    mine: /^(fish_|act$)/,
    brief: true,
    keys: LINE_KEYS,
  },
  {
    name: 'pêche à deux, à l’épuisette',
    start: () => paired(1),
    state: (b) => b.fishingPhase(),
    mine: /^(fish_|act$)/,
    brief: true,
    keys: LINE_KEYS,
  },
  {
    name: 'quilles, au lancer',
    async start() {
      const b = bench();
      b.emit(started(false));
      await loaded(b);
      b.frames(40);
      return b;
    },
    state: (b) => [b.table.active(), b.table.announced(), b.table.ball(), b.table.gauge()],
    mine: /^(skittles_|act$)/,
  },
  {
    name: 'quilles, carte de fin',
    async start() {
      const b = bench();
      b.emit(started(true), ENDED);
      await loaded(b);
      b.frames(3);
      return b;
    },
    state: (b) => b.table.ended() !== null,
    mine: /^(skittles_|act$)/,
  },
  {
    name: 'invitation aux quilles',
    async start() {
      const b = bench();
      b.emit(INVITED);
      await loaded(b);
      b.frames(3);
      return b;
    },
    state: (b) => b.table.invited() !== null,
    mine: /^(skittles_|act$)/,
  },
];

function activityOf(name: string): Activity {
  const found = ACTIVITIES.find((a) => a.name === name);
  if (found === undefined) throw new Error(name);
  return found;
}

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
      it(`${above.name} au-dessus de: ${activity.name}`, async () => {
        let b = await activity.start();
        const before = activity.state(b);
        for (const code of activity.keys ?? ALL_KEYS) {
          if (activity.brief === true) {
            b.ui.dispose();
            b = await activity.start();
          }
          if (!above.isOpen(b)) {
            above.open(b);
            // Au-delà de la garde d'ouverture: la touche agit vraiment sur l'écran.
            b.frames(12);
          }
          expect(above.isOpen(b), `ouvert avant ${code}`).toBe(true);
          b.sent.length = 0;
          b.cues.length = 0;
          b.down(code);
          b.frames(3);
          expect(steering(b), `${code} sous ${above.name}`).toBe(0);
          b.page.key('keydown', code, true);
          b.frames(2);
          // Écran refermé par la touche, ses répétitions comprises: rien ne mouline ni ne tire.
          expect(steering(b), `${code} tenue`).toBe(0);
          expect(b.cues, `${code} sous ${above.name}`).not.toContain('peche-moulinet');
          b.up(code);
          b.frames(2);
          const leaked = b.sent.map((i) => i.type).filter((t) => activity.mine.test(t));
          expect(leaked, `${code} sous ${above.name}`).toEqual([]);
          expect(activity.state(b), `${code} sous ${above.name}`).toEqual(before);
        }
      });

  it('écran refermé, l’activité retrouve ses touches', async () => {
    const fishing = await activityOf('pêche, visée').start();
    fishing.escape();
    fishing.frames(12);
    fishing.tap('Backspace');
    expect(fishing.menuOpen()).toBe(false);
    expect(fishing.fishingPhase()).toBe('aim');
    fishing.tap('Backspace');
    fishing.frames(2);
    expect(fishing.fishingPhase()).toBe('closed');

    const skittles = await activityOf('quilles, au lancer').start();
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

  it('une boule en cours de dosage est reposée quand le menu s’ouvre', async () => {
    const b = await activityOf('quilles, au lancer').start();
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

  it('le lanceur ouvre le menu en plein dosage: le guetteur reçoit la jauge reposée, une fois', async () => {
    const b = bench();
    b.emit(started(true));
    await loaded(b);
    b.frames(40);
    b.down('Space');
    b.frames(8);
    const aims = (): unknown[] =>
      b.sent.flatMap((i) => (i.type === 'skittles_aim' ? [i.gauge] : []));
    expect(aims().at(-1)).not.toBeNull();
    expect(aims().length).toBeGreaterThan(0);
    b.sent.length = 0;
    b.escape();
    b.frames(10);
    expect(aims()).toEqual([null]);
  });

  it('pêche: une touche tenue est lâchée par l’écran et ne repart que d’un nouvel appui', () => {
    const b = hooked();
    b.down('Space');
    b.down('KeyA');
    b.frames(2);
    expect(steering(b)).toBeGreaterThan(0);
    b.escape();
    b.frames(12);
    expect(steering(b)).toBe(0);
    b.up('KeyA');
    b.up('Space');
    // Espace tenu sur « Reprendre »: ses répétitions ne moulinent pas.
    b.cues.length = 0;
    b.down('Space');
    for (let i = 0; i < 4; i++) {
      b.page.key('keydown', 'Space', true);
      b.frames();
    }
    expect(b.menuOpen()).toBe(false);
    expect(b.cues).not.toContain('peche-moulinet');
    b.up('Space');
    b.frames();
    b.down('Space');
    b.frames();
    expect(b.cues).toContain('peche-moulinet');
  });

  it('pêche: un relâchement perdu dans Duo n’avale pas l’appui suivant', () => {
    const b = hooked();
    b.escape();
    b.frames(12);
    // Deux crans plus bas: « Réglages et touches », validé par Espace; Duo prend le clavier.
    b.tap('KeyS');
    b.tap('KeyS');
    b.down('Space');
    b.frames(2);
    expect(b.menuOpen()).toBe(false);
    b.cues.length = 0;
    b.down('Space');
    b.frames();
    expect(b.cues).toContain('peche-moulinet');
  });

  it('une invitation aux quilles reçue carnet ouvert laisse les touches au carnet', async () => {
    const b = bench();
    b.tap('KeyC');
    b.frames(12);
    b.emit(INVITED);
    await loaded(b);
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

describe('refus de l’hôte sur le nom d’une poule', () => {
  it('la bulle dit la phrase de la basse-cour, pas « Pas possible »', () => {
    const b = bench();
    for (const [reason, text] of Object.entries(COOP_TEXTS.refusals)) {
      b.emit({ type: 'refused', player: ME, reason, target: null });
      b.ui.frame(FRAME);
      expect(b.page.body.querySelector('.prompt__why')?.textContent, reason).toBe(text);
    }
    expect(COOP_TEXTS.refusals['name-promised']).toBe('Ce nom est réservé');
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
