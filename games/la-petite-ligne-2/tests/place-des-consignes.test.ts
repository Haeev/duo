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
  /** Une bulle de 200 points sur 36 là où le HUD la pose; où elle est après `liftPrompt`. */
  function moved(
    x: number,
    bottom: number,
    side: string,
    zoom: number,
    seen: ReturnType<typeof head> | null = null,
  ): number[] {
    const root = document.createElement('div');
    const prompt = document.createElement('div');
    prompt.className = 'prompt';
    root.append(prompt);
    const card = document.createElement('section');
    card.dataset.side = side;
    card.getBoundingClientRect = () => boxOf(card);
    const shift = (): number[] => {
      const [dx = 0, dy = 0] = (prompt.style.translate || '0 0').split(' ').map(Number.parseFloat);
      return [dx * zoom, dy * zoom];
    };
    prompt.getBoundingClientRect = () => {
      const [dx = 0, dy = 0] = shift();
      const [left, low] = [x + dx, bottom + dy];
      return { left, right: left + 200, top: low - 36, bottom: low, width: 200 } as DOMRect;
    };
    // Plusieurs images: elle ne tremble pas.
    for (let i = 0; i < 3; i++) liftPrompt(root, card, zoom, seen);
    return shift();
  }

  it.each([
    ['juste sur le bord: elle ne bouge pas', 400, 308, 'centre', 1, [0, 0]],
    ['à cheval sur le haut: elle remonte', 400, 330, 'centre', 1, [0, -20]],
    ['derrière la carte au centre: elle remonte', 400, 420, 'centre', 1, [0, -110]],
    ['en interface agrandie: autant de points à l’écran', 400, 330, 'centre', 1.15, [0, -20]],
    ['à côté: elle ne bouge pas', 750, 420, 'centre', 1, [0, 0]],
    ['au-dessus: elle ne bouge pas', 400, 290, 'centre', 1, [0, 0]],
    ['la frôle de côté: elle ne bouge pas', 692, 420, 'centre', 1, [0, 0]],
    ['carte à gauche, bas de l’écran: un pas à droite', 360, 480, 'gauche', 1, [30, 0]],
    ['carte à droite, bas de l’écran: un pas à gauche', 440, 480, 'droite', 1, [-30, 0]],
    ['plus loin de côté que du haut: elle remonte', 690, 480, 'droite', 1, [0, -170]],
  ])('%s', (_, x, bottom, side, zoom, expected) => {
    const [dx = NaN, dy = NaN] = moved(x, bottom, side, zoom);
    expect(Math.abs(dx - (expected[0] ?? NaN))).toBeLessThan(1);
    expect(Math.abs(dy - (expected[1] ?? NaN))).toBeLessThan(1);
  });

  it('la tête du joueur au-dessus: plutôt un pas de côté, même plus long', () => {
    expect(moved(440, 330, 'droite', 1)[0], 'sans tête').toBe(0);
    const [dx = NaN, dy = NaN] = moved(440, 330, 'droite', 1, head(630, 290));
    expect([Math.round(dx), Math.round(dy)]).toEqual([-30, 0]);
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

describe('la carte grandit, ou la fenêtre change', () => {
  /** L'écran du premier joueur devant les leviers; sa tête à (`x`, `y`), la carte haute de `height`. */
  function drawn() {
    const at = { x: 500, y: 200, mate: 200, height: 200 };
    const sim = quietAubrune(content, 700, 3);
    both(sim, 'portail');
    // Seuls les deux joueurs, au même endroit: les habitants marchent, la carte ne les suit pas.
    for (const v of Object.values(sim.world.places.aubrune?.villagers ?? {}))
      if (v.life !== undefined) v.life.presence = 'away';
    queueScene(contextOf(sim), 'les-leviers', 0, HOOKS);
    const mine = sim.world.players[0].body;
    const project = (x: number, _y: number, height = 0) => ({
      x: at.x,
      y: (x === mine.x ? at.y : at.mate) - height * 10,
    });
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
      const { left, right, bottom, width } = boxOf(this);
      const { height } = at;
      return { left, right, bottom, width, top: 500 - height, height } as DOMRect;
    });
    let now = 0;
    return {
      at,
      frame: (ms = 100): string | undefined => {
        for (let t = 0; t < ms; t += 100) overlay.frame(sim.world, 0, (now += 100));
        return (page.body.querySelector('.scene-card') as unknown as HTMLElement).dataset.side;
      },
      end: () => {
        measure.mockRestore();
        overlay.dispose();
      },
    };
  }

  it('petite, elle ne cache personne au centre; grandie sur le joueur, elle se range', () => {
    const { at, frame, end } = drawn();
    expect(frame()).toBe('centre');
    at.height = 250;
    expect(frame(), 'grandie sans couvrir personne').toBe('centre');
    at.height = 400;
    expect(frame()).toBe('gauche');
    at.height = 200;
    expect(frame(), 'rapetissée: elle ne revient pas').toBe('gauche');
    end();
  });

  it('sans grandir, elle laisse passer le joueur; s’il reste dessous, elle se range', () => {
    const { at, frame, end } = drawn();
    frame();
    at.y = 400;
    expect(frame(600), 'il passe').toBe('centre');
    at.y = 200;
    expect(frame(1000), 'il est passé').toBe('centre');
    // L'image se recadre après une porte ou un plan de caméra: il était hors du cadre, il y reste.
    at.y = 400;
    expect(frame(1500)).toBe('gauche');
    end();
  });

  it('elle ne suit pas l’autre joueur, ni un habitant: seulement qui regarde cet écran', () => {
    const { at, frame, end } = drawn();
    frame();
    at.mate = 400;
    expect(frame(3000)).toBe('centre');
    end();
  });

  it('plein écran pendant la scène: elle choisit de nouveau, une fois l’image recadrée', () => {
    const { at, frame, end } = drawn();
    frame();
    const before = window.innerWidth;
    Object.assign(window, { innerWidth: 1920 });
    at.y = 400;
    expect(frame(1000)).toBe('gauche');
    Object.assign(window, { innerWidth: before });
    end();
  });
});
