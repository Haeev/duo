/**
 * La scène, calculée par l'hôte seul: qui tient la poignée, qui pose le Cornet, le choix commun.
 * Aucun écran ne reçoit cet état: chacun n'a que sa vue (`lecture.ts`).
 */
import { SIM_HZ } from '../noyau/constantes';
import { answerAt, momentAt, tensionAt, type Moment } from './horloge';
import { HANDS, READING, ROOM, SWING, TIMES, type SoundSetting } from './reglages';
import { TEXTS } from './textes';

export type Seat = 0 | 1;
export const SEATS = [0, 1] as const;
export type Task = 'poignee' | 'cornet';

export interface CableInput {
  readonly move: -1 | 0 | 1;
  /** Touche maintenue: prendre, poser, garder. */
  readonly hold: boolean;
  /** Touche du choix commun: seul le début de l'appui compte. */
  readonly pull: boolean;
}
export const STILL: CableInput = { move: 0, hold: false, pull: false };

interface Player {
  x: number;
  task: Task | null;
  /** Le geste proposé, et depuis combien de temps il est maintenu. */
  offer: Task | null;
  held: number;
  pulling: boolean;
  /** Pas du dernier appui sur « Tirer un coup ». */
  pullTick: number | null;
}

/** Ce que l'observateur lit après coup; jamais envoyé pendant la scène. */
export interface Log {
  firstTake: number | null;
  releases: number;
  swaps: number;
  lastHolder: Seat | null;
  heldFor: [number, number];
  /** Temps où l'un tient et l'autre pose le Cornet. */
  linkedFor: number;
  latePulls: number;
}

export interface CableScene {
  readonly sound: SoundSetting;
  tick: number;
  readonly players: [Player, Player];
  /** Pas où le câble a commencé à porter pour les deux; null si l'un des deux manque. */
  linkedTick: number | null;
  heldTick: number | null;
  readonly said: Set<string>;
  feel: { readonly text: string; readonly until: number } | null;
  swing: number;
  swingSpeed: number;
  /** Pas de l'appui commun. */
  answeredTick: number | null;
  /** Pas du dernier lâcher depuis que le choix est ouvert. */
  letGoTick: number | null;
  end: 'tire' | 'lache' | null;
  readonly log: Log;
}

const player = (x: number): Player => ({
  x,
  task: null,
  offer: null,
  held: 0,
  pulling: false,
  pullTick: null,
});

export function createCable(sound: SoundSetting): CableScene {
  return {
    sound,
    tick: 0,
    players: [player(ROOM.starts[0]), player(ROOM.starts[1])],
    linkedTick: null,
    heldTick: null,
    said: new Set(),
    feel: null,
    swing: 0,
    swingSpeed: 0,
    answeredTick: null,
    letGoTick: null,
    end: null,
    log: {
      firstTake: null,
      releases: 0,
      swaps: 0,
      lastHolder: null,
      heldFor: [0, 0],
      linkedFor: 0,
      latePulls: 0,
    },
  };
}

export const timeOf = (scene: CableScene): number => scene.tick / SIM_HZ;
export const sinceTick = (scene: CableScene, tick: number): number => (scene.tick - tick) / SIM_HZ;

export function momentOf(scene: CableScene): Moment {
  if (scene.end !== null) return { kind: 'fini' };
  return scene.answeredTick === null
    ? momentAt(timeOf(scene))
    : answerAt(sinceTick(scene, scene.answeredTick));
}

export function whoHas(scene: CableScene, task: Task): Seat | null {
  return SEATS.find((seat) => scene.players[seat].task === task) ?? null;
}

export const isNear = (scene: CableScene, seat: Seat): boolean =>
  Math.abs(scene.players[seat].x - ROOM.handle.x) <= ROOM.reach;

function offerOf(scene: CableScene, seat: Seat): Task | null {
  if (scene.players[seat].task !== null || !isNear(scene, seat)) return null;
  if (timeOf(scene) < TIMES.tremble) return null;
  const holder = whoHas(scene, 'poignee');
  if (holder === null) return 'poignee';
  return holder === seat ? null : 'cornet';
}

function useHands(scene: CableScene, seat: Seat, input: CableInput): void {
  const me = scene.players[seat];
  if (me.task !== null) {
    if (input.hold) return;
    if (me.task === 'poignee') scene.log.releases += 1;
    me.task = null;
    if (momentOf(scene).kind === 'choix') scene.letGoTick = scene.tick;
  }
  const offer = offerOf(scene, seat);
  me.held = input.hold && offer !== null && offer === me.offer ? me.held + 1 / SIM_HZ : 0;
  me.offer = offer;
  if (offer !== null && me.held >= HANDS.take) {
    me.task = offer;
    me.offer = null;
    me.held = 0;
    if (offer === 'poignee') {
      const { log } = scene;
      log.firstTake ??= timeOf(scene) - TIMES.tremble;
      if (log.lastHolder !== null && log.lastHolder !== seat) log.swaps += 1;
      log.lastHolder = seat;
    }
    return;
  }
  if (offer !== null && input.hold) return;
  me.x = Math.min(ROOM.width - 0.4, Math.max(0.4, me.x + (input.move * ROOM.speed) / SIM_HZ));
}

/** Vrai si ce joueur peut appuyer sur « Tirer un coup »: à portée, et quelqu'un tient. */
export const canPull = (scene: CableScene, seat: Seat): boolean =>
  momentOf(scene).kind === 'choix' && isNear(scene, seat) && whoHas(scene, 'poignee') !== null;

function choose(scene: CableScene, inputs: readonly [CableInput, CableInput]): void {
  for (const seat of SEATS) {
    const me = scene.players[seat];
    const other = scene.players[seat === 0 ? 1 : 0];
    const pressed = inputs[seat].pull && !me.pulling;
    me.pulling = inputs[seat].pull;
    if (!pressed || !canPull(scene, seat)) continue;
    me.pullTick = scene.tick;
    if (other.pullTick === null) continue;
    if (sinceTick(scene, other.pullTick) < HANDS.together) scene.answeredTick = scene.tick;
    else scene.log.latePulls += 1;
  }
  if (
    momentOf(scene).kind === 'choix' &&
    scene.letGoTick !== null &&
    scene.players.every((one) => one.task === null) &&
    sinceTick(scene, scene.letGoTick) >= HANDS.letGo
  )
    scene.end = 'lache';
}

function feel(scene: CableScene, moment: Moment): void {
  if (whoHas(scene, 'poignee') === null) scene.feel = null;
  else if (moment.kind === 'effort') {
    const line = TEXTS.feel.find(
      (one) => moment.stroke >= one.from && moment.stroke <= one.to && !scene.said.has(one.text),
    );
    if (line !== undefined) {
      scene.said.add(line.text);
      scene.feel = { text: line.text, until: timeOf(scene) + READING.feel };
    }
  }
  if (scene.feel !== null && timeOf(scene) >= scene.feel.until) scene.feel = null;
}

function swing(scene: CableScene, tension: number): void {
  const held = whoHas(scene, 'poignee') !== null;
  const push = held ? 0 : SWING.push * tension;
  // Tenue, la poignée ne se balance plus: le même amortissement, en plus fort.
  const damping = held ? 12 : SWING.damping;
  scene.swingSpeed += (push - SWING.stiffness * scene.swing - damping * scene.swingSpeed) / SIM_HZ;
  scene.swing += scene.swingSpeed / SIM_HZ;
}

/** Un pas de simulation (`SIM_HZ` par seconde). */
export function stepCable(scene: CableScene, inputs: readonly [CableInput, CableInput]): void {
  if (scene.end !== null) return;
  scene.tick += 1;
  for (const seat of SEATS) useHands(scene, seat, inputs[seat]);
  choose(scene, inputs);
  const holder = whoHas(scene, 'poignee');
  const linked = holder !== null && whoHas(scene, 'cornet') !== null;
  scene.heldTick = holder === null ? null : (scene.heldTick ?? scene.tick);
  scene.linkedTick = linked ? (scene.linkedTick ?? scene.tick) : null;
  if (holder !== null) scene.log.heldFor[holder] += 1 / SIM_HZ;
  if (linked) scene.log.linkedFor += 1 / SIM_HZ;
  const moment = momentOf(scene);
  feel(scene, moment);
  swing(scene, tensionAt(moment));
  if (moment.kind === 'fini') scene.end ??= 'tire';
}
