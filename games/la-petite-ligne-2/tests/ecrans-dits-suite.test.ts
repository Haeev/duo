// Les écrans dits, suite (relecture de la tranche 19): une page qui change de sujet se relit (AL01,
// AK03), l'Indicateur parle (PU04, AK02), la carte ne récite plus ses lieux (AK04), le Sac et ses
// deux rangées (AL02), un refus qui arrive en retard (AL05), un besoin à zéro (AK05), et une seule
// raison par article en boutique (AK06, AL06).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { ReadonlyWorld } from '../src/etat/monde';
import { shopModel } from '../src/interface/boutique/modele';
import { createShopScreen } from '../src/interface/boutique/ecran';
import { createNotebook, type NotebookExtras } from '../src/interface/carnet';
import { mapModel } from '../src/interface/carnet/carte';
import { worldSources } from '../src/interface/carnet/lectures';
import { plansOf } from '../src/interface/carnet/plan';
import { azertyLabel } from '../src/interface/index';
import { refusalText } from '../src/interface/textes';
import { dataFiles } from './aides';
import { installDom } from './aides-dom';
import { afterStory, aubruneContent } from './aides-fetes';
import { inTown, sansFoule, tramContent } from './aides-tram';

let page: ReturnType<typeof installDom>;
beforeEach(() => {
  page = installDom();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const plain = (text: string): string => text.replace(/[\u00a0\u202f]/gu, ' ');
const voice = (): string => plain(page.body.querySelector('.carnet-dit')?.textContent ?? '?');
const root = (): HTMLElement => page.body as unknown as HTMLElement;

function openBook(content: Content, world: ReadonlyWorld, extras: NotebookExtras = {}) {
  const book = createNotebook(root(), content, () => undefined, azertyLabel, 0, extras);
  const frame = (): string => {
    book.frame(world, 0);
    return voice();
  };
  frame();
  return {
    book,
    frame,
    open: (tab: string): string => {
      book.open(0, tab);
      return frame();
    },
    key: (code: string): string => {
      book.key(code, false, 1e6);
      return frame();
    },
  };
}

describe('carnet', () => {
  const content = aubruneContent();
  const plans = plansOf(dataFiles());
  const real = worldSources(content, { plans });
  const here = (world: ReadonlyWorld) => {
    const read = real.map(world, 0);
    if (read !== null) return read;
    // La carte se gagne: les essais la prennent telle qu'elle sera.
    const plan = plans[world.common.place];
    if (plan === undefined) throw new Error('plan');
    const players = world.players.map(({ body }, index) => ({
      index: index as PlayerIndex,
      name: 'Ada',
      x: body.x,
      y: body.y,
    }));
    return { plan, players, villagers: [], closed: [], night: false };
  };

  it('sans carte puis avec: la page se relit, fermée ou non (AL01)', () => {
    const { world } = afterStory(content, []);
    let owned = false;
    const { book, frame, open } = openBook(content, world, {
      sources: {
        ...real,
        map: (w) => (owned ? here(w) : null),
        mapHint: () => 'Demande un plan au guichet.',
      },
    });
    expect(open('map')).toContain('Demande un plan au guichet.');
    owned = true;
    // Page ouverte: la carte arrive, son titre se dit.
    const arrived = frame();
    expect(arrived).toMatch(/Carte d[e’]/u);
    expect(arrived).not.toContain('guichet');
    book.close();
    const again = open('map');
    expect(again).toMatch(/Carte d[e’]/u);
    expect(again).not.toContain('guichet');
    book.dispose();
  });

  it('fermée puis rouverte, la page redit tout, tel que c’est maintenant (AL01)', () => {
    let hint = 'Demande un plan au guichet.';
    const { world } = afterStory(content, []);
    const { book, open } = openBook(content, world, {
      sources: { ...real, map: () => null, mapHint: () => hint },
    });
    const first = open('map');
    book.close();
    expect(open('map')).toBe(first);
    book.close();
    hint = 'Le guichet est fermé.';
    const later = open('map');
    expect(later).toContain('Le guichet est fermé.');
    expect(later).not.toContain('Demande');
    book.dispose();
  });

  it('aux Quêtes vides, « Demain » ne se redit pas le lendemain (AK03)', () => {
    const { world } = afterStory(content, []);
    world.progress.quests = {};
    world.minutes = 1200;
    world.common.outlook = { weather: 'clear', events: ['nuit-des-lumignons'] };
    const { book, frame, open } = openBook(content, world);
    expect(open('quests')).toContain('Demain : Nuit des lumignons');
    world.common.day += 1;
    world.common.outlook = { weather: 'clear', events: [] };
    world.minutes = 420;
    const next = frame();
    expect(next).not.toBe('');
    expect(next).not.toContain('Demain');
    book.dispose();
  });

  it('la carte dit son titre, où l’on est et combien de lieux; les lieux un par un ensuite (AK04)', () => {
    const { world } = afterStory(content, []);
    const { places } = mapModel(here(world));
    expect(places.length).toBeGreaterThan(10);
    const { book, open, key } = openBook(content, world, { sources: { ...real, map: here } });
    const all = open('map');
    expect(all).toMatch(/Carte d[e’]/u);
    expect(all).toContain(`${String(places.length)} lieux. Tu es près de : `);
    expect(all).not.toContain('Quête suivie');
    // Un ou deux noms: celui du curseur, et le même dans « Tu es près de ».
    const named = new Set(places.filter((p) => all.includes(p.name)).map((p) => p.name));
    expect(named.size).toBeLessThanOrEqual(2);
    const moved = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown']
      .map(key)
      .find((text) => text !== all);
    expect(moved).toBeDefined();
    expect(moved).not.toContain(' lieux.');
    book.dispose();
  });

  it('de la barre au sac, sur la même pile, la voix redit la case (AL02)', () => {
    const { world } = afterStory(content, []);
    const me = world.players[0];
    if (me.bag === null) throw new Error('sac');
    me.toolbar = me.toolbar.map(() => ({ item: 'pomme', count: 1 }));
    // Autant de cases dans le sac que dans la barre: rien d'autre que la rangée ne les distingue.
    me.bag.slots = me.toolbar.map(() => ({ item: 'pomme', count: 1 }));
    const { book, frame, open, key } = openBook(content, world);
    open('bag');
    const right = key('ArrowRight');
    expect(right).toContain('Pomme');
    // Le même texte: la zone se vide une image, puis il s'entend de nouveau.
    book.key('ArrowDown', false, 1e6);
    expect(voice()).toBe('');
    expect(frame()).toBe(right);
    book.dispose();
  });

  it('un refus arrivé après le changement de case dit de quel objet il parle (AL05)', () => {
    const { world } = afterStory(content, []);
    const me = world.players[0];
    me.toolbar[0] = { item: 'pain', count: 2 };
    me.toolbar[1] = { item: 'pomme', count: 1 };
    const { book, frame, open, key } = openBook(content, world);
    const refuse = (): string => {
      book.onEvent({ type: 'refused', player: 0, reason: 'too-far', target: null }, 0);
      frame();
      return plain(page.body.querySelector('.equip-note')?.textContent ?? '');
    };
    open('bag');
    key('KeyT');
    expect(refuse()).toBe('Trop loin');
    key('KeyT');
    key('ArrowRight');
    expect(refuse()).toBe('Pain : Trop loin');
    // La demande est réglée: le refus suivant ne la cite plus.
    expect(refuse()).toBe('Trop loin');
    book.dispose();
  });

  it('un refus tardif du coffre commun ne cite aucun objet du sac (JM02)', () => {
    const { world } = afterStory(content, []);
    const me = world.players[0];
    me.toolbar[0] = { item: 'pain', count: 2 };
    me.toolbar[1] = { item: 'pomme', count: 1 };
    me.toolbar[2] = null;
    const { book, frame, open, key } = openBook(content, world);
    const refuse = (): string => {
      book.onEvent({ type: 'refused', player: 0, reason: 'not-enough-money', target: null }, 0);
      frame();
      return plain(page.body.querySelector('.equip-note')?.textContent ?? '');
    };
    open('bag');
    const said = plain(refusalText('not-enough-money'));
    for (const code of ['KeyV', 'KeyR']) {
      key(code);
      key('ArrowRight');
      expect(refuse(), code).toBe(said);
      key('ArrowLeft');
    }
    // Un déplacement parle de ce qu'on tenait, pas de la case d'arrivée.
    key('Space');
    key('ArrowRight');
    key('Space');
    key('ArrowRight');
    expect(refuse()).toBe(`Pain : ${said}`);
    book.dispose();
  });

  it('en tête du carnet, un besoin à zéro ne ressemble pas à un besoin bas (AK05)', () => {
    const { world } = afterStory(content, []);
    const me = world.players[0];
    Object.assign(me.needs, { hunger: 0, sleep: 10, hygiene: 90 });
    Object.assign(me.tiers, { hunger: 'blocked', sleep: 'low', hygiene: 'ok' });
    const { book, open } = openBook(content, world);
    open('bag');
    const classes = page.body
      .querySelectorAll('.needs--inline .need')
      .map((n) => ['need--low', 'need--zero'].map((c) => n.className.includes(c)));
    expect(classes).toEqual([
      [true, true],
      [true, false],
      [false, false],
    ]);
    book.dispose();
  });
});

describe('Indicateur des trams (PU04, AK02)', () => {
  it('dit son titre, l’arrêt et ses heures; Q et D disent l’arrêt suivant', async () => {
    const content = await tramContent(sansFoule);
    const { world } = inTown(content, 600);
    const { book, frame, open, key } = openBook(content, world);
    open('map');
    key('KeyH');
    await vi.dynamicImportSettled();
    const first = frame();
    const stop = (): string =>
      plain(
        page.body.querySelector('[role=tab][aria-selected=true].lpl-tram-stop')?.textContent ?? '',
      );
    const start = stop();
    expect(start).not.toBe('');
    // Le titre, l'arrêt et ses heures d'abord; la page des rendez-vous ensuite.
    const order = [`${start}. L’Indicateur.`, 'Prochains départs', 'Rendez-vous'].map((s) =>
      first.indexOf(s),
    );
    expect(Math.min(...order)).toBeGreaterThanOrEqual(0);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(first).toMatch(/\d+ h/u);
    const next = key('KeyD');
    expect(stop()).not.toBe(start);
    expect(next).toContain(stop());
    expect(next, 'les rendez-vous ne se redisent pas').not.toContain('Rendez-vous');
    book.dispose();
  });
});

describe('boutique: une seule raison, la même sur la case et sur la fiche', () => {
  const content = aubruneContent();
  const SHOP = 'epicerie-ferrand';
  function shopAt(chest: boolean) {
    const { world } = afterStory(content, []);
    const def = content.places.aubrune?.shops[SHOP];
    const tiles =
      shopModel(content, world, 0, { shop: SHOP, tab: 'buy', focus: 0, quantity: 1, chest })
        ?.tiles ?? [];
    const line = def?.sells.find((l) => l.payment === 'purse-or-chest');
    const focus = tiles.findIndex((t) => t.item === line?.item);
    if (line === undefined || focus < 0) throw new Error('article payé au coffre');
    const read = () =>
      shopModel(content, world, 0, { shop: SHOP, tab: 'buy', focus, quantity: 1, chest })?.detail;
    return { world, line, read };
  }

  it('le coffre paie une part: le manque dit est le vrai (AK06)', () => {
    for (const chest of [false, true]) {
      const { world, line, read } = shopAt(chest);
      world.players[0].money = 100;
      world.common.chest = 200;
      expect(line.price).toBeGreaterThan(300);
      const detail = read();
      expect(detail?.blocked).toBe('not-enough-money');
      expect(detail?.tile.state).toBe('too-expensive');
      expect(detail?.tile.missing).toBe(line.price - (chest ? 300 : 100));
    }
  });

  it('poches pleines et sans argent: la case dit les poches, comme la fiche (AL06)', () => {
    const { world, read } = shopAt(false);
    const me = world.players[0];
    me.money = 0;
    me.toolbar = me.toolbar.map(() => ({ item: 'journal', count: 1 }));
    if (me.bag !== null) me.bag.slots = me.bag.slots.map(() => ({ item: 'journal', count: 1 }));
    expect(read()?.blocked).toBe('pockets-full');
    expect(read()?.tile.state).toBe('pockets-full');
    const screen = createShopScreen(
      root(),
      content,
      () => undefined,
      azertyLabel,
      0,
      () => true,
    );
    screen.open(SHOP, 0);
    screen.frame(world, 0, 1);
    const text = plain(page.body.querySelector('.boutique-dite')?.textContent ?? '');
    expect(text).toContain('tes poches sont pleines');
    expect(text).not.toContain('il te manque');
    screen.dispose();
  });
});
