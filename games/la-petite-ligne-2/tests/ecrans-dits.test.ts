// Les écrans qui se redessinent en entier (carnet, sac, rangement, boutique, atelier, fin de
// chapitre) au lecteur d'écran: tout à l'ouverture, puis seulement ce qui change, par une zone posée
// hors de l'écran. Et la boutique sans vendeur: sa une à demeure (VC02), le bon refus (VC04), son
// nom (VC07).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadContent } from '../src/donnees/charger';
import { createWorkshopScreen } from '../src/interface/atelier/ecran';
import { createShopScreen } from '../src/interface/boutique/ecran';
import { shopModel } from '../src/interface/boutique/modele';
import { createNotebook } from '../src/interface/carnet';
import { createChapterEndPage } from '../src/interface/histoire/page-de-fin';
import { azertyLabel } from '../src/interface/index';
import { refusalText, TEXTS } from '../src/interface/textes';
import type { Intent } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { newSim } from './aides';
import { installDom, type FakeElement } from './aides-dom';
import { heldLot, kitchenContent, machine, SHOP } from './aides-ecrans-tardifs';
import { afterStory, aubruneContent } from './aides-fetes';
import { TRUNK, trunkFiles } from './aides-tronc';

let page: ReturnType<typeof installDom>;
beforeEach(() => {
  page = installDom();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const plain = (text: string): string => text.replace(/[\u00a0\u202f]/gu, ' ');
const said = (zone: string): string =>
  plain(page.body.querySelector(`.${zone}`)?.textContent ?? '?');
const root = (): HTMLElement => page.body as unknown as HTMLElement;

/** Aucune région vivante dans l'écran: il se redessine en entier. */
function quiet(selector: string): void {
  const under = (node: FakeElement): FakeElement[] => [node, ...node.children.flatMap(under)];
  const screen = page.body.querySelector(selector);
  const nodes = screen === null ? [] : under(screen);
  expect(nodes.length).toBeGreaterThan(0);
  for (const node of nodes) {
    expect(node.getAttribute('aria-live')).toBeNull();
    expect(node.getAttribute('role')).not.toBe('status');
  }
}

describe('boutique', () => {
  const content = loadContent(trunkFiles());
  function shopOf(id: string, money: number) {
    const sim = newSim(content);
    sim.world.players[0].money = money;
    const sent: Intent[] = [];
    const screen = createShopScreen(
      root(),
      content,
      (intent) => sent.push(intent),
      azertyLabel,
      0,
      () => true,
    );
    const frame = (): string => {
      screen.frame(sim.world, 0, 1);
      return said('boutique-dite');
    };
    return {
      sim,
      screen,
      frame,
      open(): string {
        screen.open(id, 0);
        return frame();
      },
      key(code: string): string {
        screen.key(code, 1);
        return frame();
      },
      event(event: object): string {
        screen.onEvent({ player: 0, ...event } as GameEvent, 0, 1);
        return frame();
      },
    };
  }

  it('tout à l’ouverture, puis l’article visé, la quantité, l’onglet; un même refus s’entend deux fois', () => {
    const shop = shopOf(SHOP, 500);
    const all = shop.open();
    expect(all).toMatch(/^Buvette de la gare, tenue par La cheffe de gare\. Acheter\. Pain, /u);
    expect(all).toContain('1 sur 2.');
    expect(all).toContain('Entrée : Acheter.');
    // La touche pour parler, et ce que le commerçant a de neuf (PU05).
    expect(all).toContain('Parler à La cheffe de gare (P)');
    quiet('.shop');
    const next = shop.key('ArrowRight');
    expect(next).toMatch(/^Pomme, .* 2 sur 2\. /u);
    expect(next).not.toContain('Buvette');
    expect(shop.key('KeyD')).toMatch(/^Quantité : 2 sur \d\. Total : 1,80 €\.$/u);
    expect(shop.key('KeyE')).toBe('Vendre. Rien à vendre ici.');
    const refused = { type: 'refused', reason: 'not-enough-money', target: SHOP };
    const first = shop.event(refused);
    expect(first).not.toBe('');
    // Vidée une image, puis redite.
    expect(shop.event(refused)).toBe('');
    expect(shop.frame()).toBe(first);
    shop.screen.close();
    expect(said('boutique-dite')).toBe('');
    shop.screen.dispose();
    expect(page.body.querySelector('.boutique-dite')).toBeNull();
  });

  it('la une se lit dès l’achat, tant que l’écran est ouvert, et en revenant le jour même (VC02)', () => {
    const shop = shopOf('tronc-factice', 500);
    const read = (): string => page.body.querySelector('.shop-page')?.textContent ?? '';
    expect(shop.open()).toContain(TRUNK.unattended.principle);
    expect(read()).toBe('');
    const bought = { type: 'shop_bought', shop: 'tronc-factice', item: 'pomme', count: 1 };
    expect(shop.event(bought)).toBe('Merci pour la boîte. La une du premier jour.');
    expect(read()).toBe('La une du premier jour.');
    // Le merci passé, la page reste.
    const later = performance.now() + 60_000;
    vi.spyOn(performance, 'now').mockReturnValue(later);
    shop.frame();
    expect(page.body.querySelector('.shop-say')?.textContent).toBe(TRUNK.unattended.principle);
    expect(read()).toBe('La une du premier jour.');
    // L'écriteau revient à l'œil; la voix, elle, ne coupe pas la lecture (CH02).
    expect(said('boutique-dite')).toBe('Merci pour la boîte. La une du premier jour.');
    shop.screen.close();
    expect(shop.open()).toContain('La une du premier jour.');
    // Le lendemain, une autre une: il faut la prendre.
    shop.screen.close();
    shop.sim.world.common.day += 1;
    shop.open();
    expect(read()).toBe('');
    vi.restoreAllMocks();
  });

  it('trop cher: l’écran dit combien il manque, pour un objet comme pour une pièce de tenue', () => {
    const town = aubruneContent();
    const { world } = afterStory(town, []);
    world.players[0].money = 0;
    const shops = Object.values(town.places.aubrune?.shops ?? {});
    const sells = shops.find((s) => s.sells.length > 0 && (s.pieces ?? []).length > 0);
    if (sells === undefined) throw new Error('aucune boutique d’objets et de tenues');
    const screen = createShopScreen(
      root(),
      town,
      () => undefined,
      azertyLabel,
      0,
      () => true,
    );
    screen.open(sells.id, 0);
    const kinds = new Set<string>();
    for (let i = 0; i < 40; i++) {
      screen.frame(world, 0, 1);
      const tile = page.body.querySelector('.shop-tile.focus');
      const why = plain(page.body.querySelector('.shop-why')?.textContent ?? '');
      if (tile?.className.includes('too-expensive') === true) {
        kinds.add(tile.className.includes('--piece') ? 'pièce' : 'objet');
        expect(why).toMatch(/^Pas assez d’argent, il te manque \d+,\d\d €$/u);
      }
      screen.key('ArrowRight', 1);
    }
    expect([...kinds].sort()).toEqual(['objet', 'pièce']);
    screen.dispose();
  });

  it('un tronc n’est pas un vendeur: la grille porte le nom du dépôt (VC07)', () => {
    const shop = shopOf('tronc-factice', 500);
    shop.open();
    expect(page.body.querySelector('.shop-grid')?.getAttribute('aria-label')).toBe(TRUNK.name);
  });

  it('part prise et bourse vide: l’écran dit la part, comme la simulation (VC04)', () => {
    const shop = shopOf('tronc-factice', 0);
    const place = shop.sim.world.places[shop.sim.world.common.place];
    if (place === undefined) throw new Error('lieu');
    place.shops = {
      ...place.shops,
      'tronc-factice': {
        ...place.shops?.['tronc-factice'],
        sold: { pomme: [1, 2], 'pomme-j0': [1, 2] },
      },
    } as NonNullable<typeof place.shops>;
    const ui = { shop: 'tronc-factice', tab: 'buy', focus: 0, quantity: 1, chest: false } as const;
    const blocked = (me: 0 | 1): string | null | undefined =>
      shopModel(content, shop.sim.world, me, ui)?.detail?.blocked;
    expect(blocked(0)).toBe('share-taken');
    shop.sim.world.players[1].money = 0;
    expect(blocked(1)).toBe('not-enough-money');
    const text = shop.open();
    expect(text).toContain('Ta part du jour est prise');
    // La case dit la même raison, jamais l'argent.
    expect(text).toContain('Pomme, 0,60 € l’unité, ta part du jour est prise. 1 sur 1.');
    expect(text).not.toContain('il te manque');
    expect(page.body.querySelector('.shop-why')?.textContent).toMatch(/^Ta part du jour/u);
    // Poches pleines et bourse vide: les poches d'abord.
    const poor = shop.sim.world.players[1];
    poor.toolbar = poor.toolbar.map(() => ({ item: 'journal', count: 1 }));
    if (poor.bag !== null)
      poor.bag.slots = poor.bag.slots.map(() => ({ item: 'journal', count: 1 }));
    expect(blocked(1)).toBe('pockets-full');
  });
});

describe('carnet et atelier', () => {
  const content = aubruneContent();

  it('le carnet dit l’onglet, la case, ce qu’on tient, la réponse, et les touches une fois', () => {
    const { world } = afterStory(content, []);
    const me = world.players[0];
    me.toolbar[0] = { item: 'pain', count: 2 };
    me.toolbar[1] = { item: 'pomme', count: 1 };
    const book = createNotebook(root(), content, () => undefined, azertyLabel, 0);
    const frame = (): string => {
      book.frame(world, 0);
      return said('carnet-dit');
    };
    const key = (code: string): string => {
      book.key(code, false, 1e6);
      return frame();
    };
    frame();
    book.open(0, 'bag');
    const all = frame();
    expect(all).toMatch(/^Carnet\. Sac\. Pain, 2 sur \d+\. /u);
    expect(all).toContain('Coffre commun 0,00 €.');
    expect(all).toContain('P : Poser.');
    quiet('.carnet');
    expect(key('Space')).toBe('Pain, en main : choisis où le poser.');
    const next = key('ArrowRight');
    expect(next).toMatch(/^Pomme, 1 sur \d+\./u);
    expect(next).not.toContain('Carnet');
    expect(next).not.toContain('Poser');
    // La même réponse, deux fois.
    const refused = { type: 'refused', player: 0, reason: 'too-far', target: null } as const;
    book.onEvent(refused, 0);
    const first = frame();
    expect(first).toBe('Trop loin.');
    book.onEvent(refused, 0);
    expect(said('carnet-dit')).toBe('');
    expect(frame()).toBe(first);
    expect(key('KeyE')).toMatch(/^Quêtes\. /u);
    book.close();
    expect(said('carnet-dit')).toBe('');
    book.dispose();
  });

  it('un refus s’efface dès que la case visée change, survol, clic ou onglet, et à une nouvelle demande (CH01)', () => {
    const { world } = afterStory(content, []);
    const me = world.players[0];
    me.needs.hunger = 100;
    me.toolbar[0] = { item: 'pain', count: 2 };
    me.toolbar[1] = { item: 'pomme', count: 1 };
    const book = createNotebook(root(), content, () => undefined, azertyLabel, 0);
    const frame = (): void => {
      book.frame(world, 0);
    };
    const tile = (i: number): FakeElement => {
      const node = page.body.querySelectorAll('.rack .tile')[i];
      if (node === undefined) throw new Error('case');
      return node;
    };
    const note = (): string => page.body.querySelector('.equip-note')?.textContent ?? '';
    frame();
    book.open(0, 'bag');
    frame();
    const own = note();
    expect(own).not.toBe('');
    const refuse = (): void => {
      book.onEvent({ type: 'refused', player: 0, reason: 'too-far', target: null }, 0);
      frame();
      expect(note()).toBe('Trop loin');
    };
    refuse();
    tile(1).dispatchEvent(Object.assign(new Event('mousemove'), { movementX: 1, movementY: 0 }));
    frame();
    expect(tile(1).className).toContain('focus');
    expect(note(), 'survol').toBe(own);
    refuse();
    tile(0).dispatchEvent(new Event('click'));
    frame();
    expect(note(), 'clic').toBe(own);
    refuse();
    book.key('KeyT', false, 1e6);
    frame();
    expect(note(), 'nouvelle demande').toBe(own);
    refuse();
    book.key('KeyE', false, 1e6);
    book.open(0, 'bag');
    frame();
    expect(note(), 'onglet').toBe(own);
    book.dispose();
  });

  it('un rangement refusé se voit et s’entend (CH06, PU01)', () => {
    const { world } = afterStory(content, []);
    const book = createNotebook(root(), content, () => undefined, azertyLabel, 0);
    book.frame(world, 0);
    book.openStore('coffre', 0);
    book.frame(world, 0);
    expect(said('carnet-dit')).toMatch(/^Rangement\. /u);
    for (const reason of ['store-full', 'pockets-full'] as const) {
      expect(book.onEvent({ type: 'refused', player: 0, reason, target: 'coffre' }, 0)).toBe(true);
      book.frame(world, 0);
      expect(page.body.querySelector('.equip-note')?.textContent).toBe(refusalText(reason));
      expect(said('carnet-dit')).toBe(`${refusalText(reason)}.`);
    }
    book.dispose();
  });

  it('d’une case à sa jumelle, la voix dit laquelle; le coffre et la bourse une seule fois (CH05, PU03)', () => {
    const { world } = afterStory(content, []);
    world.players[0].toolbar = world.players[0].toolbar.map(() => null);
    const book = createNotebook(root(), content, () => undefined, azertyLabel, 0);
    const key = (code: string): string => {
      book.key(code, false, 1e6);
      book.frame(world, 0);
      return said('carnet-dit');
    };
    book.frame(world, 0);
    book.open(0, 'bag');
    book.frame(world, 0);
    expect(said('carnet-dit')).toContain('Coffre commun');
    const [one, two] = [key('ArrowRight'), key('ArrowRight')];
    expect(one).toMatch(/^Case vide, 2 sur \d+\./u);
    expect(two).toMatch(/^Case vide, 3 sur \d+\./u);
    expect(one + two).not.toContain('Coffre commun');
    // Collections: deux inconnus de suite.
    book.open(0, 'collections');
    book.frame(world, 0);
    const [first, second] = [key('ArrowRight'), key('ArrowRight')];
    expect(first).toMatch(/ \d+ sur \d+\./u);
    expect(second).not.toBe(first);
    book.dispose();
  });

  it('une page sans rien à viser dit pourquoi (PU04)', () => {
    const { world } = afterStory(content, []);
    world.progress.quests = {};
    world.players[0].bag = null;
    const book = createNotebook(root(), content, () => undefined, azertyLabel, 0);
    book.frame(world, 0);
    book.open(0, 'bag');
    book.frame(world, 0);
    expect(said('carnet-dit')).toContain(TEXTS.notebook.noBag);
    book.open(0, 'quests');
    book.frame(world, 0);
    const shown = page.body.querySelector('.page--g .page__zone')?.textContent ?? '';
    expect(page.body.querySelector('.page .focus')).toBeNull();
    const words = plain(shown).replace(/\s+/gu, ' ').trim().split(' ').slice(-3).join(' ');
    expect(said('carnet-dit')).toContain(words.replace(/\.$/u, ''));
    book.dispose();
  });

  it('aux réglages, un cran ne relit que ce qui change (PU08)', () => {
    const { world } = afterStory(content, []);
    const book = createNotebook(root(), content, () => undefined, azertyLabel, 0);
    book.frame(world, 0);
    book.open(0, 'settings');
    book.frame(world, 0);
    const right = (): string =>
      plain(page.body.querySelector('.page--d .page__zone')?.textContent ?? '');
    expect(right().length).toBeGreaterThan(20);
    book.key('ArrowDown', false, 1e6);
    book.frame(world, 0);
    const before = said('carnet-dit');
    book.key('ArrowRight', false, 1e6);
    book.frame(world, 0);
    const step = said('carnet-dit');
    expect(step).not.toBe(before);
    expect(step.length).toBeLessThan(right().length);
    book.dispose();
  });

  it('l’atelier dit le poste, l’ouvrage, ce qui manque, puis le refus une seule fois', () => {
    const { world } = afterStory(content, []);
    const bench = (content.places.aubrune?.map.objects ?? []).find((o) => o.type === 'etabli');
    if (bench === undefined) throw new Error('établi');
    const screen = createWorkshopScreen(
      root(),
      content,
      () => undefined,
      azertyLabel,
      0,
      () => true,
    );
    const key = (code: string): string => {
      screen.key(code, 1);
      screen.frame(world, 0, 1);
      return said('atelier-dit');
    };
    screen.open(bench.id, 0);
    screen.frame(world, 0, 1);
    expect(said('atelier-dit')).toMatch(/^Atelier : Établi\. Fabriquer\. .* 1 sur \d+\. /u);
    quiet('.ws');
    const next = key('ArrowRight');
    expect(next).toMatch(/ 2 sur \d+\. /u);
    expect(next).not.toContain('Établi');
    expect(key('Enter')).toBe('Il manque des matériaux.');
    // Les coups se comptent à l'oreille aussi (PU07).
    const hit = { type: 'craft_hit', target: bench.id, plan: 'p', player: 0 } as const;
    screen.onEvent({ ...hit, progress: 0.25 }, 0, 1);
    screen.frame(world, 0, 1);
    expect(said('atelier-dit')).toContain('Ouvrage à 25 %.');
    screen.dispose();
  });
});

it('la fin de chapitre dit son texte, puis qui l’on attend', () => {
  const { world } = afterStory(aubruneContent(), []);
  const model = {
    id: 'fin',
    title: 'Aubrune',
    lines: ['Le train repart.'],
    closed: false,
    otherClosed: false,
  };
  let closed = false;
  const end = createChapterEndPage(
    root(),
    () => ({ ...model, closed }),
    () => undefined,
    azertyLabel,
    () => undefined,
  );
  end.frame(world, 0, 0);
  expect(said('fin-dite')).toMatch(/^Aubrune\. Le train repart\. Espace : /u);
  closed = true;
  end.frame(world, 0, 100);
  expect(said('fin-dite')).toContain(world.players[1].name);
  expect(said('fin-dite')).not.toContain('Le train repart.');
});

it('un écran attendu se dit une fois, avec la touche pour renoncer', () => {
  const held = heldLot();
  const m = machine(newSim(kitchenContent), 0, held.lot);
  const zone = (): string => plain(m.root.querySelector('.attente-dite')?.textContent ?? '?');
  m.frames(2);
  expect(zone()).toBe('');
  m.emit({ type: 'shop_opened', player: 0, shop: SHOP });
  m.frames(60);
  expect(m.shows('.lpl-attente')).toBe(true);
  expect(zone()).toContain('Retour');
  m.key('Escape');
  m.key('Backspace');
  m.frames(2);
  expect(zone()).toBe('');
});
