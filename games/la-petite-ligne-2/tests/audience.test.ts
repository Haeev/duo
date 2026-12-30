// Prototype du conseil à deux postes (manche 1): la fiche tient, une manche se joue à deux robots
// dans les quatre variantes, chacun ne reçoit que sa vue, et le système reste hors du jeu.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import gabarit from '../donnees/_gabarits/audience.jsonc?raw';
import { stripComments } from '../outils/nouveau';
import {
  createRobot,
  LIVELY,
  ORDINARY,
  quiet,
  SLOW,
  type Player,
  type Style,
  type Talk,
} from '../src/interface/audience/demo/robots';
import { dice } from '../src/simulation/audience/hasard';
import { viewOf } from '../src/simulation/audience/lecture';
import {
  createCouncil,
  parseCouncil,
  STILL,
  stepCouncil,
  validateCouncil,
  type Council,
  type CouncilInput,
} from '../src/simulation/audience/moteur';
import { HELP, ROOM, VARIANTS, type Variant } from '../src/simulation/audience/reglages';
import { SIM_DT } from '../src/simulation/noyau/constantes';
import { PLACE_SYSTEMS } from '../src/simulation/noyau/systemes-de-lieu';

const sheet = parseCouncil(JSON.parse(stripComments(gabarit)));

interface Played {
  readonly council: Council;
  readonly talk: Talk;
  /** Plus longue suite sans rien à faire, une question ouverte: stricte, puis sans compter l'écoute ailleurs. */
  readonly strict: [number, number];
  readonly loose: [number, number];
  /** Secondes passées à chaque chose, question ouverte, par poste tenu (`pupitre lit`, `salle marche`). */
  readonly spent: Record<string, number>;
}

/**
 * Essais à l'aveugle du 2026-12-30 (le troisième; le deuxième pour les questions 4 et 6), faits par la session principale sur ces textes: des lecteurs
 * neufs (des modèles, pas des humains), chacun avec sa seule moitié. Réussites sur six. La phrase
 * de la 1, retouchée depuis, n'a pas été essayée: un tiers, au sort.
 */
const READERS = new Map(
  Object.entries({
    'deux.phrase': 0 / 6,
    'quatre.phrase': 0 / 6,
    'six.phrase': 0 / 6,
    'un.chose': 0 / 6,
    'deux.chose': 0 / 6,
    'quatre.chose': 0 / 6,
    'six.chose': 0 / 6,
  }),
);

function play(
  seed: number,
  who: readonly [Player, Player],
  variant: Variant,
  style: Style,
  tries = 2,
): Played {
  const council = createCouncil(sheet, variant, seed, tries);
  const talk = quiet();
  const random = dice(seed + 7000);
  const robots = [
    createRobot(who[0], style, talk, random, READERS),
    createRobot(who[1], style, talk, random, READERS),
  ] as const;
  const spent: Record<string, number> = {};
  const now = { strict: [0, 0], loose: [0, 0] };
  const strict: [number, number] = [0, 0];
  const loose: [number, number] = [0, 0];
  while (council.phase !== 'fin' && council.time < 1200) {
    const inputs: [CouncilInput, CouncilInput] = [
      robots[0].decide(viewOf(council, 0), SIM_DT),
      robots[1].decide(viewOf(council, 1), SIM_DT),
    ];
    for (const p of [0, 1] as const) {
      const { doing } = robots[p];
      const asked = council.open.length > 0;
      const post = `${council.desk === p ? 'pupitre' : 'salle'} ${doing}`;
      if (asked) spent[post] = (spent[post] ?? 0) + SIM_DT;
      now.strict[p] =
        asked && (doing === 'attend' || doing === 'patiente') ? (now.strict[p] ?? 0) + SIM_DT : 0;
      now.loose[p] = asked && doing === 'attend' ? (now.loose[p] ?? 0) + SIM_DT : 0;
      strict[p] = Math.max(strict[p], now.strict[p]);
      loose[p] = Math.max(loose[p], now.loose[p]);
    }
    stepCouncil(council, inputs, SIM_DT);
  }
  return { council, talk, strict, loose, spent };
}

const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);
const mean = (values: readonly number[]): number =>
  Math.round((10 * values.reduce((a, b) => a + b, 0)) / values.length) / 10;

function row(
  who: readonly [Player, Player],
  variant: Variant,
  style: Style,
): Record<string, number> {
  const runs = SEEDS.map((seed) => play(seed, who, variant, style));
  const spoken = (p: 0 | 1): number =>
    mean(
      runs.map((r) => r.talk.said.filter((s) => s.player === p).reduce((a, s) => a + s.seconds, 0)),
    );
  const missed = (r: Played): number =>
    r.council.log.filter((e) => e.what.includes(': ') && /: (thing|line|none)$/.test(e.what))
      .length;
  return {
    finies: runs.filter((r) => r.council.phase === 'fin').length,
    secondes: mean(runs.map((r) => r.council.time)),
    'ratées (reprises comprises)': mean(runs.map(missed)),
    'attente max J0': Math.round(Math.max(...runs.map((r) => r.strict[0]))),
    'attente max J1': Math.round(Math.max(...runs.map((r) => r.strict[1]))),
    'moyenne J0': mean(runs.map((r) => r.strict[0])),
    'moyenne J1': mean(runs.map((r) => r.strict[1])),
    'sans l’écoute J0': mean(runs.map((r) => r.loose[0])),
    'sans l’écoute J1': mean(runs.map((r) => r.loose[1])),
    'parle J0': spoken(0),
    'parle J1': spoken(1),
  };
}

describe('audience (prototype)', () => {
  it('la fiche tient, et une phrase qui se voit à sa longueur est refusée', () => {
    expect(validateCouncil(sheet)).toEqual([]);
    const [first, ...rest] = sheet.questions;
    if (first === undefined) throw new Error('aucune question');
    const long = `${first.lines[0]} ${first.lines[1]} ${first.lines[2]}`;
    const odd = { ...first, lines: [long, first.lines[1], first.lines[2]] as typeof first.lines };
    expect(validateCouncil({ ...sheet, questions: [odd, ...rest] })).toHaveLength(1);
  });

  it('les quatre variantes se jouent jusqu’au vote, et chacun a dit son indice à chaque question', () => {
    for (const variant of VARIANTS)
      for (const seed of [1, 2, 3]) {
        const { council, talk } = play(seed, [ORDINARY, ORDINARY], variant, 'entraide');
        expect(council.phase, `${variant} ${String(seed)}`).toBe('fin');
        expect(council.vote.results).toHaveLength(7);
        for (const q of sheet.questions) {
          const said = talk.said.filter((s) => s.question === q.id);
          expect(said.filter((s) => s.kind === 'cornet').map((s) => s.player)).not.toEqual([]);
          expect(said.filter((s) => s.kind === 'feuille').map((s) => s.player)).not.toEqual([]);
        }
      }
    if (process.env.AUDIENCE_TABLE !== undefined) {
      const rows: Record<string, unknown> = {};
      for (const variant of VARIANTS) {
        rows[`${variant}, ordinaires`] = row([ORDINARY, ORDINARY], variant, 'entraide');
        rows[`${variant}, J1 lent`] = row([LIVELY, SLOW], variant, 'entraide');
        rows[`${variant}, J0 dicte`] = row([ORDINARY, ORDINARY], variant, 'dicte');
        rows[`${variant}, seuls`] = row([ORDINARY, ORDINARY], variant, 'muet');
      }
      console.table(rows);
      const shares: Record<string, Record<string, string>> = {};
      for (const variant of VARIANTS) {
        const runs = SEEDS.map((seed) => play(seed, [ORDINARY, ORDINARY], variant, 'entraide'));
        for (const post of ['pupitre', 'salle']) {
          const total = (doing: string): number =>
            runs.reduce((a, r) => a + (r.spent[`${post} ${doing}`] ?? 0), 0);
          const doings = ['lit', 'parle', 'réfléchit', 'marche', 'patiente', 'attend'];
          const all = doings.reduce((a, d) => a + total(d), 0);
          shares[`${variant}, ${post}`] = Object.fromEntries(
            doings.map((d) => [d, `${String(Math.round((100 * total(d)) / all))} %`]),
          );
        }
      }
      console.table(shares);
      const each: Record<string, unknown> = {};
      const LONG = Array.from({ length: 200 }, (_, i) => i + 1);
      for (const variant of VARIANTS) {
        const alone = LONG.map((seed) => play(seed, [ORDINARY, ORDINARY], variant, 'muet'));
        const pair = LONG.map((seed) => play(seed, [ORDINARY, ORDINARY], variant, 'entraide'));
        for (const { id } of sheet.questions) {
          const right = (runs: readonly Played[]): string => {
            const good = runs.filter(
              (r) =>
                r.council.log.find((e) => e.what.startsWith(`${id}: `) && e.player === null)
                  ?.what === `${id}: both`,
            );
            return `${String(Math.round((100 * good.length) / runs.length))} %`;
          };
          const waits = (half: string): number[] =>
            pair.map((r) => {
              const { seen = 0, clue = 0 } = r.talk.marks.get(`${id}.${half}`) ?? {};
              return clue - seen;
            });
          each[`${variant}, ${id}`] = {
            'juste du premier coup, seuls': right(alone),
            'à deux': right(pair),
            'pupitre attend l’indice (s)': mean(waits('phrase')),
            'salle attend l’indice (s)': mean(waits('chose')),
          };
        }
      }
      console.table(each);
      // Allers et retours: on laisse rejouer jusqu'à la bonne paire (la fiche n'accorde qu'une reprise).
      const trips: Record<string, unknown> = {};
      for (const variant of ['une', 'paire'] as const)
        for (const style of ['entraide', 'muet'] as const) {
          const runs = LONG.map((seed) => play(seed, [ORDINARY, ORDINARY], variant, style, 60));
          const tries = sheet.questions.map(({ id }) =>
            runs.map((r) => r.council.answers[id]?.tries ?? 0),
          );
          trips[`${variant}, ${style}`] = {
            ...Object.fromEntries(sheet.questions.map(({ id }, i) => [id, mean(tries[i] ?? [])])),
            'pire question': Math.max(...tries.flat()),
            'manche (s)': mean(runs.map((r) => r.council.time)),
          };
        }
      console.table(trips);
      const { talk: one } = play(3, [ORDINARY, ORDINARY], 'une', 'entraide');
      console.table(one.said.map((s) => ({ ...s, seconds: mean([s.seconds]) })));
    }
  });

  it('la vue du pupitre n’a ni feuille ni choses, celle de la salle n’a ni cornet ni phrases', () => {
    const council = createCouncil(sheet, 'une', 1);
    council.phase = 'questions';
    stepCouncil(council, [STILL, STILL], SIM_DT);
    Object.assign(council.bodies[1], { x: 0, y: 0 });
    const desk = viewOf(council, 0);
    const hall = viewOf(council, 1);
    expect([desk.lines.length, desk.things.length, desk.note, desk.offered.length]).toEqual([
      1,
      0,
      null,
      0,
    ]);
    expect([hall.lines.length, hall.things.length, hall.horn]).toEqual([0, 1, null]);
    for (const text of [...(sheet.questions[0]?.horn ?? []), ...(sheet.questions[0]?.lines ?? [])])
      expect(JSON.stringify(hall)).not.toContain(text);
    for (const text of [
      ...(sheet.questions[0]?.note ?? []),
      ...(sheet.questions[0]?.things.flatMap((t) => [t.name, t.read]) ?? []),
    ])
      expect(JSON.stringify(desk)).not.toContain(text);
  });

  it('une seule question ouverte: la phrase se choisit même en écoutant un autre cornet', () => {
    const council = createCouncil(sheet, 'une', 1);
    council.phase = 'questions';
    stepCouncil(council, [STILL, STILL], SIM_DT);
    council.dial[0] = 5;
    stepCouncil(council, [{ ...STILL, pick: 1 }, STILL], SIM_DT);
    stepCouncil(council, [{ ...STILL, confirm: true }, STILL], SIM_DT);
    expect(viewOf(council, 0).lines[0]).toMatchObject({ ready: true });
  });

  it('un papier qui sert à deux questions n’est qu’une fois sur la table, et les deux sièges le prennent', () => {
    const [un, deux] = sheet.questions;
    const shared = un?.things.find((t) => deux?.things.some((o) => o.name === t.name))?.name;
    if (shared === undefined) throw new Error('aucun papier commun');
    for (const seat of [0, 1]) {
      const council = createCouncil(sheet, 'deux', 1);
      council.phase = 'questions';
      stepCouncil(council, [STILL, STILL], SIM_DT);
      Object.assign(council.bodies[1], ROOM.table);
      const names = viewOf(council, 1).offered.map((o) => o.text);
      expect(names.filter((name) => name === shared)).toHaveLength(1);
      council.held[1] = shared;
      Object.assign(council.bodies[1], ROOM.seats[seat]);
      stepCouncil(council, [STILL, { ...STILL, act: true }], SIM_DT);
      expect(council.open[seat]?.halves.thing.ready).toBe(true);
    }
  });

  it('après une erreur, le siège nomme chaque moitié manquante, l’apport d’abord, et l’on garde la réplique', () => {
    const [un] = sheet.questions;
    if (un === undefined) throw new Error('aucune question');
    const { noThing, noLine } = un.replies;
    for (const [line, thing, reply] of [
      [0, 1, noThing],
      [1, 0, noLine],
      [1, 1, `${noThing} ${noLine}`],
    ] as const) {
      const council = createCouncil(sheet, 'une', 1);
      council.phase = 'questions';
      stepCouncil(council, [STILL, STILL], SIM_DT);
      Object.assign(council.open[0]?.halves.line ?? {}, { choice: line });
      stepCouncil(council, [{ ...STILL, confirm: true }, STILL], SIM_DT);
      council.held[1] = un.things[thing].name;
      Object.assign(council.bodies[1], ROOM.seats[0]);
      stepCouncil(council, [STILL, { ...STILL, act: true }], SIM_DT);
      expect(viewOf(council, 1).speech?.text).toBe(reply);
      expect(council.answers[un.id]?.reply).toBe(reply);
    }
  });

  it('sans geste, le conseiller redit, puis écarte un faux, jamais le juste', () => {
    const council = createCouncil(sheet, 'une', 1);
    council.phase = 'questions';
    const idle = (seconds: number): void => {
      for (let t = 0; t < seconds; t += SIM_DT) stepCouncil(council, [STILL, STILL], SIM_DT);
    };
    idle(1);
    expect(viewOf(council, 0).horn).toBe(sheet.questions[0]?.horn[0]);
    idle(HELP.again);
    expect(viewOf(council, 0).horn).toBe(sheet.questions[0]?.horn[1]);
    idle(HELP.strike - HELP.again);
    const ranks = viewOf(council, 0).lines[0]?.choices.map((c) => c.rank) ?? [];
    expect(ranks).toHaveLength(2);
    expect(ranks).toContain(0);
  });

  it('reste hors du jeu: aucun registre ne le connaît', () => {
    expect([...PLACE_SYSTEMS.keys()]).not.toContain('audience');
    const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    expect(main).not.toContain('audience');
  });
});
