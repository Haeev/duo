// Le jeu livré n'a plus le champ `triangles` du manifeste (`outils/notes-de-production.ts`): les
// trains et les trams comptent la géométrie de leurs caisses, et trouvent le même nombre.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Group } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { DecorModels } from '../../src/rendu/lieu/decors';
import { DECOR_MANIFEST } from '../../src/rendu/lieu/decors-manifeste';
import { trianglesIn } from '../../src/rendu/lieu/trains';

const DECORS = path.join(import.meta.dirname, '../../assets/commun/decors');
// Le fichier versionné, tel que le studio le garde.
const raw = JSON.parse(readFileSync(path.join(DECORS, 'decors.json'), 'utf8')) as {
  models: Record<string, { file: string; triangles: number }>;
};
/** Toutes les caisses livrées: les trains d'Aubrune et les trams de la ville. */
const FILES = ['aubrune-trains.glb', 'ville-tramway.glb'];
const vehicles = Object.entries(raw.models).filter(([, sheet]) => FILES.includes(sheet.file));

describe('triangles des véhicules', () => {
  let models: DecorModels;
  beforeAll(async () => {
    models = new DecorModels(DECOR_MANIFEST, (file) => {
      if (!FILES.includes(file)) return Promise.resolve({ scene: new Group() } as never);
      const bytes = readFileSync(path.join(DECORS, file));
      const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      return new GLTFLoader().parseAsync(data, '');
    });
    await models.ready;
  });

  it('les rames du jeu sont dans ces fichiers', () => {
    const ids = vehicles.map(([id]) => id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'railcar',
        'passenger-coach',
        'tram-city-motor',
        'tram-city-trailer',
      ]),
    );
  });

  it.each(vehicles)('%s: la géométrie comptée vaut le champ du manifeste', (id, sheet) => {
    const object = models.instantiate(id, 'essai');
    if (object === null) throw new Error(`${id} absent`);
    expect(trianglesIn(object)).toBe(sheet.triangles);
  });
});
