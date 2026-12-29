/** Décor au-delà de la carte (`beyond` de `lieu.json`): des modèles livrés, vus et jamais atteints. */
import type { PlaceContent } from '../../donnees/charger';
import { DECOR_MANIFEST, type DecorManifest } from './decors-manifeste';
import type { SceneVolume } from './description';

export function beyondVolumes(
  place: Pick<PlaceContent, 'def'>,
  manifest: DecorManifest = DECOR_MANIFEST,
): SceneVolume[] {
  return (place.def.beyond ?? []).flatMap((piece, i) => {
    const size = manifest.models[piece.model]?.size;
    if (size === undefined) return [];
    const scale = piece.scale ?? 1;
    return [
      {
        id: `hors-carte-${String(i)}`,
        model: piece.model,
        x: piece.x,
        y: piece.y,
        w: size.w * scale,
        h: size.d * scale,
        rotation: 0,
        yaw: ((piece.yaw ?? 0) * Math.PI) / 180,
        scale,
        base: 0,
        height: size.h * scale,
        shape: 'box',
        occludes: false,
        aimable: false,
      },
    ];
  });
}
