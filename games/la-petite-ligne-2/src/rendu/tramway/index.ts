/**
 * Rendu du tramway: un lot à part (`lot.ts`), chargé à l'entrée d'un lieu qui a un réseau. Ici, de
 * quoi le demander; rien du tramway ne pèse sur le lancement du jeu.
 */
import './emprunts';
import type * as Lot from './lot';

export type { CrowdYield, RideScene, TramLayer, TramStats } from './lot';

export type TramRender = typeof Lot;

export function loadTramRender(): Promise<TramRender> {
  return import('./lot');
}
