/** La porte du service: ce que le démarrage du jeu en connaît (`noyau/systeme-de-lieu.ts`). */
import { placeSystem } from '../noyau/systeme-de-lieu';
import type * as Engine from './moteur';

export const restaurant = placeSystem<typeof Engine>(
  'service',
  () => import('./moteur'),
  /^services\//,
);
