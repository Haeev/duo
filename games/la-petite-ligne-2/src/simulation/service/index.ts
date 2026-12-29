/**
 * L'entrée du système « service ». Son moteur (`moteur.ts`) ne sert que dans un lieu qui a un
 * restaurant: il arrive avec les lots de ce lieu (`src/main.ts`, ADR 0029), hors du démarrage du
 * jeu. Un lieu n'entre dans le contenu qu'une fois tout chargé: ici, il est donc toujours là quand
 * un service peut s'ouvrir.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { Post } from '../../donnees/schemas/service';
import type { GameSystem, SimContext } from '../noyau/systemes';
import type * as Moteur from './moteur';

let engine: typeof Moteur | null = null;

/** Charge le moteur du service, une fois; à attendre avant qu'un lieu à restaurant soit jouable. */
export async function loadService(): Promise<void> {
  engine ??= await import('./moteur');
}

/** Un service en cours sans moteur serait figé sans un mot: une faute de branchement, dite. */
function ready(sim: SimContext): NonNullable<typeof engine> | null {
  if (engine === null && sim.world.places[sim.world.common.place]?.service !== undefined)
    throw new Error('moteur du service non chargé (`loadService`)');
  return engine;
}

export function takeApron(sim: SimContext, player: PlayerIndex, service: string, post: Post): void {
  if (engine === null) throw new Error('moteur du service non chargé (`loadService`)');
  engine.takeApron(sim, player, service, post);
}

export function useService(sim: SimContext, player: PlayerIndex, object: string): void {
  ready(sim)?.useService(sim, player, object);
}

export const serviceSystem: GameSystem = {
  id: 'service',
  intent(sim, player, intent) {
    ready(sim)?.onIntent(sim, player, intent);
  },
  step(sim) {
    ready(sim)?.step(sim);
  },
};
