/**
 * L'acte 1 puis l'acte 2 par de vrais gestes, potager arrosé ou non: la commande de radis se livre
 * sans blocage ni triche. Relève les temps morts des deux premiers jours (`.atelier/robot/`).
 *
 *   pnpm exec vitest run --config vitest.longues.config.ts tests/longues/commande-radis
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { ACT_1, ACT_2, createGame } from './partie';

const OUT = join(import.meta.dirname, '../../.atelier/robot');

/** `RADIS_ARROSE=0` ou `1`: un seul des deux duos (pour les lancer côte à côte). */
const ONLY = process.env.RADIS_ARROSE;
/** `RADIS_ACTE_1=1`: l'acte 1 seul (le rythme des premiers jours). */
const ACT_1_ONLY = process.env.RADIS_ACTE_1 === '1';
/** `RADIS_RONCES_TARD=1`: le duo n'arrache ses ronces qu'après les voisins, l'après-midi. */
const WEEDS_LATE = process.env.RADIS_RONCES_TARD === '1';

describe('la commande de radis', () => {
  for (const waters of [false, true])
    it.skipIf(ONLY !== undefined && (ONLY === '1') !== waters)(
      waters ? 'potager arrosé chaque jour' : 'potager jamais arrosé',
      () => {
        const game = createGame({ waters, weedsLate: WEEDS_LATE });
        try {
          game.play(ACT_1_ONLY ? [ACT_1] : [ACT_1, ACT_2]);
        } finally {
          mkdirSync(OUT, { recursive: true });
          writeFileSync(
            join(OUT, `radis-${waters ? 'arrose' : 'sec'}.txt`),
            game.robot.log.join('\n'),
          );
        }
        expect(game.lines[ACT_1]).toBe(true);
        expect(game.robot.blocked).toEqual([]);
        expect(game.robot.cheats).toEqual([]);
        // Minutes réelles sans rien au carnet avant l'heure du lit, mesurées le 2026-12-29: 3,1 le jour
        // de l'arrivée, 8,6 à 9,0 le lendemain (le lit de la maison n'ouvre qu'à 15 h, CA-05).
        const hour = game.robot.content.settings.clock.secondsPerHour;
        const early = game.story.gaps.filter((g) => g.day <= 3);
        expect(early.length).toBeGreaterThan(0);
        for (const gap of early)
          expect((gap.minutes / 60) * (hour / 60), `temps mort ${gap.from}`).toBeLessThan(
            gap.day <= 2 ? 4 : 10,
          );
        if (ACT_1_ONLY) return;
        expect(game.lines[ACT_2]).toBe(true);
        expect(game.robot.passed.some((s) => s.step === 'commande-jardin')).toBe(true);
      },
    );
});
