// La carte des consignes ne cache pas les têtes: au centre si elle peut, sinon contre un bord, et elle
// s'y tient toute la scène (constat du tramway, 30 décembre 2026).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as screens from '../src/interface/histoire/ecrans';
import { liftPrompt, placeCard } from '../src/interface/histoire/place-avis';
import { createSceneOverlay } from '../src/interface/histoire/scene';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { storyOf } from '../src/simulation/quetes/faits';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { installDom } from './aides-dom';
import { contextOf } from './aides-l3';
import { aubruneContent, both, quietAubrune, stationOnly } from './aides-scenes';

const content = stationOnly(aubruneContent());

/** Une fenêtre de 1 000 points: la carte au centre (300 à 700), à gauche (0 à 400), à droite (600 à 1 000). */
const LEFT: Readonly<Record<string, number>> = { centre: 300, gauche: 0, droite: 600 };
function boxOf(card: HTMLElement): DOMRect {
  const left = LEFT[card.dataset.side ?? 'centre'] ?? NaN;
  return { left, right: left + 400, top: 300, bottom: 500, width: 400, height: 200 } as DOMRect;
}
const head = (x: number, y = 400) => ({ left: x - 5, right: x + 5, top: y - 10, bottom: y + 10 });

let page: ReturnType<typeof installDom>;
beforeEach(() => {
  page = installDom();
});
afterEach(() => {
  page.body.replaceChildren();
});

describe('la place choisie', () => {
  function placed(...heads: ReturnType<typeof head>[]): string | undefined {
    const card = document.createElement('section');
    card.getBoundingClientRect = () => boxOf(card);
    placeCard(card, heads);
    return card.dataset.side;
  }

  it.each([
    ['personne dessous: au centre', [], 'centre'],
    ['une tête au-dessus de la carte: au centre', [head(500, 200)], 'centre'],
    ['une tête sous le centre: à gauche', [head(500)], 'gauche'],
    ['sous le centre et à gauche: à droite', [head(500), head(100)], 'droite'],
    ['partout autant: au centre', [head(500), head(100), head(900)], 'centre'],
    [
      'partout, moins à droite: à droite',
      [head(500), head(450), head(100), head(90), head(900)],
      'droite',
    ],
  ])('%s', (_, heads, side) => {
    expect(placed(...heads)).toBe(side);
  });
});

describe('la bulle d’action', () => {
  /** Une bulle de 200 points sur 36, son bas à `bottom`, relevée comme son style le dit. */
  function lifted(x: number, bottom: number, zoom = 1): { up: () => number; frame: () => void } {
    const root = document.createElement('div');
    const prompt = document.createElement('div');
    prompt.className = 'prompt';
    root.append(prompt);
    const card = document.createElement('section');
    card.getBoundingClientRect = () => boxOf(card);
    const up = (): number =>
      -Number(/-?[\d.]+(?=px$)/.exec(prompt.style.translate)?.[0] ?? 0) * zoom;
    prompt.getBoundingClientRect = () => {
      const low = bottom - up();
      return { left: x, right: x + 200, top: low - 36, bottom: low, width: 200 } as DOMRect;
    };
    return {
      up,
      frame: () => {
        liftPrompt(root, card, zoom);
      },
    };
  }

  it.each([
    ['juste sur le bord de la carte: elle ne bouge pas', 400, 308, 1, false],
    ['à cheval sur le haut de la carte', 400, 330, 1, true],
    ['derrière la carte', 400, 420, 1, true],
    ['en interface agrandie', 400, 330, 1.15, true],
    ['à côté de la carte', 750, 420, 1, false],
    ['qui la frôle de côté', 692, 420, 1, false],
    ['au-dessus de la carte', 400, 290, 1, false],
  ])('%s', (_, x, bottom, zoom, moves) => {
    const { up, frame } = lifted(x, bottom, zoom);
    for (let i = 0; i < 3; i++) frame();
    // Dix points sur le bord de la carte, pas plus, sans trembler d'une image à l'autre.
    expect(Math.abs(up() - (moves ? bottom - 310 : 0))).toBeLessThan(1.2);
  });

  it('la carte partie, elle retrouve sa place', () => {
    const root = document.createElement('div');
    const prompt = document.createElement('div');
    prompt.className = 'prompt';
    prompt.style.translate = '0 -40px';
    root.append(prompt);
    liftPrompt(root, null, 1);
    expect(prompt.style.translate).toBe('');
  });
});

it('elle s’y tient d’une consigne à l’autre, et choisit de nouveau à la scène suivante', () => {
  const sim = quietAubrune(content, 700, 3);
  both(sim, 'portail');
  queueScene(contextOf(sim), 'les-leviers', 0, HOOKS);
  // Où les corps se voient à l'écran: d'abord sous le centre, puis sous la gauche.
  let x = 500;
  const project = vi.fn((_x: number, _y: number, height = 0) => ({ x, y: 420 - height * 10 }));
  const overlay = createSceneOverlay(
    {
      root: page.body as unknown as HTMLElement,
      content,
      keyLabel: () => 'Espace',
      keyTarget: window,
      busy: () => false,
      projectToScreen: project,
    },
    { get: () => screens, load: () => undefined, lost: () => false },
  );
  const proto = Object.getPrototypeOf(page.body) as HTMLElement;
  const measure = vi.spyOn(proto, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    return boxOf(this);
  });
  const side = (): string | undefined =>
    (page.body.querySelector('.scene-card') as unknown as HTMLElement).dataset.side;
  overlay.frame(sim.world, 0, 100);
  expect(side()).toBe('gauche');
  x = 100;
  const run = storyOf(sim.world).scene;
  if (run === null) throw new Error('pas de scène');
  // Une réplique entre deux consignes, puis la suivante: la carte ne saute pas.
  run.beat = 1;
  overlay.frame(sim.world, 0, 200);
  run.beat = 4;
  overlay.frame(sim.world, 0, 300);
  expect(side(), 'même scène').toBe('gauche');
  storyOf(sim.world).scene = null;
  overlay.frame(sim.world, 0, 400);
  storyOf(sim.world).scene = run;
  overlay.frame(sim.world, 0, 500);
  expect(side(), 'une autre scène').toBe('centre');
  measure.mockRestore();
  overlay.dispose();
});
