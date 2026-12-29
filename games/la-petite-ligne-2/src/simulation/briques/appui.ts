/**
 * À quoi sert un appui sur la touche d'action. Un appui parti pour un objet au sol qui vient de
 * disparaître ne sert à rien d'autre. Daté et nommé par l'écran qui l'envoie (`cible-montree.ts`),
 * il ne vaut que pour la cible que cet écran montrait; sans nom, l'hôte juge sur la date seule.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import { SIM_HZ } from '../noyau/constantes';
import { doorOfObject } from '../lieux/portes';
import { isGroundGone } from './ramasser';
import { offerKey, type Aim, type Look, type Near } from './types';
import { aimOf } from './visee';

/** Prise d'un objet au sol qu'un joueur visait, par lui ou par l'autre: le pas, et ce qu'il vise depuis. */
interface Taken {
  readonly tick: number;
  readonly next: string | null;
}
interface Memory {
  readonly taken: [Taken | null, Taken | null];
  /** Le dernier objet que chacun a ramassé jusqu'au bout, ou arraché pour de bon. */
  readonly picked: [string | null, string | null];
  /** Le dernier pas où chacun était en plein geste. */
  readonly busy: [number, number];
  /** Le dernier pas où chacun visait quelque chose. */
  readonly aimed: [number, number];
}
const memories = new WeakMap<object, Memory>();

function memoryOf(world: object): Memory {
  let memory = memories.get(world);
  if (memory === undefined) {
    memory = { taken: [null, null], picked: [null, null], busy: [-1, -1], aimed: [-1, -1] };
    memories.set(world, memory);
  }
  return memory;
}

/** Ce joueur visait un objet au sol qui vient de disparaître; `next`: ce qu'il vise maintenant. */
export function noteGroundTaken(look: Look, player: PlayerIndex, next: string | null): void {
  memoryOf(look.world).taken[player] = { tick: look.world.tick, next };
}

/** Ce joueur vient de prendre cet objet au sol jusqu'au dernier, ou d'arracher ce meuble. */
export function notePicked(look: Look, player: PlayerIndex, id: string): void {
  memoryOf(look.world).picked[player] = id;
}

/** À chaque pas: ce joueur est en plein geste, ou vise quelque chose (`aim`). */
export function noteStep(look: Look, player: PlayerIndex, aim: string | null): void {
  const { busy, aimed } = memoryOf(look.world);
  if (look.world.players[player].gesture !== null) busy[player] = look.world.tick;
  if (aim !== null) aimed[player] = look.world.tick;
}

/**
 * Appui donné pendant son propre geste (l'écran ne nomme alors rien) et reçu après sa fin: il se
 * perd, comme chez l'hôte où le geste court encore.
 */
export function pressedWhileBusy(look: Look, player: PlayerIndex, press: Press): boolean {
  return press.target === undefined && press.shown <= memoryOf(look.world).busy[player];
}

/** L'appui est perdu, et cela se voit: la bulle « Manger » clignote, un appui neuf mange. */
export const NOT_THE_MEAL: Extract<Verdict, { act: false }> = {
  act: false,
  refusal: { reason: 'late', target: null },
};

/**
 * L'appui sans cible était peut-être pour autre chose que le plat tenu: ce que ce joueur vise,
 * viserait au pas suivant s'il continue, ou visait il y a moins de `pickGraceSeconds` (le doigt est
 * encore parti pour elle, comme pour un objet au sol). Un écran qui date son appui sans rien nommer jouait un geste: s'il n'y en a pas eu ici, l'hôte l'a démenti.
 */
export function aimAround(
  look: Look,
  player: PlayerIndex,
  press: Press,
  aim: Aim | null,
): Verdict | null {
  if (aim !== null) return late(aim);
  const last = memoryOf(look.world).aimed[player];
  const grace = look.content.settings.gestures.pickGraceSeconds * SIM_HZ;
  if (press.target === undefined || (last >= 0 && press.shown < last + grace)) return NOT_THE_MEAL;
  const { world, content } = look;
  const actor = world.players[player];
  const stride = actor.body.speed / SIM_HZ;
  if (stride <= 0) return null;
  const at = (way: 1 | -1): boolean => {
    const x = actor.body.x + way * stride * Math.cos(actor.body.facing);
    const y = actor.body.y + way * stride * Math.sin(actor.body.facing);
    const moved = { ...actor, body: { ...actor.body, x, y } };
    const [first, second] = world.players;
    const players = player === 0 ? ([moved, second] as const) : ([first, moved] as const);
    return aimOf({ content, world: { ...world, players } }, player) !== null;
  };
  return at(1) || at(-1) ? NOT_THE_MEAL : null;
}

/**
 * Ce que dit l'appui: `shown`, le pas que montrait l'écran; `target`, la cible qu'il montrait
 * (`null`: aucune; absente: il ne le dit pas); `verb`, ce qu'il en proposait (`offerKey`).
 */
export interface Press {
  readonly shown: number;
  readonly target?: string | null | undefined;
  readonly verb?: string | undefined;
}

/** Ce qu'il faut faire: agir sur `aim`, ou refuser (`refusal` nul: l'appui se perd en silence). */
export type Verdict =
  | { readonly act: true; readonly aim: Aim | null }
  | {
      readonly act: false;
      readonly refusal: { readonly reason: string; readonly target: string | null } | null;
    };

/**
 * En retard: l'écran montre déjà la cible suivante, sa bulle clignote et le prochain appui agit.
 * En retard et sans rien de découvert: aucune bulle à montrer, donc ni refus ni son.
 */
function late(aim: Aim | null): Verdict {
  return { act: false, refusal: aim === null ? null : { reason: 'late', target: aim.id } };
}

const SILENT: Verdict = { act: false, refusal: null };

/** Cette porte, le joueur vient de la passer: il est devant celle d'en face. */
function justCrossed(look: Look, player: PlayerIndex, target: string): boolean {
  const place = look.content.places[look.world.common.place];
  const found = place === undefined ? null : doorOfObject(place, target);
  const arrival = found === null ? undefined : place?.map.doors?.[found.door.to];
  if (arrival === undefined) return false;
  const { x, y } = look.world.players[player].body;
  return Math.hypot(arrival.x - x, arrival.y - y) <= 2 * look.content.settings.reach.action;
}

/** Juge un appui; `aim`: ce que le joueur vise chez l'hôte à cet instant. */
export function judgePress(
  look: Look,
  player: PlayerIndex,
  press: Press,
  aim: Aim | null,
): Verdict {
  const { taken, picked } = memoryOf(look.world);
  const { shown, target, verb } = press;
  const refuse = (reason: string, on: string | null): Verdict => ({
    act: false,
    refusal: { reason, target: on },
  });
  const gone = refuse('gone', aim?.id ?? null);
  // L'écran ne montrait rien: l'appui ne sert que l'objet tenu en main (un plat se mange, le filet ou
  // l'appareil part); ce que l'hôte voit depuis n'est pas ce que le joueur demande.
  if (target === null) return { act: true, aim: null };
  if (target !== undefined) {
    // Celui qui l'a pris sait où il est: jamais « Plus là » pour lui.
    const vanished = picked[player] === target ? late(aim) : gone;
    if (isGroundGone(look, target)) return vanished;
    // La visée a bougé depuis l'appui: la cible demandée, ou rien; jamais une autre.
    const near: Near = { distance: null };
    const asked = target === aim?.id ? aim : aimOf(look, player, undefined, target, near);
    if (asked?.id === target)
      // Même objet, autre proposition (l'autre a rentré la draisine): la bulle le remontre.
      return verb === undefined || verb === offerKey(asked)
        ? { act: true, aim: asked }
        : late(asked);
    if (near.distance === null || justCrossed(look, player, target)) return SILENT;
    if (near.distance === Number.POSITIVE_INFINITY) return vanished;
    return near.distance > look.content.settings.reach.action
      ? refuse('too-far', target)
      : late(aim);
  }
  const last = taken[player];
  if (last === null || aim?.kind === 'ground') return { act: true, aim };
  if (shown < last.tick) return gone;
  const grace = look.content.settings.gestures.pickGraceSeconds * SIM_HZ;
  // Une cible venue autrement (on s'est tourné vers un habitant) n'est pas retenue.
  return shown < last.tick + grace && (aim?.id ?? null) === last.next
    ? late(aim)
    : { act: true, aim };
}
