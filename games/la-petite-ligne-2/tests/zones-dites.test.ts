// Ce qu'entend un lecteur d'écran (CZ08, suite): chaque message passe par une zone toujours présente,
// qui n'est jamais cachée, et ne se dit qu'une fois; le cadre visible se tait.
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { AGENDA_UI, createAgendaHud } from '../src/interface/annonce';
import { createDialogue } from '../src/interface/dialogue';
import { azertyLabel } from '../src/interface/index';
import { noticeTime } from '../src/interface/temps-avis';
import { createVeil } from '../src/interface/voile';
import type { Intent } from '../src/simulation/noyau/entrees';
import type { TalkView } from '../src/simulation/dialogues/conversation';
import { installDom, type FakeElement } from './aides-dom';
import { afterStory, aubruneContent } from './aides-fetes';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('l’annonce d’une fête se dit une fois, par une zone toujours présente', () => {
  const content = aubruneContent();
  const page = installDom();
  const root = document.createElement('div') as unknown as FakeElement;
  page.body.append(root);
  const { world } = afterStory(content, []);
  world.common.outlook = { weather: 'clear', events: [] };
  const hud = createAgendaHud(root as unknown as HTMLElement, content);
  let now = 0;
  const said: string[] = [];
  const run = (ms: number, menu = false): void => {
    for (const end = now + ms; now < end; now += 100) {
      hud.frame(now, world, menu, false, 0);
      const text = (root.querySelector('.annonce-dite')?.textContent ?? '?').replaceAll(
        '\u00a0',
        ' ',
      );
      if (text !== said.at(-1)) said.push(text);
    }
  };
  world.minutes = AGENDA_UI.eveFrom;
  run(500);
  const zone = root.querySelector('.annonce-dite');
  expect(zone?.getAttribute('role')).toBe('status');
  expect(zone?.getAttribute('aria-live')).toBe('polite');
  const card = root.querySelector('.annonce');
  expect(card?.getAttribute('aria-hidden')).toBe('true');
  expect(card?.getAttribute('role')).toBeNull();
  expect(said).toEqual(['']);
  world.common.outlook = { weather: 'clear', events: ['nuit-des-lumignons'] };
  run(1000);
  // Un menu la cache un moment: elle ne se redit pas ensuite.
  run(1000, true);
  run(AGENDA_UI.showMs + 1000);
  expect(said).toEqual(['', 'Demain : Nuit des lumignons, sur le parvis, à partir de 10 h.', '']);
  hud.dispose();
  expect(root.querySelector('.annonce-dite')).toBeNull();
});

it('l’annonce d’une fête ne compte que le temps où elle se voit, et passe après l’avis et le rappel (DE01, DE06, DF01, DF02)', () => {
  const content = aubruneContent();
  const page = installDom();
  const root = document.createElement('div') as unknown as FakeElement;
  page.body.append(root);
  const { world } = afterStory(content, []);
  world.common.outlook = { weather: 'clear', events: ['nuit-des-lumignons'] };
  world.minutes = AGENDA_UI.eveFrom;
  const add = (className: string): FakeElement => {
    const node = document.createElement('div') as unknown as FakeElement;
    node.className = className;
    node.hidden = true;
    root.append(node);
    return node;
  };
  const [notice, talk] = [add('notice'), add('dialogue')];
  const hud = createAgendaHud(root as unknown as HTMLElement, content);
  let now = 0;
  /** Temps (ms) où elle est à l'écran. */
  const run = (ms: number): number => {
    let shown = 0;
    for (const end = now + ms; now < end; now += 100) {
      hud.frame(now, world, false, false, 0);
      if (root.querySelector('.annonce')?.hidden === false) shown += 100;
    }
    return shown;
  };
  const zone = (): string => root.querySelector('.annonce-dite')?.textContent ?? '?';
  // Rien ne la montre d'abord: l'avis, puis le rappel de décision.
  notice.hidden = false;
  expect(run(20_000)).toBe(0);
  notice.hidden = true;
  noticeTime.banner = true;
  expect(run(20_000)).toBe(0);
  expect(zone()).toBe('');
  noticeTime.banner = false;
  expect(run(2000)).toBe(2000);
  expect(zone()).toContain('Nuit des lumignons');
  // Mode déco, scène, conversation: cachée, elle attend.
  const covers: ((on: boolean) => void)[] = [
    (on) => void root.classList.toggle('lpl-ui--deco', on),
    (on) => void root.classList.toggle('lpl-ui--scene', on),
    (on) => void (talk.hidden = !on),
  ];
  for (const cover of covers) {
    cover(true);
    expect(run(20_000)).toBe(0);
    cover(false);
  }
  // Fenêtre en arrière-plan, ou avis qui passe: elle reste, son temps s'arrête.
  Object.assign(document, { focused: false });
  run(20_000);
  Object.assign(document, { focused: true });
  notice.hidden = false;
  expect(run(20_000)).toBe(20_000);
  notice.hidden = true;
  const rest = run(30_000);
  expect(rest).toBeGreaterThanOrEqual(AGENDA_UI.showMs - 3000);
  expect(rest).toBeLessThanOrEqual(AGENDA_UI.showMs);
  expect(zone()).toBe('');
  hud.dispose();
});

it('« Demain » mise en attente ne reparaît pas le jour même (DJ05)', () => {
  const content = aubruneContent();
  const page = installDom();
  const root = document.createElement('div') as unknown as FakeElement;
  page.body.append(root);
  const { world } = afterStory(content, []);
  world.common.outlook = { weather: 'clear', events: ['nuit-des-lumignons'] };
  world.minutes = AGENDA_UI.eveFrom;
  const hud = createAgendaHud(root as unknown as HTMLElement, content);
  const seen = (): string => {
    const card = root.querySelector('.annonce');
    return card === null || card.hidden ? '' : card.textContent;
  };
  let now = 0;
  const run = (ms: number): void => {
    for (const end = now + ms; now < end; now += 100) hud.frame(now, world, false, false, 0);
  };
  run(1000);
  expect(seen()).toContain('Demain');
  root.classList.add('lpl-ui--scene');
  run(1000);
  // Une autre fête est annoncée pour le lendemain: la liste n'est pas vide pour autant.
  world.common.day += 1;
  world.minutes = 480;
  run(2000);
  root.classList.remove('lpl-ui--scene');
  run(2000);
  expect(seen()).not.toContain('Demain');
  expect(root.querySelector('.annonce-dite')?.textContent).not.toContain('Demain');
  hud.dispose();
});

it('ce qui cache l’interface épargne les zones d’annonce: image au noir, mode déco (DC01, DC07)', () => {
  const read = (name: string): string =>
    readFileSync(new URL(`../src/interface/${name}`, import.meta.url), 'utf8');
  let rules = 0;
  for (const [file, state] of [
    ['interface.css', 'lpl-ui--noir'],
    ['deco/deco.css', 'lpl-ui--deco'],
  ] as const)
    for (const [, spared] of read(file).matchAll(
      new RegExp(`\\.${state} > :not\\(([^)]*)\\)\\s*\\{[^}]*visibility: hidden`, 'g'),
    )) {
      rules += 1;
      expect(spared, file).toContain('.sr-only');
    }
  expect(rules).toBe(2);
});

it('le mot du long noir se dit par une zone déjà là (DC06)', () => {
  const page = installDom();
  const veil = createVeil(document.body);
  const zone = page.body.querySelector('.voile-dit');
  expect(zone?.getAttribute('role')).toBe('status');
  expect(zone?.textContent).toBe('');
  expect(page.body.querySelector('.lpl-voile')?.getAttribute('role')).toBeNull();
  veil.frame(true, 0.5);
  expect(zone?.textContent).toBe('');
  veil.frame(true, 0.7);
  expect(zone?.hidden).toBe(false);
  expect(zone?.textContent).toContain('décor');
  veil.frame(false, 0.1);
  expect(zone?.textContent).toBe('');
});

it('une réplique s’écrit lettre à lettre à l’œil, et se dit une fois, entière (DC03)', () => {
  const page = installDom();
  const root = document.createElement('div') as unknown as FakeElement;
  page.body.append(root);
  const content = aubruneContent();
  const talk = createDialogue(
    root as unknown as HTMLElement,
    content,
    () => undefined,
    azertyLabel,
    () => false,
    () => undefined,
    0,
  );
  const zone = root.querySelector('.replique-dite');
  expect(zone?.getAttribute('aria-live')).toBe('polite');
  expect(root.querySelector('.dlg__text')?.getAttribute('aria-live')).toBeNull();
  const line = 'Le train passe à 5 h 12, et personne ne descend jamais.';
  const view: TalkView = {
    villager: 'firmin',
    node: 'n1',
    speaker: 'firmin',
    text: line,
    emote: null,
    options: [],
    opens: null,
  };
  talk.sync(view, 0);
  const heard = new Set<string>();
  const seen = new Set<string>();
  for (let i = 0; i < 100; i++) {
    talk.frame(50);
    heard.add(zone?.textContent ?? '?');
    seen.add(root.querySelector('.dlg__text')?.textContent ?? '?');
  }
  expect(seen.size).toBeGreaterThan(5);
  // Qui parle, puis sa réplique; la suivante, du même, sans redire son nom (DC06).
  const name = Object.values(content.places)
    .flatMap((p) => p.villagers)
    .find((v) => v.id === 'firmin')?.name;
  expect([...heard]).toEqual([`${name ?? '?'}\u00a0: ${line}`]);
  talk.sync({ ...view, node: 'n2', text: 'Asseyez-vous.' }, 5000);
  expect(zone?.textContent).toBe('Asseyez-vous.');
  talk.sync(null, 6000);
  expect(zone?.textContent).toBe('');
  talk.dispose();
});

it('un autre habitant prend la parole: la voix dit son nom, pas « Toi » (DK05)', () => {
  const page = installDom();
  const root = document.createElement('div') as unknown as FakeElement;
  page.body.append(root);
  const content = aubruneContent();
  const babble: string[] = [];
  const talk = createDialogue(
    root as unknown as HTMLElement,
    content,
    () => undefined,
    azertyLabel,
    () => false,
    ({ villager }) => babble.push(villager),
    0,
    () => 'Alix',
    // Une touche de validation changée par le joueur (DG02).
    (action) => (action === 'confirm' ? ['KeyF'] : action === 'act' ? ['Space'] : []),
  );
  const zone = (name: string): string =>
    (root.querySelector(`.${name}`)?.textContent ?? '?').replaceAll('\u00a0', ' ');
  const guest = content.places.aubrune?.dialogues
    .flatMap((d) => Object.entries(d.nodes).map(([node, n]) => ({ d, node, n })))
    .find(({ d, n }) => n.kind === 'line' && n.speaker !== 'player' && n.speaker !== d.villager);
  if (guest?.n.kind !== 'line') throw new Error('aucune réplique d’un autre habitant');
  const nameOf = (id: string): string =>
    content.places.aubrune?.villagers.find((v) => v.id === id)?.name ?? '?';
  const view = (node: string, speaker: string, text: string, options: unknown[] = []): TalkView =>
    ({
      villager: guest.d.villager,
      node,
      speaker,
      text,
      emote: null,
      options,
      opens: null,
    }) as unknown as TalkView;
  talk.sync(view('n0', guest.d.villager, 'Bonjour.'), 0);
  expect(zone('replique-dite')).toBe(`${nameOf(guest.d.villager)} : Bonjour.`);
  talk.sync(view(guest.node, guest.n.speaker, 'Moi aussi.'), 100);
  expect(zone('replique-dite')).toBe(`${nameOf(guest.n.speaker)} : Moi aussi.`);
  // L'écran montre la même personne que la voix, et c'est elle qu'on entend babiller.
  // Le dessin, sans les numéros internes, propres à chaque portrait posé.
  const draw = (node: FakeElement): string =>
    `${node.tagName}${[...node.attributes].flat().join(' ')}${node.children.map(draw).join('')}`;
  const face = (): string => {
    const [portrait] = root.querySelector('.dlg__bust')?.children ?? [];
    return portrait === undefined ? '' : draw(portrait).replace(/lpl-p\d+-/g, '');
  };
  expect(root.querySelector('.dlg__plate')?.textContent).toBe(nameOf(guest.n.speaker));
  const visitor = face();
  talk.frame(500);
  expect([...new Set(babble)]).toEqual([guest.n.speaker]);
  // Un choix garde à l'écran la dernière réplique, et qui l'a dite.
  const reply = { id: 'a', text: 'Oui.', fails: null, blocked: null };
  talk.sync({ ...view('n1', 'player', '', [reply]), text: null }, 150);
  expect(face()).toBe(visitor);
  talk.sync(view('n1b', guest.d.villager, 'Et voilà.'), 160);
  expect(root.querySelector('.dlg__plate')?.textContent).toBe(nameOf(guest.d.villager));
  expect(face()).not.toBe(visitor);
  talk.sync(view('n2', 'player', 'Merci.'), 200);
  expect(zone('replique-dite')).toBe('Toi : Merci.');
  // Le joueur n'a pas de portrait: l'écran montre celui à qui il parle.
  expect(root.querySelector('.dlg__plate')?.textContent).toBe(nameOf(guest.d.villager));
  // Deux habitants se répondent: chaque changement dit qui parle, une suite du même ne le redit pas.
  const heard = [
    [guest.d.villager, 'Tu viens ?'],
    [guest.n.speaker, 'Plus tard.'],
    [guest.n.speaker, 'Peut-être demain.'],
    [guest.d.villager, 'Demain, alors.'],
    [guest.n.speaker, 'Promis.'],
  ].map(([who = '', text = ''], i) => {
    talk.sync(view(`r${String(i)}`, who, text), 210 + i);
    return zone('replique-dite');
  });
  const [here, there] = [nameOf(guest.d.villager), nameOf(guest.n.speaker)];
  expect(heard).toEqual([
    `${here} : Tu viens ?`,
    `${there} : Plus tard.`,
    'Peut-être demain.',
    `${here} : Demain, alors.`,
    `${there} : Promis.`,
  ]);
  const option = { id: 'a', text: 'Oui.', fails: null, blocked: null };
  talk.sync(view('n3', guest.d.villager, 'Alors ?', [option]), 300, true);
  talk.frame(2000);
  expect(zone('choix-dit')).toMatch(/^Décision à deux, F pour décider, 1 choix\./u);
  talk.dispose();
});

it('les choix d’un dialogue se disent: combien, lequel, sa raison, et la touche (DC06)', () => {
  const page = installDom();
  const root = document.createElement('div') as unknown as FakeElement;
  page.body.append(root);
  const sent: Intent[] = [];
  const talk = createDialogue(
    root as unknown as HTMLElement,
    aubruneContent(),
    (intent) => sent.push(intent),
    azertyLabel,
    () => true,
    () => undefined,
    0,
    () => 'Alix',
  );
  const zone = (): string =>
    (root.querySelector('.choix-dit')?.textContent ?? '?').replaceAll('\u00a0', ' ');
  const option = (id: string, text: string, blocked: string | null = null) => ({
    id,
    text,
    blocked,
    fails: null,
  });
  const view = {
    villager: 'firmin',
    node: 'n1',
    speaker: 'firmin',
    text: 'Alors ?',
    emote: null,
    options: [option('a', 'Oui.'), option('b', 'Voici du pain', 'missing-item')],
    opens: null,
  } as unknown as TalkView;
  talk.sync(view, 0);
  talk.frame(2000);
  expect(zone()).toBe('Ta réponse, 2 choix. 1 sur 2 : Oui. Espace : choisir.');
  talk.key('ArrowDown', 3000);
  const reason = 'Impossible : Il te manque un objet.';
  expect(zone()).toBe(`2 sur 2 : Voici du pain. ${reason}`);
  // Choisi quand même: sa raison se redit, autant de fois qu'on essaie.
  for (let i = 0; i < 2; i++) {
    talk.choose(1);
    expect(zone()).toBe('');
    talk.frame(50);
    expect(zone()).toBe(reason);
  }
  // Trop sale: la bulle de refus passerait sous la fenêtre, le choix dit lui-même où se laver (CG02).
  const dirty = { ...option('c', 'Un bouquet pour toi.'), fails: 'hygiene' };
  talk.sync({ ...view, node: 'n3', options: [dirty] } as unknown as TalkView, 3500);
  talk.frame(2000);
  const wash = 'Lave-toi d’abord, à la pompe ou chez toi';
  expect(root.querySelector('.choice__why')?.textContent).toBe(wash);
  expect(zone()).toContain(`Un bouquet pour toi. Impossible : ${wash}.`);
  talk.choose(0);
  talk.frame(50);
  expect(zone()).toBe(`Impossible : ${wash}.`);
  expect(sent).toEqual([{ type: 'talk_choose', option: 'c' }]);
  talk.unlock();
  // Deux raisons, deux pictos, deux lignes (DJ06).
  const both = { ...dirty, blocked: 'missing-item' };
  talk.sync({ ...view, node: 'n4', options: [both] } as unknown as TalkView, 3600);
  talk.frame(2000);
  expect(root.querySelectorAll('.choice__why').map((n) => n.textContent)).toEqual([
    'Il te manque un objet',
    wash,
  ]);
  expect(zone()).toContain(`Impossible : Il te manque un objet. ${wash}.`);
  // Une décision à deux: la touche Entrée d'abord.
  talk.sync({ ...view, node: 'n2' }, 4000, true);
  talk.frame(2000);
  expect(zone()).toBe('Décision à deux, Entrée pour décider, 2 choix. 1 sur 2 : Oui.');
  talk.sync(null, 6000);
  expect(zone()).toBe('');
  talk.dispose();
});
