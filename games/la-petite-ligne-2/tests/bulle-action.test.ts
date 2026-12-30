// La bulle d'action: une seconde ligne facultative, plus petite; jamais sur la tête du joueur; les deux
// lignes dites au lecteur d'écran (constat du tramway, 30 décembre 2026).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { crosses, saidBy, stepOffHeads, type Box } from '../src/interface/bulle-action';
import { createHud } from '../src/interface/hud';
import { azertyLabel } from '../src/interface/index';
import { promptModel, type PromptModel } from '../src/interface/modeles';
import { UI_TUNING } from '../src/interface/reglages';
import type { Aim } from '../src/simulation/briques/types';
import { installDom } from './aides-dom';
import { aubruneContent, quietAubrune, stationOnly } from './aides-scenes';

const content = stationOnly(aubruneContent());

let page: ReturnType<typeof installDom>;
beforeEach(() => {
  page = installDom();
});
afterEach(() => {
  page.body.replaceChildren();
});

describe('elle s’écarte de la tête', () => {
  const bubble = (x: number, bottom: number, width = 200, height = 44): Box => ({
    left: x - width / 2,
    right: x + width / 2,
    top: bottom - height,
    bottom,
  });
  const head = (x: number, y: number): Box => ({
    left: x - 15,
    right: x + 15,
    top: y - 20,
    bottom: y + 20,
  });
  const moved = (b: Box, { dx, dy }: { dx: number; dy: number }): Box => ({
    left: b.left + dx,
    right: b.right + dx,
    top: b.top + dy,
    bottom: b.bottom + dy,
  });

  it.each([
    ['tête sous elle', bubble(500, 300), head(500, 340), null],
    ['tête au milieu: elle monte', bubble(500, 300), head(500, 300), 'up'],
    ['mordue à gauche: un pas à droite', bubble(500, 300), head(410, 270), 'right'],
    ['mordue à droite: un pas à gauche', bubble(500, 300), head(590, 270), 'left'],
    ['mordue à droite, au bord de l’écran: elle monte', bubble(105, 300), head(195, 270), 'up'],
  ])('%s', (_, at, seen, side) => {
    const step = stepOffHeads(at, [seen], 1000, null);
    expect(step?.side ?? null).toBe(side);
    if (step !== null) expect(crosses(moved(at, step), seen)).toBe(false);
  });

  it('elle garde son côté quand un autre devient à peine plus court', () => {
    const at = bubble(500, 300);
    const seen = head(418, 291);
    const best = stepOffHeads(at, [seen], 1000, null);
    const other = best?.side === 'up' ? 'right' : 'up';
    expect(stepOffHeads(at, [seen], 1000, other)?.side).toBe(other);
  });
});

describe('les mots d’un écran pour sa cible (la portière d’un tram)', () => {
  const sim = quietAubrune(content, 700, 3);
  const aim = {
    id: 'tram-ceinture-gare',
    action: 'tram',
    verb: 'Monter',
    refusal: null,
    x: 1,
    y: 2,
  };
  const said = (words: Parameters<typeof saidBy>[1]) =>
    saidBy(aim as Parameters<typeof saidBy>[0], words, sim.world, 0);

  it('le verbe, et le détail s’il y en a un', () => {
    expect(said({ verb: () => null })).toBe(aim);
    expect(said({ verb: () => 'Monter, la Ceinture' })).toEqual({
      ...aim,
      verb: 'Monter, la Ceinture',
    });
    expect(said({ verb: () => 'Monter, la Ceinture', detail: () => '40 min de jeu' })).toEqual({
      ...aim,
      verb: 'Monter, la Ceinture',
      detail: '40 min de jeu',
    });
    expect(said({ verb: () => 'Monter', detail: () => null })).not.toHaveProperty('detail');
    expect(saidBy(null, { verb: () => 'Monter' }, sim.world, 0)).toBeNull();
  });
});

describe('dans le HUD', () => {
  const sim = quietAubrune(content, 700, 3);
  const act: Extract<PromptModel, { kind: 'act' }> = {
    kind: 'act',
    key: 'Espace',
    verb: 'Monter',
    target: 'la Ceinture',
    refusal: null,
    x: 0,
    y: 0,
  };

  /** Le HUD, l'objet visé à (500, 300) et la tête du joueur à `headX`; chaque bulle fait 200 sur 44. */
  function screen(headX: number, zoom = 1) {
    const root = document.createElement('div');
    page.body.append(root as never);
    root.style.zoom = String(zoom);
    const body = sim.world.players[0].body;
    const hud = createHud(root, content, azertyLabel, (x, _y, height = 0) =>
      x === body.x ? { x: headX, y: 380 - height * 60 } : { x: 500, y: 300 },
    );
    const prompt = root.querySelector<HTMLElement>('.prompt');
    if (prompt === null) throw new Error('bulle');
    Object.assign(prompt, { offsetWidth: 200, offsetHeight: 44 });
    let now = 0;
    return {
      root,
      prompt,
      glance: (): void => {
        hud.glance(now);
        hud.frame({
          now: (now += 100),
          world: sim.world,
          local: 0,
          prompt: null,
          menu: false,
          yaw: 0,
        });
      },
      frame: (model: PromptModel | null, ms = 100): void => {
        for (let t = 0; t < ms; t += 100)
          hud.frame({
            now: (now += 100),
            world: sim.world,
            local: 0,
            prompt: model,
            menu: false,
            yaw: 0,
          });
      },
      at: () => ({
        x: Number.parseFloat(prompt.style.left) * zoom,
        y: Number.parseFloat(prompt.style.top) * zoom,
      }),
    };
  }

  it.each([1, 1.15, 1.3])(
    'texte x%s: loin de la tête, au-dessus de l’objet; dessus, elle s’écarte',
    (zoom) => {
      const far = screen(900, zoom);
      far.frame(act);
      expect(Math.abs(far.at().x - 500)).toBeLessThan(1);
      expect(Math.abs(far.at().y - 300)).toBeLessThan(1);
      const near = screen(420, zoom);
      near.frame(act);
      const { x, y } = near.at();
      const [w, h] = [200 * zoom, 44 * zoom];
      const box = { left: x - w / 2, right: x + w / 2, top: y - h, bottom: y };
      // La tête: de 1,35 à 1,95 m, un demi-quart de mètre de chaque côté.
      expect(crosses(box, { left: 405, right: 435, top: 263, bottom: 299 })).toBe(false);
      expect(near.prompt.style.getPropertyValue('--pointe')).not.toBe('');
    },
  );

  it('texte agrandi: le jeton de l’autre joueur reste sur lui, au coup d’œil', () => {
    const { root, glance } = screen(900, 1.3);
    glance();
    const token = root.querySelector<HTMLElement>('.glance-other');
    expect(Math.abs(Number.parseFloat(token?.style.left ?? '') * 1.3 - 500)).toBeLessThan(1);
  });

  it('sans détail, rien ne change; avec, une seconde ligne, dite aussi', () => {
    const { root, prompt, frame } = screen(900);
    frame(act, UI_TUNING.promptSayMs + 300);
    const detail = prompt.querySelector<HTMLElement>('.prompt__detail');
    expect(detail?.hidden).toBe(true);
    expect(prompt.classList.contains('prompt--detail')).toBe(false);
    const said = (): string => root.querySelector('.bulle-dite')?.textContent ?? '';
    expect(said()).toBe('Espace\u00a0: Monter, la Ceinture');
    frame(null);
    frame({ ...act, detail: 'Tour de la ville, 40 min de jeu' }, UI_TUNING.promptSayMs + 300);
    expect(detail?.hidden).toBe(false);
    expect(detail?.textContent).toBe('Tour de la ville, 40 min de jeu');
    expect(prompt.classList.contains('prompt--detail')).toBe(true);
    expect(said()).toBe('Espace\u00a0: Monter, la Ceinture. Tour de la ville, 40 min de jeu');
    frame(act);
    expect(prompt.classList.contains('prompt--detail')).toBe(false);
  });

  it('l’heure du détail avance: l’invite ne se redit pas', () => {
    const { root, frame } = screen(900);
    frame({ ...act, detail: 'retour à 10 h 52' }, UI_TUNING.promptSayMs + 300);
    const zone = root.querySelector('.bulle-dite');
    const before = zone?.textContent;
    frame({ ...act, detail: 'retour à 10 h 53' }, UI_TUNING.promptSayMs + 300);
    expect(zone?.textContent).toBe(before);
  });
});

// « Parler » se lisait sur le visage de l'habitant: sa bulle tient au-dessus de sa vraie tête.
describe('sur un habitant', () => {
  const sim = quietAubrune(content, 700, 3);
  const place = sim.world.places.aubrune;
  const firmin = place?.villagers.firmin;
  if (place === undefined || firmin?.life === undefined) throw new Error('firmin');
  const { life } = firmin;
  const [me, mate] = sim.world.players;
  beforeEach(() => {
    Object.assign(life, { pose: 'stand', seat: null, emote: null });
    Object.assign(firmin.body, { x: 100, y: 100 });
    Object.assign(me.body, { x: 100, y: 101 });
    Object.assign(mate.body, { x: 120, y: 120 });
  });

  /** Vue de face: 60 px par mètre en largeur et en hauteur, 40 par mètre de recul. */
  const project = (x: number, y: number, height = 0): { x: number; y: number } => ({
    x: 500 + (x - 100) * 60,
    y: 400 + (y - 100) * 40 - height * 60,
  });
  const headOf = (body: { x: number; y: number }, down = 0): Box => {
    const { x } = project(body.x, body.y);
    return {
      left: x - 15,
      right: x + 15,
      top: project(body.x, body.y, 1.95 - down).y,
      bottom: project(body.x, body.y, 1.35 - down).y,
    };
  };

  function bubble(zoom = 1): { box: Box; tip: number } {
    const root = document.createElement('div');
    page.body.append(root as never);
    root.style.zoom = String(zoom);
    const hud = createHud(root, content, azertyLabel, project);
    const prompt = root.querySelector<HTMLElement>('.prompt');
    if (prompt === null) throw new Error('bulle');
    Object.assign(prompt, { offsetWidth: 160, offsetHeight: 44 });
    const { x, y } = firmin?.body ?? { x: 0, y: 0 };
    const aim = { kind: 'villager', id: 'firmin', action: 'talk', verb: 'Parler', refusal: null };
    const model = promptModel(content, sim.world, 0, { ...aim, x, y } as Aim, {
      act: 'Espace',
      board: 'Espace',
    });
    hud.frame({ now: 100, world: sim.world, local: 0, prompt: model, menu: false, yaw: 0 });
    const at = {
      x: Number.parseFloat(prompt.style.left) * zoom,
      y: Number.parseFloat(prompt.style.top) * zoom,
    };
    const point = Number.parseFloat(prompt.style.getPropertyValue('--pointe')) || 0;
    return {
      box: {
        left: at.x - 80 * zoom,
        right: at.x + 80 * zoom,
        top: at.y - 44 * zoom,
        bottom: at.y,
      },
      tip: at.x + point * zoom,
    };
  }

  it.each([
    ['debout', 'stand', 0],
    ['assis', 'sit', 0.38],
    ['couché', 'lie', 0.9],
  ] as const)('%s: au-dessus de sa tête, tout près, et pointée sur lui', (_, pose, down) => {
    Object.assign(life, { pose });
    for (const zoom of [1, 1.15]) {
      const { box, tip } = bubble(zoom);
      const head = headOf(firmin.body, down);
      expect(box.bottom).toBeLessThanOrEqual(head.top);
      expect(head.top - box.bottom).toBeLessThan(20);
      expect(Math.abs(tip - 500)).toBeLessThan(2);
    }
  });

  it('les deux joueurs derrière lui: ni leurs visages ni le sien', () => {
    Object.assign(me.body, { x: 99.5, y: 99 });
    Object.assign(mate.body, { x: 100.6, y: 99 });
    for (const zoom of [1, 1.15]) {
      const { box } = bubble(zoom);
      for (const body of [firmin.body, me.body, mate.body])
        expect(crosses(box, headOf(body))).toBe(false);
    }
  });

  it('un « pff » au-dessus de lui: la bulle passe au-dessus', () => {
    Object.assign(life, { emote: 'smell', emoteUntil: sim.world.tick + 60 });
    expect(bubble().box.bottom).toBeLessThanOrEqual(project(100, 100, 2.6).y);
    Object.assign(life, { emoteUntil: sim.world.tick });
    expect(bubble().box.bottom).toBeGreaterThan(project(100, 100, 2.2).y);
  });
});
