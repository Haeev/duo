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
  expect(shader).toContain(
    `float soil = step(abs(layer - ${String(LAYER.dirt)}.0), 0.5) * ${share.toFixed(3)};`,
  );
  expect(shader).toMatch(/\+ \(stone \+ soil\) \* step\(0\.7, N\.y\);/);
});

it('ses plaques viennent d’un bruit calculé, pas d’une texture, et ne prennent que sur le dessus', () => {
  const patches = /if \(snowy > 0\.001 && soil > 0\.0 && N\.y > 0\.7\)\s+each = ([^;]+);/.exec(
    shader,
  )?.[1];
  expect(patches).toContain('valueNoise');
  expect(patches).not.toContain('texture');
});
