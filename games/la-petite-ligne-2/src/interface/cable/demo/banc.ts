/** Banc d'essai: joue la scène à l'horloge simulée, avec deux robots, et note ce que chacun perçoit. */
import { viewOf, type CableView } from '../../../simulation/cable/lecture';
import {
  createCable,
  STILL,
  stepCable,
  timeOf,
  type CableInput,
  type CableScene,
  type Seat,
} from '../../../simulation/cable/moteur';
import { SIM_DT } from '../../../simulation/noyau/constantes';
import type { SoundSetting } from '../../../simulation/cable/reglages';

export interface Frame {
  readonly time: number;
  readonly views: readonly [CableView, CableView];
}
export type Robot = (time: number, view: CableView) => CableInput;

export const WALK: CableInput = { move: 1, hold: false, pull: false };
export const HOLD: CableInput = { move: 0, hold: true, pull: false };
export const PULL: CableInput = { move: 0, hold: true, pull: true };

/** Marche jusqu'au câble, puis suit `then`. */
export const near =
  (then: Robot): Robot =>
  (time, view) =>
    view.bodies[view.me] < 4.4 ? WALK : then(time, view);

/** Prend la poignée. */
export const holder = near(() => HOLD);
/** Attend que l'autre tienne, puis pose le Cornet. */
export const listener = near((_, view) => (view.holder === null ? STILL : HOLD));
export const absent: Robot = () => STILL;

export function play(
  robots: readonly [Robot, Robot],
  until: number,
  sound: SoundSetting = 'A',
): { readonly scene: CableScene; readonly frames: readonly Frame[] } {
  const scene = createCable(sound);
  const frames: Frame[] = [];
  while (timeOf(scene) < until && scene.end === null) {
    const views = [viewOf(scene, 0), viewOf(scene, 1)] as const;
    const time = timeOf(scene);
    stepCable(scene, [robots[0](time, views[0]), robots[1](time, views[1])]);
    frames.push({ time: timeOf(scene), views: [viewOf(scene, 0), viewOf(scene, 1)] });
  }
  return { scene, frames };
}

/** Vrai si quelque chose bouge, s'entend, se lit ou se propose. Les flammes ne comptent pas. */
export const perceives = (view: CableView): boolean =>
  view.ambience.volet + view.ambience.ruisseau + view.ambience.vent > 0.01 ||
  view.handle.tremble > 0.01 ||
  Math.abs(view.handle.swing) > 0.01 ||
  (view.hand?.tension ?? 0) > 0.01 ||
  view.sounding ||
  view.feel !== null ||
  view.horn !== null ||
  view.offer !== null ||
  view.choice !== null;

/** Secondes sans rien à percevoir: au total, et d'affilée au plus. */
export function emptiness(
  frames: readonly Frame[],
  seat: Seat,
): { total: number; longest: number } {
  let total = 0;
  let longest = 0;
  let run = 0;
  for (const { views } of frames) {
    run = perceives(views[seat]) ? 0 : run + SIM_DT;
    if (run > 0) total += SIM_DT;
    longest = Math.max(longest, run);
  }
  return { total, longest };
}
