/**
 * Sons provisoires du prototype S1, calculés: aucun fichier, aucun asset. Chaque boucle est ramenée
 * à un niveau efficace de 1, pour que les niveaux des réglages soient ceux qu'on entend.
 */
import { SOUND } from '../../simulation/cable/reglages';

export const RATE = 24_000;
export const LOOPS = ['volet', 'ruisseau', 'vent', 'cable'] as const;
export type LoopName = (typeof LOOPS)[number];

function noise(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 2 ** 31 - 1;
  };
}

/** Bruit passé dans un filtre à une bande: `low` et `high` en hertz. */
function band(seed: number, low: number, high: number): () => number {
  const next = noise(seed);
  const slow = 1 - Math.exp((-2 * Math.PI * low) / RATE);
  const fast = 1 - Math.exp((-2 * Math.PI * high) / RATE);
  let a = 0;
  let b = 0;
  let c = 0;
  return () => {
    a += fast * (next() - a);
    b += fast * (a - b);
    c += slow * (b - c);
    return b - c;
  };
}

const sine = (hertz: number, t: number): number => Math.sin(2 * Math.PI * hertz * t);

/** Un volet qui bat au loin: trois coups sourds et ronds par boucle, sans attaque sèche. */
function shutter(t: number): number {
  let sum = 0;
  for (const at of [0.6, 2.3, 4.4]) {
    const since = t - at;
    if (since > 0)
      sum += (1 - Math.exp(-since / 0.05)) * Math.exp(-since / 0.16) * sine(130, since);
  }
  return sum;
}

function voice(name: LoopName): (t: number) => number {
  switch (name) {
    case 'volet': {
      const wood = band(3, 120, 400);
      return (t) => shutter(t) * (1 + 2 * wood());
    }
    case 'ruisseau': {
      const water = band(5, 500, 1800);
      return (t) => water() * (1 + 0.35 * sine(0.5, t) * sine(3.5, t));
    }
    case 'vent': {
      const air = band(7, 90, 420);
      return (t) => air() * (1 + 0.5 * sine(1 / 6, t));
    }
    case 'cable': {
      // Un fil tendu: des graves qu'un petit haut-parleur rend encore, et un peu de grain.
      const grain = band(11, 200, 700);
      return (t) =>
        (sine(147, t) + 0.6 * sine(220.5, t) + 0.35 * sine(296, t)) * (1 + 0.2 * sine(1.5, t)) +
        2 * grain();
    }
  }
}

export const rms = (samples: Float32Array): number =>
  Math.sqrt(samples.reduce((sum, one) => sum + one * one, 0) / samples.length);

/** Une boucle de six secondes, fondue sur elle-même, de niveau efficace 1. */
export function makeLoop(name: LoopName): Float32Array<ArrayBuffer> {
  const length = 6 * RATE;
  const blend = Math.round(0.3 * RATE);
  const next = voice(name);
  const raw = Float32Array.from({ length: length + blend }, (_, i) => next(i / RATE));
  const loop = raw.slice(0, length);
  for (let i = 0; i < blend; i += 1) {
    const k = i / blend;
    loop[i] = (raw[i] ?? 0) * Math.sqrt(k) + (raw[length + i] ?? 0) * Math.sqrt(1 - k);
  }
  const level = rms(loop);
  return loop.map((one) => one / level);
}

/** Niveau de l'ambiance entière, avant que le dehors s'éteigne (sons sans rapport entre eux). */
export const ambienceLevel = (): number =>
  Math.hypot(SOUND.levels.volet, SOUND.levels.ruisseau, SOUND.levels.vent);

export const cableLevel = (): number => ambienceLevel() * 10 ** (-SOUND.belowAmbience / 20);
