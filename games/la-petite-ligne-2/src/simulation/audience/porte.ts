/**
 * La porte de l'audience (ADR 0031). PROTOTYPE: elle n'est inscrite dans aucun registre
 * (`noyau/systemes-de-lieu.ts`), aucun lieu ne la déclare et le démarrage ne la connaît pas.
 */
import { placeSystem } from '../noyau/systeme-de-lieu';
import type * as Engine from './moteur';

export const audience = placeSystem<typeof Engine>(
  'audience',
  () => import('./moteur'),
  /^audience\.json$/,
);
