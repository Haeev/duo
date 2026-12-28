// Immeubles entiers à l'écran (revue du 2026-12-28, S01): un immeuble est rangé dans une seule
// tuile, celle de son centre, et peut en déborder de trente mètres. Sur le vrai plan d'Hautefonte,
// le long de trois trajets à pied, aucun immeuble qui paraît dans le champ ne manque, ni son pied ni son
// toit.
import { OrthographicCamera, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { isLandmark, type MapDef } from '../../src/donnees/schemas/lieu';
import { CameraRig, towardCamera, viewRadius } from '../../src/rendu/camera';
import type { TiledPlace } from '../../src/rendu/lieu/grand-lieu';
import { gameCameraSettings } from '../../src/rendu/moteur';
import { TILE_SIZE } from '../../src/donnees/carte';
import { tileDistance } from '../../src/rendu/lieu/tuiles';
import { gameContent } from '../aides';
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
function viewAt(
  x: number,
  y: number,
  width: number,
  yawDeg?: number,
): (building: Building) => boolean {
  const dir = towardCamera(poseAt(width, yawDeg));
  const half = width / 2;
  const camera = new OrthographicCamera(-half, half, half / ASPECT, -half / ASPECT, 1, 400);
  camera.position.set(x + dir.x * 200, dir.y * 200, y + dir.z * 200);
  camera.lookAt(x, 0, y);
  camera.updateMatrixWorld();
  return ({ rect, form }) => {
    const height = form === undefined ? 3 : isLandmark(form) ? form.height : form.cornice;
    // Le contour du volume à l'écran, exact: un cadre et un contour convexes sont disjoints si un
    // des côtés de l'un ou de l'autre les sépare (`Frustum.intersectsBox` dit oui dans les coins).
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((k) =>
      new Vector3(
        rect.x + (k & 1 ? rect.w : 0),
        k & 2 ? height : 0,
        rect.y + (k & 4 ? rect.h : 0),
      ).project(camera),
    );
    const [origin] = corners;
    if (origin === undefined) return false;
    const axes = [
      [1, 0],
      [0, 1],
      ...[1, 2, 4].map((k) => {
        const edge = (corners[k] ?? origin).clone().sub(origin);
        return [-edge.y, edge.x];
      }),
    ];
    return axes.every(([ax = 0, ay = 0]) => {
      const spread = corners.map((c) => c.x * ax + c.y * ay);
      const reach = Math.abs(ax) + Math.abs(ay);
      return Math.min(...spread) < reach && Math.max(...spread) > -reach;
    });
  };
}

function tileOf({ rect }: Building): number {
  return (
    Math.floor((rect.y + rect.h / 2) / TILE_SIZE) * Math.ceil(map.width / TILE_SIZE) +
    Math.floor((rect.x + rect.w / 2) / TILE_SIZE)
  );
}

function poseAt(width: number, yawDeg?: number): ReturnType<CameraRig['pose']> {
  const settings = gameCameraSettings('encre');
  const rig = new CameraRig(settings);
  rig.set(yawDeg ?? settings.defaultYawDeg, width);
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

  it('la tour de l’Horloge ne surgit pas au zoom maximal, la vue tournée à l’ouest', () => {
    // Du quai 9 bis vers l'est, le haut de l'écran à l'ouest: la tour, 50 m, est dans le dos.
    for (const yaw of [180, 225, 270, 315]) {
      const pose = poseAt(6, yaw);
      const radius = viewRadius(pose, ASPECT);
      const tower = map.buildings?.['tour-horloge'];
      if (tower === undefined) throw new Error('tour absente');
      tiled.update(0.016, 480, 40, radius, 0, [], towardCamera(pose));
      let seen = 0;
      for (let x = 70; x <= 130; x += 0.5) {
        tiled.update(0.016, x, 335, radius, 0, [], towardCamera(pose));
        if (!viewAt(x, 335, 6, yaw)(tower)) continue;
        seen += 1;
        expect(tiled.tileView(tileOf(tower)), `lacet ${String(yaw)}, x ${String(x)}`).toBeDefined();
      }
      if (yaw === 270) expect(seen).toBeGreaterThan(0);
    }
  });

  it('ne construit d’un bloc que ce que l’écran montre', () => {
    const pose = poseAt(18);
    const radius = viewRadius(pose, ASPECT);
    const cols = Math.ceil(map.width / TILE_SIZE);
    for (const [x, y] of [
      [48, 398],
      [125, 354],
      [120, 440],
    ] as const) {
      tiled.update(0.016, 480, 40, radius, 0, [], towardCamera(pose));
      tiled.update(0.016, x, y, radius, 0, [], towardCamera(pose));
      const seen = viewAt(x, y, 18);
      // Première image: ce qui est tenu en plus de l'écran tient dans la limite de temps.
      const needed = new Set<number>();
      for (const building of Object.values(map.buildings ?? {}))
        if (building.form?.kind !== 'quai' && seen(building)) needed.add(tileOf(building));
      for (let tile = 0; tile < cols * Math.ceil(map.height / TILE_SIZE); tile++)
        if (tileDistance(map, tile, x, y) <= radius) needed.add(tile);
      for (const tile of needed) expect(tiled.tileView(tile), String(tile)).toBeDefined();
      const extra = tiled.loadedTiles().filter((tile) => !needed.has(tile));
      expect(extra.length, `en (${String(x)}, ${String(y)})`).toBeLessThanOrEqual(2);
    }
  });
});

describe('église d’Aubrune', () => {
  it('se charge avant que son clocher paraisse, au zoom maximal', async () => {
    const aubrune = (await buildPlace(gameContent(), 'aubrune')).place;
    const church = aubrune.map.buildings?.eglise;
    if (church === undefined) throw new Error('église absente');
    const tall = { ...church, form: { kind: 'tour' as const, height: 22.8 } };
    for (const yaw of [0, 90, 180, 270]) {
      const pose = poseAt(6, yaw);
      const radius = viewRadius(pose, ASPECT);
      const cx = church.rect.x + church.rect.w / 2;
      const cy = church.rect.y + church.rect.h / 2;
      const dir = towardCamera(pose);
      const flat = Math.hypot(dir.x, dir.z);
      let seen = 0;
      // On approche du côté opposé à la caméra: le clocher paraît avant le pied.
      for (let d = 70; d > 0; d -= 0.5) {
        const x = Math.min(380, Math.max(4, cx - (dir.x / flat) * d));
        const y = Math.min(204, Math.max(4, cy - (dir.z / flat) * d));
        if (d === 70) aubrune.update(0.016, 10, 10, radius, 0, [], dir);
        aubrune.update(0.016, x, y, radius, 0, [], dir);
        if (!viewAt(x, y, 6, yaw)(tall)) continue;
        seen += 1;
        const tile =
          Math.floor(cy / TILE_SIZE) * Math.ceil(aubrune.map.width / TILE_SIZE) +
          Math.floor(cx / TILE_SIZE);
        expect(aubrune.tileView(tile), `lacet ${String(yaw)}, à ${String(d)} m`).toBeDefined();
      }
      expect(seen).toBeGreaterThan(0);
    }
    aubrune.dispose();
  }, 20_000);
});
