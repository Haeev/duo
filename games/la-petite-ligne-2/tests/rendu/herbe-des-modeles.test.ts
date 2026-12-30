// L'herbe peinte sur un modèle (le coteau du portail, les talus) suit la saison comme celle du sol;
// sa terre, sur la même matière, garde sa teinte.
import { expect, it } from 'vitest';
import { LAYER } from '../../src/rendu/encre/couches';
import { createInkUniforms, InkMaterial } from '../../src/rendu/encre/matiere';
import { DECOR_MANIFEST } from '../../src/rendu/lieu/decors-manifeste';

const shader = new InkMaterial(createInkUniforms()).fragmentShader;

it('prend la teinte et la clarté de saison du pré, et elle seule', () => {
  expect(DECOR_MANIFEST.materials?.gazon?.layer).toBe('grass');
  const turf = /float turf = ([^;]+);/.exec(shader)?.[1] ?? '';
  expect(turf).toContain(`step(abs(layer - ${String(LAYER.grass)}.0), 0.5)`);
  // Une terre est plus rouge que verte: elle ne verdit ni ne roussit.
  expect(turf).toContain('step(base.r, base.g)');
  expect(shader).toMatch(
    /base = mix\(base, seasonTint\(base, stemTint\) \* mix\(1\.0, uSeason\.x, seasonal\), max\(stem, turf\)\);/,
  );
});
