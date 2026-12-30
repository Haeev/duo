// Le vrai moteur anime les bêtes du lieu affiché, à l'heure de l'état reçu, et les oublie quand on
// en part. En aplats, sur un faux WebGL; la bête factice emprunte un modèle du jeu à partie mobile.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type * as Three from 'three';
import { buildWorld, DEFAULT_MOMENT } from '../../src/atelier/monde';
import type { Content } from '../../src/donnees/charger';
import { BeastLayer } from '../../src/rendu/lieu/betes';
import { DECOR_MANIFEST } from '../../src/rendu/lieu/decors-manifeste';
import { defaultPlayerLook } from '../../src/rendu/personnages/apparence';
import type { GameView } from '../../src/session';
import { createPlaceState } from '../../src/simulation/noyau/monde';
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

/** `essai-gare` avec une bête: un modèle dont une partie a deux angles, sur une fiche vivante. */
function withBeast(): Content {
  const game = gameContent();
  const place = game.places['essai-gare'];
  const base = Object.values(game.props)[0];
  const model = Object.entries(DECOR_MANIFEST.models).find(([, sheet]) =>
    Object.values(sheet.nodes ?? {}).some((node) => node.baissee !== undefined),
  )?.[0];
  if (place === undefined || base === undefined || model === undefined)
    throw new Error('données d’essai absentes');
  const props = {
    ...game.props,
    bete: { ...base, id: 'bete', model, bricks: [], neverFades: true as const },
  };
  const beast = { id: 'une-bete', type: 'bete', x: 12, y: 12, rotation: 0 as const };
  const map = { ...place.map, objects: [...place.map.objects, beast] };
  return { ...game, props, places: { ...game.places, 'essai-gare': { ...place, map } } };
}

it('le moteur anime les bêtes du lieu, puis les oublie en partant', () => {
  const update = vi.spyOn(BeastLayer.prototype, 'update');
  const content = withBeast();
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
  const canvas = { clientWidth: 320, clientHeight: 180, getContext: () => pen };
  const engine = createRenderer({
    canvas: canvas as unknown as HTMLCanvasElement,
    view,
    playerColors: ['#d9654f', '#4f8fd9'],
    style: 'aplats',
  });
  if (engine === null) throw new Error('moteur non créé');
  engine.frame(1 / 30);
  engine.frame(1 / 30);
  expect(update).toHaveBeenCalled();
  const [dt, minutes, objects] = update.mock.lastCall ?? [];
  expect([dt, minutes]).toEqual([1 / 30, 600]);
  expect(objects?.objectOf('une-bete')).not.toBeNull();
  world.common.place = 'essai-halte';
  engine.frame(1 / 30);
  update.mockClear();
  engine.frame(1 / 30);
  expect(update).not.toHaveBeenCalled();
  engine.dispose();
});
