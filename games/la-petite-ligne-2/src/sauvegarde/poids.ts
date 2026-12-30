/**
 * Le poids des sauvegardes se voit venir: le budget que le studio se fixe, puis le mur du manifeste
 * (`saves.maxBytes`). Au-delà du mur, Duo refuse d'écrire (`too-large`), et tout ce qui suit la
 * dernière sauvegarde réussie se perd en quittant. Le SDK dit les octets de chaque écriture.
 */

/** Budget du studio, en octets: le pire du contenu tient dessous (`tests/tailles-reelles.test.ts`). */
export const SAVE_BUDGET_BYTES = 524_288;
/** Part d'une limite à partir de laquelle on prévient, comme pour la mémoire des faits. */
const WARN_SHARE = 0.9;

export interface WeightWatchOptions {
  /** Mur du manifeste; absent: seul le budget compte. */
  readonly max: number | undefined;
  readonly warn: (message: string, details: unknown) => void;
  /** Les joueurs doivent le savoir: bientôt, plus rien ne s'écrira. */
  readonly tell: () => void;
  readonly budget?: number;
}

/** À appeler avec les octets de chaque écriture. Chaque avis se donne une fois par séance. */
export function createWeightWatch(options: WeightWatchOptions): (bytes: number) => void {
  const { max, warn, tell, budget = SAVE_BUDGET_BYTES } = options;
  let studioTold = false;
  let playersTold = false;
  return (bytes) => {
    if (!studioTold && bytes >= budget * WARN_SHARE) {
      studioTold = true;
      warn('sauvegarde proche du budget du studio', { bytes, budget, max });
    }
    if (!playersTold && max !== undefined && bytes >= max * WARN_SHARE) {
      playersTold = true;
      warn('sauvegarde proche de sa taille maximale', { bytes, max });
      tell();
    }
  };
}
