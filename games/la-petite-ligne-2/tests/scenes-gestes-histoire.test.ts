// Les scènes à deux de l'histoire principale se jouent au lieu de se regarder (audit du
// 28 décembre 2026, C42): chacune a un geste par rôle, qu'une personne seule ne peut pas finir, et la
// touche d'action y fait le geste, pas la conversation avec l'habitant d'en face.
import { describe, expect, it } from 'vitest';
import type { GameAction } from '../src/actions';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { createControls } from '../src/entrees/commandes';
import type { GameView } from '../src/session';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { contextOf, wait } from './aides-l3';
import {
  AUBRUNE,
  aubruneContent,
  both,
  playThrough,
  quietAubrune,
  reopen,
  roleOf,
  moveTo,
  sceneNow,
  seen,
  stepHeld,
} from './aides-scenes';

const content = aubruneContent();
const scenes = content.places[AUBRUNE]?.scenes ?? {};

/** Scène et point où les deux se tiennent quand elle s'ouvre. */
const STORY: readonly (readonly [scene: string, at: string])[] = [
  ['le-toit', 'hd'],
  ['les-leviers', 'po'],
  ['la-pendule-repart', 'quai-e'],
  ['la-trappe', 'hd'],
  ['la-cachette-d-emile', 'tu3'],
  ['la-repetition', 'pn-s'],
  ['l-autorail-creme', 'pn-s'],
];

/** L'indice du premier temps où les deux rôles ont chacun leur geste. */
function gestureBeat(id: string): number {
  return (scenes[id]?.beats ?? []).findIndex(
    (b) =>
      b.do === 'await' && b.parts.length === 2 && b.parts.every((p) => p.gesture !== undefined),
  );
}

function begin(id: string, at: string, by: PlayerIndex = 0): Sim {
  const minutes = id === 'l-autorail-creme' ? 315 : 700;
  const sim = quietAubrune(content, minutes, 3);
  both(sim, at);
  queueScene(contextOf(sim), id, by, HOOKS);
  wait(sim, 0.1);
  expect(sceneNow(sim)?.id).toBe(id);
  return sim;
}

describe('gestes à deux de l’histoire principale', () => {
  it.each(STORY)('%s: les deux ont un geste, une personne seule ne suffit pas', (id, at) => {
    const beat = gestureBeat(id);
    expect(beat, 'un geste par rôle').toBeGreaterThanOrEqual(0);
    const sim = begin(id, at);
    playThrough(sim, id, { until: beat });
    const run = sceneNow(sim);
    const parts = scenes[id]?.beats[beat];
    if (run === null || parts?.do !== 'await') throw new Error(id);
    for (const part of parts.parts)
      for (const c of part.done)
        if (c.type === 'reach') moveTo(sim, roleOf(run, part.role), c.point);
    // Chacun tient seul, tour à tour: rien.
    const alone = (player: PlayerIndex): void => {
      for (let i = 0; i < 120; i++) stepHeld(sim, i % 40 < 34 ? [player] : []);
      for (let i = 0; i < 20; i++) stepHeld(sim, []);
      expect(sceneNow(sim)?.beat, `joueur ${String(player)} seul`).toBe(beat);
    };
    alone(0);
    alone(1);
    // Postes échangés: quand ils diffèrent, les deux gestes au mauvais endroit ne valent rien.
    const spots = parts.parts.map((p) => p.done.find((c) => c.type === 'reach')?.point ?? '');
    if (spots[0] !== spots[1]) {
      const at = sim.world.players.map((p) => ({ x: p.body.x, y: p.body.y }));
      Object.assign(sim.world.players[0].body, at[1]);
      Object.assign(sim.world.players[1].body, at[0]);
      for (let i = 0; i < 120; i++) stepHeld(sim, [0, 1]);
      expect(sceneNow(sim)?.beat, 'postes échangés').toBe(beat);
    }
    // Au même point, les gestes échangés: celui qui doit tenir appuie, l'autre tient. Rien.
    const types = parts.parts.map((p) => p.gesture?.type);
    if (spots[0] === spots[1] && types.includes('hold') && types.includes('press')) {
      const holder = roleOf(run, parts.parts[types.indexOf('press')]?.role ?? 'a');
      const presser: PlayerIndex = holder === 0 ? 1 : 0;
      for (let i = 0; i < 150; i++)
        stepHeld(sim, i > 100 && i < 110 ? [holder, presser] : [holder]);
      for (let i = 0; i < 20; i++) stepHeld(sim, []);
      expect(sceneNow(sim)?.beat, 'gestes échangés').toBe(beat);
    }
    // Chacun à sa place, ensemble: la scène avance.
    expect(playThrough(sim, id)).toBe(true);
  });

  it('le final ne compte pas les minutes: la scène dure, l’horloge du jeu avance (AR24)', () => {
    const said = (scenes['l-autorail-creme']?.beats ?? []).flatMap((b) =>
      b.do === 'say' ? [b.text] : [],
    );
    expect(said.join(' ')).toMatch(/Trente ans de retard/);
    expect(said.join(' ')).not.toMatch(/(quatre|cinq|six|\d+) minutes/i);
  });

  it('les leviers: la cabine choisit deux fois puis retient, dehors on regarde et on porte le nid', () => {
    const own = (role: 'a' | 'b'): string[] =>
      (scenes['les-leviers']?.beats ?? []).flatMap((b) =>
        b.do === 'await'
          ? b.parts.flatMap((p) => (p.role === role && p.gesture ? [p.gesture.type] : []))
          : [],
      );
    expect(own('a')).toEqual(['choose', 'choose', 'hold']);
    expect(own('b')).toEqual(['press']);
  });

  it('l’invité mène la scène, on ferme en plein geste, et elle reprend jusqu’au bout', () => {
    const sim = begin('la-repetition', 'pn-s', 1);
    const beat = gestureBeat('la-repetition');
    playThrough(sim, 'la-repetition', { until: beat });
    moveTo(sim, 1, 'pn-s');
    moveTo(sim, 0, 'quai');
    for (let i = 0; i < 30; i++) stepHeld(sim, [1]);
    expect(sceneNow(sim)).toMatchObject({ roleA: 1, beat, gestures: [{ down: true }, {}] });
    const back = reopen(sim);
    expect(sceneNow(back)).toMatchObject({ id: 'la-repetition', roleA: 1, beat });
    // À la barrière (l'invité) et à la lanterne (l'hôte), ensemble.
    for (let i = 0; i < 90; i++) stepHeld(back, [0, 1]);
    expect(sceneNow(back)?.beat).toBeGreaterThan(beat);
    expect(playThrough(back, 'la-repetition')).toBe(true);
    expect(seen(back, 'la-repetition')).toBe(true);
  });
});

describe('geste tenu par l’invité à travers le réseau', () => {
  // L'hôte ne devine jamais la touche d'action: un message en retard d'un pas se lit « relâchée ».
  it('un message en retard ne remet pas le geste à zéro, un vrai relâchement si', () => {
    const at = (): Sim => {
      const sim = begin('la-trappe', 'hd');
      playThrough(sim, 'la-trappe', { until: gestureBeat('la-trappe') });
      both(sim, 'maison-trappe');
      return sim;
    };
    const jittery = at();
    const beat = sceneNow(jittery)?.beat ?? -1;
    for (let i = 0; i < 75; i++) stepHeld(jittery, i % 7 === 0 ? [0] : [0, 1]);
    expect(sceneNow(jittery)?.beat).toBeGreaterThan(beat);

    const released = at();
    for (let i = 0; i < 45; i++) stepHeld(released, [0, 1]);
    for (let i = 0; i < 20; i++) stepHeld(released, [0]);
    for (let i = 0; i < 30; i++) stepHeld(released, [0, 1]);
    expect(sceneNow(released)?.beat).toBe(beat);
  });
});

describe('touche d’action pendant un geste de scène', () => {
  function press(sim: Sim, player: PlayerIndex, forScene = true): string[] {
    const sent: string[] = [];
    const view = {
      content,
      world: () => sim.world,
      localIndex: () => player,
      send: (intent: { type: string }) => sent.push(intent.type),
    } as unknown as GameView;
    let pressed = true;
    const controls = createControls({
      input: {
        isDown: (action: GameAction) => action === 'act',
        wasPressed: (action: GameAction) => {
          const was = action === 'act' && pressed;
          if (was) pressed = false;
          return was;
        },
        pointer: { right: false, movementX: 0, wheel: 0 },
      } as never,
      view,
    });
    expect(controls.step().act, 'elle ne part que pour un geste demandé').toBe(forScene);
    return sent;
  }

  it('fait le geste demandé, sans ouvrir la conversation d’en face', () => {
    const sim = begin('la-trappe', 'hd');
    playThrough(sim, 'la-trappe', { until: gestureBeat('la-trappe') });
    both(sim, 'maison-trappe');
    for (const p of [0, 1] as const) expect(press(sim, p)).toEqual([]);
  });

  it('Espace gardé depuis la réplique commence le maintien; un appui demandé doit être neuf (AT02)', () => {
    const cases = [
      ['la-draisine', 'n2', 'hold'],
      ['la-repetition-de-la-fanfare', 'gr5', 'press'],
    ] as const;
    for (const [id, at, type] of cases) {
      const sim = begin(id, at);
      const beat = (scenes[id]?.beats ?? []).findIndex(
        (b) => b.do === 'await' && b.parts.some((p) => p.gesture?.type === type),
      );
      playThrough(sim, id, { until: beat });
      const now = scenes[id]?.beats[beat];
      const run = sceneNow(sim);
      if (now?.do !== 'await' || run === null) throw new Error(id);
      const me = roleOf(run, now.parts.find((p) => p.gesture?.type === type)?.role ?? 'a');
      const state = { captured: true, pressed: false };
      const controls = createControls({
        input: {
          isDown: (action: GameAction) => action === 'act',
          wasPressed: (action: GameAction) => action === 'act' && state.pressed,
          pointer: { right: false, movementX: 0, wheel: 0 },
        } as never,
        view: {
          content,
          world: () => sim.world,
          localIndex: () => me,
          send: () => undefined,
        } as unknown as GameView,
        captured: () => state.captured,
        now: () => 0,
      });
      controls.step();
      state.captured = false;
      controls.step();
      expect(controls.step().act, id).toBe(type === 'hold');
      state.pressed = true;
      expect(controls.step().act, `${id}, appui neuf`).toBe(true);
    }
  });

  it('un appui demandé: neuf à l’arrivée, et jamais perdu s’il est bref (AU05, AV02)', () => {
    const id = 'la-repetition-de-la-fanfare';
    const sim = begin(id, 'gr5');
    playThrough(sim, id, {
      until: (scenes[id]?.beats ?? []).findIndex((b) => b.do === 'await'),
    });
    const state = { down: true, pressed: false, time: 0 };
    const controls = createControls({
      input: {
        isDown: (action: GameAction) => action === 'act' && state.down,
        wasPressed: (action: GameAction) => {
          const was = action === 'act' && state.pressed;
          if (was) state.pressed = false;
          return was;
        },
        pointer: { right: false, movementX: 0, wheel: 0 },
      } as never,
      view: {
        content,
        world: () => sim.world,
        localIndex: () => 0,
        send: () => undefined,
      } as unknown as GameView,
      now: () => state.time,
    });
    // Touche tenue de loin jusque dans le rayon.
    both(sim, 'pl');
    expect(controls.step().act).toBe(false);
    both(sim, 'gr5');
    for (let i = 0; i < 5; i++) expect(controls.step().act, 'tenue depuis plus loin').toBe(false);
    state.down = false;
    state.time = 1000;
    expect(controls.step().act).toBe(false);
    // Enfoncée et relâchée entre deux pas.
    state.pressed = true;
    expect(controls.step().act, 'appui bref').toBe(true);
    expect(controls.step().act).toBe(false);
    // Tenue, fenêtre quittée (tout se relâche), puis la répétition du clavier la rabaisse sans
    // appui: rien de neuf (AY03).
    Object.assign(state, { down: true, pressed: true });
    expect(controls.step().act).toBe(true);
    state.down = false;
    expect(controls.step().act).toBe(false);
    state.down = true;
    for (let i = 0; i < 5; i++) expect(controls.step().act, 'focus revenu').toBe(false);
    state.down = false;
    state.time = 2000;
    controls.step();
    Object.assign(state, { down: true, pressed: true });
    expect(controls.step().act, 'vrai appui').toBe(true);
  });

  it('une tape au pas où le geste s’ouvre visait la réplique: elle ne compte pas (BB03)', () => {
    const id = 'la-repetition-de-la-fanfare';
    const sim = begin(id, 'gr5');
    const beat = (scenes[id]?.beats ?? []).findIndex((b) => b.do === 'await');
    playThrough(sim, id, { until: beat - 1 });
    const keys = { down: false, pressed: false };
    const controls = createControls({
      input: {
        isDown: (action: GameAction) => action === 'act' && keys.down,
        wasPressed: (action: GameAction) => action === 'act' && keys.pressed,
        pointer: { right: false, movementX: 0, wheel: 0 },
      } as never,
      view: {
        content,
        world: () => sim.world,
        localIndex: () => 0,
        send: () => undefined,
      } as unknown as GameView,
      now: () => 1000,
    });
    const next = (down: boolean, pressed: boolean): boolean => {
      Object.assign(keys, { down, pressed });
      return controls.step().act;
    };
    for (const held of [true, false]) {
      const run = sceneNow(sim);
      if (run === null) throw new Error(id);
      run.beat = beat - 1;
      expect(next(false, false)).toBe(false);
      run.beat = beat;
      both(sim, 'gr5');
      expect(next(held, true), 'tape d’impatience').toBe(false);
      expect(next(held, false)).toBe(false);
      expect(next(false, false)).toBe(false);
      expect(next(true, true), 'vrai appui').toBe(true);
    }
  });

  it('reste la touche de tous les jours loin du rendez-vous, et hors d’un geste', () => {
    const sim = begin('la-trappe', 'hd');
    expect(press(sim, 0, false)).toEqual(['act']);
    playThrough(sim, 'la-trappe', { until: gestureBeat('la-trappe') });
    both(sim, 'pl');
    expect(press(sim, 0, false)).toEqual(['act']);
  });
});
