// En hiver, le dessus en terre d'un meuble (la planche de jardin de la friche, VP01) prend la neige
// comme le sol en terre qu'il recouvre, sans lecture de texture de plus par pixel.
import { expect, it } from 'vitest';
import { LAYER } from '../../src/rendu/encre/couches';
import { createInkUniforms, InkMaterial } from '../../src/rendu/encre/matiere';
import { INK_SETTINGS } from '../../src/rendu/encre/reglages';
import { createNoise } from '../../src/rendu/encre/textures';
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

it('un talus en modèle blanchit autant que le pré qui le touche (JQ04)', () => {
  // Le même seuil que le sol, pour la part de sa matière et de sa pente.
  const edge = /float snowCap = [^;]*step\(drift, (.+)\);/.exec(shader)?.[1] ?? 'absent';
  const patches = /if \(snowy > 0\.001 && soil > 0\.0\)\s+each = ([^;]+);/.exec(shader)?.[1];
  expect(patches).toContain(edge.replaceAll('snowy', 'snowy * soil'));

  // Et un bruit aussi étalé que celui du sol: les parts couvertes se valent.
  const { soilPatch, soilSpread, snowSpread } = INK_SETTINGS.seasons;
  const noise = createNoise();
  const { data, width } = noise.image as { data: Uint8Array; width: number };
  const read = (u: number, v: number, channel: number): number => {
    const [x, y] = [u, v].map((t) => ((Math.floor(t * width) % width) + width) % width);
    return (data[((y ?? 0) * width + (x ?? 0)) * 4 + channel] ?? 0) / 255;
  };
  const fract = (t: number): number => t - Math.floor(t);
  const cell = (a: number, b: number): number => {
    const [x, y] = [fract(a * 0.1031), fract(b * 0.103)];
    const k = x * (y + 33.33) + y * (x + 33.33);
    return fract((x + y + 2 * k) * (x + k));
  };
  const value = (a: number, b: number): number => {
    const [i, j] = [Math.floor(a), Math.floor(b)];
    const [f, g] = [a - i, b - j].map((t) => t * t * (3 - 2 * t)) as [number, number];
    const top = cell(i, j) * (1 - f) + cell(i + 1, j) * f;
    return top * (1 - g) + (cell(i, j + 1) * (1 - f) + cell(i + 1, j + 1) * f) * g;
  };
  for (const share of [0.4, 0.92]) {
    const limit = 0.5 + (share - 0.5) * snowSpread;
    let [ground, model, points] = [0, 0, 0];
    for (let x = 0; x < 380; x += 1.37)
      for (let z = 0; z < 200; z += 1.37) {
        points += 1;
        const drift =
          read(x * 0.33 + 0.11, z * 0.33 + 0.11, 0) * 0.55 +
          read(x * 0.085 + 0.37, z * 0.085 + 0.37, 1) * 0.45;
        const fine = soilPatch * 2.3;
        const own = value(x * soilPatch, z * soilPatch) + value(x * fine + 17, z * fine + 17) - 1;
        if (drift <= limit) ground += 1;
        if (0.5 + own * soilSpread <= limit) model += 1;
      }
    expect(Math.abs(model - ground) / points, `neige ${String(share)}`).toBeLessThan(0.05);
  }
});
