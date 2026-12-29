// Zone d'annonce des fêtes pour un lecteur d'écran (CZ08, suite): là avant l'annonce, elle en reçoit
// la phrase entière, puis se vide; le cadre visible se tait.
import { afterEach, expect, it, vi } from 'vitest';
import { AGENDA_UI, createAgendaHud } from '../src/interface/annonce';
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
