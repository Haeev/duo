/**
 * Un lieu connu du jeu a sa fiche `lieu.json`. Son contenu est là dès le démarrage (`places`) ou
 * attend dans ses lots (`awaited`) jusqu'à ce qu'on y aille (ADR 0029).
 */
import type { Content } from './charger';
import type { PlaceDef } from './schemas/lieu';

/** La fiche d'un lieu, chargé ou non; `undefined`: ce lieu n'est pas dans le jeu. */
export function placeCard(content: Content, id: string): PlaceDef | undefined {
  return content.places[id]?.def ?? content.awaited[id];
}

export function placeIsKnown(content: Content, id: string): boolean {
  return placeCard(content, id) !== undefined;
}

/** Ceux de ces lieux dont les lots restent à charger. */
export function awaitedAmong(content: Content, places: Iterable<string>): string[] {
  return [...new Set(places)].filter((id) => id in content.awaited);
}
