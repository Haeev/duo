// Points calculés pour rien dehors (audit du 2026-12-28, C27 et C67): la table et le sol des tuiles
// se dessinent après ce qui les cache. Compte par un tampon de profondeur logiciel, dans l'ordre de
// dessin de Three.js, sur la vraie Aubrune.
import { beforeAll, describe, expect, it } from 'vitest';
import { type AubruneView, buildAubruneView } from './vue-aubrune';

/** Points de vue: x, y, largeur (m). Place, quai, bois serré, rivière, centre du bourg, voie. */
const VIEWS = [
  [204, 116, 14],
  [204, 102.5, 14],
  [60, 60, 14],
  [204, 129, 28],
  [259.5, 108, 28],
  [44, 97.5, 28],
] as const;

let aubrune: AubruneView;

beforeAll(async () => {
  aubrune = await buildAubruneView();
}, 20_000);

describe('ordre de dessin des sols', () => {
  it('ne calcule la table que là où aucune tuile ne la couvre', () => {
    for (const [x, y, width] of VIEWS) {
      aubrune.look(x, y, width);
      const table = aubrune.shaded().of((mesh) => mesh === aubrune.table);
      expect(table, `table en (${String(x)}, ${String(y)})`).toBeLessThan(0.01);
    }
  });
});
