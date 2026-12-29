/**
 * Toutes les fiches d'un coup, lots des lieux compris: pour l'Atelier et les pages de
 * démonstration, qui ne voyagent pas. Le jeu lit `fichiers.ts`, puis les lots à la demande.
 * D'un lieu à lots, `donnees/` n'a que ce que le jeu lit: son plan et sa carte entiers (pièces
 * nommées, « pourquoi ») viennent de `.atelier/lieux/`, écrits en même temps par `pnpm lieu`.
 */
import '../simulation/noyau/systemes-de-lieu-tous';
import { DATA_FILES } from './fichiers';
import { lotPlaces, placeFiles } from './lots';

const STUDIO = '/.atelier/';
const whole = import.meta.glob<unknown>('/.atelier/lieux/*/{plan,carte}.json', {
  eager: true,
  import: 'default',
});

const shipped = Object.assign(
  {},
  DATA_FILES,
  ...(await Promise.all([...lotPlaces].map((place) => placeFiles(place)))),
) as Readonly<Record<string, unknown>>;

/** Les fichiers livrés, le plan et la carte entiers à la place des allégés d'un lieu monté. */
export const ALL_DATA_FILES: Readonly<Record<string, unknown>> = {
  ...shipped,
  ...Object.fromEntries(
    Object.entries(whole)
      .map(([path, value]): [string, unknown] => [path.slice(STUDIO.length), value])
      .filter(([path]) => path in shipped),
  ),
};
