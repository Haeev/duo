/** La porte du tramway: ce que le démarrage du jeu en connaît (`noyau/systeme-de-lieu.ts`). */
import { placeSystem } from '../noyau/systeme-de-lieu';
import type * as Engine from './moteur';

export const tram = placeSystem<typeof Engine>('tramway', () => import('./moteur'), /^tramway\//);
