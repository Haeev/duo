/**
 * Point que la scène en cours propose de regarder (temps `camera`), chez cette machine. L'interface
 * des scènes le dit à chaque image, la caméra (`camera.ts`) y glisse. Le joueur garde la main: dès
 * qu'il marche, ce regard est refusé jusqu'au suivant. Sans Three.js.
 *
 * L'anneau de tuiles (`lieu/tuiles.ts`) suit le joueur, pas la vue: le regard s'arrête donc là où
 * tout ce que la vue montre est tenu autour du joueur. On voit moins loin plutôt que du vide.
 */
import { TILE_SIZE } from '../donnees/carte';
import { TILE_SETTINGS } from './lieu/reglages-tuiles';

export interface FocusPoint {
  readonly x: number;
  readonly y: number;
}

/** `key`: le temps `camera` d'où vient ce point (un habitant filmé bouge, la clé reste). */
export interface SceneFocus extends FocusPoint {
  readonly key: number | string;
  /**
   * L'habitant filmé: ce qui le cache s'efface. Absent: la scène montre un lieu ou un objet, et le
   * point n'est que le centre de l'image, souvent derrière lui: rien ne s'efface pour ce point.
   */
  readonly person?: FocusPoint | null;
  /**
   * L'objet montré (maison en ruine, sémaphore): il reste plein, même devant le joueur, qui garde
   * tout le reste de son effacement.
   */
  readonly shows?: string | null;
  /** Cadrage du plan: lacet (degrés) et largeur (m); absent: ceux du joueur. */
  readonly view?: { readonly yaw: number; readonly width: number } | null;
}

/** Réglages du regard d'une scène. */
export const SCENE_LOOK = {
  /** Demi-rattrapage du glissement vers le point, et du retour (s). */
  halfLife: 0.35,
  /**
   * Le même, pour le cadrage d'un plan (lacet, largeur) que le joueur quitte en marchant (s): son
   * pas suit l'image, il ne doit pas tourner longtemps avec elle (JE03, JH06).
   */
  leaveHalfLife: 0.06,
  /** Au plus, ce que la vue tourne alors en une image (degrés): vite, mais pas une coupe. */
  leaveMaxTurnDeg: 30,
  /**
   * Un plan cadré ne se montre qu'à qui en est à moins de tant (m): plus loin, le regard s'arrête en
   * chemin, et son cadrage montrerait un bout de sol où l'on ne voit ni l'objet ni soi (JL03).
   */
  framedDistance: 28,
  /** Au-delà (m), on ne quitte pas le joueur: la vue traverserait le bourg. */
  maxDistance: 45,
  /** Vitesse du joueur (m/s) à partir de laquelle sa vue lui revient. */
  walkingSpeed: 0.3,
  /** Pas de recul du regard vers le joueur quand le point n'est pas chargé (part du chemin). */
  backStep: 0.05,
} as const;

let suggested: SceneFocus | null = null;
let refused: number | string | null = null;

export function suggestFocus(point: SceneFocus | null): void {
  suggested = point;
  if (point === null) refused = null;
}

/** L'habitant que la scène filme en ce moment, `null`: aucun. */
export function filmedPerson(): FocusPoint | null {
  return suggested?.person ?? null;
}

/** Le plan en cours, tant que ce joueur ne l'a pas refusé en marchant; `null`: aucun. */
export function currentShot(): SceneFocus | null {
  return suggested === null || refused === suggested.key ? null : suggested;
}

/** Toutes les tuiles que montre une vue centrée en (x, y) sont-elles tenues autour du joueur ? */
function loaded(x: number, y: number, player: FocusPoint, viewRadius: number): boolean {
  const reach = viewRadius + TILE_SETTINGS.ring.loadMargin;
  const first = (v: number): number => Math.floor((v - viewRadius) / TILE_SIZE);
  const last = (v: number): number => Math.floor((v + viewRadius) / TILE_SIZE);
  for (let col = first(x); col <= last(x); col++)
    for (let row = first(y); row <= last(y); row++) {
      const dx = Math.max(col * TILE_SIZE - player.x, 0, player.x - (col + 1) * TILE_SIZE);
      const dy = Math.max(row * TILE_SIZE - player.y, 0, player.y - (row + 1) * TILE_SIZE);
      if (Math.hypot(dx, dy) > reach) return false;
    }
  return true;
}

/**
 * Le point à regarder pour ce joueur, `null`: lui-même. `viewRadius`: rayon de la vue au sol (m).
 */
export function focusFor(
  target: FocusPoint & { readonly speed: number },
  viewRadius: number,
): FocusPoint | null {
  if (suggested === null) return null;
  if (target.speed > SCENE_LOOK.walkingSpeed) refused = suggested.key;
  if (refused === suggested.key) return null;
  const dx = suggested.x - target.x;
  const dy = suggested.y - target.y;
  const framed = (suggested.view ?? null) !== null;
  if (Math.hypot(dx, dy) > (framed ? SCENE_LOOK.framedDistance : SCENE_LOOK.maxDistance))
    return null;
  for (let t = 1; t > 0; t -= SCENE_LOOK.backStep) {
    const x = target.x + dx * t;
    const y = target.y + dy * t;
    if (loaded(x, y, target, viewRadius)) return { x, y };
  }
  return null;
}
