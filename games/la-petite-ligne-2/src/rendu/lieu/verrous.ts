/**
 * Obstacles des verrous d'histoire (ADR 0022): ce que le rendu montre de chaque verrou, lu dans
 * son `look` (fabriqué par `pnpm lieu` depuis `dehors/chemins.json`) et dans l'état partagé (la
 * progression: la même image chez l'hôte et chez l'invité). Logique pure, sans Three.js.
 *
 * Fermé: le modèle du verrou à chacun de ses pieds, axe long en travers du passage; s'il n'est pas
 * encore au catalogue des décors, les tronçons de la carte (fiche `obstacle-de-verrou`) montrent
 * leur barrière de repli. Levé: les restes (`look.open`) s'ils sont livrés, sinon rien.
 */
import type { PlaceContent } from '../../donnees/charger';
import type { LockDef } from '../../donnees/schemas/lieu';
import {
  isLockDefOpen,
  lockObjects,
  locksOf,
  type PlaceLook,
} from '../../simulation/lieux/verrous';
import { DECOR_MANIFEST, type DecorManifest } from './decors-manifeste';
import type { SceneVolume } from './description';
import { LOCK_LOOK } from './reglages-verrous';
import { HARVEST_LOOK } from './reglages-recoltes';

/** Ce qu'un verrou montre selon le catalogue des décors. */
export interface LockShow {
  /** Le modèle fermé est livré: il remplace les tronçons de repli. */
  readonly closed: boolean;
  /** Les restes, une fois levé (`null`: rien). */
  readonly open: string | null;
}

export function lockShow(lock: LockDef, manifest: DecorManifest = DECOR_MANIFEST): LockShow {
  const look = lock.look;
  if (look === undefined) return { closed: false, open: null };
  return {
    closed: manifest.models[look.model] !== undefined,
    open: look.open !== null && manifest.models[look.open] !== undefined ? look.open : null,
  };
}

/** Identifiant du volume des restes d'un pied. */
export function openVolumeId(object: string): string {
  return `${object}${LOCK_LOOK.openSuffix}`;
}

/**
 * Les volumes des verrous, les objets de la carte qu'ils remplacent (tronçons de repli), et tous
 * les objets d'obstacle (tronçons compris): aucun ne s'efface devant le joueur.
 */
export interface LockVolumes {
  readonly volumes: readonly SceneVolume[];
  readonly replaced: ReadonlySet<string>;
  readonly pieces: ReadonlySet<string>;
}

/**
 * Volumes des obstacles: modèle livré à chaque pied (visé), restes s'ils sont livrés (ni visés).
 * Les deux existent toujours; l'état (`lockStates`) dit lequel se dessine. Aucun n'entre dans
 * l'occultation: fermé, l'obstacle est ce contre quoi le joueur bute; effacé dès qu'on s'en
 * approche (rayon du joueur vers la caméra, `occultation.ts`), il laissait un mur invisible.
 */
export function lockVolumes(
  place: PlaceContent,
  manifest: DecorManifest = DECOR_MANIFEST,
): LockVolumes {
  const volumes: SceneVolume[] = [];
  const replaced = new Set<string>();
  const pieces = new Set<string>();
  for (const [, lock] of locksOf(place)) {
    for (const object of lockObjects(lock)) pieces.add(object);
    const look = lock.look;
    if (look === undefined) continue;
    const show = lockShow(lock, manifest);
    const add = (id: string, model: string, aimable: boolean): void => {
      for (const site of look.sites)
        volumes.push({
          id: id === '' ? site.object : openVolumeId(site.object),
          model,
          x: site.x,
          y: site.y,
          w: site.width,
          h: site.depth,
          // Au quart de tour de l'emprise, jamais au cap exact du chemin: sur un chemin en biais,
          // un portail de 4 m tourné de 28 degrés sortait d'un mètre de ses cases de collision.
          rotation: site.rotation,
          base: 0,
          height: manifest.models[model]?.size.h ?? LOCK_LOOK.height,
          shape: 'box',
          occludes: false,
          aimable,
        });
    };
    if (show.closed) {
      for (const object of lockObjects(lock)) replaced.add(object);
      add('', look.model, true);
    }
    if (show.open !== null) add('open', show.open, false);
  }
  return { volumes, replaced, pieces };
}

/**
 * Ajoute à `states` l'état montré des obstacles: levé, l'obstacle (modèle ou tronçons de repli)
 * est absent; fermé, ce sont les restes. Lu dans la progression transmise.
 */
export function lockStates(
  look: PlaceLook,
  place: PlaceContent,
  states: Map<string, string>,
  manifest: DecorManifest = DECOR_MANIFEST,
): Map<string, string> {
  for (const [, lock] of locksOf(place)) {
    if (lock.look === undefined) continue;
    if (isLockDefOpen(look, lock))
      for (const object of lockObjects(lock)) states.set(object, HARVEST_LOOK.gone);
    else if (lockShow(lock, manifest).open !== null)
      for (const site of lock.look.sites) states.set(openVolumeId(site.object), HARVEST_LOOK.gone);
  }
  return states;
}

/** Empreinte de l'état des verrous (un entier par image, sans allocation). */
export function lockSignature(look: PlaceLook, place: PlaceContent): number {
  let h = 7;
  const locks = place.map.locks;
  for (const id in locks) {
    const lock = locks[id];
    if (lock?.look === undefined) continue;
    h = (h * 31 + (isLockDefOpen(look, lock) ? 11 : 13)) | 0;
  }
  return h;
}

/** Les volumes qui s'en vont et ceux qui arrivent quand ce verrou change d'état. */
export function lockSwap(lock: LockDef, open: boolean): { leaving: string[]; arriving: string[] } {
  const look = lock.look;
  if (look === undefined) return { leaving: [], arriving: [] };
  const closedIds = lockShow(lock).closed
    ? look.sites.map((s) => s.object)
    : [...lockObjects(lock)];
  const openIds = look.sites.map((s) => openVolumeId(s.object));
  return open
    ? { leaving: closedIds, arriving: openIds }
    : { leaving: openIds, arriving: closedIds };
}
