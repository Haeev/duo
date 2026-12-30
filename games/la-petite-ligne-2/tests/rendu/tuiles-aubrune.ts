/**
 * Aubrune construite en entier dans Node, comme le moteur la monte (`moteur.ts`, `loadPlace`):
 * vraie carte, vrais modèles de végétation et de bâtiments lus sur le disque, emprises des meubles.
 * Sert au test de budget des tuiles et au relevé (`docs/jeux/jeu-1/refonte/budget-tuiles-*.md`).
 */
import '../../src/rendu/lieu/immeubles-ville';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MeshStandardMaterial, Vector4 } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { Content } from '../../src/donnees/charger';
import type { InkKit } from '../../src/rendu/encre/index';
import { tradingHouses } from '../../src/rendu/lieu/eclairage';
import { PlaceBuildings } from '../../src/rendu/lieu/batiments';
import { DecorModels } from '../../src/rendu/lieu/decors';
import { DECOR_MANIFEST } from '../../src/rendu/lieu/decors-manifeste';
import { describePlace, footprint } from '../../src/rendu/lieu/description';
import { type TileStats, TiledPlace } from '../../src/rendu/lieu/grand-lieu';
import { fenceVolumes, markerVolumes } from '../../src/rendu/lieu/recoltes';
import { TILE_SETTINGS } from '../../src/rendu/lieu/reglages-tuiles';
import { fenceRuns, placeGroundField } from '../../src/rendu/lieu/terrain-rendu';
import { gameContent } from '../aides';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const DECORS = `${ROOT}assets/commun/decors/`;
const loader = new GLTFLoader();

function parseFile(path: string): Promise<GLTF> {
  const buffer = readFileSync(path);
  const data = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  return loader.parseAsync(data, '');
}

/** Adresse servie par Vite (`/assets/...`, ou chemin absolu sous Vitest) ramenée au disque. */
function diskPath(url: string): string {
  const clean = url.replace(/\?.*$/, '');
  if (clean.startsWith(ROOT)) return clean;
  const at = clean.indexOf('/assets/');
  return at < 0 ? clean : `${ROOT}${clean.slice(at + 1)}`;
}

export interface AubruneTiles {
  readonly place: TiledPlace;
  readonly stats: TileStats;
  /** Modèles livrés des décors (végétation semée comprise). */
  readonly models: DecorModels;
}

/** Monte Aubrune et construit toutes ses tuiles (un rayon de vue qui couvre la carte). */
export async function buildAubrune(): Promise<AubruneTiles> {
  const built = await buildPlace(gameContent(), 'aubrune');
  const { map } = built.place;
  const reach = Math.hypot(map.width, map.height);
  for (let i = 0; i < 4; i++)
    built.place.update(0.016, map.width / 2, map.height / 2, reach, 0, [], { x: 0, y: 1, z: 0 });
  const stats = built.place.stats();
  if (stats.pending > 0) throw new Error('tuiles encore en construction');
  return { ...built, stats };
}

/** Les bâtiments livrés, lus sur le disque. */
export async function deliveredBuildings(): Promise<PlaceBuildings> {
  const buildings = new PlaceBuildings(undefined, (url) => parseFile(diskPath(url)));
  await buildings.ready;
  return buildings;
}

/** Monte un grand lieu de `content`, sans construire encore aucune tuile. `season`: l'hiver ou non. */
export async function buildPlace(
  content: Content,
  id: string,
  season: { readonly winter: boolean } = { winter: false },
): Promise<Pick<AubruneTiles, 'place' | 'models'>> {
  const buildings = await deliveredBuildings();
  const models = new DecorModels(DECOR_MANIFEST, (file) => parseFile(DECORS + file));
  await models.ready;
  const place = content.places[id];
  if (place === undefined) throw new Error(`${id} absent du contenu`);
  const map = place.map;
  const fences =
    models.instantiate(TILE_SETTINGS.decor.fenceModel) !== null
      ? fenceVolumes(fenceRuns(placeGroundField(map, TILE_SETTINGS)))
      : [];
  const description = describePlace(
    content,
    place,
    [...markerVolumes(content, id), ...fences],
    undefined,
    false,
  );
  const obstacles = description.volumes
    .filter((volume) => volume.shape === 'box' && volume.model !== null)
    .map((volume) => {
      const size = footprint(volume);
      return {
        x0: volume.x - size.w / 2,
        z0: volume.y - size.h / 2,
        x1: volume.x + size.w / 2,
        z1: volume.y + size.h / 2,
        height: volume.base + volume.height,
      };
    });
  // Encre réduite au nécessaire: les tuiles ne lisent que ses matériaux (compte des triangles).
  const ink = {
    // Le nom dit le programme (`InkVariant`) que la vraie encre donnerait.
    material: (options: { variant?: string } = {}) =>
      new MeshStandardMaterial({ name: options.variant ?? 'volume' }),
    houses: new Vector4(),
    facadeMaterial: () => new MeshStandardMaterial({ name: 'facade' }),
    backdrop: new MeshStandardMaterial(),
  } as unknown as InkKit;
  const tiled = new TiledPlace(
    map,
    TILE_SETTINGS,
    ink,
    place.interiors,
    { place: id, source: buildings },
    obstacles,
    { geometryOf: (model) => models.geometryOf(model), winter: () => season.winter },
    fences.length > 0,
    undefined,
    { crowd: place.crowd !== null, houses: tradingHouses(content, place) },
  );
  return { place: tiled, models };
}
