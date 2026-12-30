// Le moteur passe au noir aux trois moments prévus (relecture JR05): partie qui s'ouvre, départ du
// train, arrivée. Le vrai moteur, en aplats, sur un faux WebGL: retirer un des trois appels de
// `startCut` fait échouer l'étape de son nom.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Three from 'three';
import type { GameRenderer } from '../../src/rendu/moteur';
import { buildWorld, DEFAULT_MOMENT } from '../../src/atelier/monde';
import { createPlaceState } from '../../src/simulation/noyau/monde';
import type { TiledPlace } from '../../src/rendu/lieu/grand-lieu';
import { InkKit } from '../../src/rendu/encre/index';
import type { GameEvent } from '../../src/simulation/noyau/evenements';
import type { GameView } from '../../src/session';
import { defaultPlayerLook } from '../../src/rendu/personnages/apparence';
import { gameContent } from '../aides';

vi.mock('three', async (original) => {
  const three = await original<typeof Three>();
  class WebGLRenderer {
    readonly info = { render: { calls: 0, triangles: 0 }, memory: { geometries: 0, textures: 0 } };
    readonly shadowMap = { enabled: false, type: 0, autoUpdate: true, needsUpdate: false };
    toneMappingExposure = 1;
    readonly setPixelRatio = vi.fn();
    readonly setSize = vi.fn();
    readonly render = vi.fn();
    readonly dispose = vi.fn();
    readonly forceContextLoss = vi.fn();
  }
  return { ...three, WebGLRenderer };
});

const { createRenderer } = await import('../../src/rendu/moteur');

const content = gameContent();
const DT = 1 / 30;

function start(
  place = 'essai-gare',
  style: 'aplats' | 'encre' = 'aplats',
): {
  engine: GameRenderer;
  world: ReturnType<typeof buildWorld>['world'];
  /** Donne un événement de la simulation au moteur. */
  tell: (event: object) => void;
} {
  const listeners: ((event: GameEvent) => void)[] = [];
  const { shapes } = content.settings.start;
  const look = (i: 0 | 1): ReturnType<typeof defaultPlayerLook> =>
    defaultPlayerLook(i, null, shapes, '#d9654f', content.catalogue);
  const standing = { pose: 'debout', x: 10, y: 10, facing: 0 } as const;
  const { world } = buildWorld(content, {
    place,
    moment: { ...DEFAULT_MOMENT, minutes: 600 },
    witnesses: [standing, { ...standing, x: 11 }],
    looks: [look(0), look(1)],
    villagers: false,
  });
  const halt = content.places['essai-halte'];
  if (halt === undefined) throw new Error('essai-halte absente');
  world.places['essai-halte'] = createPlaceState(content, halt);
  const view: GameView = {
    content,
    role: 'host',
    world: () => world,
    frame: () => world,
    aim: () => null,
    localIndex: () => 0,
    send: () => undefined,
    onEvent: (listener) => {
      listeners.push(listener);
      return () => undefined;
    },
  };
  const canvas = {
    clientWidth: 320,
    clientHeight: 180,
    getContext: () => pen,
  } as unknown as HTMLCanvasElement;
  const engine = createRenderer({
    canvas,
    view,
    playerColors: ['#d9654f', '#4f8fd9'],
    style,
  });
  if (engine === null) throw new Error('moteur non créé');
  const tell = (event: object): void => {
    for (const listener of listeners) listener(event as GameEvent);
  };
  return { engine, world, tell };
}

/** Le faux contexte a-t-il les extensions du rendu encré ? */
let inkReady = false;
/** Contexte de dessin qui accepte tout et ne dessine rien. */
const pen: unknown = new Proxy(() => undefined, {
  get: (_target, key) => {
    if (key === Symbol.toPrimitive) return () => 0;
    return key === 'getExtension' && !inkReady ? () => null : pen;
  },
  set: () => true,
  apply: () => pen,
});

beforeEach(() => {
  vi.stubGlobal('window', {
    devicePixelRatio: 1,
    location: { search: '' },
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) });
});
afterEach(() => {
  inkReady = false;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('le moteur passe au noir', () => {
  it('à l’ouverture d’une partie, au départ du train et à l’arrivée', () => {
    const { engine, world } = start();
    const light = (): number => engine.stats().fade;
    const settle = (): void => {
      for (let i = 0; i < 30; i++) engine.frame(DT);
      expect(light()).toBe(1);
    };
    engine.frame(DT);
    expect(light(), 'ouverture').toBe(0);
    settle();
    world.common.phase = 'travel';
    world.common.place = 'essai-halte';
    world.common.travel = {
      to: 'essai-halte',
      boarded: [true, true],
      loaded: [true, true],
      since: world.tick,
    };
    engine.frame(DT);
    expect(light(), 'départ').toBe(0);
    settle();
    world.common.phase = 'day';
    world.common.travel = null;
    engine.frame(DT);
    expect(light(), 'arrivée').toBe(0);
    settle();
    engine.dispose();
  });

  it('une porte ou la nuit éteignent la vue pour les touches, sans couper l’interface (JK03)', () => {
    const { engine, world, tell } = start();
    for (let i = 0; i < 40; i++) engine.frame(DT);
    expect([engine.lit(), engine.blind(), engine.passing()]).toEqual([true, false, false]);
    /** Joue des images jusqu'à la pleine lumière; rend les secondes à l'aveugle, puis en fondu. */
    const until = (): { blind: number; dim: number } => {
      const out = { blind: 0, dim: 0 };
      for (let i = 0; i < 200; i++) {
        engine.frame(DT);
        // L'interface, elle, ne se ferme pas à chaque porte.
        expect(engine.veiled()).toBe(false);
        expect(engine.passing()).toBe(engine.blind());
        if (engine.lit()) return out;
        out[engine.blind() ? 'blind' : 'dim'] += DT;
      }
      throw new Error('jamais éclairé');
    };
    world.players[0].body.x += 8;
    const door = until();
    expect(door.blind).toBeGreaterThan(0.15);
    expect(door.blind).toBeLessThan(0.4);
    expect(door.dim).toBeGreaterThan(0);
    // L'autre joueur passe une porte: rien ne change ici.
    world.players[1].body.x += 8;
    engine.frame(DT);
    expect([engine.lit(), engine.blind()]).toEqual([true, false]);
    tell({ type: 'day_started', day: 2, slept: true });
    const night = until();
    expect(night.blind).toBeGreaterThan(0.6);
    // Sans contrôle seulement tant que l'image ne se lit pas, sur 1,6 s de fondu.
    expect(night.blind).toBeLessThan(0.75);
    expect(night.dim).toBeGreaterThan(0);
    engine.dispose();
  });

  it('prévient le rendu encré à chaque coupure: il attend un vrai tri de la scène neuve', () => {
    inkReady = true;
    const expected = vi.spyOn(InkKit.prototype, 'expectScene');
    vi.spyOn(InkKit.prototype, 'frame').mockImplementation(() => undefined);
    const { engine, world } = start('essai-gare', 'encre');
    expect(engine.stats().style).toBe('encre');
    engine.frame(DT);
    expect(expected, 'ouverture').toHaveBeenCalledTimes(1);
    // Rien n'a encore été trié: le noir tient, et ce joueur est retenu.
    for (let i = 0; i < 20; i++) engine.frame(DT);
    expect(engine.stats().fade).toBe(0);
    expect(engine.veiled()).toBe(true);
    // Au-delà du délai, en temps réel, la lumière revient quand même.
    for (let i = 0; i < 12; i++) engine.frame(1);
    expect(engine.veiled()).toBe(false);
    world.common.phase = 'travel';
    world.common.travel = {
      to: 'essai-gare',
      boarded: [true, true],
      loaded: [true, true],
      since: world.tick,
    };
    engine.frame(DT);
    expect(expected, 'départ').toHaveBeenCalledTimes(2);
    world.common.phase = 'day';
    world.common.travel = null;
    engine.frame(DT);
    expect(expected, 'arrivée').toHaveBeenCalledTimes(3);
    engine.dispose();
  });

  it('partie reprise dehors: les amorces du grand lieu servent tant que le noir tient', () => {
    const { engine } = start('aubrune');
    const primers = (): boolean | undefined =>
      (engine as unknown as { tiled: TiledPlace | null }).tiled?.root.getObjectByName('amorces')
        ?.visible;
    engine.frame(DT);
    expect(engine.veiled()).toBe(true);
    expect(primers()).toBe(true);
    for (let i = 0; i < 30; i++) engine.frame(DT);
    expect(engine.veiled()).toBe(false);
    expect(primers()).toBe(false);
    engine.dispose();
  }, 30_000);
});
