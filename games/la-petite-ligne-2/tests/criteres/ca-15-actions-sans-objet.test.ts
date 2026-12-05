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

  // Les 12 verrous d'Aubrune (v1 à v11 et v2b) reçoivent leurs objets de la fabrication du lieu
  // (`pnpm lieu`, fiche `obstacle-de-verrou`, brique `passage`): fermés, on vise l'obstacle et il
  // répond par sa phrase (`says`). L'image se vérifie dans `tests/rendu/verrous.test.ts`.
  it('chaque verrou d’histoire nomme son obstacle visible (`object` non nul, présent sur la carte)', () => {
    let locks = 0;
    const found: string[] = [];
    for (const [file, map] of maps) {
      const m = map as { locks?: Record<string, Json>; objects: Json[] };
      for (const [id, lock] of Object.entries(m.locks ?? {})) {
        locks += 1;
        const visible = m.objects.some((o) => o.id === lock.object);
        if (!visible)
          found.push(`${placeOf(file)} verrou ${id}: object ${JSON.stringify(lock.object)}`);
        // Et un modèle à montrer à chacun de ses pieds (repli: la barrière de la fiche).
        // Seule exception, décidée le 2026-12-05 (revue visuelle 7, N18): `model: null`, l'obstacle
        // est le sol lui-même (le gué emporté de V3, sa brèche testée dans `revue-2-rendu.test.ts`),
        // sans restes à montrer (`open: null`).
        const look = lock.look as
          { model?: unknown; open?: unknown; sites?: { object: unknown }[] } | undefined;
        const ground = look?.model === null && look.open === null;
        if (!ground && (typeof look?.model !== 'string' || look.model === ''))
          found.push(`${placeOf(file)} verrou ${id}: aucun modèle d’obstacle (look.model)`);
        for (const site of look?.sites ?? [])
          if (!m.objects.some((o) => o.id === site.object))
            found.push(
              `${placeOf(file)} verrou ${id}: pied sur un objet absent ${String(site.object)}`,
            );
      }
    }
    expect(locks).toBeGreaterThanOrEqual(12);
    expect(found).toEqual([]);
  });
});
