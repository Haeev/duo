/**
 * Numéros de pièce des décors. Module chargé avec les fichiers GLB (`decors.ts`) et non au
 * démarrage: personne d'autre n'a besoin de la liste.
 */
import { keyDraw } from './decors-manifeste';
import shippedJson from './pieces-livrees.json';

/**
 * Numéro de pièce de chaque modèle de l'image livrée au 2026-12-28 (`inkCode`: contour entre
 * voisins, teinte d'un buisson). La liste est figée: aucun modèle ne s'y ajoute ni n'en sort.
 */
const SHIPPED_PIECES: ReadonlyMap<string, number> = new Map(
  Object.values(shippedJson).flatMap(({ first, models }) =>
    models.map((model, rank): [string, number] => [model, first + rank]),
  ),
);
export const SHIPPED_MODELS: ReadonlySet<string> = new Set(SHIPPED_PIECES.keys());

/** Les numéros des modèles neufs commencent plus loin que tous ceux de l'image livrée. */
const FRESH_PIECES = { first: 1000, count: 1_000_000 } as const;

/**
 * Numéro de pièce d'un modèle: celui de l'image livrée, sinon un tirage de son nom. Il ne dépend ni
 * de son fichier ni de ses voisins: ajouter, retirer ou déplacer un décor ne change aucun autre.
 */
export function pieceOf(model: string): number {
  return (
    SHIPPED_PIECES.get(model) ??
    FRESH_PIECES.first + Math.floor(keyDraw(model, 47) * FRESH_PIECES.count)
  );
}
