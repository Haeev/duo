/** Prête au lot du tramway les outils du moteur de rendu (`outils.ts`). À importer avant `lot.ts`. */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  Vector4,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { inkifyModel, inkTag } from '../encre/conversion';
import { SHELTER_LAYER } from '../encre/abri';
import { INK_INNER } from '../encre/matiere';
import { INK_SETTINGS } from '../encre/reglages';
import { Fadable, isMesh } from '../fondu';
import { DECOR_MANIFEST } from '../lieu/decors-manifeste';
import { buildVehicleBody, vehicleBox } from '../lieu/trains';
import { Occlusion } from '../occultation';
import { RENDER_SETTINGS } from '../reglages';
import { ResourceTracker } from '../ressources';
import { lendTools } from './outils';

lendTools({
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  Vector4,
  mergeGeometries,
  inkifyModel,
  inkTag,
  SHELTER_LAYER,
  INK_INNER,
  INK_SETTINGS,
  Fadable,
  isMesh,
  DECOR_MANIFEST,
  buildVehicleBody,
  vehicleBox,
  Occlusion,
  RENDER_SETTINGS,
  ResourceTracker,
});
