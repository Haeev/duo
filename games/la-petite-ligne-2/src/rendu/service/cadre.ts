/**
 * Cadre d'un service: la vue reste sur la pièce. La caméra commune suit le joueur jusqu'aux murs, et
 * un cuisinier au feu, contre le mur du fond, donnait un cinquième d'écran de vide. Logique pure.
 */
import type { MapBounds } from '../camera';

/** Ce qu'on accepte de voir au-delà du mur (m), et le format d'écran supposé. */
export const FRAME = { beyond: 1, ratio: 9 / 16 } as const;

/**
 * Les bornes à donner à la caméra pour que la vue tienne dans la pièce, quel que soit le lacet.
 * Pièce plus étroite que la vue: on vise son milieu.
 */
export function serviceBounds(
  room: MapBounds,
  view: { readonly width: number; readonly yaw: number; readonly pitch: number },
  edgeMargin: number,
): MapBounds {
  const across = Math.abs(Math.cos(view.yaw));
  const along = Math.abs(Math.sin(view.yaw));
  const shrink = (size: number, seen: number): number =>
    Math.max(0, Math.min(size / 2 - 0.01, seen / 2 - FRAME.beyond) - edgeMargin);
  // Ce que l'écran montre de sol en profondeur: la plongée l'allonge.
  const depth = (view.width * FRAME.ratio) / Math.sin(view.pitch);
  const dx = shrink(room.width, view.width * across + depth * along);
  const dy = shrink(room.height, view.width * along + depth * across);
  return {
    x: (room.x ?? 0) + dx,
    y: (room.y ?? 0) + dy,
    width: room.width - 2 * dx,
    height: room.height - 2 * dy,
  };
}
