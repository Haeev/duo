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
