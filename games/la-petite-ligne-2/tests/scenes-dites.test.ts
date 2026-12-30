// Les scènes au lecteur d'écran (DC06): le titre, qui parle, « Rien que pour toi », la consigne et sa
// touche, l'erreur, la scène manquée; et la réplique coupée par le carnet se redit au retour.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ScreensLot } from '../src/interface/histoire/charge';
import { sideWord } from '../src/interface/cote';
import { otherDirection } from '../src/interface/modeles';
import { createSceneCards } from '../src/interface/histoire/consignes';
import * as screens from '../src/interface/histoire/ecrans';
import {
  sceneCardModel,
  sceneScreenModel,
  type SceneCardModel,
} from '../src/interface/histoire/modele';
import { HISTOIRE_SETTINGS } from '../src/interface/histoire/reglages';
import { createSceneLine } from '../src/interface/histoire/replique';
import { createSceneOverlay } from '../src/interface/histoire/scene';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { installDom } from './aides-dom';
import { contextOf, wait } from './aides-l3';
import { aubruneContent, both, playThrough, quietAubrune } from './aides-scenes';

const content = aubruneContent();
const lot: ScreensLot = { get: () => screens, load: () => undefined, lost: () => false };
let page: ReturnType<typeof installDom>;
beforeEach(() => {
  page = installDom();
});
afterEach(() => {
  vi.unstubAllGlobals();
});
const isRole = (to: string): boolean => to !== 'both';
const zone = (name: string): string =>
  (page.body.querySelector(`.${name}`)?.textContent ?? '?').replaceAll('\u00a0', ' ');
const keyLabel = (code: string): string =>
  code === 'Space' ? 'Espace' : code.replace('Digit', '');

it('le titre et la réplique: « Scène : ... », puis qui parle; coupée, elle se redit', () => {
  const sim = quietAubrune(content, 700);
  both(sim, 'pg0');
  queueScene(contextOf(sim), 'le-semaphore-manchot', 0, HOOKS);
  wait(sim, 0.1);
  let busy = false;
  const band = createSceneLine(
    {
      root: page.body as unknown as HTMLElement,
      content,
      send: () => undefined,
      keyLabel,
      reduced: () => true,
      onBabble: () => undefined,
      openGuardMs: 0,
      busy: () => busy,
    },
    lot,
  );
  let now = 0;
  const frame = (): void => {
    now += 50;
    band.frame(sim.world, 0, now, 50);
  };
  frame();
  const title = content.places.aubrune?.scenes['le-semaphore-manchot']?.title ?? '?';
  expect(zone('titre-dit')).toBe(`Scène : ${title.replaceAll('\u00a0', ' ')}`);
  for (let i = 0; i < 200 && zone('replique-dite') === ''; i++) {
    wait(sim, 0.1);
    frame();
  }
  const line = sceneScreenModel(sim.world, content, 0)?.line;
  if (line === null || line === undefined) throw new Error('réplique');
  const who = line.speaker.kind === 'narrator' ? 'Récit' : line.speaker.name;
  const said = zone('replique-dite');
  expect(said.startsWith(`${line.audience === 'me' ? 'Rien que pour toi. ' : ''}${who} : `)).toBe(
    true,
  );
  busy = true;
  frame();
  expect(zone('replique-dite')).toBe('');
  busy = false;
  frame();
  expect(zone('replique-dite')).toBe(said);
  band.dispose();
});

it('la consigne: quoi faire et avec quelle touche; l’erreur, deux fois; la scène manquée', () => {
  const sim = quietAubrune(content, 700, 3);
  both(sim, 'po');
  queueScene(contextOf(sim), 'les-leviers', 0, HOOKS);
  playThrough(sim, 'les-leviers', { until: 4 });
  const cards = createSceneOverlay(
    {
      root: page.body as unknown as HTMLElement,
      content,
      keyLabel,
      keyTarget: window,
      busy: () => false,
    },
    lot,
  );
  cards.frame(sim.world, 0, 0);
  const told = zone('consigne-dite');
  expect(told).toContain('Choisis avec les touches.');
  expect(told).toMatch(/ 1 : .+ 2 : /u);
  expect(page.body.querySelector('.scene-card__msg')?.getAttribute('role')).toBeNull();
  const wrong = { type: 'scene_gesture', scene: 'les-leviers', part: 0, player: 0 } as const;
  for (const at of [100, 200]) {
    cards.onEvent({ ...wrong, state: 'wrong' }, 0, at);
    expect(zone('consigne-dite')).toBe('');
    // Une image avec la zone vide: rempli dans la foulée, le même texte ne s'entendrait pas (DK06).
    cards.frame(sim.world, 0, at + 10);
    expect(zone('consigne-dite')).toBe('');
    cards.frame(sim.world, 0, at + 20);
    expect(zone('consigne-dite')).toBe('Pas celle-là. Parlez-en à deux.');
  }
  // Le message passé, la consigne se redit.
  cards.frame(sim.world, 0, 300 + HISTOIRE_SETTINGS.gestureMessageMs);
  expect(zone('consigne-dite')).toContain('Choisis avec les touches.');
  cards.onEvent(
    { type: 'scene_ended', scene: 'l-autorail-creme', completed: false, missed: 'away' },
    0,
    9000,
  );
  cards.frame(sim.world, 0, 9100);
  expect(zone('scene-manquee-dite')).toMatch(/5\sh\s12/u);
  cards.dispose();
});

it.each([
  ['Ada', 'dès qu’Ada'],
  ['Hugo', 'dès qu’Hugo'],
  ['Camille', 'dès que Camille'],
  ['Yann', 'dès que Yann'],
])('la réplique de l’autre: %s lit, et la scène l’attend', (name, once) => {
  // Une scène d'Aubrune où une réplique ne s'adresse qu'à un joueur.
  const sim = quietAubrune(content, 700);
  for (const player of sim.world.players) player.name = name;
  const band = createSceneLine(
    {
      root: page.body as unknown as HTMLElement,
      content,
      send: () => undefined,
      keyLabel,
      reduced: () => true,
      onBabble: () => undefined,
      openGuardMs: 0,
      busy: () => false,
    },
    lot,
  );
  const scenes = Object.values(content.places.aubrune?.scenes ?? {});
  const alone = (s: (typeof scenes)[number]): number =>
    s.beats.findIndex((b) => b.do === 'say' && isRole(b.to));
  const scene = scenes.find((s) => alone(s) >= 0);
  if (scene === undefined) throw new Error('aucune réplique à un seul joueur');
  queueScene(contextOf(sim), scene.id, 0, HOOKS);
  wait(sim, 0.1);
  const run = sim.world.common.story?.scene;
  if (run === null || run === undefined) throw new Error('scène');
  run.beat = alone(scene);
  const heard = ([0, 1] as const).map((me) => {
    band.frame(sim.world, me, 100, 50);
    return [zone('autre-dit'), zone('replique-dite')];
  });
  const other = heard.find(([wait]) => wait !== '');
  expect(other).toEqual([`${name} lit sa réplique. La scène reprend ${once} a lu.`, '']);
  expect(page.body.querySelector('.scene-other')?.getAttribute('role')).toBeNull();
  band.dispose();
});

it('un geste à tenir dit sa touche', () => {
  const sim = quietAubrune(content, 700);
  both(sim, 'n2');
  queueScene(contextOf(sim), 'la-draisine', 0, HOOKS);
  playThrough(sim, 'la-draisine', { until: 4 });
  const cards = createSceneOverlay(
    {
      root: page.body as unknown as HTMLElement,
      content,
      keyLabel,
      keyTarget: window,
      busy: () => false,
    },
    lot,
  );
  cards.frame(sim.world, 0, 0);
  const told = zone('consigne-dite');
  expect(told).toContain('Espace : Tiens enfoncée.');
  expect(told).toContain(`À faire en même temps que ${sim.world.players[1].name}.`);
  // Le même raté, deux fois, s'entend deux fois (DK06).
  const lost = { type: 'scene_gesture', scene: 'la-draisine', part: 0, player: 0 } as const;
  for (const at of [100, 200]) {
    cards.onEvent({ ...lost, state: 'lost' }, 0, at);
    expect(zone('consigne-dite')).toBe('');
    // Une image avec la zone vide: rempli dans la foulée, le même texte ne s'entendrait pas (DK06).
    cards.frame(sim.world, 0, at + 10);
    expect(zone('consigne-dite')).toBe('');
    cards.frame(sim.world, 0, at + 20);
    expect(zone('consigne-dite')).toBe('Pas en même temps : on reprend.');
  }
  cards.dispose();
});

it('le côté d’un point suit la caméra, dans le cadre ou non, comme au coup d’œil (CH03)', () => {
  const sim = quietAubrune(content, 700);
  const { body } = sim.world.players[0];
  const target = { x: body.x + 12, y: body.y, radius: 1, distance: 12 };
  const gesture = { type: 'stand', progress: 0, down: false, seconds: 1, options: [], target };
  const model = {
    scene: 's',
    beat: 0,
    roleName: null,
    together: null,
    hasGesture: true,
    ensemble: false,
    allDone: false,
    note: null,
    rows: [
      {
        who: 'me',
        player: 0,
        name: 'Ada',
        text: 'Va.',
        done: false,
        state: 'idle',
        gesture,
        way: target,
      },
    ],
  } as unknown as SceneCardModel;
  // Le vrai moteur rend toujours le même objet, réécrit à chaque appel.
  const shared = { x: 0, y: 0 };
  const inFrame = (x: number, y: number): { x: number; y: number } =>
    Object.assign(shared, { x: x * 10, y: y * 10 });
  for (const [degrees, side] of [
    [0, 'à droite'],
    [45, 'en haut à droite'],
    [180, 'à gauche'],
  ] as const)
    for (const projectToScreen of [inFrame, () => null]) {
      const yaw = (degrees * Math.PI) / 180;
      const cards = createSceneCards(
        {
          root: page.body as unknown as HTMLElement,
          content,
          keyLabel,
          keyTarget: window,
          projectToScreen,
          cameraYaw: () => yaw,
          busy: () => false,
        },
        () => model,
      );
      cards.frame(sim.world, 0, 0);
      const { angle } = otherDirection(body, target, yaw);
      expect(sideWord(angle)).toBe(side);
      expect(zone('consigne-dite'), String(degrees)).toContain(`Le point est ${side}, à 12 m.`);
      cards.dispose();
    }
});

it('un point à rejoindre dit son côté et sa distance, puis qu’on y est, puis « Fait » (DK02, DK06)', () => {
  const sim = quietAubrune(content, 700);
  both(sim, 'n2');
  queueScene(contextOf(sim), 'la-draisine', 0, HOOKS);
  playThrough(sim, 'la-draisine', { until: 4 });
  const row = {
    who: 'me',
    player: 0,
    name: 'Ada',
    text: 'Rejoins le portail.',
    done: false,
    state: 'idle',
  } as const;
  const { body } = sim.world.players[0];
  const gesture = { type: 'stand', progress: 0, down: false, seconds: 1, options: [] } as const;
  const model = (distance: number, done = false): SceneCardModel =>
    ({
      scene: 's',
      beat: 0,
      roleName: null,
      together: null,
      hasGesture: true,
      ensemble: false,
      allDone: done,
      note: null,
      rows: [
        {
          ...row,
          done,
          state: done ? 'done' : 'idle',
          gesture: {
            ...gesture,
            target: { x: body.x + distance, y: body.y, radius: 1, distance },
          },
          way: { x: body.x + distance, y: body.y, radius: 1, distance },
        },
      ],
    }) as unknown as SceneCardModel;
  let shown = model(12);
  const cards = createSceneCards(
    {
      root: page.body as unknown as HTMLElement,
      content,
      keyLabel,
      keyTarget: window,
      busy: () => false,
    },
    () => shown,
  );
  cards.frame(sim.world, 0, 0);
  expect(zone('consigne-dite')).toContain('Le point est à droite, à 12 m.');
  // En marchant, rien ne se redit.
  const first = zone('consigne-dite');
  shown = model(6);
  cards.frame(sim.world, 0, 100);
  expect(zone('consigne-dite')).toBe(first);
  shown = model(0.5);
  cards.frame(sim.world, 0, 200);
  expect(zone('consigne-dite')).toContain('Tu y es.');
  shown = model(0.5, true);
  cards.frame(sim.world, 0, 300);
  expect(zone('consigne-dite')).toBe('Fait.');
  cards.dispose();
});

it('un simple rendez-vous, sans geste, dit aussi de quel côté aller (DK02)', () => {
  const sim = quietAubrune(content, 700);
  both(sim, 'pg0');
  queueScene(contextOf(sim), 'la-draisine', 0, HOOKS);
  wait(sim, 0.1);
  const way = sceneCardModel(sim.world, content, 0)?.rows.find((r) => r.who === 'me');
  expect(way?.gesture).toBeNull();
  expect(way?.way?.distance).toBeGreaterThan(0);
  const cards = createSceneOverlay(
    {
      root: page.body as unknown as HTMLElement,
      content,
      keyLabel,
      keyTarget: window,
      busy: () => false,
    },
    lot,
  );
  cards.frame(sim.world, 0, 0);
  expect(zone('consigne-dite')).toMatch(/Le point est (en|à) .*, à \d+ m\.|Tu y es\./u);
  cards.dispose();
});

it('à travers des portes, « Tu y es » attend le vrai but, et chaque porte redit où aller (AL04)', () => {
  const sim = quietAubrune(content, 700);
  const { body } = sim.world.players[0];
  const row = (door: string | undefined, dx: number, done = false): SceneCardModel =>
    ({
      scene: 's',
      beat: 0,
      roleName: null,
      together: null,
      hasGesture: false,
      ensemble: false,
      allDone: false,
      note: null,
      rows: [
        {
          who: 'me',
          player: 0,
          name: 'Ada',
          text: 'Va au quai.',
          done,
          state: done ? 'done' : 'idle',
          gesture: null,
          way: {
            x: body.x + dx,
            y: body.y,
            radius: 1,
            distance: Math.abs(dx),
            ...(door === undefined ? {} : { door }),
          },
        },
      ],
    }) as unknown as SceneCardModel;
  let shown = row('chambre', 0.2);
  const cards = createSceneCards(
    {
      root: page.body as unknown as HTMLElement,
      content,
      keyLabel,
      keyTarget: window,
      busy: () => false,
    },
    () => shown,
  );
  let now = 0;
  const heard = (next: SceneCardModel): string => {
    shown = next;
    cards.frame(sim.world, 0, (now += 100));
    return zone('consigne-dite');
  };
  const first = heard(shown);
  expect(first).toContain('Le point est à droite');
  expect(first).not.toContain('Tu y es');
  const second = heard(row('entree', -6));
  expect(second).toContain('Le point est à gauche, à 6 m.');
  expect(heard(row(undefined, 14))).toContain('Le point est à droite, à 14 m.');
  expect(heard(row(undefined, 0.4))).toContain('Tu y es.');
  // Sa part est acquise: repartir n'y renvoie pas.
  expect(heard(row(undefined, 9, true))).toBe('Fait.');
  cards.dispose();
});

it('le but dans une autre pièce: le modèle dit quelle porte prendre (AL04)', () => {
  const sim = quietAubrune(content, 700);
  both(sim, 'pg0');
  queueScene(contextOf(sim), 'la-draisine', 0, HOOKS);
  wait(sim, 0.1);
  const way = () => sceneCardModel(sim.world, content, 0)?.rows.find((r) => r.who === 'me')?.way;
  expect(way()?.door).toBeUndefined();
  const inside = Object.entries(content.places.aubrune?.interiors ?? {})[0]?.[1];
  if (inside === undefined) throw new Error('intérieur');
  Object.assign(sim.world.players[0].body, { x: 50.5, y: 213.8 });
  expect(way()?.door).toBeDefined();
});
