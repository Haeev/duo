/**
 * Le mur de la sauvegarde (`saves.maxBytes` du manifeste) se voit venir: au-delà, Duo refuse
 * d'écrire (`too-large`), et tout ce qui suit la dernière sauvegarde réussie se perd en quittant.
 */
import type { SaveSnapshot } from '@duo/sdk';

/** Part du mur à partir de laquelle le journal de l'hôte prévient, comme pour la mémoire des faits. */
const WARN_SHARE = 0.9;

/**
 * Pèse chaque instantané qui passe et le rend tel quel; une ligne au journal, une fois par séance.
 * Le SDK ne dit pas le poids de ce qu'il écrit: la mesure sérialise donc une seconde fois. À réserver
 * aux écritures lancées hors du pas (`declencheur.ts`), pas à celles des 300 secondes.
 */
export function createWeightWatch(
  max: number | undefined,
  warn: (message: string, details: unknown) => void,
): (snapshot: SaveSnapshot) => SaveSnapshot {
  let told = max === undefined;
  return (snapshot) => {
    if (told || max === undefined) return snapshot;
    const bytes = new TextEncoder().encode(JSON.stringify(snapshot.data)).byteLength;
    if (bytes < max * WARN_SHARE) return snapshot;
    told = true;
    warn('sauvegarde proche de sa taille maximale', { bytes, max });
    return snapshot;
  };
}
