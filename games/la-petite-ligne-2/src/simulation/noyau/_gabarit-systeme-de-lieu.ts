/**
 * GABARIT: un système de lieu (ADR 0031), à copier dans `src/simulation/<systeme>/`. Il tient ici
 * en un fichier pour être essayé d'un bloc (`tests/systemes-de-lieu.test.ts`); en vrai, il en fait
 * deux: `moteur.ts`, tout ce qui pèse, et `porte.ts`, la seule chose que le démarrage importe.
 *
 *   // porte.ts
 *   import { placeSystem } from '../noyau/systeme-de-lieu';
 *   import type * as Engine from './moteur';
 *   export const exemple = placeSystem<typeof Engine>('exemple', () => import('./moteur'));
 *   // avec des fiches à lui: un troisième argument, leur motif dans le dossier du lieu (/^exemple\//)
 *
 * Le reste du jeu l'appelle par sa porte, et prévoit qu'elle soit fermée:
 * `exemple.now()?.greet(sim) ?? null`. Il n'importe du moteur que des types.
 */
import type { GameSystem, SimContext } from './systemes';

// ---- moteur.ts

/** Ce que le système fait à chaque pas; il doit s'appeler `system`. */
export const system: GameSystem = {
  id: 'exemple',
  step(sim) {
    greet(sim);
  },
};

/** Ce que d'autres systèmes, l'interface ou le son lui demandent. */
export function greet(sim: SimContext): string {
  return `jour ${String(sim.world.common.day)}`;
}
