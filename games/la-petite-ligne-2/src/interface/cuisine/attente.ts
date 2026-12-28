/**
 * L'écran « On attend l'autre part » d'un repas à deux, pur: ce qu'il devient à chaque événement.
 * Celui qui attend ne fait rien d'autre: il doit apprendre que son attente n'a plus d'objet.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { GameEvent } from '../../simulation/noyau/evenements';

/** `wait`: on attend toujours; `lost`: la part est oubliée, on le dit; `closed`: la raison est au bandeau. */
export type WaitState = 'wait' | 'lost' | 'closed';

export function waitAfter(event: GameEvent, me: PlayerIndex, recipe: string): WaitState {
  if (event.type === 'cook_cancelled' && event.player === me && event.recipe === recipe)
    return 'lost';
  // Le plat n'a pas pu se servir: les parts restent, il manque des ingrédients à l'un des deux.
  if (
    event.type === 'refused' &&
    event.player === me &&
    (event.reason === 'missing-ingredients' || event.reason === 'other-missing-item')
  )
    return 'closed';
  return 'wait';
}

/**
 * Le plat servi prend-il l'écran ? Pas à celui qui prépare déjà autre chose (`playing`): son
 * mini-jeu disparaîtrait alors que l'hôte le croit toujours en cuisine.
 */
export function dishTakesScreen(playing: string | null, recipe: string): boolean {
  return playing === null || playing === recipe;
}
