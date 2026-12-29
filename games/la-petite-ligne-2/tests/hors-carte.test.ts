// Décor au-delà de la carte (`beyond` de `lieu.json`): déclaré dans la fiche du lieu, vu, jamais
// atteint ni visé. Un exemplaire factice paraît sans toucher au code.
import { readFileSync } from 'node:fs';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { PlaceSchema } from '../src/donnees/schemas/lieu';
import { DECOR_MANIFEST } from '../src/rendu/lieu/decors-manifeste';
import { beyondVolumes } from '../src/rendu/lieu/hors-carte';

const file = new URL('../donnees-src/lieux/hautefonte/lieu-du-jeu.json', import.meta.url);
const def = v.parse(PlaceSchema, JSON.parse(readFileSync(file, 'utf8')));

describe('décor hors carte', () => {
  it('un modèle déclaré paraît à sa place, à son échelle, sans se viser ni s’effacer', () => {
    const [stack, ...none] = beyondVolumes({
      def: { ...def, beyond: [{ model: 'plank-stack', x: -3, y: 12, yaw: 90, scale: 2 }] },
    });
    expect(none).toEqual([]);
    expect(stack).toMatchObject({ model: 'plank-stack', x: -3, y: 12, scale: 2 });
    expect(stack?.yaw).toBeCloseTo(Math.PI / 2);
    expect([stack?.aimable, stack?.occludes]).toEqual([false, false]);
  });

  it('le chantier de Hautefonte: que des modèles livrés, tous au-delà du bord ouest', () => {
    const pieces = def.beyond ?? [];
    expect(pieces.length).toBeGreaterThan(10);
    expect(beyondVolumes({ def })).toHaveLength(pieces.length);
    for (const piece of pieces) {
      const size = DECOR_MANIFEST.models[piece.model]?.size;
      const reach = (Math.hypot(size?.w ?? 9, size?.d ?? 9) / 2) * (piece.scale ?? 1);
      expect(
        piece.x + reach,
        `${piece.model} en (${String(piece.x)}; ${String(piece.y)})`,
      ).toBeLessThan(0);
    }
  });

  it('un lieu qui n’en déclare pas n’a rien de plus', () => {
    const { beyond, ...plain } = def;
    expect(beyond).toBeDefined();
    expect(beyondVolumes({ def: plain })).toEqual([]);
  });
});
