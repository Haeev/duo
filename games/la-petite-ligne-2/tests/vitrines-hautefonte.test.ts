// Derrière ce que la rue vend ou donne, la bonne vitrine: les façades du vrai lieu, telles que le
// rendu les répartit, relues travée par travée (`donnees-src/pose/vitrines.json`).
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PlaceContent } from '../src/donnees/charger';
import { SHOP_KINDS, shopHints, type PlacedShop } from '../src/rendu/lieu/devantures';
import { cityShape } from '../src/rendu/lieu/immeubles-ville';
import { CITY_SETTINGS } from '../src/rendu/lieu/reglages-immeubles';
import { TILE_SETTINGS } from '../src/rendu/lieu/reglages-tuiles';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';

const rules = JSON.parse(
  readFileSync(new URL('../donnees-src/pose/vitrines.json', import.meta.url), 'utf8'),
) as {
  readonly recul: number;
  readonly devant: Readonly<Record<string, string>>;
  readonly objets: Readonly<Record<string, string>>;
};

interface Bay {
  readonly building: string;
  readonly kind: string;
  /** Du meuble à la façade, droit devant elle, et du meuble au milieu de la travée, le long. */
  readonly out: number;
  readonly along: number;
  readonly half: number;
}

let place: PlaceContent;
/** Les travées marchandes et les portes que le meuble a devant lui, de n'importe quelle façade. */
let behind: (x: number, y: number) => Bay | undefined;

beforeAll(async () => {
  const found = (await openHautefonte()).places[HAUTEFONTE];
  if (found === undefined) throw new Error('lieu absent');
  place = found;
  const placed: PlacedShop[] = [];
  const hints = shopHints(place.map);
  const quads = Object.entries(place.map.buildings ?? {}).flatMap(([id, b]) => {
    const form = 'form' in b ? b.form : undefined;
    if (form === undefined || !('levels' in form)) return [];
    const shape = cityShape(
      id,
      b.rect,
      b.door ?? null,
      form,
      CITY_SETTINGS,
      TILE_SETTINGS,
      [],
      hints,
      placed,
    );
    return (shape.facades ?? []).map((q) => ({ id, q }));
  });
  behind = (x, y) =>
    quads
      .flatMap(({ id, q }): Bay[] => {
        const codes = q.bays ?? [];
        const length = Math.hypot(q.x1 - q.x0, q.z1 - q.z0);
        const u = ((x - q.x0) * (q.x1 - q.x0) + (y - q.z0) * (q.z1 - q.z0)) / length;
        const half = length / codes.length / 2;
        return codes.map((code, i) => ({
          building: id,
          kind: SHOP_KINDS[code - 1]?.id ?? 'porte',
          out: (x - q.x0) * q.nx + (y - q.z0) * q.nz,
          along: Math.abs(u - (2 * i + 1) * half),
          half,
        }));
      })
      .filter((b) => b.out >= 0 && b.out <= rules.recul && b.along <= b.half + 0.05)
      .sort((a, b) => a.along - b.along)[0];
}, 60_000);

describe('les vitrines de la rue', () => {
  it('derrière chaque objet d’un commerce, la travée est de ce commerce', () => {
    const wrong: string[] = [];
    const seen = new Set<string>();
    for (const o of place.map.objects) {
      const kind = rules.objets[o.id] ?? rules.devant[o.type];
      if (kind === undefined) continue;
      seen.add(o.id).add(o.type);
      const bay = behind(o.x, o.y);
      if (bay?.kind !== kind)
        wrong.push(
          `${o.id} (${String(o.x)}; ${String(o.y)}): ${kind} attendu, ${bay?.kind ?? 'aucune façade'} (${bay?.building ?? ''})`,
        );
    }
    expect(wrong).toEqual([]);
    // La liste ne garde ni type retiré ni objet disparu.
    expect(
      [...Object.keys(rules.devant), ...Object.keys(rules.objets)].filter((k) => !seen.has(k)),
    ).toEqual([]);
  });
});
