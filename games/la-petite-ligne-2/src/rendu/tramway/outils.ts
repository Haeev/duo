/**
 * Ce que le lot du tramway (`lot.ts`) emprunte au moteur de rendu. Le lot se charge à l'entrée d'un
 * lieu qui a un réseau; s'il importait lui-même Three.js, l'encre et le fondu, la fabrication les
 * sortirait du lot principal pour les partager. Le moteur les lui prête donc (`emprunts.ts`), avant
 * de le charger: ce fichier n'importe que des types.
 */
import type * as THREE from 'three';
import type { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { inkifyModel, inkTag } from '../encre/conversion';
import type { SHELTER_LAYER } from '../encre/abri';
import type { INK_INNER } from '../encre/matiere';
import type { INK_SETTINGS } from '../encre/reglages';
import type { Fadable, isMesh } from '../fondu';
import type { DECOR_MANIFEST } from '../lieu/decors-manifeste';
import type { buildVehicleBody, vehicleBox } from '../lieu/trains';
import type { Occlusion } from '../occultation';
import type { RENDER_SETTINGS } from '../reglages';
import type { ResourceTracker } from '../ressources';

type ThreeParts = Pick<
  typeof THREE,
  | 'BoxGeometry'
  | 'BufferAttribute'
  | 'BufferGeometry'
  | 'Color'
  | 'CylinderGeometry'
  | 'Float32BufferAttribute'
  | 'Group'
  | 'InstancedMesh'
  | 'Matrix4'
  | 'Mesh'
  | 'Quaternion'
  | 'Vector3'
  | 'Vector4'
>;

export interface RenderTools extends ThreeParts {
  readonly mergeGeometries: typeof mergeGeometries;
  readonly inkifyModel: typeof inkifyModel;
  readonly inkTag: typeof inkTag;
  readonly SHELTER_LAYER: typeof SHELTER_LAYER;
  readonly INK_INNER: typeof INK_INNER;
  readonly INK_SETTINGS: typeof INK_SETTINGS;
  readonly Fadable: typeof Fadable;
  readonly isMesh: typeof isMesh;
  readonly DECOR_MANIFEST: typeof DECOR_MANIFEST;
  readonly buildVehicleBody: typeof buildVehicleBody;
  readonly vehicleBox: typeof vehicleBox;
  readonly Occlusion: typeof Occlusion;
  readonly RENDER_SETTINGS: typeof RENDER_SETTINGS;
  readonly ResourceTracker: typeof ResourceTracker;
}

let lent: RenderTools | null = null;

export function lendTools(tools: RenderTools): void {
  lent = tools;
}

/** Les outils prêtés; à lire en tête d'un module du lot. */
export function borrowedTools(): RenderTools {
  if (lent === null) throw new Error('lot du tramway chargé avant ses outils (`emprunts.ts`)');
  return lent;
}
