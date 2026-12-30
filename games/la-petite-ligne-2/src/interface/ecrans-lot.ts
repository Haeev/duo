/**
 * Le lot du carnet et des écrans d'activité: un seul fichier, hors du démarrage, chargé après la première image
 * (`a-la-demande.ts`). Ensemble, car séparés ils se partageraient de gros morceaux communs.
 */
export { createWorkshopScreen } from './atelier/ecran';
export { createCoopScreen } from './basse-cour/ecran';
export { createShopScreen } from './boutique/ecran';
export { createNotebook } from './carnet';
export { createWorksiteScreen } from './chantier/ecran';
export { createOrderScreen } from './commande/ecran';
export { createKitchen } from './cuisine/index';
export { createDecoMode } from './deco/deco';
export { createCharacterEditor } from './editeur/editeur';
export { createStage } from './musique/index';
export { createFishingOverlay } from './peche/index';
export { createSkittlesOverlay } from './quilles/index';
export { createStreetScreen } from './rue/ecran';
