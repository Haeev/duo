/**
 * Le robot de l'histoire (outils D1 et D2 de l'Atelier): une partie neuve, deux joueurs, jouée du
 * prologue à la fin par les seuls gestes d'un joueur. Ce qu'il ne franchit pas est consigné
 * (pourquoi, où), puis contourné par une triche comptée, pour aller au bout en une passe.
 *
 * Le test échoue si un blocage apparaît qui n'est pas dans `blocages-connus.ts`: un blocage connu
 * se corrige dans le jeu, puis se retire de la liste (le bilan dit lesquels ne se produisent plus).
 *
 *   pnpm test:longues histoire-vrais-gestes     toute la partie, suites secondaires comprises
 *   pnpm instantanes                            l'histoire seule, et l'index des instantanés
 *
 * Sorties (dossier `.atelier/`, ignoré par git):
 *   robot/journal.txt, robot/bilan.json, robot/releves.json
 *   instantanes/<nom>.json (sauvegardes au format du jeu) et instantanes/index.json
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { TOOLING } from './aides-histoire';
import { KNOWN_BLOCKERS } from './blocages-connus';
import {
  ACT_1,
  ACT_2,
  ACT_3,
  createGame,
  FESTIVAL_SATURDAY,
  MAIN_LINES,
  saveOf,
  SIDE_LINES,
  type Game,
} from './partie';

const ATELIER = join(import.meta.dirname, '../../.atelier');
const OUT = join(ATELIER, 'robot');
const SNAPSHOTS = join(ATELIER, 'instantanes');

interface IndexEntry {
  readonly name: string;
  readonly file: string;
  readonly day: number;
  readonly hour: string;
  readonly season: string;
  readonly stepsPassed: number;
  readonly money: readonly number[];
  readonly cheats: number;
  /** Blocages contournés avant ce moment (l'état porte donc leurs triches). */
  readonly cheatedFor: readonly string[];
}

/** `ROBOT_SUITES=0` (défaut de `pnpm instantanes`): l'histoire principale seule. */
const SKIP_SIDE = process.env.ROBOT_SUITES === '0';

const started = Date.now();
const index: IndexEntry[] = [];
let game: Game | null = null;

/** La partie se crée au premier test et se poursuit dans les suivants. */
function theGame(): Game {
  if (game === null) {
    // Une passe neuve repart d'un dossier vide: aucun instantané d'une passe précédente ne traîne.
    rmSync(SNAPSHOTS, { recursive: true, force: true });
    mkdirSync(OUT, { recursive: true });
    mkdirSync(SNAPSHOTS, { recursive: true });
  }
  game ??= createGame({
    onFlush: (robot) => {
      writeFileSync(join(OUT, 'journal.txt'), robot.log.join('\n'));
    },
    onMoment: (name, robot) => {
      const file = `${name}.json`;
      writeFileSync(join(SNAPSHOTS, file), JSON.stringify(saveOf(robot, name)));
      index.push({
        name,
        file,
        day: robot.world.common.day,
        hour: robot.clock().replace(/^J\d+ /, ''),
        season: robot.season(),
        stepsPassed: robot.passed.length,
        money: robot.world.players.map((p) => p.money),
        cheats: robot.cheats.length,
        cheatedFor: [...new Set(robot.cheats.map((c) => c.blocker))],
      });
      writeFileSync(join(SNAPSHOTS, 'index.json'), JSON.stringify(index, null, 2));
    },
  });
  return game;
}

/** Écrit le journal, le bilan et les relevés de la partie telle qu'elle est. */
function writeOutputs(): { unknown: string[] } {
  const { robot, story, lines, durations } = theGame();
  const unknown = robot.blocked.filter((b) => !(b.id in KNOWN_BLOCKERS));
  const summary = {
    realSeconds: Math.round((Date.now() - started) / 1000),
    simulatedSteps: robot.steps,
    lastClock: robot.clock(),
    stepsPassed: robot.passed.length,
    stepsWithoutCheat: robot.passed.filter((s) => s.cheats === 0).length,
    cheats: robot.cheats.length,
    lines,
    realMsPerLine: durations,
    blockers: robot.blocked.map((b) => ({
      ...b,
      tooling: b.symptom.includes(TOOLING),
      known: KNOWN_BLOCKERS[b.id] ?? null,
    })),
    unknownBlockers: unknown.map((b) => b.id),
    knownButNotMet: Object.keys(KNOWN_BLOCKERS).filter(
      (id) => !robot.blocked.some((b) => b.id === id),
    ),
    cheatList: robot.cheats,
    ledger: story.ledger,
  };
  writeFileSync(join(OUT, 'journal.txt'), robot.log.join('\n'));
  writeFileSync(join(OUT, 'bilan.json'), JSON.stringify(summary, null, 2));
  writeFileSync(
    join(OUT, 'releves.json'),
    JSON.stringify(
      { readings: story.readings, steps: robot.passed, objectives: story.stepReadings },
      null,
      2,
    ),
  );
  return { unknown: unknown.map((b) => `${b.id}: ${b.symptom}`) };
}

describe('le robot de l’histoire, par de vrais gestes', () => {
  it('joue le prologue et les trois actes jusqu’au bout', () => {
    const { robot, lines, play } = theGame();
    try {
      play(MAIN_LINES);
    } finally {
      writeOutputs();
    }
    expect(robot.passed.length, 'aucune étape franchie').toBeGreaterThan(0);
    expect(lines, 'suites principales finies').toMatchObject({
      [ACT_1]: true,
      [ACT_2]: true,
      [ACT_3]: true,
    });
  });

  // Une suite par test: chacune a son délai, et une suite qui résiste ne cache pas les autres.
  for (const line of SIDE_LINES)
    it.skipIf(SKIP_SIDE)(`joue ensuite la suite secondaire ${line}`, () => {
      const { play } = theGame();
      try {
        play([line]);
      } finally {
        writeOutputs();
      }
    });

  it.skipIf(SKIP_SIDE)('vit jusqu’à la fête du 13 de printemps, un samedi de commande', () => {
    const { robot, liveUntilDay } = theGame();
    try {
      liveUntilDay(FESTIVAL_SATURDAY);
    } finally {
      writeOutputs();
    }
    expect(robot.world.common.day).toBeGreaterThanOrEqual(FESTIVAL_SATURDAY);
  });

  it('ne rencontre aucun blocage absent de blocages-connus.ts', () => {
    expect(writeOutputs().unknown).toEqual([]);
  });
});
