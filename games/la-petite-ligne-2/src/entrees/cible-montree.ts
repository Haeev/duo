/**
 * La cible que l'écran de ce joueur montre à l'appui, pour que l'hôte sache à quoi il répondait.
 * Quand un objet au sol visé disparaît de cet écran, le doigt est encore parti pour lui pendant
 * `gestures.pickGraceSeconds`: le délai se compte ici, sur ce que le joueur voit, et non chez l'hôte.
 */
import type { PlayerIndex } from '../donnees/schemas/communs';
import type { GameView } from '../session';
import { groundTarget, isGroundGone } from '../simulation/briques/ramasser';
import { SIM_HZ } from '../simulation/noyau/constantes';

export interface ShownTarget {
  /** À appeler à chaque pas, appui ou non. Rend la cible d'un appui fait maintenant. */
  step(): string | undefined;
}

export function createShownTarget(
  view: Pick<GameView, 'content' | 'world' | 'look' | 'localIndex' | 'aim'>,
): ShownTarget {
  /** L'objet au sol montré, gardé pendant qu'on le ramasse (l'écran ne montre alors plus de cible). */
  let ground: string | null = null;
  let vanished: { id: string; tick: number; next: string | null } | null = null;

  function read(player: PlayerIndex): string | undefined {
    // Le même état que la bulle: sinon la pile tout juste prise y serait encore.
    const world = view.look?.() ?? view.world();
    if (world === null) return undefined;
    const shown = view.aim(player)?.id ?? null;
    // Pendant qu'on le ramasse, l'étiquette n'a pas encore changé, même si l'objet est déjà parti.
    const picking = ground !== null && world.players[player].gesture?.target === ground;
    if (ground !== null && shown !== ground && !picking) {
      if (isGroundGone({ content: view.content, world }, ground))
        vanished = { id: ground, tick: world.tick, next: shown };
      ground = null;
    }
    if (shown !== null && groundTarget(shown)) ground = shown;
    if (vanished !== null) {
      const grace = view.content.settings.gestures.pickGraceSeconds * SIM_HZ;
      const since = world.tick - vanished.tick;
      if (shown !== vanished.next || since < 0 || since >= grace) vanished = null;
    }
    return vanished?.id ?? shown ?? ground ?? undefined;
  }

  return {
    step() {
      const player = view.localIndex();
      return player === null ? undefined : read(player);
    },
  };
}
