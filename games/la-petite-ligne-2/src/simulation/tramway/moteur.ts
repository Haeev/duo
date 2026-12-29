/**
 * Le moteur du tramway: ce que le reste de la simulation, les fiches, l'interface et le son en
 * appellent par sa porte (`porte.ts`). Il se charge avec le lieu qui le déclare.
 */
export { tramSystem as system, useTram } from './index';
export { boardStop, eachRameAim, TRAM_VERBS } from './cible';
export {
  awayOf,
  groundOf,
  nextTram,
  meetingKey,
  rideNow,
  shelterAsleep,
  shelterPassage,
  shelterRame,
} from './lecture';
export { crowdPassages } from './foule';
export { doorsAndTrams, tramLinks } from './liaisons';
export { networkOfSheets, TramSheetSchema } from './fiches';
export { ramePoses } from './rames';
export { TRAMWAY } from './reglages';
export { validateTrams } from './valider';
