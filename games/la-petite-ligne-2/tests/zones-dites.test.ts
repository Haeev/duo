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
  // Une décision à deux: la touche Entrée d'abord.
  talk.sync({ ...view, node: 'n2' }, 4000, true);
  talk.frame(2000);
  expect(zone()).toBe('Décision à deux, Entrée pour décider, 2 choix. 1 sur 2 : Oui.');
  talk.sync(null, 6000);
  expect(zone()).toBe('');
  talk.dispose();
});
