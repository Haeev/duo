/** La porte de la foule: ce que le démarrage du jeu en connaît (`noyau/systeme-de-lieu.ts`). */
import { placeSystem } from '../noyau/systeme-de-lieu';
import type * as Engine from './moteur';

export const crowdSystem = placeSystem<typeof Engine>(
  'foule',
  () => import('./moteur'),
  /^foule\.json$/,
);
