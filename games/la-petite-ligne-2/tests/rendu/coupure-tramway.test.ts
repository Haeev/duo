// Partie reprise en plein trajet (RB05): le noir d'ouverture attend le lot du tramway, pour ne jamais
// montrer le voyageur debout dans la rue. Le vrai moteur, en aplats, sur un faux WebGL.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Three from 'three';
import type { Content } from '../../src/donnees/charger';
import type { GameRenderer } from '../../src/rendu/moteur';
import type * as TramLoader from '../../src/rendu/tramway/index';
import { buildWorld, DEFAULT_MOMENT } from '../../src/atelier/monde';
import type { GameView } from '../../src/session';
import { defaultPlayerLook } from '../../src/rendu/personnages/apparence';
import { HAUTEFONTE } from '../aides-hautefonte';
import { tramContent } from '../aides-tram';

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

/** La lecture du lot du tramway, que l'essai peut faire rater. */
const lot = vi.hoisted(() => ({ broken: false }));
vi.mock('../../src/rendu/tramway/index', async (original) => {
  const real = await original<typeof TramLoader>();
  return {
    ...real,
    loadTramRender: () =>
      lot.broken ? Promise.reject(new Error('lot illisible')) : real.loadTramRender(),
  };
});

const { createRenderer } = await import('../../src/rendu/moteur');

const DT = 1 / 30;

function start(content: Content): {
  engine: GameRenderer;
  world: ReturnType<typeof buildWorld>['world'];
} {
  const { shapes } = content.settings.start;
  const look = (i: 0 | 1): ReturnType<typeof defaultPlayerLook> =>
    defaultPlayerLook(i, null, shapes, '#d9654f', content.catalogue);
  const standing = { pose: 'debout', x: 10, y: 10, facing: 0 } as const;
  const { world } = buildWorld(content, {
    place: HAUTEFONTE,
    moment: { ...DEFAULT_MOMENT, minutes: 600 },
    witnesses: [standing, { ...standing, x: 11 }],
    looks: [look(0), look(1)],
    villagers: false,
  });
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
  const canvas = {
    clientWidth: 320,
    clientHeight: 180,
    getContext: () => pen,
  } as unknown as HTMLCanvasElement;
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
  get: (_target, key) => {
    if (key === Symbol.toPrimitive) return () => 0;
    return key === 'getExtension' ? () => null : pen;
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
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('la reprise en tramway', () => {
  it('le noir attend les rames, puis s’ouvre sur le voyage', async () => {
    const { engine, world } = start(await tramContent());
    const place = world.places[HAUTEFONTE];
    if (place === undefined) throw new Error('lieu');
    world.minutes = 10 * 60 + 17;
    const { day } = world.common;
    const trip = { line: 'ceinture', service: 'tour', departure: 10 * 60 + 12, day, from: 0 };
    place.tramway = { rides: [{ ...trip, paid: 'cash', hurry: false }, null], meetings: {} };
    const parts = engine as unknown as { ride: unknown; tramsLoading: boolean };
    // Le code d'une ville à immeubles arrive d'abord: le lieu se bâtit ensuite.
    await vi.waitFor(() => {
      engine.frame(DT);
      expect(engine.placeId()).toBe(HAUTEFONTE);
    }, 20_000);
    // Le lot n'est pas encore là: bien plus d'images que le fondu, et toujours le noir.
    for (let i = 0; i < 60; i++) engine.frame(DT);
    expect(parts.tramsLoading).toBe(true);
    expect(engine.stats().fade).toBe(0);
    expect(engine.veiled()).toBe(true);
    await vi.waitFor(() => {
      expect(parts.tramsLoading).toBe(false);
    }, 20_000);
    // Dès la première lueur, c'est le voyage que l'on voit.
    for (let i = 0; i < 40; i++) {
      engine.frame(DT);
      if (engine.stats().fade > 0) expect(parts.ride).not.toBeNull();
    }
    expect(engine.stats().fade).toBe(1);
    engine.dispose();
  }, 60_000);

  it('le lot ne se lit pas: jamais le voyageur dans la rue, et le voyage dès qu’il est relu (RD05)', async () => {
    lot.broken = true;
    const { engine, world } = start(await tramContent());
    const place = world.places[HAUTEFONTE];
    if (place === undefined) throw new Error('lieu');
    world.minutes = 10 * 60 + 17;
    const { day } = world.common;
    const trip = { line: 'ceinture', service: 'tour', departure: 10 * 60 + 12, day, from: 0 };
    place.tramway = { rides: [{ ...trip, paid: 'cash', hurry: false }, null], meetings: {} };
    const parts = engine as unknown as { ride: unknown; tramsLoading: boolean };
    await vi.waitFor(() => {
      engine.frame(DT);
      expect(engine.placeId()).toBe(HAUTEFONTE);
    }, 20_000);
    await vi.waitFor(() => {
      expect(parts.tramsLoading).toBe(false);
    }, 20_000);
    // Vingt-quatre secondes, bien au-delà du plus long noir (8 s): les nouvelles lectures ratent aussi.
    for (let i = 0; i < 24; i++) {
      engine.frame(1);
      await Promise.resolve();
      expect(engine.stats().fade).toBe(0);
      expect(engine.veiled()).toBe(true);
    }
    lot.broken = false;
    await vi.waitFor(() => {
      engine.frame(1);
      if (engine.stats().fade > 0) expect(parts.ride).not.toBeNull();
      expect(engine.stats().fade).toBe(1);
    }, 20_000);
    expect(parts.ride).not.toBeNull();
    engine.dispose();
  }, 60_000);
});
