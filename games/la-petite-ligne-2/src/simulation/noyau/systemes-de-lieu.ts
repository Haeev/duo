/**
 * Les systèmes de lieu du jeu (ADR 0031), par le nom que `lieu.json` leur donne dans `systems`. En
 * ajouter un: sa porte dans son dossier, une ligne ici, une dans `systemes-de-lieu-tous.ts`.
 */
import { crowdSystem } from '../foule/porte';
import { tram } from '../tramway/porte';
import type { PlaceSystem } from './systeme-de-lieu';

const DOORS: readonly PlaceSystem[] = [crowdSystem, tram];

export const PLACE_SYSTEMS: ReadonlyMap<string, PlaceSystem> = new Map(
  DOORS.map((door) => [door.id, door]),
);

/** Charge ces systèmes; rejette, en les nommant, si l'un est inconnu ou illisible. */
export async function loadPlaceSystems(
  ids: Iterable<string>,
  systems: ReadonlyMap<string, PlaceSystem> = PLACE_SYSTEMS,
): Promise<void> {
  await Promise.all(
    [...new Set(ids)].map(async (id) => {
      const door = systems.get(id);
      if (door === undefined) throw new Error(`système de lieu inconnu: « ${id} »`);
      try {
        await door.load();
      } catch (cause) {
        throw new Error(`système de lieu « ${id} » illisible`, { cause });
      }
    }),
  );
}

const PLACE_FILE = /^lieux\/([^/]+)\/lieu\.json$/;

/** Les systèmes que demandent les lieux de ces fiches (avant leur contrôle), ceux d'`apart` exclus. */
export function systemsWanted(
  files: Readonly<Record<string, unknown>>,
  apart: ReadonlySet<string>,
): string[] {
  return Object.entries(files).flatMap(([path, file]) => {
    const place = PLACE_FILE.exec(path)?.[1];
    if (place === undefined || apart.has(place)) return [];
    const { systems } = (file ?? {}) as { readonly systems?: unknown };
    return Array.isArray(systems) ? systems.filter((id) => typeof id === 'string') : [];
  });
}
