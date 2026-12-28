/**
 * Deux vraies parties de la 0.24.0 (`tests/donnees/sauvegardes-0.24.0/`) menées au bout de leur acte
 * par de vrais gestes, sans blocage ni triche: de la nuit à la pension à la première nuit dans la
 * maison (BR14), et de la nuit du train au départ. Le robot veille cette nuit-là: le réveil choisi au
 * coucher se joue dans `tests/premier-jour-et-reveil-aubrune.test.ts`.
 *
 *   pnpm exec vitest run --config vitest.longues.config.ts tests/longues/reprise-0-24
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { ACT_1, ACT_3, createGame } from './partie';

const OUT = join(import.meta.dirname, '../../.atelier/robot');
const SAVES = join(import.meta.dirname, '../donnees/sauvegardes-0.24.0');
const RUNS = [
  { save: 'jour-1-nuit-pension', line: ACT_1, step: 'premiere-nuit' },
  { save: 'nuit-du-train', line: ACT_3, step: 'depart' },
] as const;

describe('une partie 0.24.0 reprise', () => {
  for (const { save, line, step } of RUNS)
    it(`${save}: jusqu’à « ${step} »`, () => {
      const data = readFileSync(join(SAVES, `${save}.json`), 'utf8');
      const game = createGame({
        from: { dataSchema: 2, data },
      });
      try {
        game.play([line]);
      } finally {
        mkdirSync(OUT, { recursive: true });
        writeFileSync(join(OUT, `reprise-${save}.txt`), game.robot.log.join('\n'));
      }
      expect(game.robot.passed.map((s) => s.step)).toContain(step);
      expect(game.robot.blocked).toEqual([]);
      expect(game.robot.cheats).toEqual([]);
    });
});
