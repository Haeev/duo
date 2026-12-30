/**
 * Ce que chacun perçoit, et rien de plus: c'est la seule chose qui part vers l'invité. Ni le numéro
 * du coup, ni l'heure de la scène, ni ce que l'autre sent ou lit n'y figurent.
 */
import { ambienceAt, effortLength, tensionAt, type Ambience, type Moment } from './horloge';
import {
  canPull,
  isNear,
  momentOf,
  sinceTick,
  timeOf,
  whoHas,
  type CableScene,
  type Seat,
  type Task,
} from './moteur';
import { ANSWER, HANDS, READING, SOUND } from './reglages';
import { TEXTS } from './textes';

export interface CableView {
  readonly me: Seat;
  readonly bodies: readonly [number, number];
  readonly holder: Seat | null;
  readonly listener: Seat | null;
  readonly ambience: Ambience;
  /** La poignée libre, visible des deux: frémissement (0 à 1) et balancement (radians). */
  readonly handle: { readonly tremble: number; readonly swing: number };
  /** La main de celui qui tient: hauteur à l'écran, et ce que ça tire. Null pour l'autre. */
  readonly hand: { readonly height: number; readonly tension: number } | null;
  readonly feel: string | null;
  readonly horn: string | null;
  /** Le son du câble sort de cette machine. */
  readonly sounding: boolean;
  readonly offer: { readonly task: Task; readonly progress: number } | null;
  readonly choice: {
    readonly pull: boolean;
    readonly release: boolean;
    readonly pressed: boolean;
  } | null;
  readonly over: boolean;
}

/** Ce que porte le Cornet, si l'un tient et que l'autre l'a posé. */
function hornText(scene: CableScene, moment: Moment): string | null {
  if (scene.linkedTick === null) return null;
  const linked = sinceTick(scene, scene.linkedTick);
  const typed = (text: string, since: number): string | null => {
    const letters = Math.floor(Math.min(since, linked) * READING.lettersPerSecond);
    return letters < 1 ? null : text.slice(0, letters);
  };
  switch (moment.kind) {
    case 'effort': {
      const line = TEXTS.horn.find((one) => moment.stroke >= one.from && moment.stroke <= one.to);
      return line === undefined ? null : typed(line.text, moment.since);
    }
    case 'mollit':
      return typed(TEXTS.hornSilent, moment.since);
    case 'accroche':
      return typed(TEXTS.hornLaugh, moment.since);
    case 'apres':
      return typed(TEXTS.hornAnswered, moment.since);
    case 'eteint':
    case 'fremit':
    case 'mou':
    case 'silence':
    case 'choix':
    case 'rattrape':
    case 'fini':
      return null;
  }
}

/** La main au repos sur la poignée; elle retombe quand le câble mollit, remonte s'il se rattrape. */
const REST = 0.25;
function handHeight(moment: Moment, tension: number): number {
  // La puissance rend visible même le coup le plus faible, avant que son bruit commence.
  const lift = tension ** 0.6;
  switch (moment.kind) {
    case 'mollit':
      return REST * Math.max(0, 1 - moment.since);
    case 'silence':
    case 'choix':
    case 'fini':
      return 0;
    case 'rattrape':
      return (REST * moment.since) / ANSWER.slack;
    case 'apres':
      return REST * Math.max(0, 1 - moment.since);
    case 'eteint':
    case 'fremit':
    case 'effort':
    case 'mou':
    case 'accroche':
      return REST + (1 - REST) * lift;
  }
}

function isSounding(scene: CableScene, seat: Seat, moment: Moment): boolean {
  const length = effortLength(moment);
  if (length === null || !('since' in moment) || scene.heldTick === null) return false;
  if (scene.sound === 'A' && whoHas(scene, 'poignee') !== seat) return false;
  const since = Math.min(moment.since, sinceTick(scene, scene.heldTick));
  return since >= SOUND.delay && moment.since < length - SOUND.release;
}

export function viewOf(scene: CableScene, seat: Seat): CableView {
  const moment = momentOf(scene);
  const me = scene.players[seat];
  const holder = whoHas(scene, 'poignee');
  const listener = whoHas(scene, 'cornet');
  const tension = tensionAt(moment);
  // Pendant les huit secondes, rien d'autre que le poêle et la flamme: les gestes restent permis.
  const quiet = moment.kind === 'silence' || moment.kind === 'fini';
  return {
    me: seat,
    bodies: [scene.players[0].x, scene.players[1].x],
    holder,
    listener,
    ambience: ambienceAt(timeOf(scene)),
    handle: {
      tremble:
        moment.kind === 'fremit' && holder === null ? Math.sin((Math.PI * moment.since) / 2) : 0,
      swing: holder === null ? scene.swing : 0,
    },
    hand: holder === seat ? { height: handHeight(moment, tension), tension } : null,
    feel: holder === seat ? (scene.feel?.text ?? null) : null,
    horn: listener === seat ? hornText(scene, moment) : null,
    sounding: isSounding(scene, seat, moment),
    offer:
      quiet || me.offer === null
        ? null
        : { task: me.offer, progress: Math.min(1, me.held / HANDS.take) },
    choice:
      moment.kind === 'choix' && isNear(scene, seat)
        ? {
            pull: canPull(scene, seat),
            release: me.task !== null,
            pressed: me.pullTick !== null && sinceTick(scene, me.pullTick) < HANDS.together,
          }
        : null,
    over: scene.end !== null,
  };
}
