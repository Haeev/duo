// L'image qui charge un lieu est longue, et le rendu saute d'ordinaire l'image qui suit une longue
// (`INK_SETTINGS.breath`). Au début d'une coupure elle doit se dessiner, au noir, et le rendu ne
// doit pas se dire prêt d'après la scène d'avant (relecture JU01).
import { OrthographicCamera, Scene, Vector3, type WebGLRenderer } from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { type InkFrame, InkKit } from '../../src/rendu/encre/index';

/** Accepte tout et ne dessine rien: moteur graphique, contexte, canevas. */
const nothing: unknown = new Proxy(() => undefined, {
  get: (_target, key) => (key === Symbol.toPrimitive ? () => 0 : nothing),
  set: () => true,
  apply: () => nothing,
});

let now = 0;
beforeEach(() => {
  now = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('document', { createElement: () => nothing });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('dessine l’image du chargement et attend un vrai tri avant de se dire prêt', () => {
  const kit = new InkKit(undefined, { meter: false });
  const render = vi.fn();
  const renderer = new Proxy({} as WebGLRenderer, {
    get: (_target, key) => (key === 'render' ? render : nothing),
    set: () => true,
  });
  const frame: InkFrame = {
    dt: 0.016,
    minutes: 720,
    sheet: null,
    weather: null,
    indoor: false,
    focusX: 0,
    focusZ: 0,
    viewRadius: 10,
    toCamera: new Vector3(0, 1, 0),
    place: null,
    lights: null,
    exposure: 0,
    width: 320,
    height: 180,
  };
  const draw = (ms: number): number => {
    now += ms;
    render.mockClear();
    kit.frame(renderer, new Scene(), new OrthographicCamera(), frame);
    return render.mock.calls.length;
  };
  draw(16);
  expect(draw(16)).toBeGreaterThan(0);
  expect(kit.warm()).toBe(true);
  // Un lieu chargé dans une image ordinaire: l'image longue est sautée.
  expect(draw(900)).toBe(0);
  while (draw(16) === 0);
  kit.expectScene();
  expect(kit.warm()).toBe(false);
  expect(draw(900)).toBeGreaterThan(0);
  expect(kit.warm()).toBe(true);
});
