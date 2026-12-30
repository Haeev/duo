// Le carnet arrive après la première image, dans le lot des écrans (ADR 0029). La touche C répond
// avant lui: il s'ouvre à son arrivée, avec un seul son, et rien ne pâlit devant un écran absent.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { UI_SCALE_FACTOR, looseSettings } from '../src/interface/carnet/reglages-ui';
import { screenLot } from '../src/interface/ecrans-tardifs';
import { createInterface } from '../src/interface/index';
import { UI_TUNING } from '../src/interface/reglages';
import { TEXTS } from '../src/interface/textes';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { newSim } from './aides';
import { installDom } from './aides-dom';
import { heldLot, Keys, kitchenContent, machine, type Machine } from './aides-ecrans-tardifs';

beforeEach(() => {
  installDom();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const store = (player: PlayerIndex): GameEvent => ({
  type: 'store_opened',
  player,
  target: 'armoire',
});
const tab = (m: Machine): string =>
  m.root.querySelector('.signet[aria-selected=true]')?.getAttribute('title') ?? '';
/** Assez d'images pour passer la garde d'ouverture. */
const GUARD = Math.ceil(UI_TUNING.openGuardMs / 33) + 2;

function start(me: PlayerIndex = 0) {
  const held = heldLot();
  const m = machine(newSim(kitchenContent), me, held.lot);
  m.frames(2);
  return { held, m };
}

describe('la touche C avant le code du carnet', () => {
  it('le dit, garde le joueur en place, ne pâlit rien, puis ouvre le carnet', async () => {
    const { held, m } = start();
    expect(m.key('KeyC')).toBe(true);
    m.frames(15);
    expect(m.shows('.lpl-attente')).toBe(true);
    expect(m.root.querySelector('.lpl-attente')?.textContent).toContain(
      TEXTS.notices.screen.waiting,
    );
    expect(m.ui.capturing()).toBe(true);
    expect(m.root.querySelector('.lpl-ui--menu'), 'rien ne pâlit').toBeNull();
    await held.arrive();
    m.frames();
    expect(m.shows('.carnet-layer')).toBe(true);
    expect(m.shows('.lpl-attente')).toBe(false);
    expect(m.root.querySelector('.lpl-ui--menu')).not.toBeNull();
    m.frames(GUARD);
    m.key('KeyC');
    m.frames();
    expect(m.shows('.carnet-layer')).toBe(false);
    expect(m.ui.capturing()).toBe(false);
  });

  it.each(['Backspace', 'Escape'])('%s y renonce: rien ne s’ouvre après', async (code) => {
    const { held, m } = start();
    m.key('KeyC');
    // Double appui: la garde d'ouverture vaut déjà.
    m.key('KeyC');
    expect(m.ui.capturing()).toBe(true);
    m.frames(GUARD);
    m.key(code);
    expect(m.ui.capturing()).toBe(false);
    await held.arrive();
    m.frames(20);
    expect(m.shows('.carnet-layer')).toBe(false);
  });

  it('insister sur C n’y renonce pas, et ne referme pas le carnet qui paraît (JM01)', async () => {
    const { held, m } = start();
    m.key('KeyC');
    for (let i = 0; i < 4; i++) {
      m.frames(GUARD);
      expect(m.key('KeyC')).toBe(true);
      expect(m.ui.capturing()).toBe(true);
    }
    await held.arrive();
    // À l'image où il paraît, avant et après: le joueur insistait encore.
    m.frames();
    expect(m.shows('.carnet-layer')).toBe(true);
    m.key('KeyC');
    m.frames();
    expect(m.shows('.carnet-layer')).toBe(true);
    // Vu, il se referme de la même touche.
    m.frames(GUARD);
    m.key('KeyC');
    expect(m.shows('.carnet-layer')).toBe(false);
  });

  it('change d’onglet d’avance; jeter, donner et le coffre attendent qu’on voie', async () => {
    const direct = machine(newSim(kitchenContent), 0, screenLot);
    direct.frames(2);
    direct.key('KeyC');
    direct.key('KeyE');
    direct.frames();
    const { held, m } = start();
    m.key('KeyC');
    for (const code of ['KeyP', 'KeyT', 'KeyV', 'KeyR', 'Space', 'Enter']) m.key(code);
    m.key('KeyE');
    await held.arrive();
    m.frames();
    expect(tab(m)).toBe(tab(direct));
    m.key('KeyQ');
    m.key('KeyV');
    expect(m.sent).toEqual([]);
    // Une fois lisible, la touche sert.
    m.frames(GUARD);
    m.key('KeyV');
    expect(m.sent.map((i) => i.type)).toEqual(['chest_deposit']);
  });

  it('un refus reçu pendant l’attente se dit au HUD, une seule fois', async () => {
    const { held, m } = start();
    m.key('KeyC');
    m.emit({ type: 'refused', player: 0, reason: 'too-far', target: null });
    m.frames();
    const said = m.root.querySelector('.prompt__why')?.textContent ?? '';
    expect(m.shows('.prompt__why')).toBe(true);
    expect(said).not.toBe('');
    await held.arrive();
    m.frames();
    expect(m.root.querySelector('.equip-note')?.textContent ?? '').not.toContain(said);
  });

  it('un rangement demandé trop tôt s’ouvre aussi', async () => {
    const { held, m } = start();
    m.emit(store(0));
    m.frames();
    expect(m.ui.capturing()).toBe(true);
    await held.arrive();
    m.frames();
    expect(m.shows('.carnet-layer')).toBe(true);
  });

  it.each([
    ['l’hôte', 0],
    ['l’invité', 1],
  ] as const)(
    'introuvable chez %s: la partie continue, l’avis nomme, C resservira',
    async (_, me) => {
      const { names } = TEXTS.notices.screen;
      for (const [ask, name] of [
        [(one: Machine) => void one.key('KeyC'), names.notebook],
        [
          (one: Machine) => {
            one.emit(store(me));
          },
          names.store,
        ],
      ] as const) {
        const lost = start(me);
        ask(lost.m);
        await lost.held.lose(() => {
          lost.m.frames();
        });
        expect(lost.m.notice()).toContain(name);
        expect(lost.m.ui.capturing(), 'le joueur est libre').toBe(false);
        expect(lost.m.shows('.lpl-attente') || lost.m.shows('.carnet-layer')).toBe(false);
        // Une nouvelle demande relance, et aboutit.
        ask(lost.m);
        lost.m.frames();
        await lost.held.arrive();
        lost.m.frames();
        expect(lost.m.shows('.carnet-layer')).toBe(true);
      }
    },
  );
});

describe('ce que l’interface tient sans le carnet', () => {
  function alone(lot: ReturnType<typeof heldLot>['lot']) {
    const sim = newSim(kitchenContent);
    const root = document.createElement('div');
    const keys = new Keys();
    const cues: string[] = [];
    const settings = looseSettings();
    settings.setUi({ ...settings.ui(), scale: 'xlarge' });
    const ui = createInterface({
      storage: null,
      root,
      view: {
        content: sim.content,
        world: () => sim.world,
        localIndex: () => 0,
        aim: () => null,
        onEvent: () => () => undefined,
      },
      send: () => undefined,
      cameraYaw: () => 0,
      editorAtStart: false,
      keyTarget: keys,
      screenLot: lot,
      notebook: { settings },
      onCue: (cue) => cues.push(cue),
    });
    return {
      ui,
      cues,
      settings,
      zoom: () => root.querySelector<HTMLElement>('.lpl-ui')?.style.zoom ?? root.style.zoom,
      press: (code: string) => keys.dispatchEvent(new KeyboardEvent('keydown', { code })),
    };
  }

  it('la grande taille est juste dès la première image, et suit le réglage', () => {
    const { ui, zoom, settings } = alone(heldLot().lot);
    ui.frame(1 / 30);
    expect(zoom()).toBe(String(UI_SCALE_FACTOR.xlarge));
    settings.setUi({ ...settings.ui(), scale: 'large' });
    ui.frame(1 / 30);
    expect(zoom()).toBe(String(UI_SCALE_FACTOR.large));
  });

  it('un seul son d’ouverture, quand il paraît; aucun pour une demande abandonnée', async () => {
    const held = heldLot();
    const { ui, cues, press } = alone(held.lot);
    const frames = (count: number): void => {
      for (let i = 0; i < count; i++) ui.frame(1 / 30);
    };
    frames(2);
    press('KeyC');
    frames(GUARD);
    press('Backspace');
    frames(2);
    press('KeyC');
    frames(5);
    expect(cues).toEqual([]);
    await held.arrive();
    frames(5);
    expect(cues).toEqual(['carnet-ouvre']);
  });
});

it('le démarrage ne porte aucun onglet du carnet', () => {
  const src = path.join(import.meta.dirname, '../src');
  const seen = new Set([path.join(src, 'main.ts')]);
  for (const file of seen) {
    const text = readFileSync(file, 'utf8');
    for (const [, kind = '', target = ''] of text.matchAll(
      /^(?:import|export)\s+(type\b)?(?:[^;'"]*?\bfrom\s+)?['"](\.[^'"]+)['"]/gm,
    )) {
      if (kind !== '') continue;
      const base = path.resolve(path.dirname(file), target);
      const found = [base, `${base}.ts`, path.join(base, 'index.ts')].find(
        (f) => f.endsWith('.ts') && existsSync(f),
      );
      if (found !== undefined) seen.add(found);
    }
  }
  const files = [...seen].map((f) => path.relative(src, f));
  expect(files).toContain('interface/index.ts');
  // Les seuls fichiers du carnet lus au lancement: réglages, plans, ligne d'étape, touches.
  expect(files.filter((f) => /^interface\/carnet(\/|\.ts)/.test(f)).sort()).toEqual([
    'interface/carnet/memoire.ts',
    'interface/carnet/onglet.ts',
    'interface/carnet/plan.ts',
    'interface/carnet/recits-a-la-demande.ts',
    'interface/carnet/reglages-ui.ts',
  ]);
});
