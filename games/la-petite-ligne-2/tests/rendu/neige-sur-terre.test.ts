// En hiver, le dessus en terre d'un meuble (la planche de jardin de la friche, VP01) prend la neige
// comme le sol en terre qu'il recouvre, sans lecture de texture de plus par pixel.
import { expect, it } from 'vitest';
import { LAYER } from '../../src/rendu/encre/couches';
import { createInkUniforms, InkMaterial } from '../../src/rendu/encre/matiere';
import { INK_SETTINGS } from '../../src/rendu/encre/reglages';
import { DECOR_MANIFEST } from '../../src/rendu/lieu/decors-manifeste';

const shader = new InkMaterial(createInkUniforms()).fragmentShader;

it('la terre d’un meuble compte dans ce que la neige couvre, à la part du sol', () => {
  const share = INK_SETTINGS.seasons.snowByLayer.dirt ?? 1;
  expect(DECOR_MANIFEST.materials?.terre?.layer).toBe('dirt');
  const half = (layer: number, part: number): string =>
    `step(abs(layer - ${String(layer)}.0), 0.5) * ${part.toFixed(3)}`;
  const soil = /float soil = ([^;]+);/.exec(shader)?.[1] ?? '';
  expect(soil).toContain(half(LAYER.dirt, share));
  // L'herbe d'un modèle (le coteau du portail) aussi: elle restait verte en plein hiver.
  expect(soil).toContain(half(LAYER.grass, INK_SETTINGS.seasons.snowByLayer.grass ?? 1));
  // Rien sur un flanc: la pente d'un toit, pas plus.
  const [from, to] = INK_SETTINGS.seasons.roofUp;
  expect(from).toBeGreaterThan(0.3);
  expect(soil).toContain(`smoothstep(${from.toFixed(3)}, ${to.toFixed(3)}, N.y)`);
  expect(shader).toMatch(/\+ stone \* step\(0\.7, N\.y\) \+ soil;/);
});

it('ses plaques viennent d’un bruit calculé, pas d’une texture, et ne prennent que sur le dessus', () => {
  const patches = /if \(snowy > 0\.001 && soil > 0\.0\)\s+each = ([^;]+);/.exec(shader)?.[1];
  expect(patches).toContain('valueNoise');
  expect(patches).not.toContain('texture');
});

it('la terre nue du coteau blanchit; seule la berge, au bord de l’eau, reste nue', () => {
  expect(shader).toMatch(/float shoreline = bank \* step\(vWorld\.y, -0\.100\);/);
  expect(shader).toMatch(/float snowy = [^;]*snowLayer\(layer\) \* \(1\.0 - shoreline\) \* sky;/);
});
