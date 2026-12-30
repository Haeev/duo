// Prototype gris S1: les temps, les mains et le choix commun suivent la fiche, à l'horloge simulée.
import { describe, expect, it } from 'vitest';
import {
  absent,
  HOLD,
  holder,
  listener,
  near,
  play,
  PULL,
  type Frame,
  type Robot,
} from '../src/interface/cable/demo/banc';
import { ambienceAt, momentAt, tensionAt } from '../src/simulation/cable/horloge';
import { STILL } from '../src/simulation/cable/moteur';
import { LOADS } from '../src/simulation/cable/reglages';
import { TEXTS } from '../src/simulation/cable/textes';

const at = (frames: readonly Frame[], time: number): Frame => {
  const frame = frames.find((one) => one.time >= time - 1e-6);
  if (frame === undefined) throw new Error(`rien à ${String(time)} s`);
  return frame;
};
/** Débuts des passages où `on` devient vrai. */
const starts = (frames: readonly Frame[], on: (frame: Frame) => boolean): number[] =>
  frames.filter((f, i) => on(f) && !(i > 0 && on(frames[i - 1] ?? f))).map((f) => f.time);
/** Un geste pendant une plage de temps, un autre ailleurs. */
const during =
  (from: number, to: number, inside: Robot, outside: Robot): Robot =>
  (time, view) =>
    (time >= from && time < to ? inside : outside)(time, view);
const free: Robot = () => STILL;

describe('l’horloge', () => {
  it('éteint les trois sons du dehors un à un, avant le frémissement', () => {
    expect(ambienceAt(0)).toEqual({ volet: 1, ruisseau: 1, vent: 1 });
    expect(ambienceAt(10)).toMatchObject({ volet: 0, ruisseau: 1, vent: 1 });
    expect(ambienceAt(15)).toMatchObject({ volet: 0, ruisseau: 0, vent: 1 });
    expect(ambienceAt(20)).toEqual({ volet: 0, ruisseau: 0, vent: 0 });
  });

  it('donne dix-neuf coups, un toutes les 4,5 s: 1,5 s d’effort, 3 s de mou', () => {
    const { frames } = play([holder, listener], 118);
    const pulls = starts(frames, (f) => (f.views[0].hand?.tension ?? 0) > 0);
    expect(pulls).toHaveLength(19);
    pulls.forEach((time, i) => {
      expect(time).toBeCloseTo(22 + 4.5 * i, 0);
      expect(momentAt(22 + 4.5 * i + 1.45).kind).toBe('effort');
      expect(momentAt(22 + 4.5 * i + 1.5).kind).toBe('mou');
    });
    expect([19.9, 20, 107, 109, 117].map((t) => momentAt(t).kind)).toEqual([
      'eteint',
      'fremit',
      'mollit',
      'silence',
      'choix',
    ]);
  });

  it('pèse de plus en plus, puis de moins en moins, sans à-coup', () => {
    const top = LOADS.indexOf(Math.max(...LOADS));
    LOADS.forEach((load, i) => {
      if (i > 0) expect(load > (LOADS[i - 1] ?? 0)).toBe(i <= top);
    });
    for (let t = 20; t < 120; t += 1 / 30)
      expect(Math.abs(tensionAt(momentAt(t + 1 / 30)) - tensionAt(momentAt(t)))).toBeLessThan(0.08);
  });
});

describe('les mains', () => {
  it('ne proposent rien avant 20 s, puis « Prendre », et le Cornet seulement si l’autre tient', () => {
    const { frames } = play([near(during(30, 200, () => HOLD, free)), near(free)], 40);
    expect(at(frames, 19.9).views.map((v) => v.offer)).toEqual([null, null]);
    expect(at(frames, 21).views.map((v) => v.offer?.task)).toEqual(['poignee', 'poignee']);
    expect(at(frames, 31).views.map((v) => v.offer?.task)).toEqual([undefined, 'cornet']);
    const far = play([absent, absent], 40).frames;
    expect(far.every((f) => f.views.every((v) => v.offer === null))).toBe(true);
  });

  it('laissent passer le coup quand on lâche; la poignée se balance, et on la reprend', () => {
    const robot = near(during(40, 49.4, free, () => HOLD));
    const { scene, frames } = play([robot, absent], 60);
    expect(at(frames, 41).views[0].hand).toBeNull();
    const loose = frames.filter((f) => f.time > 44.6 && f.time < 48);
    expect(Math.max(...loose.map((f) => f.views[1].handle.swing))).toBeGreaterThan(0.1);
    expect(at(frames, 54.2).views[0].hand?.tension).toBeGreaterThan(0.5);
    expect(scene.log).toMatchObject({ releases: 1, swaps: 0 });
  });

  it('coupent le texte au milieu de la phrase quand celui qui tient lâche', () => {
    // Quatrième coup: de 35,5 à 37 s.
    const { frames } = play([near(during(36, 200, free, () => HOLD)), listener], 40);
    const read = at(frames, 35.95).views[1].horn ?? '';
    const whole = 'Quelqu’un tire de tout son poids.';
    expect(whole.startsWith(read)).toBe(true);
    expect(read.length).toBeGreaterThan(5);
    expect(read.length).toBeLessThan(whole.length);
    expect(frames.filter((f) => f.time > 36.04).every((f) => f.views[1].horn === null)).toBe(true);
  });

  it('échangent leurs places entre deux coups, sans en perdre un', () => {
    // Le mou va de 32,5 à 35,5 s.
    const first = near(during(32.6, 33.6, free, () => HOLD));
    const second = near(during(32.6, 32.8, free, () => HOLD));
    const { scene, frames } = play([first, second], 50);
    expect(at(frames, 32).views[0]).toMatchObject({ holder: 0, listener: 1 });
    expect(at(frames, 35).views[0]).toMatchObject({ holder: 1, listener: 0 });
    expect(at(frames, 36.4).views[1].hand?.tension).toBeGreaterThan(0.3);
    expect(at(frames, 36.4).views[0].horn).toMatch(/^Quelqu’un tire/);
    expect(scene.log.swaps).toBe(1);
  });
});

describe('la fin', () => {
  /** Tient ou écoute, puis appuie sur « Tirer un coup » à `press`. */
  const until = (base: Robot, press: number): Robot => during(press, press + 0.2, () => PULL, base);

  it('mollit à 107 s, puis huit secondes sans un mot ni un son', () => {
    const { frames } = play([holder, listener], 118);
    expect(at(frames, 108.9).views[1].horn).toBe(TEXTS.hornSilent);
    expect(at(frames, 108.5).views[0].hand?.height).toBe(0);
    for (const f of frames.filter((one) => one.time >= 109 && one.time < 117))
      for (const v of f.views)
        expect([v.horn, v.feel, v.offer, v.choice, v.sounding]).toEqual([
          null,
          null,
          null,
          null,
          false,
        ]);
    expect(at(frames, 117).views[0].choice).toMatchObject({ pull: true, release: true });
  });

  it('rend le coup si les deux appuient à moins d’une seconde', () => {
    const { scene, frames } = play([until(holder, 120), until(listener, 120.9)], 200);
    const read = new Set(frames.filter((f) => f.time > 118).map((f) => f.views[1].horn));
    expect(scene.end).toBe('tire');
    expect(read).toContain(TEXTS.hornLaugh);
    expect(read).toContain(TEXTS.hornAnswered);
    const hook = frames.filter((f) => f.time > 118 && (f.views[0].hand?.tension ?? 0) > 0);
    expect(hook.length / 30).toBeCloseTo(3, 0);
  });

  it('ne rend rien à une seconde ou plus, et laisse recommencer sans délai', () => {
    const { scene } = play([until(holder, 120), until(listener, 121)], 190);
    expect(scene.answeredTick).toBeNull();
    expect(scene.end).toBeNull();
    expect(scene.log.latePulls).toBe(1);
  });

  it('finit aussi quand les deux lâchent, pas quand un seul lâche', () => {
    const leave = (base: Robot, time: number): Robot => during(time, 999, free, base);
    // Maintenir au câble: le premier prend la poignée, le second pose le Cornet.
    expect(play([leave(holder, 120), leave(holder, 125)], 200).scene.end).toBe('lache');
    expect(play([leave(holder, 120), holder], 190).scene.end).toBeNull();
  });
});
