/**
 * Toutes les fiches d'un coup, lots des lieux compris: pour l'Atelier et les pages de
 * démonstration, qui ne voyagent pas. Le jeu lit `fichiers.ts`, puis les lots à la demande.
 * D'un lieu à lots, `donnees/` n'a que ce que le jeu lit: son plan, sa carte et ses pièces entiers
 * (pièces nommées, « pourquoi ») viennent de la copie du studio (`outils/lieu/entiers.ts`).
 */
import entiers from 'virtual:lots/entiers';
import '../simulation/noyau/systemes-de-lieu-tous';
import { DATA_FILES } from './fichiers';
import { lotPlaces, placeFiles } from './lots';

export const ALL_DATA_FILES: Readonly<Record<string, unknown>> = Object.assign(
  {},
  DATA_FILES,
  ...(await Promise.all([...lotPlaces].map((place) => placeFiles(place)))),
  entiers.fichiers,
) as Readonly<Record<string, unknown>>;

/** Lieux dont la copie entière manque ou est périmée, et ce qu'il faut lancer. */
export const INCOMPLETE_PLACES = entiers.manques;
