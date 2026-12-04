/**
 * Contrôles croisés des gestes d'activité (`commun/gestes/`): ce que précise `match` existe (objet,
 * meuble, poste, étape, phase de la pêche, conduite), et deux gestes ne se disputent pas la même
 * situation. Le clip (body.glb) et l'outil (en-main.json) sont contrôlés par
 * `tests/rendu/gestes-activites.test.ts`: ce sont des fichiers livrés, pas des données.
 */
import type { Content } from './charger';
import { STATIONS } from './schemas/briques';
import { CRAFT_STATIONS } from './schemas/plan';
import { COOK_STEP_KINDS } from './schemas/recette';

/** Phases de la pêche lues par la brique `fish` (`rendu/personnages/activites.ts`). */
export const FISH_PHASES = ['cast', 'wait', 'fight', 'net'] as const;

export function validateGestures(content: Content): string[] {
  const problems: string[] = [];
  const vehicles = new Set(
    Object.values(content.places).flatMap((place) => Object.keys(place.vehicles)),
  );
  const known: Record<string, (value: string) => boolean> = {
    item: (x) => content.items[x] !== undefined,
    prop: (x) => content.props[x] !== undefined,
    station: (x) =>
      (STATIONS as readonly string[]).includes(x) ||
      (CRAFT_STATIONS as readonly string[]).includes(x),
    step: (x) => (COOK_STEP_KINDS as readonly string[]).includes(x),
    phase: (x) => (FISH_PHASES as readonly string[]).includes(x),
    drive: (x) => x === 'pump',
    vehicle: (x) => vehicles.has(x),
    clip: () => true,
  };
  const seen = new Map<string, string>();
  for (const gesture of Object.values(content.gestures)) {
    const at = `commun/gestes/${gesture.id}.json`;
    for (const [key, value] of Object.entries(gesture.match))
      if (known[key]?.(value) !== true) problems.push(`${at}, match.${key}: « ${value} » inconnu`);
    const situation = `${gesture.activity}:${Object.entries(gesture.match)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, x]) => `${k}=${x}`)
      .join(',')}`;
    const other = seen.get(situation);
    if (other !== undefined)
      problems.push(`${at}: même activité et même précision que « ${other} »`);
    seen.set(situation, gesture.id);
  }
  return problems;
}
