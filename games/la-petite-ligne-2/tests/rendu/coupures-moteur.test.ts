// Le moteur passe au noir aux trois moments prévus (relecture JR05): partie qui s'ouvre, départ du
// train, arrivée. Le vrai moteur, en aplats, sur un faux WebGL: retirer un des trois appels de
// `startCut` fait échouer l'étape de son nom.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Three from 'three';
import type { GameRenderer } from '../../src/rendu/moteur';
import { buildWorld, DEFAULT_MOMENT } from '../../src/atelier/monde';
import { createPlaceState } from '../../src/simulation/noyau/monde';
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

function start(): { engine: GameRenderer; world: ReturnType<typeof buildWorld>['world'] } {
  const { shapes } = content.settings.start;
  const look = (i: 0 | 1): ReturnType<typeof defaultPlayerLook> =>
    defaultPlayerLook(i, null, shapes, '#d9654f', content.catalogue);
  const standing = { pose: 'debout', x: 10, y: 10, facing: 0 } as const;
  const { world } = buildWorld(content, {
    place: 'essai-gare',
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
    onEvent: () => () => undefined,
  };
  const canvas = { clientWidth: 320, clientHeight: 180 } as HTMLCanvasElement;
  const engine = createRenderer({
    canvas,
    view,
    playerColors: ['#d9654f', '#4f8fd9'],
    style: 'aplats',
  });
  if (engine === null) throw new Error('moteur non créé');
  return { engine, world };
}

/** Contexte de dessin qui accepte tout et ne dessine rien. */
const pen: unknown = new Proxy(() => undefined, {
  get: (_target, key) => (key === 'getExtension' ? () => null : pen),
  set: () => true,
  apply: () => pen,
});

beforeEach(() => {
  vi.stubGlobal('window', { devicePixelRatio: 1 });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) });
});
afterEach(() => {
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
});
