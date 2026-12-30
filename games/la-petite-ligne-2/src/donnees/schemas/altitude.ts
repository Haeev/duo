/**
 * Contrôle d'une grille d'altitudes (relief en étages, ADR 0028), au chargement des données. Seul au
 * démarrage: la lecture de la grille est dans `altitude-champ.ts`, qui part avec le lot des étages.
 */
import type { AltitudeDef } from './etages';

interface Sized {
  readonly width: number;
  readonly height: number;
}

/** Problème d'une grille (elle ne couvre pas la carte), `null` si elle est saine. */
export function altitudeProblem(altitude: AltitudeDef, { width, height }: Sized): string | null {
  const { runs } = altitude;
  if (runs.length % 2 !== 0) return 'altitude: nombre impair de valeurs';
  let total = 0;
  for (let i = 1; i < runs.length; i += 2) {
    if ((runs[i] ?? 0) < 1) return 'altitude: une plage vide';
    total += runs[i] ?? 0;
  }
  return total === width * height
    ? null
    : `altitude: ${String(total)} cases pour ${String(width * height)} attendues`;
}
