/** Lecture des sons provisoires. La montée se fait ici: une vue en retard ne donne jamais d'attaque sèche. */
import { SOUND } from '../../simulation/cable/reglages';
import type { CableView } from '../../simulation/cable/lecture';
import { cableLevel, LOOPS, makeLoop, RATE, type LoopName } from './synthese';

export interface CableSound {
  play(view: CableView): void;
  stop(): void;
}

export function createSound(context: BaseAudioContext): CableSound {
  const gain = (name: LoopName): GainNode => {
    const samples = makeLoop(name);
    const buffer = context.createBuffer(1, samples.length, RATE);
    buffer.copyToChannel(samples, 0);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const node = context.createGain();
    node.gain.value = 0;
    source.connect(node).connect(context.destination);
    source.start();
    return node;
  };
  const gains = new Map(LOOPS.map((name) => [name, gain(name)]));
  let sounding = false;

  const ramp = (name: LoopName, level: number, seconds: number): void => {
    const param = gains.get(name)?.gain;
    if (param === undefined) return;
    // Le point de départ est posé à chaque fois: sans lui, la rampe partirait du dernier son et sauterait.
    const { value } = param;
    param.cancelScheduledValues(context.currentTime);
    param.setValueAtTime(value, context.currentTime);
    param.linearRampToValueAtTime(level, context.currentTime + seconds);
  };

  return {
    play(view) {
      for (const name of ['volet', 'ruisseau', 'vent'] as const)
        ramp(name, view.ambience[name] * SOUND.levels[name], 0.2);
      if (view.sounding === sounding) return;
      sounding = view.sounding;
      ramp('cable', sounding ? cableLevel() : 0, sounding ? SOUND.attack : SOUND.release);
    },
    stop() {
      for (const name of LOOPS) ramp(name, 0, SOUND.release);
    },
  };
}
