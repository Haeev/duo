// Le relief en étages dans le vrai rendu (ADR 0028): son code attend qu'un lieu le demande, puis
// tout ce qui se pose à Combe-Veilleuse suit l'altitude de base.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { storeysOf, storeysReady } from '../../src/rendu/lieu/porte-etages';
import { buildCombe, COMBE } from '../aides-combe';
import { buildEverything } from './aides-empreinte';

const SRC = fileURLToPath(new URL('../../src/', import.meta.url));

describe('étages dans le rendu', () => {
  it('le démarrage n’importe pas leur code: une seule porte, à la demande', () => {
    const wanting = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts'))
      .filter((file) =>
        /from '[^']*\/(hauteur-visee|rendu\/lieu\/etages|reglages-etages)'/.test(
          readFileSync(path.join(SRC, file), 'utf8'),
        ),
      )
      .map((file) => file.split(path.sep).join('/'));
    expect(wanting).toEqual(['rendu/lieu/etages.ts']);
    expect(readFileSync(path.join(SRC, 'rendu/lieu/porte-etages.ts'), 'utf8')).toContain(
      "import('./etages')",
    );
  });

  it('un lieu plat est prêt tout de suite, un lieu en étages attend leur code', async () => {
    const flat = { width: 4, height: 4 };
    expect(storeysReady(flat)).toBe(true);
    expect(storeysOf(flat)).toBeNull();
    const { content, place } = await buildCombe();
    expect(storeysReady(place.map)).toBe(false);
    await expect.poll(() => storeysReady(place.map)).toBe(true);

    const built = await buildEverything(content, COMBE);
    // Quai, haut de l'escalier A, Grand-Rue: le relief fin s'y ajoute, 0,7 m au plus.
    expect(Math.abs(built.heightAt(73, 209))).toBeLessThan(0.7);
    expect(built.heightAt(42, 165.5)).toBeCloseTo(8, 1);
    const storeys = storeysOf(place.map);
    if (storeys === null) throw new Error('étages absents');

    // Partout où l'on marche dehors, le sol dessiné est sous les pieds, à 12 cm près.
    built.root.updateMatrixWorld(true);
    const ground: Mesh[] = [];
    built.root.traverse((object) => {
      if (object instanceof Mesh && (object.name === 'sol' || object.name === 'etages'))
        ground.push(object as Mesh);
    });
    expect(ground.some((mesh) => mesh.name === 'etages')).toBe(true);
    const down = new Vector3(0, -1, 0);
    const spots = [
      [73, 209],
      [42, 183.3],
      [42, 174],
      [42, 168],
      [40, 156],
      [100, 153],
      [140, 153],
      [96, 176],
      [120, 180],
    ] as const;
    for (const [x, y] of spots) {
      const feet = built.heightAt(x, y);
      const ray = new Raycaster(new Vector3(x + 0.03, feet + 3, y + 0.03), down);
      const [hit] = ray.intersectObjects(ground, false);
      expect(hit, `(${String(x)}; ${String(y)})`).toBeDefined();
      expect(
        Math.abs((hit?.point.y ?? Infinity) - feet),
        `(${String(x)}; ${String(y)})`,
      ).toBeLessThan(0.12);
    }
  }, 60_000);
});
