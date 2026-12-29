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
  ...Object.values(entiers.anciens ?? {}),
) as Readonly<Record<string, unknown>>;

const among = (stale: boolean): Readonly<Record<string, string>> =>
  Object.fromEntries(
    Object.entries(entiers.manques).filter(
      ([place]) => (entiers.anciens?.[place] !== undefined) === stale,
    ),
  );

/** Lieux sans copie entière lisible, et ce qu'il faut lancer: ils ne s'ouvrent pas. */
export const INCOMPLETE_PLACES = among(false);

/** Lieux montrés tels que `pnpm lieu` les a fabriqués la dernière fois: ouverts pour être corrigés. */
export const STALE_PLACES = among(true);

/** Ressources mal réservées dans un `lot.json`: l'Atelier marche, la fabrication du jeu refuserait. */
export const LOT_FAULTS: readonly string[] = entiers.fautes ?? [];
