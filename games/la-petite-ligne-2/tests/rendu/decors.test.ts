// Décors livrés: manifeste, GLB lus dans Node, fiches de meubles qui pointent vers leurs modèles.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Box3, Group, Mesh } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { DecorModels } from '../../src/rendu/lieu/decors';
import {
  DECOR_MANIFEST,
  type DecorManifest,
  decorFiles,
  decorSeats,
} from '../../src/rendu/lieu/decors-manifeste';
import { CHARACTER_SETTINGS } from '../../src/rendu/personnages/reglages';
import { gameContent } from '../aides';

const dir = fileURLToPath(new URL('../../assets/commun/decors/', import.meta.url));
const loader = new GLTFLoader();

function parse(file: string): Promise<GLTF> {
  const buffer = readFileSync(dir + file);
  const data = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  return loader.parseAsync(data, '');
}

const PROPS_WITHOUT_MODEL = [
  'baquet-essai',
  'buffet-essai',
  'cadre-essai',
  'chaise-essai',
  'coffre-deco-essai',
  'lampe-essai',
  'lit-double-essai',
  'porte',
  'pot-de-fleurs-essai',
  'table-essai',
  'tapis-essai',
];

let models: DecorModels;
beforeAll(async () => {
  models = new DecorModels(DECOR_MANIFEST, parse);
  await models.ready;
});

describe('décors livrés', () => {
  it('charge chaque modèle du manifeste', () => {
    expect(models.size).toBe(Object.keys(DECOR_MANIFEST.models).length);
    expect(decorFiles()).toEqual([
      'aubrune-arbres.glb',
      'aubrune-fetes.glb',
      'aubrune-lisieres.glb',
      'aubrune-luminaires.glb',
      'aubrune-meubles.glb',
      'aubrune-mobilier.glb',
      'aubrune-objets.glb',
      'aubrune-ouvrages.glb',
      'aubrune-potager.glb',
      'aubrune-recoltes.glb',
      'aubrune-salle-d-eau.glb',
      'aubrune-trains.glb',
      // Arrivé le 2026-12-05 (commit 04bd6634): les obstacles des verrous d'histoire, fermés et
      // levés. Seul fichier de plus; aucun n'est parti.
      'aubrune-verrous.glb',
      // Arrivé le 2026-12-29: les repères de fouille communs aux deux lieux (point à fouiller et
      // creux déjà fouillé), sortis d'`aubrune-recoltes.glb`, chaîne `assets-src/decors/reperes-communs/`.
      'commun-reperes.glb',
      // Arrivé le 2026-12-30 (FJ01): le heurtoir et les traverses, sortis de `ville-mobilier.glb`
      // parce qu'Aubrune les pose aussi; même chaîne, champ `fichier` du modèle.
      'commun-voie.glb',
      // Arrivé le 2026-12-29: treuils et lanterne du chantier de l'ouest, boîte à livres, chaîne
      // `assets-src/decors/chantier-ville/`.
      'ville-chantier.glb',
      // Arrivé le 2026-12-05 (lot H0k): le mobilier de ville d'Hautefonte, chaîne
      // `assets-src/decors/mobilier-ville/`.
      'ville-mobilier.glb',
      // Arrivé le 2026-12-28: palissades, arche du porche, étals, plaques et fontaine, chaîne
      // `assets-src/decors/mobilier-ville-2/`.
      'ville-places.glb',
      // Arrivé le 2026-12-28 : la rame du tramway d'Hautefonte.
      'ville-tramway.glb',
    ]);
  });

  it('donne son modèle à chaque meuble qui en a un livré, les autres gardent leur forme provisoire', () => {
    const content = gameContent();
    const without: string[] = [];
    for (const prop of Object.values(content.props)) {
      if (prop.model in DECOR_MANIFEST.models)
        expect(models.instantiate(prop.model), prop.id).not.toBeNull();
      else without.push(prop.id);
    }
    // Meubles des autres lots sans modèle livré: la liste rétrécit à chaque livraison de l'artiste.
    expect(without.sort()).toEqual(PROPS_WITHOUT_MODEL);
  });

  it('pose les modèles au sol, centrés sur leur emprise', () => {
    for (const id of Object.keys(DECOR_MANIFEST.models)) {
      const object = models.instantiate(id);
      if (object === null) throw new Error(id);
      const box = new Box3().setFromObject(object);
      expect(box.min.y, id).toBeGreaterThan(-0.003);
      expect(Math.abs((box.min.x + box.max.x) / 2), id).toBeLessThan(2.5);
    }
  });

  it('partage géométrie et matériau entre deux copies', () => {
    // Un modèle encré est fusionné au chargement en un seul maillage: la copie est ce maillage.
    const a = models.instantiate('chair-farm');
    const b = models.instantiate('chair-farm');
    const meshA = a instanceof Mesh ? a : a?.children[0];
    const meshB = b instanceof Mesh ? b : b?.children[0];

    expect(meshA instanceof Mesh && meshB instanceof Mesh).toBe(true);
    if (meshA instanceof Mesh && meshB instanceof Mesh) {
      expect(meshA.geometry).toBe(meshB.geometry);
      expect(meshA.material).toBe(meshB.material);
    }
  });

  it('donne aux personnages la hauteur des assises livrées', () => {
    expect(CHARACTER_SETTINGS.seat.byModel['chair-farm']?.height).toBeCloseTo(0.45, 2);
    expect(CHARACTER_SETTINGS.seat.byModel['bench-platform']?.height).toBeCloseTo(0.45, 2);
  });
});

describe('exemplaire factice', () => {
  it('un modèle ajouté au manifeste et au GLB se charge sans code', async () => {
    const manifest: DecorManifest = {
      format: 'duo-decors/1',
      models: {
        'stool-fake': {
          file: 'fake.glb',
          family: 'tabouret',
          triangles: 12,
          size: { w: 0.3, d: 0.3, h: 0.45 },
          seat: { height: 0.45, front: 0.15 },
        },
      },
    };
    const scene = new Group();
    const node = new Group();
    node.name = 'stool-fake';
    scene.add(node);
    const fake = new DecorModels(manifest, () => Promise.resolve({ scene } as unknown as GLTF));
    await fake.ready;
    expect(fake.instantiate('stool-fake')?.name).toBe('stool-fake');
    expect(fake.instantiate('inconnu')).toBeNull();
    expect(decorSeats(manifest)['stool-fake']).toEqual({ height: 0.45, front: 0.15 });
  });
});
