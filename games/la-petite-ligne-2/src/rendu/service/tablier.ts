/**
 * Le tablier du poste, porté le temps du service par les deux joueurs, par-dessus leur tenue: lie
 * de vin en salle, crème en cuisine. Rien ne s'écrit dans l'apparence du joueur: elle revient telle
 * quelle quand il rend le tablier.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { Look } from '../../donnees/schemas/personnage';
import type { Post } from '../../donnees/schemas/service';
import type { ReadonlyWorld } from '../../etat/monde';
import { serviceOf } from '../../simulation/service/lecture';

/** Pièce du catalogue (le tablier de toile) et couleurs de chaque poste (toile, liens). */
export const APRON = {
  piece: 'accessory-apron',
  colors: { salle: [5, 1], cuisine: [1, 4] },
} as const satisfies { piece: string; colors: Record<Post, readonly number[]> };

/** Le poste dont ce joueur porte le tablier, dès qu'il l'a décroché; `null`: aucun. */
export function apronPost(
  content: Content,
  world: ReadonlyWorld,
  player: PlayerIndex,
): Post | null {
  return serviceOf({ content, world })?.state.posts[player] ?? null;
}

/** Son apparence, le tablier du poste à la place de son accessoire. */
export function withApron(look: Look, post: Post | null): Look {
  if (post === null) return look;
  return {
    ...look,
    pieces: [
      ...look.pieces.filter((entry) => entry.slot !== 'accessory'),
      { slot: 'accessory', id: APRON.piece, colors: [...APRON.colors[post]] },
    ],
  };
}
