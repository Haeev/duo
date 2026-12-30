/**
 * Quand un son tardif (`system` de `sons.json`) peut servir: ses fichiers se chargent alors, jamais
 * au lancement sans raison. Un système de lieu (ADR 0031) est là quand son moteur l'est; le service
 * et la rue vivent dans la simulation commune, donc on regarde si un lieu présent en a l'usage. Si
 * Aubrune gagnait un kiosque, ses sons reviendraient d'eux-mêmes au lancement.
 */
import type { Content, PlaceContent } from '../donnees/charger';
import { PLACE_SYSTEMS } from '../simulation/noyau/systemes-de-lieu';

/** Briques de la rue qui ont leur son (`simulation/rue/briques.ts`); `read`, lui, sert partout. */
const STREET_BRICKS: ReadonlySet<string> = new Set(['browse', 'listen', 'feed', 'wait']);

/** Un lieu ne change pas une fois chargé: ses objets se lisent une fois, pas à chaque image. */
const streets = new WeakMap<PlaceContent, boolean>();
function hasStreet(content: Content, place: PlaceContent): boolean {
  let known = streets.get(place);
  if (known === undefined) {
    known = place.map.objects.some(
      ({ type }) =>
        content.props[type]?.bricks.some(({ brick }) => STREET_BRICKS.has(brick)) === true,
    );
    streets.set(place, known);
  }
  return known;
}

const IN_PLACES: ReadonlyMap<string, (content: Content, place: PlaceContent) => boolean> = new Map([
  ['service', (_content, place) => Object.keys(place.services).length > 0],
  ['rue', hasStreet],
]);

/** Les noms que `system` peut prendre. */
export const lateSystems = (): readonly string[] => [
  ...new Set([...PLACE_SYSTEMS.keys(), ...IN_PLACES.keys()]),
];

/** Ses sons servent-ils dans ce lieu-ci ? Un nom inconnu (faute déjà dite): partout, plutôt que muet. */
export function systemAt(id: string, content: Content, place: string): boolean {
  if (!PLACE_SYSTEMS.has(id) && !IN_PLACES.has(id)) return true;
  const here = content.places[place];
  if (here === undefined) return false;
  return here.def.systems?.includes(id) === true || IN_PLACES.get(id)?.(content, here) === true;
}

/**
 * Ce système est-il là, où que l'on soit ? Sert tant que le lieu courant n'est pas connu. L'usage d'un
 * lieu passe avant le moteur: celui du service peut être chargé sans qu'aucun restaurant soit là.
 */
export function systemHere(id: string, content: Content): boolean {
  const used = IN_PLACES.get(id);
  if (used !== undefined)
    return Object.values(content.places).some((place) => used(content, place));
  return PLACE_SYSTEMS.get(id)?.now() !== null;
}
