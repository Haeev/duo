/**
 * Les systèmes de lieu du jeu (ADR 0031), par le nom que `lieu.json` leur donne dans `systems`. En
 * ajouter un: sa porte dans son dossier, une ligne ici, une dans `systemes-de-lieu-tous.ts`. Il
 * s'exécute alors à chaque pas avec les autres (`placeSystems`, à son rang dans `SYSTEMS`).
 */
import { crowdSystem } from '../foule/porte';
import { restaurant } from '../service/porte';
import { tram } from '../tramway/porte';
import type { PlaceSystem } from './systeme-de-lieu';
import type { GameSystem } from './systemes';

const DOORS: readonly PlaceSystem[] = [crowdSystem, tram, restaurant];

const registry = new Map(DOORS.map((door) => [door.id, door]));

export const PLACE_SYSTEMS: ReadonlyMap<string, PlaceSystem> = registry;

/** Ajoute une porte en route (test du gabarit); rend de quoi la retirer. */
export function registerPlaceSystem(door: PlaceSystem): () => void {
  if (registry.has(door.id)) throw new Error(`système de lieu en double: « ${door.id} »`);
  registry.set(door.id, door);
  return () => {
    registry.delete(door.id);
  };
}

/** Tous les systèmes de lieu, dans l'ordre de `DOORS`: une seule ligne de `SYSTEMS` pour eux tous. */
export const placeSystems: GameSystem = {
  id: 'systemes-de-lieu',
  step(sim) {
    for (const { system } of registry.values()) system.step?.(sim);
  },
  intent(sim, player, intent) {
    for (const { system } of registry.values())
      if (system.intent?.(sim, player, intent) === true) return true;
    return false;
  },
  interrupt(sim, player, why) {
    for (const { system } of registry.values()) system.interrupt?.(sim, player, why);
  },
  leave(sim, place) {
    for (const { system } of registry.values()) system.leave?.(sim, place);
  },
};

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
