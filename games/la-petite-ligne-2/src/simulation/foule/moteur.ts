/**
 * Le moteur de la foule (ADR 0026): ce que les fiches et le rendu en appellent par sa porte
 * (`porte.ts`). Il se charge avec le lieu qui le déclare.
 */
/** Aucun pas ne la fait avancer: elle est une fonction pure de l'heure et de la graine. */
export const system = undefined;

export { CrowdSchema } from '../../donnees/schemas/foule';
export { crowdChecks } from '../../donnees/valider-foule';
export { crowdSolids } from './carte';
export { crowdAtTime, mixHash, prepareCrowd } from './index';
export { prepareTerraces, SeatYields, terraceGuests } from './terrasses';
