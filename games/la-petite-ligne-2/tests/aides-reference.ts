/**
 * Références versionnées (`tests/references/<nom>.json`): un relevé exact, comparé à l'égalité. Un
 * écart d'un millimètre fait échouer l'essai. Quand les données d'un lieu ou un réglage changent
 * exprès, refaire la référence et relire ce qui bouge:
 *   LPL2_REFAIRE=1 pnpm vitest run <l'essai qui échoue>
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from 'vitest';

const FOLDER = fileURLToPath(new URL('./references/', import.meta.url));

/** Empreinte d'une suite de nombres et de noms, au dernier bit près. */
export function digest(values: readonly (string | number)[]): string {
  return createHash('sha256').update(JSON.stringify(values)).digest('hex');
}

/** Compare le relevé à sa référence, ou l'écrit (`LPL2_REFAIRE=1`). */
export function confront(name: string, value: unknown): void {
  const file = path.join(FOLDER, `${name}.json`);
  if (process.env.LPL2_REFAIRE === '1') {
    mkdirSync(FOLDER, { recursive: true });
    writeFileSync(file, `${JSON.stringify(value, null, 1)}\n`);
    return;
  }
  const kept = JSON.parse(readFileSync(file, 'utf8')) as unknown;
  expect(
    JSON.parse(JSON.stringify(value)),
    `écart avec tests/references/${name}.json: si les données ou un réglage ont changé exprès, refaire la référence (tests/aides-reference.ts)`,
  ).toEqual(kept);
}
