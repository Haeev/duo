// Immeubles entiers à l'écran (revue du 2026-12-28, S01): un immeuble est rangé dans une seule
// tuile, celle de son centre, et peut en déborder de trente mètres. Sur le vrai plan d'Hautefonte,
// le long de trois trajets à pied, aucun immeuble qui paraît dans le champ ne manque, ni son pied ni son
// toit.
import { Box3, Frustum, Matrix4, OrthographicCamera, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { isLandmark, type MapDef } from '../../src/donnees/schemas/lieu';
import { CameraRig, towardCamera, viewRadius } from '../../src/rendu/camera';
import type { TiledPlace } from '../../src/rendu/lieu/grand-lieu';
import { gameCameraSettings } from '../../src/rendu/moteur';
import { TILE_SIZE } from '../../src/donnees/carte';
import { openHautefonte } from '../aides-hautefonte';
import { buildPlace } from './tuiles-aubrune';

const ASPECT = 1536 / 864;

/** Trajets à pied: du quai 9 bis à la brasserie, rue des Aiguilleurs, du parvis à la Cité. */
const WALKS = {
  'quai 9 bis, kiosque, brasserie': [
    [90, 311],
    [106, 334],
    [136, 372],
    [144.5, 370],
  ],
  'rue des Aiguilleurs, du nord au sud': [
    [48, 330],
    [48, 418],
  ],
  'parvis, tour, boulevard, rue du Terminus': [
    [141, 334],
    [161, 348],
    [194, 350],
    [194, 420],
    [124, 420],
  ],
} as const;

type Building = NonNullable<MapDef['buildings']>[string];

let tiled: TiledPlace;
let map: MapDef;

beforeAll(async () => {
  tiled = (await buildPlace(await openHautefonte(), 'hautefonte')).place;
  map = tiled.map;
}, 20_000);

/** Le volume (emprise, jusqu'à sa corniche) paraît-il dans la vue du jeu centrée en (x, y) ? */
function viewAt(x: number, y: number, width: number): (building: Building) => boolean {
  const dir = towardCamera(poseAt(width));
  const half = width / 2;
  const camera = new OrthographicCamera(-half, half, half / ASPECT, -half / ASPECT, 1, 400);
  camera.position.set(x + dir.x * 200, dir.y * 200, y + dir.z * 200);
  camera.lookAt(x, 0, y);
  camera.updateMatrixWorld();
  const view = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  return ({ rect, form }) => {
    const height = form === undefined ? 3 : isLandmark(form) ? form.height : form.cornice;
    return view.intersectsBox(
      new Box3(
        new Vector3(rect.x, 0, rect.y),
        new Vector3(rect.x + rect.w, height, rect.y + rect.h),
      ),
    );
  };
}

function poseAt(width: number): ReturnType<CameraRig['pose']> {
  const settings = gameCameraSettings('encre');
  const rig = new CameraRig(settings);
  rig.set(settings.defaultYawDeg, width);
  return rig.pose();
}

describe('immeubles d’Hautefonte à l’écran', () => {
  for (const [name, points] of Object.entries(WALKS))
    for (const width of [14, 28])
      it(`aucun ne manque: ${name}, vue de ${String(width)} m`, () => {
        const pose = poseAt(width);
        const radius = viewRadius(pose, ASPECT);
        const missing = new Set<string>();
        // Le joueur arrive de loin: rien n'est chargé d'avance autour du trajet.
        tiled.update(0.016, 480, 40, radius, 0, [], towardCamera(pose));
        for (let i = 1; i < points.length; i++) {
          const [ax, ay] = points[i - 1] ?? [0, 0];
          const [bx, by] = points[i] ?? [0, 0];
          const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.5);
          for (let k = 0; k <= steps; k++) {
            const x = ax + ((bx - ax) * k) / steps;
            const y = ay + ((by - ay) * k) / steps;
            tiled.update(0.016, x, y, radius, 0, [], towardCamera(pose));
            const seen = viewAt(x, y, width);
            for (const [id, building] of Object.entries(map.buildings ?? {})) {
              // Un quai est du relief, dans chaque tuile qu'il traverse.
              if (building.form?.kind === 'quai') continue;
              const { rect } = building;
              const tile =
                Math.floor((rect.y + rect.h / 2) / TILE_SIZE) * Math.ceil(map.width / TILE_SIZE) +
                Math.floor((rect.x + rect.w / 2) / TILE_SIZE);
              if (seen(building) && tiled.tileView(tile) === undefined) missing.add(id);
            }
          }
        }
        expect([...missing]).toEqual([]);
      });
});
