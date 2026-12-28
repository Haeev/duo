// Les Rapprochements (hautefonte/02, section 6): l'enquête dans les archives à deux pupitres. Le
// tutoriel et le premier dossier joués en entier, ce que chacun voit, les indices et l'issue de
// secours, le joueur seul, l'invité, la reprise, les gabarits, et le robot qui essaie tout.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { stripComments } from '../outils/nouveau';
import { loadContent, type Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { ArchiveRef } from '../src/donnees/schemas/rapprochements';
import { createReadingMemory, LATE_S } from '../src/interface/rapprochements/lecture-en-cours';
import {
  lessonStep,
  moveCursor,
  paperRows,
  SEND,
  settleCursor,
} from '../src/interface/rapprochements/curseur';
import { bondKey } from '../src/etat/progression';
import { hasBoard } from '../src/interface/carnet/enquete';
import { modifiersOf } from '../src/simulation/besoins/jauges';
import { aimOf } from '../src/simulation/briques/visee';
import type { Sim } from '../src/simulation/noyau/pas';
import type { Intent } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import {
  archivesAt,
  archiveView,
  boardPages,
  isCaseClosed,
  judge,
  nextMeeting,
} from '../src/simulation/rapprochements/lecture';
import { ARCHIVES } from '../src/simulation/rapprochements/reglages';
import {
  converse,
  HAUTEFONTE,
  hautefonteFiles,
  recall,
  resumed,
  standAtCounter,
} from './aides-hautefonte';
import { act, wait } from './aides-l3';
import { createBench, FAST } from './aides-machine-lente';
import {
  askHint,
  attempt,
  bothSeated,
  CASE,
  caseDef,
  caseOpen,
  choose,
  DESK_503,
  DESK_511,
  goToDesk,
  LESSON,
  sidesOf,
  sitAt,
  siegeWith,
  solve,
  stateOf,
  viewOf,
} from './aides-rapprochements';
import { visit, visitObject } from './aides-visite';

type Json = Record<string, unknown>;
const PLAYERS = [0, 1] as const;

let files: Record<string, Json>;
let content: Content;
beforeAll(async () => {
  files = await hautefonteFiles();
  content = loadContent(files);
}, 30_000);

/** Points d'amitié de ce joueur avec Corbière. */
const bondOf = (sim: Sim, p: PlayerIndex): number =>
  sim.world.progress.bonds[bondKey('corbiere', p)] ?? 0;
/** Les vingt points du dossier, un peu plus pour qui sent bon. */
const rewardOf = (sim: Sim, p: PlayerIndex): number =>
  Math.round(20 * modifiersOf(content, sim.world, p).bond);
const shownIds = (sim: Sim): readonly string[] =>
  isCaseClosed(sim.world, CASE) ? links() : stateOf(sim, CASE).links.map((l) => l.id);
const links = (): string[] => caseDef(content, CASE).links.map((l) => l.id);
const of = <T extends GameEvent['type']>(
  events: readonly GameEvent[],
  type: T,
): Extract<GameEvent, { type: T }>[] =>
  events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
const ref = (piece: string, field: string | null): ArchiveRef => ({ piece, field });

describe('la suite, de la paie à la conclusion', () => {
  it('Prudence paie, le tutoriel se joue, Corbière explique, le dossier se conclut à deux', () => {
    const sim = siegeWith(content, {});
    const quest = (): readonly string[] =>
      sim.world.progress.quests['la-caisse-512-d']?.passed ?? [];
    wait(sim, 0.5);
    expect(sim.world.progress.quests['la-caisse-512-d']?.step).toBe('paie');
    const money = sim.world.players.map((p) => p.money);
    visitObject(sim, 0, 'siege-guichet-2');
    standAtCounter(sim, 0, 'siege-guichet-2');
    expect(converse(sim, 0, 'signature').join(' ')).toContain('512/D');
    expect(sim.world.players.map((p) => p.money)).toEqual(money.map((m) => m + 3000));
    wait(sim, 0.5);
    expect(quest()).toEqual(['paie']);

    // Tutoriel: les deux côtés de la même table.
    sitAt(sim, 0, DESK_503);
    sitAt(sim, 1, DESK_503);
    expect(viewOf(sim, 0).def.lesson).toBe(true);
    expect(lessonStep(viewOf(sim, 0))).toBe('open');
    const events = solve(sim, LESSON, 'meme-main');
    expect(of(events, 'archive_closed')).toHaveLength(1);
    wait(sim, 0.5);
    expect(quest()).toEqual(['paie', 'fiche-de-paie']);
    // Avant la consigne de Corbière, la table n'est plus un pupitre.
    expect(aimOf(sim, 0)?.action).not.toBe('archive');

    visit(sim, 0, 'corbiere');
    expect(converse(sim, 0, 'voir').join(' ')).toContain('Le tube pneumatique');
    wait(sim, 0.5);

    sitAt(sim, 0, DESK_511);
    sitAt(sim, 1, DESK_503);
    for (const id of links().slice(0, 5)) solve(sim, CASE, id);
    wait(sim, 3);
    const bonds = PLAYERS.map((p) => bondOf(sim, p));
    solve(sim, CASE, links().at(-1) ?? '');
    expect(isCaseClosed(sim.world, CASE)).toBe(true);
    PLAYERS.forEach((p) => {
      expect(bondOf(sim, p) - (bonds[p] ?? 0)).toBeGreaterThanOrEqual(rewardOf(sim, p));
    });
    expect(sim.world.places[HAUTEFONTE]?.archives).toBeUndefined();
    wait(sim, 0.5);
    expect(sim.world.progress.quests['la-caisse-512-d']?.done).toBe(true);
    expect(recall(sim.world, 'hautefonte.acte2.inventaire')).toBe('fait');
    // Le Tableau garde les deux dossiers, conclusion comprise, chez l'un comme chez l'autre.
    const pages = boardPages(sim);
    // Le plus récent d'abord.
    expect(pages.map((p) => [p.id, p.closed, p.threads.length])).toEqual([
      [CASE, true, 6],
      [LESSON, true, 1],
    ]);
    expect(hasBoard(content, sim.world)).toBe(true);
  }, 20_000);
});

describe('chacun ses papiers', () => {
  it('la vue d’un joueur ne contient jamais le texte des pièces de l’autre, ni l’état partagé', () => {
    const sim = bothSeated(content);
    const { pieces } = archivesAt(content, HAUTEFONTE);
    let checked = 0;
    let secrets = 0;
    for (const link of [null, ...links()]) {
      if (link !== null) solve(sim, CASE, link);
      if (isCaseClosed(sim.world, CASE)) break;
      wait(sim, 3);
      const { papers } = stateOf(sim, CASE);
      const shared = JSON.stringify(sim.world.places[HAUTEFONTE]?.archives);
      for (const p of PLAYERS) {
        const view = viewOf(sim, p);
        const seen = JSON.stringify({ ...view, threads: [] });
        for (const paper of papers) {
          const piece = pieces[paper.id];
          if (piece === undefined) throw new Error(paper.id);
          for (const line of piece.lines) expect(shared).not.toContain(line);
          if (paper.desk === view.desk) continue;
          checked += 1;
          for (const line of [...piece.lines, piece.title, piece.note ?? piece.title])
            expect(seen).not.toContain(line);
        }
        // Les champs soulignés sont le secret: texte, valeur et loupe de ceux que je n'ai pas.
        const mine = papers.filter((x) => x.desk === view.desk).map((x) => pieces[x.id]);
        const known = JSON.stringify([mine, view.def, view.hint, view.deskNames]);
        for (const paper of papers.filter((x) => x.desk !== view.desk)) {
          expect(seen).not.toContain(`"${paper.id}"`);
          for (const field of pieces[paper.id]?.fields ?? [])
            for (const secret of [field.text, field.value, field.zoom])
              if (secret !== null && !known.includes(secret)) {
                secrets += 1;
                expect(seen, `${paper.id}.${field.id}`).not.toContain(secret);
              }
        }
        expect(view.partner).not.toHaveProperty('pick');
      }
    }
    expect(checked).toBeGreaterThan(20);
    expect(secrets).toBeGreaterThan(40);
  });

  it('ni un indice, ni un événement ne dit ce que l’autre a sous les yeux', () => {
    const sim = bothSeated(content);
    const { pieces } = archivesAt(content, HAUTEFONTE);
    const heard: GameEvent[] = [];
    let secrets = 0;
    for (const link of links()) {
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
        wait(sim, ARCHIVES.hint.wait);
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
  }, 20_000);

  it('de l’autre, on voit qu’il a choisi, jamais quoi; un papier envoyé change de mains', () => {
    const sim = bothSeated(content);
    act(sim, 1, { type: 'archive_move', piece: 'tableau-des-departs', to: 'open' });
    act(sim, 1, { type: 'archive_pick', piece: 'tableau-des-departs', field: 'dernier' });
    expect(viewOf(sim, 0).partner).toEqual({ player: 1, picked: true, ready: false });
    act(sim, 1, { type: 'archive_move', piece: 'tableau-des-departs', to: 'tube' });
    expect(viewOf(sim, 1).pick).toBeNull();
    expect(viewOf(sim, 0).inbox).toEqual([
      { id: 'tableau-des-departs', title: 'Tableau des départs', seconds: 8 },
    ]);
    const early = act(sim, 0, { type: 'archive_move', piece: 'tableau-des-departs', to: 'open' });
    expect(of(early, 'refused')[0]?.reason).toBe('archive-on-the-way');
    wait(sim, 8.1);
    act(sim, 0, { type: 'archive_move', piece: 'tableau-des-departs', to: 'open' });
    expect(viewOf(sim, 0).open.map((p) => p.def.id)).toEqual(['tableau-des-departs']);
    expect(viewOf(sim, 1).pile.map((p) => p.id)).toEqual(['reglage-des-horloges']);
  });

  it('deux papiers à la fois; un papier « sur place » ne part pas; on n’agit pas sur ceux de l’autre', () => {
    const sim = bothSeated(content);
    solve(sim, CASE, 'premier-depart');
    wait(sim, 3);
    const why = (p: PlayerIndex, piece: string, to: 'open' | 'tube'): string | undefined =>
      of(act(sim, p, { type: 'archive_move', piece, to }), 'refused')[0]?.reason;
    expect(why(0, 'carnet-du-lampiste', 'open')).toBeUndefined();
    expect(why(0, 'visite-de-la-voie', 'open')).toBe('archive-desk-full');
    expect(why(0, 'liste-du-directeur', 'tube')).toBe('archive-on-site');
    expect(why(0, 'tableau-des-departs', 'open')).toBe('gone');
    const before = JSON.stringify(stateOf(sim, CASE).desks[0].pick);
    act(sim, 0, { type: 'archive_pick', piece: 'tableau-des-departs', field: 'dernier' });
    expect(JSON.stringify(stateOf(sim, CASE).desks[0].pick)).toBe(before);
  });
});

describe('nommer la relation', () => {
  it('un essai raté ne coûte rien: marginale juste, bons papiers à garder, mot à reprendre', () => {
    const sim = bothSeated(content);
    const why = (events: readonly GameEvent[]): string | undefined =>
      of(events, 'archive_missed')[0]?.why;
    const horloge = ref('reglage-des-horloges', 'silence-12');
    const passage = ref('carnet-du-lampiste', 'passage');
    expect(why(attempt(sim, [ref('carnet-du-lampiste', 'eteinte'), horloge], 'agree'))).toBe(
      'unrelated',
    );
    expect(why(attempt(sim, [passage, ref('tableau-des-departs', null)], 'lack'))).toBe('aside');
    expect(why(attempt(sim, [passage, horloge], 'contradict'))).toBe('relation');
    // Le mot seul est à reprendre: le même pupitre nomme encore.
    expect(viewOf(sim, 1).naming).toBe('mine');
    const again = act(sim, 1, { type: 'archive_relation', relation: 'agree' });
    expect(of(again, 'archive_linked')).toHaveLength(1);
    expect(why(attempt(sim, [passage, horloge], 'agree'))).toBe('known');
  });

  it('« manque » demande le papier entier, et le dit', () => {
    const sim = bothSeated(content);
    for (const id of links().slice(0, 2)) solve(sim, CASE, id);
    wait(sim, 3);
    const train = ref('bordereau-du-controleur', 'train');
    const miss = attempt(sim, [train, ref('nomenclature-des-trains', 'h9')], 'lack');
    expect(of(miss, 'archive_missed')[0]?.why).toBe('whole');
    const hit = attempt(sim, [train, ref('nomenclature-des-trains', null)], 'lack');
    expect(of(hit, 'archive_linked')[0]?.link).toBe('sans-titre');
  });

  it('reprendre son choix rend la main sans défaire celui de l’autre', () => {
    const sim = bothSeated(content);
    const def = caseDef(content, CASE);
    const first = def.links[0];
    if (first === undefined) throw new Error('vide');
    const sides = sidesOf(def, first);
    for (const p of PLAYERS)
      choose(
        () => viewOf(sim, p),
        (intent) => act(sim, p, intent),
        sides[p],
      );
    act(sim, 0, { type: 'archive_confirm' });
    act(sim, 1, { type: 'archive_confirm' });
    expect([viewOf(sim, 0).naming, viewOf(sim, 1).naming]).toEqual(['theirs', 'mine']);
    act(sim, 1, { type: 'archive_cancel' });
    expect(viewOf(sim, 0)).toMatchObject({ naming: null, ready: true });
    act(sim, 0, { type: 'archive_cancel' });
    expect(viewOf(sim, 0).ready).toBe(false);
  });

  it('quitter le pupitre en nommant la relation: l’autre n’attend plus de mot, rien n’est perdu', () => {
    const sim = bothSeated(content);
    const [first] = caseDef(content, CASE).links;
    if (first === undefined) throw new Error('vide');
    const sides = sidesOf(caseDef(content, CASE), first);
    for (const p of PLAYERS) {
      choose(
        () => viewOf(sim, p),
        (intent) => act(sim, p, intent),
        sides[p],
      );
      act(sim, p, { type: 'archive_confirm' });
    }
    expect(viewOf(sim, 0).naming).toBe('theirs');
    act(sim, 1, { type: 'archive_leave' });
    expect(viewOf(sim, 0)).toMatchObject({ naming: null, ready: true, partner: { player: null } });
    // Revenu, puis éloigné sans rien dire: pareil.
    sitAt(sim, 1, DESK_503);
    act(sim, 1, { type: 'archive_confirm' });
    expect(viewOf(sim, 0).naming).toBe('theirs');
    const landing = content.places[HAUTEFONTE]?.map.points['palier-cinquieme'];
    Object.assign(sim.world.players[1].body, landing);
    wait(sim, 0.2);
    expect(viewOf(sim, 0)).toMatchObject({ naming: null, ready: true });
    sitAt(sim, 1, DESK_503);
    act(sim, 1, { type: 'archive_confirm' });
    const named = act(sim, 1, { type: 'archive_relation', relation: first.relation });
    expect(of(named, 'archive_linked')).toHaveLength(1);
  });
});

describe('aucune impasse', () => {
  it('trois indices gradués, puis l’archiviste s’en charge, jusqu’à la conclusion', () => {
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
    wait(sim, ARCHIVES.hint.wait);
    // 2: chacun apprend lequel de SES papiers regarder.
    ask(1);
    expect(viewOf(sim, 0).hint.titles).toEqual(['Liste du directeur']);
    expect(viewOf(sim, 1).hint.titles).toEqual(['Tableau des départs']);
    act(sim, 0, { type: 'archive_move', piece: 'liste-du-directeur', to: 'open' });
    expect(viewOf(sim, 0).open[0]?.glow).toEqual([]);
    wait(sim, ARCHIVES.hint.wait);
    // 3: le champ clignote.
    ask(0);
    expect(viewOf(sim, 0).open[0]?.glow).toEqual(['premier']);
    expect(viewOf(sim, 0).hint.rescue).toBe(true);
    wait(sim, ARCHIVES.hint.wait);
    expect(of(ask(0), 'refused')[0]?.reason).toBe('archive-hint-later');
    wait(sim, ARCHIVES.hint.rescueWait - ARCHIVES.hint.wait);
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
      else wait(sim, ARCHIVES.hint.wait * (viewOf(sim, 1).hint.level === 3 ? 4 : 1));
    }
    expect(isCaseClosed(sim.world, CASE)).toBe(true);
    expect(PLAYERS.map((p) => bondOf(sim, p))).toEqual(
      bonds.map((b, i) => b + rewardOf(sim, i === 0 ? 0 : 1)),
    );
  }, 20_000);

  it('un robot qui essaie tout, sans rien comprendre, finit le dossier', () => {
    const sim = bothSeated(content);
    const refsAt = (p: PlayerIndex): ArchiveRef[] => {
      const { desk } = viewOf(sim, p);
      return stateOf(sim, CASE)
        .papers.filter((x) => x.desk === desk)
        .flatMap((x) => [
          ref(x.id, null),
          ...(archivesAt(content, HAUTEFONTE).pieces[x.id]?.fields ?? []).map((f) =>
            ref(x.id, f.id),
          ),
        ]);
    };
    let tries = 0;
    const sweep = (): boolean => {
      wait(sim, 3);
      const before = stateOf(sim, CASE).links.length;
      for (const a of refsAt(0))
        for (const b of refsAt(1))
          for (const relation of ['agree', 'contradict', 'lack'] as const) {
            tries += 1;
            attempt(sim, [a, b], relation);
            if (isCaseClosed(sim.world, CASE)) return true;
            if (stateOf(sim, CASE).links.length > before) return true;
          }
      return false;
    };
    for (let i = 0; i < 6 && !isCaseClosed(sim.world, CASE); i++) expect(sweep()).toBe(true);
    expect(isCaseClosed(sim.world, CASE)).toBe(true);
    expect(tries).toBeGreaterThan(50);
  }, 20_000);

  it('seul, on va d’un pupitre à l’autre: le choix validé y attend', () => {
    const sim = caseOpen(content);
    sitAt(sim, 0, DESK_511);
    const view = (): ReturnType<typeof viewOf> => viewOf(sim, 0);
    const send = (intent: Parameters<typeof act>[2]): GameEvent[] => act(sim, 0, intent);
    choose(view, send, ref('liste-du-directeur', 'premier'));
    send({ type: 'archive_confirm' });
    send({ type: 'archive_leave' });
    expect(archiveView(sim, 0)).toBeNull();
    sitAt(sim, 0, DESK_503);
    expect(view().partner).toEqual({ player: null, picked: true, ready: true });
    choose(view, send, ref('tableau-des-departs', 'dernier'));
    send({ type: 'archive_confirm' });
    expect(
      of(send({ type: 'archive_relation', relation: 'agree' }), 'archive_missed'),
    ).toHaveLength(1);
    // Raté: le pupitre vide attend toujours, pas besoin d'y retourner.
    choose(view, send, ref('tableau-des-departs', 'premier'));
    send({ type: 'archive_confirm' });
    expect(
      of(send({ type: 'archive_relation', relation: 'agree' }), 'archive_linked'),
    ).toHaveLength(1);
  });

  it('seul au tutoriel, on passe de l’autre côté de la table', () => {
    const sim = siegeWith(content, { 'hautefonte.acte1.fiche-de-paie': 'ouvert' });
    sitAt(sim, 1, DESK_503);
    const view = (): ReturnType<typeof viewOf> => viewOf(sim, 1);
    const send = (intent: Parameters<typeof act>[2]): GameEvent[] => act(sim, 1, intent);
    choose(view, send, ref('fiche-de-paie', 'signature'));
    send({ type: 'archive_confirm' });
    send({ type: 'archive_side' });
    choose(view, send, ref('lettre-d-embauche', 'signature'));
    send({ type: 'archive_confirm' });
    expect(
      of(send({ type: 'archive_relation', relation: 'agree' }), 'archive_closed'),
    ).toHaveLength(1);
  });
});

describe('à deux machines, et le lendemain', () => {
  it('l’invité mène: il ouvre, valide d’abord et conclut chez les deux', () => {
    const sim = caseOpen(content);
    goToDesk(sim, 1, DESK_511);
    goToDesk(sim, 0, DESK_503);
    const bench = createBench(sim, content, FAST, 5);
    const [host, guest] = bench.sides;
    const heard: GameEvent[] = [];
    guest.onEvent = (event) => heard.push(event);
    const look = (p: PlayerIndex): NonNullable<ReturnType<typeof archiveView>> => {
      const world = bench.sides[p].world();
      const view = world === null ? null : archiveView({ content, world }, p);
      if (view === null) throw new Error(`joueur ${String(p)} sans pupitre`);
      return view;
    };
    for (const side of [guest, host]) {
      side.send({ type: 'act' });
      bench.run(300);
    }
    expect([look(1).desk, look(0).desk]).toEqual([0, 1]);
    const def = caseDef(content, CASE);
    for (const link of def.links) {
      bench.run(2500);
      const sides = sidesOf(def, link);
      for (const side of [guest, host]) {
        const send = (intent: Intent): void => {
          side.send(intent);
          bench.run(300);
        };
        choose(() => look(side.player), send, sides[look(side.player).desk]);
        send({ type: 'archive_confirm' });
      }
      expect(look(1).naming).toBe('theirs');
      host.send({ type: 'archive_relation', relation: link.relation });
      bench.run(300);
    }
    // La progression part au plus deux fois par seconde: la fin du dossier y arrive au tour suivant.
    bench.run(600);
    const world = guest.world();
    if (world === null) throw new Error('invité sans état');
    expect(isCaseClosed(world, CASE)).toBe(true);
    expect(of(heard, 'archive_linked')).toHaveLength(6);
    expect(boardPages({ content, world })[0]?.conclusion).toHaveLength(3);
    bench.dispose();
  }, 20_000);

  it('une sauvegarde au milieu reprend papiers, choix, ficelles et indice', () => {
    const sim = bothSeated(content);
    for (const id of links().slice(0, 3)) solve(sim, CASE, id);
    askHint(sim, 0);
    act(sim, 1, { type: 'archive_move', piece: 'nomenclature-des-trains', to: 'open' });
    wait(sim, 1);
    // Au pire moment: un choix validé d'un côté, l'autre en train de nommer la relation.
    choose(
      () => viewOf(sim, 0),
      (intent) => act(sim, 0, intent),
      ref('bordereau-du-controleur', 'train'),
    );
    act(sim, 0, { type: 'archive_confirm' });
    choose(
      () => viewOf(sim, 1),
      (intent) => act(sim, 1, intent),
      ref('nomenclature-des-trains', null),
    );
    act(sim, 1, { type: 'archive_confirm' });
    expect(stateOf(sim, CASE).naming).toBe(1);
    const back = resumed(sim);
    expect(stateOf(back, CASE)).toEqual(stateOf(sim, CASE));
    wait(back, 1);
    const named = act(back, 1, { type: 'archive_relation', relation: 'lack' });
    expect(of(named, 'archive_linked')[0]?.link).toBe('sans-titre');
    for (const id of links().slice(4)) solve(back, CASE, id);
    expect(isCaseClosed(back.world, CASE)).toBe(true);
  });

  it('s’éloigner libère la place et garde tout; la place prise se refuse à l’autre', () => {
    const sim = bothSeated(content);
    act(sim, 0, { type: 'archive_move', piece: 'carnet-du-lampiste', to: 'open' });
    const landing = content.places[HAUTEFONTE]?.map.points['palier-cinquieme'];
    Object.assign(sim.world.players[0].body, landing);
    wait(sim, 0.2);
    expect(archiveView(sim, 0)).toBeNull();
    goToDesk(sim, 0, DESK_503);
    expect(aimOf(sim, 0)).toMatchObject({ refusal: 'archive-desk-taken' });
    sitAt(sim, 0, DESK_511);
    expect(viewOf(sim, 0).open.map((p) => p.def.id)).toEqual(['carnet-du-lampiste']);
  });
});

describe('aide réglable, à son pupitre seulement', () => {
  it('à 25 % le champ clignote après 20 s d’hésitation, à 50 % la phrase vient aussi', () => {
    const sim = bothSeated(content);
    act(sim, 0, { type: 'set_assist', level: 'nudge' });
    act(sim, 0, { type: 'archive_move', piece: 'liste-du-directeur', to: 'open' });
    act(sim, 1, { type: 'archive_move', piece: 'tableau-des-departs', to: 'open' });
    wait(sim, 10);
    expect(viewOf(sim, 0).open[0]?.glow).toEqual([]);
    wait(sim, 11);
    expect(viewOf(sim, 0).open[0]?.glow).toEqual(['premier']);
    expect(viewOf(sim, 1).open[0]?.glow).toEqual([]);
    expect(viewOf(sim, 1).hint.text).toBeNull();
  });
});

describe('aide réglable, le grand coup de pouce', () => {
  it('à 50 % la phrase vient après 20 s, à ce pupitre seul, et s’efface au premier geste', () => {
    const sim = bothSeated(content);
    act(sim, 0, { type: 'set_assist', level: 'big' });
    wait(sim, 21);
    expect(viewOf(sim, 0).hint.text).toBe(caseDef(content, CASE).links[0]?.hint);
    expect(viewOf(sim, 1).hint.text).toBeNull();
    act(sim, 0, { type: 'archive_move', piece: 'liste-du-directeur', to: 'open' });
    expect(viewOf(sim, 0).hint.text).toBeNull();
  });
});

describe('les papiers voyagent', () => {
  it('envoyé, renvoyé, puis relié pupitres inversés; un choix posé tombe avec son papier', () => {
    const sim = bothSeated(content);
    const move = (p: PlayerIndex, piece: string, to: 'open' | 'tube'): GameEvent[] =>
      act(sim, p, { type: 'archive_move', piece, to });
    move(1, 'reglage-des-horloges', 'tube');
    wait(sim, 9);
    move(0, 'reglage-des-horloges', 'tube');
    wait(sim, 9);
    expect(viewOf(sim, 1).inbox.map((p) => [p.id, p.seconds])).toEqual([
      ['reglage-des-horloges', 0],
    ]);
    // Le tableau rejoint la liste, qui ne part pas: les deux papiers utiles au même pupitre.
    move(1, 'tableau-des-departs', 'tube');
    wait(sim, 9);
    askHint(sim, 0);
    wait(sim, ARCHIVES.hint.wait);
    askHint(sim, 0);
    expect(viewOf(sim, 0).hint.titles).toEqual(['Liste du directeur', 'Tableau des départs']);
    expect(viewOf(sim, 1).hint.titles).toEqual([]);
    // Pupitres inversés: le carnet va au 503, l'horloge vient au 511.
    move(0, 'carnet-du-lampiste', 'tube');
    move(1, 'reglage-des-horloges', 'tube');
    wait(sim, 9);
    const refs = [ref('reglage-des-horloges', 'silence-12'), ref('carnet-du-lampiste', 'passage')];
    const [mine, theirs] = refs;
    if (mine === undefined || theirs === undefined) throw new Error('vide');
    choose(
      () => viewOf(sim, 0),
      (intent) => act(sim, 0, intent),
      mine,
    );
    choose(
      () => viewOf(sim, 1),
      (intent) => act(sim, 1, intent),
      theirs,
    );
    act(sim, 0, { type: 'archive_confirm' });
    act(sim, 1, { type: 'archive_confirm' });
    expect(viewOf(sim, 1).naming).toBe('mine');
    // Son papier s'en va pendant que l'autre cherche le mot: plus rien à nommer.
    move(0, 'reglage-des-horloges', 'tube');
    expect(viewOf(sim, 1).naming).toBeNull();
    expect(viewOf(sim, 0).pick).toBeNull();
    const late = act(sim, 1, { type: 'archive_relation', relation: 'agree' });
    expect(late.filter((e) => e.type.startsWith('archive_'))).toEqual([]);
    wait(sim, 9);
    move(1, 'reglage-des-horloges', 'tube');
    wait(sim, 9);
    expect(of(attempt(sim, [mine, theirs], 'agree'), 'archive_linked')[0]?.link).toBe(
      'cinq-heures-douze',
    );
  });
});

describe('chaque paire juste a sa réponse', () => {
  const def = (): ReturnType<typeof caseDef> => caseDef(content, CASE);
  const verdict = (
    a: ArchiveRef,
    b: ArchiveRef,
    relation: 'agree' | 'contradict' | 'lack',
  ): ReturnType<typeof judge> =>
    judge(def(), archivesAt(content, HAUTEFONTE).pieces, [], a, b, relation);

  it('quatorze voyageurs avant le premier départ: la contradiction la plus directe est admise', () => {
    for (const field of ['train', 'voyageurs'])
      for (const other of [
        ref('tableau-des-departs', 'voie-9-bis'),
        ref('tableau-des-departs', 'premier'),
        ref('liste-du-directeur', 'premier'),
      ])
        expect(verdict(other, ref('bordereau-du-controleur', field), 'contradict')).toMatchObject({
          link: { id: 'tableau-muet' },
        });
  });

  it('aucune paire de même valeur, ni de la voie 9 bis, n’est dite « sans rapport »', () => {
    const { pieces } = archivesAt(content, HAUTEFONTE);
    const fields = def().pieces.flatMap(({ piece }) =>
      (pieces[piece]?.fields ?? []).map((f) => ({ ref: ref(piece, f.id), value: f.value })),
    );
    // Ce qui parle de la voie 9 bis ou du train de 5 h 12: chaque fiche nouvelle s'ajoute ici.
    const same = [
      'carnet-du-lampiste.passage',
      'reglage-des-horloges.silence-12',
      'visite-de-la-voie.rail',
      'visite-de-la-voie.usure',
      'objets-trouves.gant',
      'bordereau-du-controleur.train',
      'bordereau-du-controleur.voyageurs',
      'tableau-des-departs.voie-9-bis',
      'fiche-de-la-cote-17.valeur',
    ];
    const denied: string[] = [];
    let looked = 0;
    for (const a of fields)
      for (const b of fields) {
        if (a.ref.piece >= b.ref.piece) continue;
        const names = [a, b].map((f) => `${f.ref.piece}.${String(f.ref.field)}`);
        if (a.value !== b.value && !names.every((n) => same.includes(n))) continue;
        looked += 1;
        const got = verdict(a.ref, b.ref, a.value === b.value ? 'agree' : 'contradict');
        if ('why' in got && got.why === 'unrelated') denied.push(names.join(' + '));
      }
    expect(looked).toBeGreaterThan(30);
    expect(denied).toEqual([]);
  });

  it('les paires justes hors du chemin ont leur marginale', () => {
    for (const [a, b] of [
      [ref('reglage-des-horloges', 'silence-4'), ref('nomenclature-des-trains', 'n4')],
      [ref('reglage-des-horloges', 'silence-4'), ref('nomenclature-des-trains', 'h4')],
      [ref('liste-du-directeur', 'premier'), ref('fiche-de-la-cote-17', 'valeur')],
      [ref('bordereau-du-controleur', 'voyageurs'), ref('tableau-des-departs', null)],
      [ref('reglage-des-horloges', 'silence-12'), ref('tableau-des-departs', 'premier')],
      [ref('reclamation-du-cinquieme', 'heure'), ref('reglage-des-horloges', 'silence-12')],
    ] as const)
      for (const relation of ['agree', 'contradict', 'lack'] as const)
        expect(verdict(a, b, relation), `${a.piece} + ${b.piece}`).toMatchObject({ why: 'aside' });
  });

  it('la marginale dite est celle de la paire; « exact mais inutile » répond au reste', () => {
    const sim = bothSeated(content);
    const [miss] = of(
      attempt(
        sim,
        [ref('liste-du-directeur', 'premier'), ref('reglage-des-horloges', 'silence-4')],
        'contradict',
      ),
      'archive_missed',
    );
    expect(miss?.why).toBe('aside');
    expect(def().asides[miss?.line ?? -1]?.text).toContain('harengs');
    for (const id of links().slice(0, 2)) solve(sim, CASE, id);
    wait(sim, 3);
    const idle = attempt(
      sim,
      [ref('liste-du-directeur', 'premier'), ref('nomenclature-des-trains', 'h9')],
      'agree',
    );
    expect(of(idle, 'archive_missed')[0]?.why).toBe('idle');
  });

  it('le Tableau montre la paire que les joueurs ont reliée, avant et après la conclusion', () => {
    const sim = bothSeated(content);
    for (const id of links().slice(0, 2)) solve(sim, CASE, id);
    wait(sim, 3);
    const pair = [
      ref('carnet-du-lampiste', 'passage'),
      ref('nomenclature-des-trains', null),
    ] as const;
    expect(of(attempt(sim, pair, 'lack'), 'archive_linked')[0]).toMatchObject({
      link: 'sans-titre',
      way: 1,
    });
    const shown = (): readonly (string | null)[] =>
      boardPages(sim)[0]
        ?.threads.find((t) => t.id === 'sans-titre')
        ?.ends.map((e) => e.title) ?? [];
    expect(shown()).toEqual(['Carnet du lampiste', 'Nomenclature des trains']);
    for (const id of links()) if (!shownIds(sim).includes(id)) solve(sim, CASE, id);
    expect(isCaseClosed(sim.world, CASE)).toBe(true);
    expect(shown()).toEqual(['Carnet du lampiste', 'Nomenclature des trains']);
  });
});

describe('à l’écran', () => {
  it('chez l’invité, la fin d’un dossier se lit encore quand l’état l’a déjà retiré', () => {
    const memory = createReadingMemory();
    expect(memory.reads(CASE)).toBe(false);
    memory.see(CASE, 0.1);
    memory.see(null, 0.4);
    expect(memory.reads(CASE)).toBe(true);
    expect(memory.reads(LESSON)).toBe(false);
    memory.see(null, LATE_S);
    expect(memory.reads(CASE)).toBe(false);
  });

  it('dans la loupe, le curseur reste sur les détails: Espace n’envoie jamais le papier', () => {
    const sim = bothSeated(content);
    act(sim, 0, { type: 'archive_move', piece: 'carnet-du-lampiste', to: 'open' });
    const view = viewOf(sim, 0);
    let cursor = settleCursor(view, { zone: 'paper', piece: 'carnet-du-lampiste', row: '' });
    for (let i = 0; i < 9; i++) cursor = moveCursor(view, cursor, 'down', true);
    expect(cursor).toMatchObject({ row: 'huile' });
    // Ouverte depuis « Envoyer », elle revient au premier détail.
    expect(
      settleCursor(view, { zone: 'paper', piece: 'carnet-du-lampiste', row: SEND }, true),
    ).toMatchObject({ row: 'allumee' });
  });

  it('un rendez-vous du jour s’annonce au pupitre, et se tait une fois passé', () => {
    const sim = bothSeated(content);
    expect(nextMeeting(sim)).toBeNull();
    sim.world.minutes = 640;
    expect(nextMeeting(sim)).toMatchObject({ name: 'Midi pile', from: 720, inMinutes: 80 });
    sim.world.minutes = 725;
    expect(nextMeeting(sim)).toMatchObject({ inMinutes: 0, lastStart: 750 });
    sim.world.minutes = 751;
    expect(nextMeeting(sim)).toBeNull();
  });
});

describe('deux appuis à la fois', () => {
  it('la seconde demande d’aide n’entame pas l’indice du rapprochement suivant', () => {
    const sim = bothSeated(content);
    for (const seconds of [ARCHIVES.hint.wait, ARCHIVES.hint.wait, ARCHIVES.hint.rescueWait]) {
      askHint(sim, 0);
      wait(sim, seconds);
    }
    askHint(sim, 0);
    const stale = { type: 'archive_hint', links: 0, level: 3 } as const;
    const events = act(sim, 1, stale, stale);
    expect(of(events, 'archive_linked')).toHaveLength(1);
    expect(of(events, 'archive_hinted')).toEqual([]);
    expect(viewOf(sim, 0).hint.level).toBe(0);
  });
});

describe('la paie du lundi', () => {
  it('revient chaque lundi, pas deux fois la même semaine', () => {
    const sim = siegeWith(content, {
      'hautefonte.acte1.prudence-paie': 'fait',
      'hautefonte.acte1.paie': 'fait',
      'hautefonte.paie.versee': 'fait',
    });
    const paid = (): boolean => {
      const before = sim.world.players.map((p) => p.money);
      visitObject(sim, 1, 'siege-guichet-2');
      standAtCounter(sim, 1, 'siege-guichet-2');
      converse(sim, 1, '');
      const gain = sim.world.players.map((p, i) => p.money - (before[i] ?? 0));
      expect(gain[0]).toBe(gain[1]);
      return gain[0] === 3000;
    };
    // Mardi 9: payé ce jour-là. Lundi 15 est six jours après, lundi 22 treize.
    sim.world.common.day = 15;
    expect(paid()).toBe(false);
    sim.world.common.day = 22;
    expect(paid()).toBe(true);
    expect(paid()).toBe(false);
  });
});

describe('curseur au clavier seul', () => {
  it('atteint chaque champ, l’envoi, la chemise, et retombe toujours sur quelque chose', () => {
    const sim = bothSeated(content);
    for (const piece of ['reglage-des-horloges', 'tableau-des-departs'])
      act(sim, 1, { type: 'archive_move', piece, to: 'open' });
    const view = viewOf(sim, 1);
    const [first, second] = view.open.map((p) => p.def.id);
    let cursor = settleCursor(view, { zone: 'side', row: 0 });
    // Chemise vide: le curseur va au premier papier.
    expect(cursor).toMatchObject({ zone: 'paper', piece: first });
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      if (cursor.zone === 'paper') seen.push(cursor.row);
      cursor = moveCursor(view, cursor, 'down');
    }
    expect([...new Set(seen)]).toEqual(paperRows(view, first ?? ''));
    cursor = moveCursor(view, cursor, 'right');
    expect(cursor).toMatchObject({ zone: 'paper', piece: second });
    expect(settleCursor(view, { zone: 'paper', piece: 'parti', row: 'x' })).toMatchObject({
      piece: first,
    });
  });
});

describe('gabarits et contrôles', () => {
  const template = (name: string): Json =>
    JSON.parse(
      stripComments(
        readFileSync(
          path.join(import.meta.dirname, '../donnees/_gabarits', `${name}.jsonc`),
          'utf8',
        ),
      ),
    ) as Json;

  /** Un dossier factice: deux copies du gabarit de pièce et une du gabarit de dossier. */
  function withFake(edit: (file: Json) => void = () => undefined): Content {
    const base = `lieux/${HAUTEFONTE}/archives`;
    const file = {
      ...template('dossier-d-archives'),
      id: 'factice',
      keeper: 'corbiere',
      desks: [
        { object: DESK_511, name: 'ici' },
        { object: DESK_503, name: 'là-bas' },
      ],
    };
    edit(file);
    return loadContent({
      ...files,
      [`${base}/exemple-piece.json`]: template('piece-d-archives'),
      [`${base}/exemple-piece-2.json`]: { ...template('piece-d-archives'), id: 'exemple-piece-2' },
      [`${base}/factice.json`]: file,
    });
  }

  it('un dossier factice ajouté par ses seules fiches se joue jusqu’à son fait', () => {
    const own = withFake();
    const sim = siegeWith(own, {});
    sitAt(sim, 0, DESK_511);
    sitAt(sim, 1, DESK_503);
    expect(viewOf(sim, 0).def.id).toBe('factice');
    solve(sim, 'factice', 'meme-cle');
    expect(recall(sim.world, 'archives.factice')).toBe('fait');
  });

  it('une fiche fausse arrête le chargement: impasse, valeurs, papier inconnu', () => {
    const edited = (edit: (file: Json) => void) => () => withFake(edit);
    expect(
      edited((f) => {
        (f.pieces as Json[]).push({ piece: 'bon-d-huile', desk: 0, arrives: 0 });
        (f.links as Json[]).push({
          ...(f.links as Json[])[0],
          id: 'autre',
          ways: [
            {
              a: { piece: 'bon-d-huile', field: 'caisse' },
              b: { piece: 'exemple-piece-2', field: 'cle' },
            },
          ],
        });
      }),
    ).toThrow(/valeurs ne disent pas/);
    expect(
      edited((f) => {
        (f.pieces as Json[]).push({ piece: 'fiche-de-paie', desk: 0, arrives: 2 });
        (f.links as Json[])[0] = {
          ...(f.links as Json[])[0],
          ways: [
            {
              a: { piece: 'fiche-de-paie', field: 'caisse' },
              b: { piece: 'exemple-piece-2', field: 'cle' },
            },
          ],
          relation: 'contradict',
        };
      }),
    ).toThrow(/impasse/);
    expect(
      edited((f) => {
        (f.pieces as Json[])[0] = { piece: 'nulle-part', desk: 0, arrives: 0 };
      }),
    ).toThrow(/pièce inconnue/);
    // Deux rapprochements du même nom: le second ne s'établirait jamais.
    expect(
      edited((f) => {
        const [first] = f.links as Json[];
        (f.links as Json[]).push({ ...first });
      }),
    ).toThrow(/« meme-cle » en double/);
    // Un fait que rien n'écrit fermerait le dossier, et la quête qui l'attend, à jamais.
    expect(
      edited((f) => {
        f.when = [{ type: 'remembered', key: 'hautefonte.acte2.corbiere-consignes' }];
      }),
    ).toThrow(/factice\.json: condition impossible/);
  });
});

describe('durée d’un dossier', () => {
  it('un duo qui lit vraiment met 8 à 15 minutes (modèle de lecture et de conversation)', () => {
    const def = caseDef(content, CASE);
    const { pieces } = archivesAt(content, HAUTEFONTE);
    const words = (text: string): number => text.split(/\s+/).filter((w) => w !== '').length;
    const paper = (id: string): number => {
      const p = pieces[id];
      if (p === undefined) return 0;
      return words([p.from, p.title, p.date, ...p.lines, p.note ?? ''].join(' '));
    };
    // Lecture silencieuse à 180 mots/min (les deux à la fois), puis chacun raconte les siens à
    // l'autre à 150 mots/min, l'un après l'autre.
    let minutes = 0;
    for (let k = 0; k < def.links.length; k++) {
      const wave = def.pieces.filter((p) => p.arrives === k);
      const at = [0, 1].map((d) =>
        wave.filter((p) => p.desk === d).reduce((sum, p) => sum + paper(p.piece), 0),
      );
      minutes += Math.max(...at) / 180 + at.reduce((a, b) => a + b, 0) / 150;
    }
    // Le joueur à l'aveugle a tenté 10 essais pour 6 rapprochements; 15 à 25 s chacun pour se mettre
    // d'accord, viser, valider et nommer; la carte lue à voix haute.
    const cards =
      def.links.reduce((sum, l) => sum + words(l.fact), 0) + words(def.conclusion.join(' '));
    const slow = minutes * 1.25 + (def.links.length * (10 / 6) * 25) / 60 + cards / 120;
    const quick = minutes * 0.85 + (def.links.length * 1.3 * 15) / 60 + cards / 180;
    process.stdout.write(`durée estimée: ${quick.toFixed(1)} à ${slow.toFixed(1)} min\n`);
    expect(quick).toBeGreaterThan(8);
    expect(slow).toBeLessThan(15);
  });
});
