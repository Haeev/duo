/**
 * Obstacles des verrous d'histoire (ADR 0022): ce que le rendu montre de chaque verrou, lu dans
 * son `look` (fabriqué par `pnpm lieu` depuis `dehors/chemins.json`) et dans l'état partagé (la
 * progression: la même image chez l'hôte et chez l'invité). Logique pure, sans Three.js.
 *
 * Fermé: à chaque pied, le modèle du pied (celui du verrou, sauf surcharge), axe long en travers
 * du passage; s'il n'est pas encore au catalogue des décors, les tronçons de ce pied (fiche
 * `obstacle-de-verrou`) montrent leur barrière de repli. Levé: les restes s'ils sont livrés,
 * sinon rien. Sans modèle (`model: null`), l'obstacle est le sol de l'emprise (le gué à la
 * brèche, refermée à la levée par `GrandLieu.setOpenLocks`): rien ne se pose par-dessus.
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

/** Ce qu'un pied de verrou montre selon le catalogue des décors. */
export interface SiteShow {
  /** Le modèle fermé du pied, s'il est livré: il remplace ses tronçons de repli. */
  readonly closed: string | null;
  /** Les restes, une fois levé (`null`: rien). */
  readonly open: string | null;
  /** L'obstacle est le sol (`model: null`): ni modèle ni tronçon de repli, la brèche se voit. */
  readonly ground: boolean;
  /** Les tronçons de la carte qui forment ce pied. */
  readonly pieces: readonly string[];
}

type LockSite = NonNullable<LockDef['look']>['sites'][number];

export function siteShow(
  lock: LockDef,
  site: LockSite,
  manifest: DecorManifest = DECOR_MANIFEST,
): SiteShow {
  const look = lock.look;
  const pieces = site.pieces ?? lockObjects(lock);
  if (look === undefined) return { closed: null, open: null, ground: false, pieces };
  const model = site.model ?? look.model;
  const open = site.open === undefined ? look.open : site.open;
  const delivered = (id: string | null): string | null =>
    id !== null && manifest.models[id] !== undefined ? id : null;
  return {
    closed: delivered(model),
    open: model === null ? null : delivered(open),
    ground: model === null,
    pieces,
  };
}

/** Ce qu'un verrou montre, tous pieds confondus (calque `verrous` de l'Atelier). */
export interface LockShow {
  /** Chaque pied montre son modèle livré, ou le sol (aucune barrière de repli). */
  readonly closed: boolean;
  /** Les restes du premier pied, une fois levé (`null`: rien). */
  readonly open: string | null;
}

export function lockShow(lock: LockDef, manifest: DecorManifest = DECOR_MANIFEST): LockShow {
  const shows = (lock.look?.sites ?? []).map((site) => siteShow(lock, site, manifest));
  return {
    closed: shows.length > 0 && shows.every((s) => s.closed !== null || s.ground),
    open: shows[0]?.open ?? null,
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
 * Les deux existent toujours; l'état (`lockStates`) dit lequel se dessine. Fermé, l'obstacle
 * n'entre pas dans l'occultation: c'est ce contre quoi le joueur bute; effacé dès qu'on s'en
 * approche (rayon du joueur vers la caméra, `occultation.ts`), il laissait un mur invisible.
 * Levé, seuls s'effacent les restes qui cachent un joueur (`look.fades`: l'édicule de V10, les
 * planches de V4), et seulement là où le rayon passe derrière eux (`hollow`), pas dans le vide du
 * passage; une grille ouverte reste pleine, et un pied qui a son propre modèle aussi (le portillon
 * de la berge, plus bas que les épaules), sauf si le plan l'écrit pour lui (`site.fades`). Comme partout, l'effacement suit le joueur de cet écran, pas l'autre.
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
    for (const site of look.sites) {
      const show = siteShow(lock, site, manifest);
      const add = (id: string, model: string, aimable: boolean): void => {
        volumes.push({
          id,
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
          occludes:
            !aimable && (site.fades === true || (look.fades === true && site.model === undefined)),
          hollow: !aimable,
          aimable,
        });
      };
      // Le modèle livré, ou le sol lui-même, remplace les tronçons de repli de ce pied.
      if (show.closed !== null || show.ground)
        for (const object of show.pieces) replaced.add(object);
      if (show.closed !== null) add(site.object, show.closed, true);
      if (show.open !== null) add(openVolumeId(site.object), show.open, false);
    }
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
    else
      for (const site of lock.look.sites)
        if (siteShow(lock, site, manifest).open !== null)
          states.set(openVolumeId(site.object), HARVEST_LOOK.gone);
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

/**
 * Les volumes qui s'en vont et ceux qui arrivent quand ce verrou change d'état. Un pied sans
 * modèle (le sol) n'a rien à animer: c'est sa tuile de sol qui se refait.
 */
export function lockSwap(lock: LockDef, open: boolean): { leaving: string[]; arriving: string[] } {
  const look = lock.look;
  if (look === undefined) return { leaving: [], arriving: [] };
  const closedIds: string[] = [];
  const openIds: string[] = [];
  for (const site of look.sites) {
    const show = siteShow(lock, site);
    if (show.ground) continue;
    if (show.closed !== null) closedIds.push(site.object);
    else closedIds.push(...show.pieces);
    openIds.push(openVolumeId(site.object));
  }
  return open
    ? { leaving: closedIds, arriving: openIds }
    : { leaving: openIds, arriving: closedIds };
}

/** Les verrous du lieu dont l'obstacle est le sol (`model: null`) et qui sont levés. */
export function openGroundLocks(look: PlaceLook, place: PlaceContent): Set<string> {
  const out = new Set<string>();
  for (const [id, lock] of locksOf(place))
    if (lock.look?.model === null && isLockDefOpen(look, lock)) out.add(id);
  return out;
}
