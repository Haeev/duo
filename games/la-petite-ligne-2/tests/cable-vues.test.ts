// Prototype gris S1: chacun ne reçoit que sa vue, rien ne dit le nombre de coups, la poignée bouge
// avant le son, et le prototype reste hors du jeu.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  absent,
  emptiness,
  holder,
  HOLD,
  listener,
  near,
  play,
  PULL,
  type Robot,
} from '../src/interface/cable/demo/banc';
import { readMessage } from '../src/interface/cable/messages';
import {
  ambienceLevel,
  cableLevel,
  LOOPS,
  makeLoop,
  RATE,
  rms,
} from '../src/interface/cable/synthese';
import { SOUND, SOUND_SETTINGS } from '../src/simulation/cable/reglages';
import { TEXTS } from '../src/simulation/cable/textes';

/** La scène entière: ils tirent un coup à 119 s. */
const pulling =
  (base: Robot): Robot =>
  (time, view) =>
    time >= 119 && time < 119.3 ? PULL : base(time, view);
const whole = play([pulling(holder), pulling(listener)], 200);
const swapped = play([pulling(listener), pulling(holder)], 200, 'B');
const HORN = [
  ...TEXTS.horn.map((line) => line.text),
  TEXTS.hornSilent,
  TEXTS.hornLaugh,
  TEXTS.hornAnswered,
];
const FEEL = TEXTS.feel.map((line) => line.text);

/** Ce qui part vraiment vers l'invité, relu comme il le relit. */
const sent = (frames: typeof whole.frames): string[] =>
  frames.map((f) => {
    const message = readMessage(structuredClone({ kind: 'vue', view: f.views[1] }));
    if (message === null) throw new Error('vue refusée');
    return JSON.stringify(message);
  });

describe('ce que reçoit l’invité', () => {
  it('au Cornet: les mots du Cornet, jamais ce que sent celui qui tient', () => {
    const wire = sent(whole.frames);
    expect(HORN.every((text) => wire.some((one) => one.includes(text)))).toBe(true);
    expect(FEEL.some((text) => wire.some((one) => one.includes(text)))).toBe(false);
    expect(whole.frames.every((f) => f.views[1].hand === null)).toBe(true);
    expect(
      whole.frames.every((f) => f.views[1].handle.swing === 0 || f.views[1].holder === null),
    ).toBe(true);
  });

  it('à la poignée: ce qu’il sent, une fois chaque ligne, jamais un mot du Cornet', () => {
    const wire = sent(swapped.frames);
    for (const text of FEEL) {
      const shown = wire.map((one) => one.includes(text));
      expect(shown.filter((on, i) => on && shown[i - 1] !== true)).toHaveLength(1);
    }
    expect(swapped.frames.every((f) => f.views[1].horn === null)).toBe(true);
    // Pas même le début d'une phrase du Cornet.
    expect(wire.some((one) => HORN.some((text) => one.includes(`"${text.slice(0, 4)}`)))).toBe(
      false,
    );
  });

  it('refuse tout champ en plus: l’heure, le coup, la vue de l’autre', () => {
    const view = whole.frames[900]?.views[1];
    expect(readMessage({ kind: 'vue', view })).not.toBeNull();
    for (const extra of [{ time: 30 }, { stroke: 2 }, { other: view }])
      expect(readMessage({ kind: 'vue', view: { ...view, ...extra } })).toBeNull();
  });
});

describe('rien ne dit le nombre de coups', () => {
  it('ni les textes, ni la page, ni un chiffre à l’écran', () => {
    const page = readFileSync('src/interface/cable/demo/a-deux.html', 'utf8');
    const body = page.slice(page.indexOf('<body>')).replace(/<[^>]*>/g, ' ');
    const shown = [...HORN, ...FEEL, TEXTS.take, TEXTS.place, TEXTS.pull, TEXTS.release, body];
    for (const text of shown) expect(text).not.toMatch(/\d|dix-neuf|vingt|coups/i);
  });
});

describe('le son', () => {
  it.each(SOUND_SETTINGS)('réglage %s: la poignée bouge toujours avant', (setting) => {
    const { frames } = play([holder, listener], 118, setting);
    let sounds = 0;
    frames.forEach((f, i) => {
      const before = frames[i - 1];
      if (before === undefined || !f.views[0].sounding || before.views[0].sounding) return;
      sounds += 1;
      expect((before.views[0].hand?.height ?? 0) - 0.25).toBeGreaterThan(0.02);
    });
    expect(sounds).toBe(19);
    expect(frames.some((f) => f.views[1].sounding)).toBe(setting === 'B');
    expect(frames.some((f) => f.time < 22 && f.views.some((v) => v.sounding))).toBe(false);
  });

  it('monte en 250 ms, 3 dB sous l’ambiance d’avant le silence, en boucle sans claquement', () => {
    expect(SOUND.attack).toBe(0.25);
    expect(20 * Math.log10(ambienceLevel() / cableLevel())).toBeCloseTo(3, 5);
    for (const name of LOOPS) {
      const loop = makeLoop(name);
      const steps = loop.map((one, i) => Math.abs(one - (loop.at(i - 1) ?? 0)));
      expect(rms(loop)).toBeCloseTo(1, 2);
      expect(steps[0]).toBeLessThanOrEqual(
        steps.slice(1).reduce((a, b) => Math.max(a, b), 0) * 1.05,
      );
      expect(loop.length).toBe(6 * RATE);
    }
  });
});

describe('ce qui se mesure sans joueurs', () => {
  it('durée, vides de chacun, et ce que perd celui qui joue seul', () => {
    const alone = play([near((time) => (time < 119 ? HOLD : PULL)), absent], 180);
    const measures = {
      duree: whole.frames.at(-1)?.time,
      videTient: emptiness(whole.frames, 0),
      videEcoute: emptiness(whole.frames, 1),
      videSeul: emptiness(
        alone.frames.filter((f) => f.time < 117),
        0,
      ),
    };
    if (process.env.CABLE_MESURES === '1') console.info(JSON.stringify(measures, null, 1));
    expect(measures.duree).toBeCloseTo(128.5, 0);
    expect(alone.frames.every((f) => f.views.every((v) => v.horn === null))).toBe(true);
    // Seul, le coup ne se rend pas: il faut deux appuis.
    expect(alone.scene.answeredTick).toBeNull();
  });
});

it('reste hors du jeu: seul le prototype importe le prototype', () => {
  const importers = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .map((file) => file.split(path.sep).join('/'))
    .filter((file) => file.endsWith('.ts') && !/^(simulation|interface)\/cable\//.test(file))
    .filter((file) =>
      /from '[^']*\/cable\/|import\('[^']*\/cable\//.test(readFileSync(`src/${file}`, 'utf8')),
    );
  expect(importers).toEqual([]);
});
