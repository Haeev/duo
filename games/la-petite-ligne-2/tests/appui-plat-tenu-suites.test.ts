// Suite de appui-plat-tenu: la fête au repos ne garde plus son plat (KG06), la cible qui s'éloigne ou
// le geste démenti ne font pas manger (KK02, KK07), chaque refus se dit (KK03, KK05), et l'appareil
// photo prend la rame qui part (KK06).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMealHint } from '../src/interface/astuce-plat-garde';
import { screenLot } from '../src/interface/ecrans-tardifs';
import { azertyLabel } from '../src/interface/index';
import { eatPrompt } from '../src/interface/manger';
import { refusalText, TEXTS } from '../src/interface/textes';
import { eatRefusal, heldMeal } from '../src/simulation/besoins/manger';
import { aimOf } from '../src/simulation/briques/visee';
import { requestKey } from '../src/simulation/demandes/reglages';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { installDom, type FakeElement } from './aides-dom';
import { heldLot, machine } from './aides-ecrans-tardifs';
import { act, contextOf, wait } from './aides-l3';
import { remember } from '../src/simulation/regles/memoire';
import { afterStory, aubruneContent, dayAt } from './aides-fetes';
import { put } from './aides-noyau';
import { aubruneAt } from './aides-suites-aubrune';
import { atDoor, inTown, sansFoule, tramContent } from './aides-tram';

const content = aubruneContent();
const raisons = (events: readonly GameEvent[]): string[] =>
  events.flatMap((e) => (e.type === 'refused' ? [e.reason] : []));
function enMain(sim: Sim, item: string): void {
  const [moi] = sim.world.players;
  moi.toolbar[0] = { item, count: 2 };
  moi.selected = 0;
  moi.needs.hunger = 30;
}
const reste = (sim: Sim): number => sim.world.players[0].toolbar[0]?.count ?? 0;
/** Midi à Aubrune, sans scène, dans un coin de la friche où rien ne se vise. */
function dansLaFriche(): Sim {
  const sim = aubruneAt(content, {});
  const { story } = sim.world.common;
  if (story !== undefined) Object.assign(story, { scene: null, queue: [] });
  sim.world.minutes = 720;
  put(sim, 0, 360.5, 90.5, 0);
  expect(aimOf(sim, 0)).toBeNull();
  return sim;
}

describe('KG06: le plat d’une fête', () => {
  it('se garde le jour dit, et se mange le reste de l’année', () => {
    const sim = afterStory(content, ['concours-de-la-soupe']);
    sim.world.progress.quests['le-concours-de-la-soupe'] = {
      chapter: 'le-concours',
      step: 'marmite',
      done: false,
      passed: ['ouverture'],
    };
    enMain(sim, 'soupe-de-legumes');
    const refus = (jour: number): string | null | undefined => {
      dayAt(sim, jour, 12 * 60);
      if (sim.world.common.story !== undefined) sim.world.common.story.scene = null;
      return heldMeal(sim, 0)?.refusal;
    };
    const jours = Array.from({ length: 56 }, (_, i) => refus(56 + i));
    expect(jours.filter((r) => r === 'quest-meal')).toHaveLength(1);
    expect(jours.filter((r) => r === null)).toHaveLength(55);
  });
});

/** Après l'histoire, un œuf en main et l'étape de la Nuit des lumignons qui en demande un. */
function oeufDesLumignons(): { sim: Sim; refus: (jour: number) => string | null | undefined } {
  const sim = afterStory(content, ['la-nuit-des-lumignons']);
  const etapes =
    content.places.aubrune?.quests['la-nuit-des-lumignons']?.chapters.flatMap((c) =>
      c.steps.map((s) => ({ chapter: c.id, ...s })),
    ) ?? [];
  const n = etapes.findIndex((e) => e.done.some((d) => d.type === 'deliver' && d.item === 'oeuf'));
  const etape = etapes[n];
  if (etape === undefined) throw new Error('étape de l’œuf absente');
  sim.world.progress.quests['la-nuit-des-lumignons'] = {
    chapter: etape.chapter,
    step: etape.id,
    done: false,
    passed: etapes.slice(0, n).map((e) => e.id),
  };
  const refus = (jour: number): string | null | undefined => {
    dayAt(sim, jour, 12 * 60);
    if (sim.world.common.story !== undefined) sim.world.common.story.scene = null;
    enMain(sim, 'oeuf');
    return heldMeal(sim, 0)?.refusal;
  };
  return { sim, refus };
}
const ANNEE = Array.from({ length: 56 }, (_, i) => 56 + i);

it('KG06: l’œuf de la Nuit des lumignons se garde ce jour-là, et se mange le reste de l’année', () => {
  const { refus } = oeufDesLumignons();
  const jours = ANNEE.map(refus);
  expect(jours.filter((r) => r === 'quest-meal')).toHaveLength(1);
  expect(jours.filter((r) => r === null)).toHaveLength(55);
});

/** Un plat en main, une bûche visée devant soi. */
function devantLaBuche(): { sim: Sim; pile: { x: number } } {
  const sim = dansLaFriche();
  enMain(sim, 'pain');
  const { body } = sim.world.players[0];
  const pile = { id: 901, stack: { item: 'buche', count: 1 }, x: body.x + 0.7, y: body.y };
  sim.world.places.aubrune?.ground.push(pile);
  wait(sim, 0.2);
  expect(sim.world.players[0].aim).toBe('sol-901');
  return { sim, pile };
}

describe('KK02: la grâce des objets au sol vaut pour le plat tenu', () => {
  it.each([
    [100, 2, ['late']],
    [250, 2, ['late']],
    [400, 1, []],
  ])('appui %i ms après que la cible s’efface: il reste %i pains', (ms, pains, refus) => {
    const { sim, pile } = devantLaBuche();
    pile.x += 30;
    wait(sim, ms / 1000);
    const events = act(sim, 0, { type: 'act', tick: sim.world.tick, target: null });
    expect(reste(sim)).toBe(pains);
    expect(raisons(events)).toEqual(refus);
  });

  it.each([
    ['sans bulle', { target: null }],
    ['l’écran nommait encore la cible', { target: 'sol-901' }],
  ] as const)(
    'QB03: un plat gardé n’a pas de bulle à faire clignoter: la raison se dit, %s',
    (_n, dit) => {
      const { sim, refus } = oeufDesLumignons();
      expect(ANNEE.some((jour) => refus(jour) === 'quest-meal')).toBe(true);
      put(sim, 0, 360.5, 90.5, 0);
      const { body } = sim.world.players[0];
      const pile = { id: 901, stack: { item: 'buche', count: 1 }, x: body.x + 0.7, y: body.y };
      sim.world.places.aubrune?.ground.push(pile);
      wait(sim, 0.2);
      expect(sim.world.players[0].aim).toBe('sol-901');
      if (dit.target === null) pile.x += 30;
      else body.facing += Math.PI;
      wait(sim, 0.1);
      expect(raisons(act(sim, 0, { type: 'act', tick: sim.world.tick, ...dit }))).toEqual([
        'quest-meal',
      ]);
      expect(reste(sim)).toBe(2);
    },
  );

  it('l’appui nommait une cible sortie du regard: il se perd, et la bulle « Manger » le montre', () => {
    const { sim } = devantLaBuche();
    sim.world.players[0].body.facing += Math.PI;
    wait(sim, 1 / SIM_HZ);
    expect(aimOf(sim, 0)).toBeNull();
    const appui = { type: 'act', tick: sim.world.tick, target: 'sol-901' } as const;
    expect(raisons(act(sim, 0, appui))).toEqual(['late']);
    expect(reste(sim)).toBe(2);
    // Sans plat, aucune bulle à montrer: silence.
    sim.world.players[0].toolbar[0] = null;
    expect(raisons(act(sim, 0, { ...appui, tick: sim.world.tick }))).toEqual([]);
  });
});

describe('le retour à l’écran', () => {
  beforeEach(() => {
    installDom();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('la bulle « Manger » clignote quand l’appui se perd', () => {
    const { sim, pile } = devantLaBuche();
    const ecran = machine(sim, 0, heldLot().lot);
    ecran.frames(3);
    pile.x += 30;
    wait(sim, 0.1);
    ecran.frames(1);
    const bulle = (): FakeElement | null => ecran.root.querySelector('.prompt');
    expect(ecran.shows('.prompt')).toBe(true);
    expect(bulle()?.textContent).toMatch(/Manger/);
    ecran.emit(...act(sim, 0, { type: 'act', tick: sim.world.tick, target: null }));
    ecran.frames(1);
    expect(bulle()?.classList.contains('prompt--blink')).toBe(true);
    expect(reste(sim)).toBe(2);
  });
});

describe('ventre plein, petites demandes', () => {
  it('sans faim, le plat gardé dit « plus faim », pas qu’il est gardé', () => {
    const { sim, refus } = oeufDesLumignons();
    expect(ANNEE.some((jour) => refus(jour) === 'quest-meal')).toBe(true);
    sim.world.players[0].needs.hunger = 100;
    expect(heldMeal(sim, 0)?.refusal).toBe('not-hungry');
  });

  it.each([
    ['barnabe-pain', 'pain'],
    ['colette-pommes', 'pomme'],
    ['martial-mures', 'mures'],
  ])('la petite demande %s ne garde pas le plat', (demande, item) => {
    const fiche = content.places.aubrune?.requests?.list.find((r) => r.item === item);
    expect(fiche?.id).toBe(demande);
    const sim = dansLaFriche();
    for (const q of Object.values(sim.world.progress.quests)) q.done = true;
    remember(contextOf(sim), requestKey('aubrune', 'du-jour'), demande, 'duo');
    remember(contextOf(sim), requestKey('aubrune', 'etat'), 'open', 'duo');
    enMain(sim, item);
    expect(heldMeal(sim, 0)?.refusal).toBeNull();
  });
});

describe('KK02, KK07: ce que l’écran montrait à l’instant', () => {
  it.each([
    ['l’écran le dit', { target: null }],
    ['il n’en dit rien', {}],
  ] as const)('la cible s’éloigne d’un joueur à l’arrêt, %s: rien n’est mangé', (_nom, dit) => {
    const sim = dansLaFriche();
    enMain(sim, 'pain');
    const { body } = sim.world.players[0];
    const pile = { id: 901, stack: { item: 'buche', count: 1 }, x: body.x + 0.7, y: body.y };
    sim.world.places.aubrune?.ground.push(pile);
    wait(sim, 0.2);
    expect(sim.world.players[0].aim).toBe('sol-901');
    pile.x += 30;
    wait(sim, 1 / SIM_HZ);
    expect(aimOf(sim, 0)).toBeNull();
    const events = act(sim, 0, { type: 'act', tick: sim.world.tick, ...dit });
    expect(reste(sim)).toBe(2);
    expect(raisons(events)).toEqual(['late']);
    // Une seconde plus tard, l'écran montre « Manger »: la touche mange.
    wait(sim, 1);
    act(sim, 0, { type: 'act', tick: sim.world.tick, target: null });
    expect(reste(sim)).toBe(1);
  });

  it('second appui pendant un geste que l’hôte n’a jamais lancé: rien n’est mangé', () => {
    const sim = dansLaFriche();
    enMain(sim, 'pain');
    wait(sim, 1);
    // L'écran de l'invité joue encore son geste: il ne nomme rien, mais date son appui.
    expect(raisons(act(sim, 0, { type: 'act', tick: sim.world.tick }))).toEqual(['late']);
    expect(reste(sim)).toBe(2);
  });
});

describe('KK03: le plat gardé se dit en peu de mots, et se mange depuis le sac', () => {
  it('le refus a son propre texte, quatre mots au plus', () => {
    const texte = refusalText('quest-meal');
    expect([TEXTS.refusalDefault, refusalText('story-item')]).not.toContain(texte);
    expect(texte.split(' ').length).toBeLessThanOrEqual(4);
  });

  it('la première fois seulement, un avis dit qu’il se mange depuis le sac', () => {
    installDom();
    const { sim, refus } = oeufDesLumignons();
    expect(ANNEE.some((jour) => refus(jour) === 'quest-meal')).toBe(true);
    const ecran = machine(sim, 0, heldLot().lot);
    ecran.frames(2);
    const appui = { type: 'refused', player: 0, reason: 'quest-meal', target: null } as const;
    ecran.emit({ ...appui, player: 1 });
    ecran.frames(2);
    expect(ecran.notice()).not.toContain('Tu peux le manger');
    ecran.emit(appui);
    ecran.frames(2);
    expect(ecran.notice().replaceAll('\u00a0', ' ')).toContain(
      `Tu peux le manger depuis le carnet (${azertyLabel('KeyC')}).`,
    );
    const vus = new Map<string, string>();
    const memoire = {
      getItem: (k: string) => vus.get(k) ?? null,
      setItem: (k: string, v: string) => void vus.set(k, v),
    };
    const rappel = createMealHint(memoire);
    expect([rappel.first(), rappel.first(), createMealHint(memoire).first()]).toEqual([
      true,
      false,
      false,
    ]);
    // Sans mémoire de la machine: une fois par partie.
    const sans = createMealHint(null);
    expect([sans.first(), sans.first()]).toEqual([true, false]);
    vi.unstubAllGlobals();
  });

  it('l’avis n’est noté « vu » qu’une fois à l’écran, et ne paraît pas longtemps après (IR03)', () => {
    installDom();
    const { sim, refus } = oeufDesLumignons();
    expect(ANNEE.some((jour) => refus(jour) === 'quest-meal')).toBe(true);
    const ecran = machine(sim, 0, heldLot().lot);
    const appui = { type: 'refused', player: 0, reason: 'quest-meal', target: null } as const;
    const dit = (): boolean => ecran.notice().includes('Tu peux le manger');
    ecran.frames(2);
    // Une conversation tient la file: l'avis attend, trop longtemps pour servir encore.
    sim.world.players[0].talk = { villager: 'firmin', dialogue: 'firmin-quotidien', node: 'n1' };
    ecran.emit(appui);
    ecran.frames(2200);
    sim.world.players[0].talk = null;
    ecran.frames(40);
    expect(dit()).toBe(false);
    // Jamais lu: le refus suivant le dit, une fois, et l'autre refus ne le répète pas.
    ecran.emit(appui);
    ecran.frames(4);
    expect(dit()).toBe(true);
    ecran.frames(400);
    expect(dit()).toBe(false);
    ecran.emit(appui);
    ecran.frames(40);
    expect(dit()).toBe(false);
    vi.unstubAllGlobals();
  });

  it('la réponse de la partie passe avant la mention, qui revient après une flèche (IR01)', () => {
    installDom();
    const { sim, refus } = oeufDesLumignons();
    expect(ANNEE.some((jour) => refus(jour) === 'quest-meal')).toBe(true);
    const ecran = machine(sim, 0, screenLot);
    ecran.frames(2);
    ecran.key('KeyC');
    ecran.frames(2);
    const dit = (): string | undefined => ecran.root.querySelector('.equip-note')?.textContent;
    expect(dit()).toBe('L’histoire en a besoin');
    for (const reason of ['too-far', 'other-pockets-full', 'tram-drop']) {
      ecran.emit({ type: 'refused', player: 0, reason, target: null });
      ecran.frames(2);
      expect(dit(), reason).toBe(refusalText(reason));
      ecran.key('ArrowRight');
      ecran.key('ArrowLeft');
      ecran.frames(2);
      expect(dit(), reason).toBe('L’histoire en a besoin');
    }
    // Ventre plein, le bouton se refuse: la réponse au don passe encore avant.
    sim.world.players[0].needs.hunger = 100;
    ecran.frames(2);
    const full = dit();
    ecran.emit({ type: 'refused', player: 0, reason: 'too-far', target: null });
    ecran.frames(2);
    expect(dit()).toBe(refusalText('too-far'));
    expect(full).not.toBe(refusalText('too-far'));
    vi.unstubAllGlobals();
  });

  it('dans le sac, la raison est sous le bouton « Manger », qui reste ouvert', () => {
    installDom();
    const { sim, refus } = oeufDesLumignons();
    expect(ANNEE.some((jour) => refus(jour) === 'quest-meal')).toBe(true);
    const ecran = machine(sim, 0, screenLot);
    ecran.frames(2);
    ecran.key('KeyC');
    ecran.frames(2);
    const fiche = (): string => ecran.root.textContent;
    expect(fiche()).toContain(TEXTS.notebook.eat);
    expect(fiche()).toContain('L’histoire en a besoin');
    const dit = ecran.root.querySelector('.equip-note');
    expect(dit?.textContent).toBe('L’histoire en a besoin');
    // Un mot, pas un refus: le bouton agit.
    expect(dit?.classList.contains('equip-note--ok')).toBe(true);
    ecran.key('Enter');
    expect(ecran.sent).toContainEqual({ type: 'eat', from: { area: 'toolbar', index: 0 } });
    // Le ventre plein passe avant.
    sim.world.players[0].needs.hunger = 100;
    ecran.frames(2);
    expect(ecran.root.querySelector('.equip-note')?.textContent).toBe('Tu n’as plus faim');
    // Un pain ordinaire ne dit rien.
    enMain(sim, 'pain');
    ecran.frames(2);
    expect(ecran.root.querySelector('.equip-note')).toBeNull();
    vi.unstubAllGlobals();
  });

  it('un pain ordinaire a sa bulle « Manger »; le plat gardé non, et le sac le laisse manger', () => {
    const { sim, refus } = oeufDesLumignons();
    expect(ANNEE.some((jour) => refus(jour) === 'quest-meal')).toBe(true);
    expect(eatPrompt(content, sim.world, 0, 'Espace')).toBeNull();
    // Le bouton du sac: celui-ci n'est pas grisé, et l'hôte sert.
    expect(eatRefusal(sim, 0, 'oeuf')).toBeNull();
    const events = act(sim, 0, { type: 'eat', from: { area: 'toolbar', index: 0 } });
    expect(events).toContainEqual({ type: 'ate', player: 0, item: 'oeuf' });
    expect(reste(sim)).toBe(1);
    enMain(sim, 'pain');
    expect(eatPrompt(content, sim.world, 0, 'Espace')).not.toBeNull();
  });
});

describe('KK06: la rame qui part', () => {
  it.each([
    ['appareil-photo', 'geste'],
    ['filet', 'geste'],
    ['tartine', 'refus'],
  ] as const)('%s en main, sans bulle: %s', async (item, attendu) => {
    const ville = await tramContent(sansFoule);
    const sim = inTown(ville, 605);
    enMain(sim, item);
    atDoor(sim, 0);
    wait(sim, 0.1);
    while ((sim.world.players[0].aim ?? '').startsWith('tram-')) wait(sim, 1 / SIM_HZ);
    const events = act(sim, 0, { type: 'act', tick: sim.world.tick, target: null });
    expect(raisons(events).includes('tram-gone')).toBe(attendu === 'refus');
    expect(
      sim.world.players[0].gesture !== null || events.some((e) => /^photo|^net_swung/.test(e.type)),
    ).toBe(attendu === 'geste');
  });
});
