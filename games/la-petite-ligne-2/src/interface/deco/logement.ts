import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld } from '../../etat/monde';
import { housingAt } from '../../simulation/logement/etat';

/** Le logement où se tient ce joueur (pièce ou jardin), `null`: pas chez lui. */
export function decoHousingFor(
  content: Content,
  world: ReadonlyWorld | null,
  player: PlayerIndex | null,
): string | null {
  if (world === null || player === null) return null;
  const place = content.places[world.common.place];
  const state = world.places[world.common.place];
  if (place === undefined || state === undefined) return null;
  const { x, y } = world.players[player].body;
  return housingAt(place, state, x, y)?.id ?? null;
}
