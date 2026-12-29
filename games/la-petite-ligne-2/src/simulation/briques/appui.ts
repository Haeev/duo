/**
 * À quoi sert un appui sur la touche d'action. Un appui parti pour un objet au sol qui vient de
 * disparaître ne sert à rien d'autre. Daté et nommé par l'écran qui l'envoie (`cible-montree.ts`),
 * il ne vaut que pour la cible que cet écran montrait; sans nom, l'hôte juge sur la date seule.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import { SIM_HZ } from '../noyau/constantes';
import { isGroundGone } from './ramasser';
import type { Aim, Look } from './types';
import { aimOf } from './visee';

/** Prise d'un objet au sol qu'un joueur visait, par lui ou par l'autre: le pas, et ce qu'il vise depuis. */
interface Taken {
  readonly tick: number;
  readonly next: string | null;
}
interface Memory {
  readonly taken: [Taken | null, Taken | null];
  /** Le dernier objet que chacun a ramassé jusqu'au bout. */
  readonly picked: [string | null, string | null];
}
const memories = new WeakMap<object, Memory>();

function memoryOf(world: object): Memory {
  let memory = memories.get(world);
  if (memory === undefined) {
    memory = { taken: [null, null], picked: [null, null] };
    memories.set(world, memory);
  }
  return memory;
}

/** Ce joueur visait un objet au sol qui vient de disparaître; `next`: ce qu'il vise maintenant. */
export function noteGroundTaken(look: Look, player: PlayerIndex, next: string | null): void {
  memoryOf(look.world).taken[player] = { tick: look.world.tick, next };
}

/** Ce joueur vient de prendre cet objet au sol, jusqu'au dernier. */
export function noteGroundPicked(look: Look, player: PlayerIndex, id: string): void {
  memoryOf(look.world).picked[player] = id;
}

/** Ce que dit l'appui: `shown`, le pas que montrait l'écran; `target`, la cible qu'il montrait. */
export interface Press {
  readonly shown: number;
  readonly target?: string | undefined;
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

/** Juge un appui; `aim`: ce que le joueur vise chez l'hôte à cet instant. */
export function judgePress(
  look: Look,
  player: PlayerIndex,
  press: Press,
  aim: Aim | null,
): Verdict {
  const { taken, picked } = memoryOf(look.world);
  const { shown, target } = press;
  const gone: Verdict = { act: false, refusal: { reason: 'gone', target: aim?.id ?? null } };
  if (target !== undefined) {
    if (target === aim?.id) return { act: true, aim };
    // Celui qui l'a pris sait où il est: jamais « Plus là » pour lui.
    if (isGroundGone(look, target)) return picked[player] === target ? late(aim) : gone;
    // La visée a bougé depuis l'appui: la cible demandée, ou rien; jamais une autre.
    const asked = aimOf(look, player, undefined, target);
    return asked?.id !== target
      ? { act: false, refusal: { reason: 'too-far', target } }
      : { act: true, aim: asked };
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
