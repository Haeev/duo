/**
 * Parties d'archives un peu longues, partagées par la suite rapide (`rapprochements.test.ts`: attentes
 * sautées, essais ratés surtout jugés) et par `longues/rapprochements.longue.ts` (tout joué pas à pas).
 * Les assertions sont les mêmes des deux côtés.
 */
import { expect } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { ArchiveRef } from '../src/donnees/schemas/rapprochements';
import { bondKey } from '../src/etat/progression';
import { modifiersOf } from '../src/simulation/besoins/jauges';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { archivesAt, isCaseClosed, judge } from '../src/simulation/rapprochements/lecture';
import { ARCHIVES } from '../src/simulation/rapprochements/reglages';
import { HAUTEFONTE } from './aides-hautefonte';
import { act, wait } from './aides-l3';
import {
  askHint,
  attempt,
  bothSeated,
  CASE,
  caseDef,
  solve,
  stateOf,
  viewOf,
} from './aides-rapprochements';

export const PLAYERS = [0, 1] as const;

/** Laisse passer ce temps: `wait` (chaque pas joué) ou `skip`. */
export type Pass = (sim: Sim, seconds: number) => void;

/** Saute l'attente: les délais des indices ne lisent que le pas courant. La dernière seconde se joue. */
export const skip: Pass = (sim, seconds) => {
  sim.world.tick += Math.max(0, Math.round((seconds - 1) * SIM_HZ));
  wait(sim, Math.min(1, seconds));
};

export const of = <T extends GameEvent['type']>(
  events: readonly GameEvent[],
  type: T,
): Extract<GameEvent, { type: T }>[] =>
  events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
export const ref = (piece: string, field: string | null): ArchiveRef => ({ piece, field });

/** Points d'amitié de ce joueur avec Corbière. */
export const bondOf = (sim: Sim, p: PlayerIndex): number =>
  sim.world.progress.bonds[bondKey('corbiere', p)] ?? 0;
/** Les vingt points du dossier, un peu plus pour qui sent bon. */
export const rewardOf = (sim: Sim, p: PlayerIndex): number =>
  Math.round(20 * modifiersOf(sim.content, sim.world, p).bond);

/** Trois indices gradués, puis l'archiviste s'en charge, jusqu'à la conclusion. */
export function hintsToTheEnd(content: Content, pass: Pass): void {
  const sim = bothSeated(content);
  const ask = (p: PlayerIndex): GameEvent[] => askHint(sim, p);
  // Juste avant la conclusion: la compagnie de Corbière en donne aussi, un peu, au fil du temps.
  let bonds: number[] = [];
  expect(viewOf(sim, 0).hint).toMatchObject({ level: 0, text: null, titles: [] });
  ask(0);
  // 1: une phrase, la même des deux côtés, sans nom de papier.
  for (const p of PLAYERS) expect(viewOf(sim, p).hint).toMatchObject({ level: 1, titles: [] });
  expect(viewOf(sim, 1).hint.text).toBe(caseDef(content, CASE).links[0]?.hint);
  expect(of(ask(1), 'refused')[0]?.reason).toBe('archive-hint-later');
  pass(sim, ARCHIVES.hint.wait);
  // 2: chacun apprend lequel de SES papiers regarder.
  ask(1);
  expect(viewOf(sim, 0).hint.titles).toEqual(['Liste du directeur']);
  expect(viewOf(sim, 1).hint.titles).toEqual(['Tableau des départs']);
  act(sim, 0, { type: 'archive_move', piece: 'liste-du-directeur', to: 'open' });
  expect(viewOf(sim, 0).open[0]?.glow).toEqual([]);
  pass(sim, ARCHIVES.hint.wait);
  // 3: le champ clignote.
  ask(0);
  expect(viewOf(sim, 0).open[0]?.glow).toEqual(['premier']);
  expect(viewOf(sim, 0).hint.rescue).toBe(true);
  pass(sim, ARCHIVES.hint.wait);
  expect(of(ask(0), 'refused')[0]?.reason).toBe('archive-hint-later');
  pass(sim, ARCHIVES.hint.rescueWait - ARCHIVES.hint.wait);
  // L'archiviste ne s'en charge que si les deux le veulent; insister seul n'y change rien.
  expect(of(ask(0), 'archive_rescue')).toHaveLength(1);
  expect(viewOf(sim, 0).hint.asked).toBe('mine');
  expect(viewOf(sim, 1).hint.asked).toBe('theirs');
  expect(of(ask(0), 'archive_linked')).toEqual([]);
  const rescued = of(ask(1), 'archive_linked');
  expect(rescued).toEqual([
    { type: 'archive_linked', case: CASE, link: 'premier-depart', way: 0, helped: true },
  ]);
  // Rien que des indices, joueur 1: le dossier entier se conclut, récompense comprise.
  for (let i = 0; i < 40 && !isCaseClosed(sim.world, CASE); i++) {
    bonds = PLAYERS.map((p) => bondOf(sim, p));
    ask(1);
    if (viewOf(sim, 0).hint.asked === 'theirs') ask(0);
    else pass(sim, ARCHIVES.hint.wait * (viewOf(sim, 1).hint.level === 3 ? 4 : 1));
  }
  expect(isCaseClosed(sim.world, CASE)).toBe(true);
  expect(PLAYERS.map((p) => bondOf(sim, p))).toEqual(
    bonds.map((b, i) => b + rewardOf(sim, i === 0 ? 0 : 1)),
  );
}

/** Un robot qui essaie tout, sans rien comprendre; un essai raté sur `playEvery` passe par les gestes. */
export function robotTriesAll(content: Content, playEvery: number): void {
  const sim = bothSeated(content);
  const refsAt = (p: PlayerIndex): ArchiveRef[] => {
    const { desk } = viewOf(sim, p);
    return stateOf(sim, CASE)
      .papers.filter((x) => x.desk === desk)
      .flatMap((x) => [
        ref(x.id, null),
        ...(archivesAt(content, HAUTEFONTE).pieces[x.id]?.fields ?? []).map((f) => ref(x.id, f.id)),
      ]);
  };
  const { pieces } = archivesAt(content, HAUTEFONTE);
  let tries = 0;
  const sweep = (): boolean => {
    wait(sim, 3);
    const before = stateOf(sim, CASE).links.length;
    for (const a of refsAt(0))
      for (const b of refsAt(1))
        for (const relation of ['agree', 'contradict', 'lack'] as const) {
          tries += 1;
          const found = stateOf(sim, CASE).links.map((l) => l.id);
          const verdict = judge(caseDef(content, CASE), pieces, found, a, b, relation);
          if (!('link' in verdict) && tries % playEvery !== 0) continue;
          const events = attempt(sim, [a, b], relation);
          // Les gestes donnent bien ce que le jugement seul annonçait.
          if ('link' in verdict)
            expect(of(events, 'archive_linked')[0]?.link).toBe(verdict.link.id);
          else expect(of(events, 'archive_missed')[0]?.why).toBe(verdict.why);
          if (isCaseClosed(sim.world, CASE)) return true;
          if (stateOf(sim, CASE).links.length > before) return true;
        }
    return false;
  };
  for (let i = 0; i < 6 && !isCaseClosed(sim.world, CASE); i++) expect(sweep()).toBe(true);
  expect(isCaseClosed(sim.world, CASE)).toBe(true);
  expect(tries).toBeGreaterThan(50);
}

/** À chaque niveau d'indice de chaque rapprochement, rien de l'autre pupitre ne se lit. */
export function hintsHideTheOther(content: Content, pass: Pass): void {
  const sim = bothSeated(content);
  const { pieces } = archivesAt(content, HAUTEFONTE);
  const heard: GameEvent[] = [];
  let secrets = 0;
  for (const link of caseDef(content, CASE).links.map((l) => l.id)) {
    wait(sim, 3);
    for (let level = 1; level <= ARCHIVES.hint.levels; level++) {
      heard.push(...askHint(sim, 0));
      const { papers } = stateOf(sim, CASE);
      for (const p of PLAYERS) {
        const { hint, desk, open, threads } = viewOf(sim, p);
        expect(hint.level).toBe(level);
        expect(hint.text).not.toBeNull();
        const mine = papers.filter((x) => x.desk === desk).map((x) => pieces[x.id]);
        for (const title of hint.titles) expect(mine.map((x) => x?.title)).toContain(title);
        for (const paper of open)
          expect(paper.def.fields.map((f) => f.id)).toEqual(
            expect.arrayContaining([...paper.glow]),
          );
        // Mes papiers et le Tableau, jamais l'indice lui-même: c'est lui que l'on contrôle.
        const known = JSON.stringify([mine, threads]);
        for (const paper of papers.filter((x) => x.desk !== desk)) {
          const piece = pieces[paper.id];
          const hidden = (piece?.fields ?? []).flatMap((f) => [f.text, f.value, f.zoom]);
          for (const secret of [paper.id, piece?.title ?? paper.id, ...hidden])
            if (secret !== null && !known.includes(secret)) {
              secrets += 1;
              expect(JSON.stringify(hint), `${link}, ${paper.id}`).not.toContain(secret);
            }
        }
      }
      pass(sim, ARCHIVES.hint.wait);
    }
    heard.push(...solve(sim, CASE, link));
  }
  expect(secrets).toBeGreaterThan(200);
  const said = heard.filter((e) => e.type.startsWith('archive_'));
  expect(new Set(said.map((e) => e.type)).size).toBeGreaterThan(3);
  for (const { piece } of caseDef(content, CASE).pieces) {
    expect(JSON.stringify(said)).not.toContain(piece);
    for (const f of pieces[piece]?.fields ?? [])
      expect(JSON.stringify(said)).not.toContain(`"${f.id}"`);
  }
}
