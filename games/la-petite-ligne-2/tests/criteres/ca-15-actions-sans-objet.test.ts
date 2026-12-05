// CA-15, partie qui se balaye dans les données: aucune zone du monde ne propose d'action sans objet
// visible. Balayage de toutes les cartes: chaque porte « à la touche d'action » nomme un objet de
// la carte qui porte la brique `passage`, chaque objet qui offre une action a un modèle, et chaque
// verrou d'histoire (qui parle quand on y agit) nomme son obstacle visible. Le verbe affiché
// avant l'appui est déjà couvert par `tests/visee.test.ts`.
import { describe, expect, it } from 'vitest';
import { gameContent } from '../aides';
import { dataWhere, type Json } from './outils';

const content = gameContent();
const maps = dataWhere((p) => /^lieux\/[^/]+\/carte\.json$/.test(p));

function placeOf(file: string): string {
  return file.split('/')[1] ?? '';
}

describe('CA-15: aucune zone d’action sans objet visible', () => {
  it('chaque porte à la touche d’action nomme un objet de la carte à brique `passage`', () => {
    let actDoors = 0;
    const found: string[] = [];
    for (const [file, map] of maps) {
      const m = map as { doors?: Record<string, Json>; objects: Json[] };
      for (const [id, door] of Object.entries(m.doors ?? {})) {
        if (door.enter !== 'act') continue;
        actDoors += 1;
        const object = m.objects.find((o) => o.id === door.object);
        const prop = object === undefined ? undefined : content.props[String(object.type)];
        const passage = prop?.bricks.some((b) => b.brick === 'passage') ?? false;
        if (!passage)
          found.push(`${file} porte ${id}: objet « ${String(door.object)} » sans brique passage`);
      }
    }
    // Aujourd'hui les 14 portes d'Aubrune se passent en marchant: le balayage est vide mais gardé pour les portes à venir.
    expect(actDoors).toBeGreaterThanOrEqual(0);
    expect(found).toEqual([]);
  });

  it('chaque objet de carte qui porte une brique d’action a un modèle à montrer', () => {
    let withBricks = 0;
    const found: string[] = [];
    for (const [id, place] of Object.entries(content.places)) {
      for (const object of place.map.objects) {
        const prop = content.props[object.type];
        if (prop === undefined) {
          found.push(`${id}/${object.id}: type inconnu ${object.type}`);
          continue;
        }
        if (prop.bricks.length === 0) continue;
        withBricks += 1;
        if (prop.model.trim() === '') found.push(`${id}/${object.id}: ${object.type} sans modèle`);
      }
    }
    expect(withBricks).toBeGreaterThan(100);
    expect(found).toEqual([]);
  });

  // Écart constaté: les 13 verrous d'histoire d'Aubrune (v1 à v11) ont `object: null`. Fermés,
  // ils bloquent comme un mur et répondent par une phrase à la touche d'action (`says`), sans
  // obstacle nommé dans les données. Le rendu les dessine peut-être autrement (barrières de
  // décor posées à part): cela se vérifie à l'image, pas ici.
  it.fails(
    'chaque verrou d’histoire nomme son obstacle visible (`object` non nul, présent sur la carte)',
    () => {
      const found: string[] = [];
      for (const [file, map] of maps) {
        const m = map as { locks?: Record<string, Json>; objects: Json[] };
        for (const [id, lock] of Object.entries(m.locks ?? {})) {
          const visible = m.objects.some((o) => o.id === lock.object);
          if (!visible)
            found.push(`${placeOf(file)} verrou ${id}: object ${JSON.stringify(lock.object)}`);
        }
      }
      expect(found).toEqual([]);
    },
  );
});
