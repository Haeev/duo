// Prototype de l'audience (manche 1): la fiche oblige à se parler, une manche se joue à deux robots,
// et le système reste hors du jeu tant qu'aucun lieu ne le déclare.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import gabarit from '../donnees/_gabarits/audience.jsonc?raw';
import { stripComments } from '../outils/nouveau';
import {
  barreRobot,
  dossierRobot,
  LIVELY,
  ORDINARY,
  quiet,
  SLOW,
  type Doing,
  type Player,
} from '../src/interface/audience/demo/robots';
import { barreView, dossierView } from '../src/simulation/audience/lecture';
import {
  createHearing,
  parseHearing,
  stepHearing,
  validateHearing,
  type Hearing,
} from '../src/simulation/audience/moteur';
import { CALM, PRESSED, type HearingRules } from '../src/simulation/audience/reglages';
import { SIM_DT } from '../src/simulation/noyau/constantes';
import { PLACE_SYSTEMS } from '../src/simulation/noyau/systemes-de-lieu';

const sheet = parseHearing(JSON.parse(stripComments(gabarit)));

/** Le même hasard à chaque essai. */
function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

interface Played {
  readonly hearing: Hearing;
  readonly spent: Record<'barre' | 'dossier', Partial<Record<Doing, number>>>;
}

function play(seed: number, who: Player, rules: HearingRules, silent = false): Played {
  const hearing = createHearing(sheet, rules, seed);
  const talk = quiet();
  const barre = barreRobot(who, talk, !silent);
  const dossier = dossierRobot(who, talk, sheet, dice(seed + 7), silent);
  const spent: Played['spent'] = { barre: {}, dossier: {} };
  while (!hearing.done && hearing.time < 900) {
    const inputs = {
      barre: barre.decide(barreView(hearing), SIM_DT),
      dossier: dossier.decide(dossierView(hearing), SIM_DT),
    };
    spent.barre[barre.doing] = (spent.barre[barre.doing] ?? 0) + SIM_DT;
    spent.dossier[dossier.doing] = (spent.dossier[dossier.doing] ?? 0) + SIM_DT;
    stepHearing(hearing, inputs, SIM_DT);
  }
  return { hearing, spent };
}

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const mean = (values: readonly number[]): number =>
  values.reduce((a, b) => a + b, 0) / values.length;

function table(who: Player, rules: HearingRules, silent = false): Record<string, number> {
  const runs = SEEDS.map((seed) => play(seed, who, rules, silent));
  const share = (post: 'barre' | 'dossier', doing: Doing): number =>
    Math.round(100 * mean(runs.map((r) => (r.spent[post][doing] ?? 0) / r.hearing.time)));
  return {
    'servies sur 4': mean(runs.map((r) => r.hearing.closed.filter((c) => c.won).length)),
    secondes: Math.round(mean(runs.map((r) => r.hearing.time))),
    refus: mean(runs.map((r) => r.hearing.wrongs)),
    'barre attend %': share('barre', 'attend'),
    'barre marche %': share('barre', 'marche'),
    'dossier attend %': share('dossier', 'attend'),
    'dossier lit %': share('dossier', 'lit'),
    'dossier marche %': share('dossier', 'marche'),
  };
}

describe('audience (prototype)', () => {
  it('la fiche oblige à se parler: ni la question ni la note ne suffisent', () => {
    expect(validateHearing(sheet)).toEqual([]);
    const [first, ...rest] = sheet.questions;
    if (first === undefined) throw new Error('aucune question');
    const alone = { ...sheet, questions: [{ ...first, fitsNote: [first.answer] }, ...rest] };
    expect(validateHearing(alone)).toEqual([`${first.id}: la note suffit, sans la question`]);
  });

  it('une manche à deux robots finit, et un duo qui se parle fait mieux qu’un duo muet', () => {
    const rows = {
      vif: table(LIVELY, PRESSED),
      ordinaire: table(ORDINARY, PRESSED),
      lent: table(SLOW, PRESSED),
      'ordinaire muet': table(ORDINARY, PRESSED, true),
      'ordinaire, calme': table(ORDINARY, CALM),
      'muet, calme': table(ORDINARY, CALM, true),
    };
    if (process.env.AUDIENCE_TABLE !== undefined) console.table(rows);
    expect(rows.ordinaire['servies sur 4']).toBeGreaterThan(
      rows['ordinaire muet']['servies sur 4'] ?? 0,
    );
    expect(rows.ordinaire.secondes).toBeLessThan(300);
  });

  it('reste hors du jeu: aucun registre ne le connaît', () => {
    expect([...PLACE_SYSTEMS.keys()]).not.toContain('audience');
    const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    expect(main).not.toContain('audience');
  });
});
