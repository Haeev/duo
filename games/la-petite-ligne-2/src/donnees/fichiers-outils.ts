/**
 * Toutes les fiches d'un coup, lots des lieux compris: pour l'Atelier et les pages de
 * démonstration, qui ne voyagent pas. Le jeu lit `fichiers.ts`, puis les lots à la demande.
 */
import '../simulation/noyau/systemes-de-lieu-tous';
import { DATA_FILES } from './fichiers';
import { lotPlaces, placeFiles } from './lots';

export const ALL_DATA_FILES: Readonly<Record<string, unknown>> = Object.assign(
  {},
  DATA_FILES,
  ...(await Promise.all([...lotPlaces].map((place) => placeFiles(place)))),
) as Readonly<Record<string, unknown>>;
