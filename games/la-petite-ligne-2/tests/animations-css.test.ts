// Une animation CSS se nomme pour toute la page: deux du même nom, et la dernière chargée l'emporte
// partout. Le battement des besoins jouait celui du carnet, deux fois plus ample.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

it('chaque animation CSS a un nom à elle', () => {
  const root = fileURLToPath(new URL('../src', import.meta.url));
  const names = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.css'))
    .flatMap((file) =>
      [...readFileSync(join(root, file), 'utf8').matchAll(/@keyframes\s+([\w-]+)/gu)].map(
        ([, name]) => name ?? '',
      ),
    );
  expect(names.length).toBeGreaterThan(20);
  expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
});

it('un besoin à zéro bat plus fort qu’un besoin seulement bas (VN05)', () => {
  const css = ['interface.css', 'encre/encre.css']
    .map((name) => readFileSync(new URL(`../src/interface/${name}`, import.meta.url), 'utf8'))
    .join('\n');
  const low = /@keyframes besoin-bat \{[^@]*scale\(var\(--battement, ([\d.]+)\)\)/u.exec(css)?.[1];
  const zeros = [...css.matchAll(/--battement:\s*([\d.]+)/gu)].map(([, value]) => Number(value));
  const swing = (scale: number): number => Math.abs(scale - 1);
  expect(swing(Number(low))).toBeGreaterThan(0);
  expect(zeros).toHaveLength(1);
  expect(swing(zeros[0] ?? 1)).toBeGreaterThan(swing(Number(low)));
});
