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
import {
  lessonStep,
  moveCursor,
  paperRows,
  settleCursor,
} from '../src/interface/rapprochements/curseur';
import { hasBoard } from '../src/interface/carnet/enquete';
import { aimOf } from '../src/simulation/briques/visee';
import type { Intent } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import {
  archivesAt,
  archiveView,
  boardPages,
  isCaseClosed,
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
    for (const id of links()) solve(sim, CASE, id);
    expect(isCaseClosed(sim.world, CASE)).toBe(true);
    expect(sim.world.places[HAUTEFONTE]?.archives).toBeUndefined();
    wait(sim, 0.5);
    expect(sim.world.progress.quests['la-caisse-512-d']?.done).toBe(true);
    expect(recall(sim.world, 'hautefonte.acte2.inventaire')).toBe('fait');
    // Le Tableau garde les deux dossiers, conclusion comprise, chez l'un comme chez l'autre.
    const pages = boardPages(sim);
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
        expect(view.partner).not.toHaveProperty('pick');
      }
    }
    expect(checked).toBeGreaterThan(20);
  });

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
    const miss = attempt(sim, [train, ref('nomenclature-des-trains', 'n9')], 'lack');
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
});

describe('aucune impasse', () => {
  it('trois indices gradués, puis l’archiviste s’en charge, jusqu’à la conclusion', () => {
    const sim = bothSeated(content);
    const ask = (p: PlayerIndex): GameEvent[] => act(sim, p, { type: 'archive_hint' });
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
    const rescued = of(ask(0), 'archive_linked');
    expect(rescued).toEqual([
      { type: 'archive_linked', case: CASE, link: 'premier-depart', helped: true },
    ]);
    // Rien que des indices, joueur 1: le dossier entier se conclut, récompense comprise.
    for (let i = 0; i < 40 && !isCaseClosed(sim.world, CASE); i++) {
      ask(1);
      wait(sim, ARCHIVES.hint.wait);
    }
    expect(isCaseClosed(sim.world, CASE)).toBe(true);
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
    act(sim, 0, { type: 'archive_hint' });
    act(sim, 1, { type: 'archive_move', piece: 'nomenclature-des-trains', to: 'open' });
    wait(sim, 1);
    const back = resumed(sim);
    expect(stateOf(back, CASE)).toEqual(stateOf(sim, CASE));
    wait(back, 1);
    for (const id of links().slice(3)) solve(back, CASE, id);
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
          a: [{ piece: 'bon-d-huile', field: 'caisse' }],
        });
      }),
    ).toThrow(/valeurs ne disent pas/);
    expect(
      edited((f) => {
        (f.pieces as Json[]).push({ piece: 'fiche-de-paie', desk: 0, arrives: 2 });
        (f.links as Json[])[0] = {
          ...(f.links as Json[])[0],
          a: [{ piece: 'fiche-de-paie', field: 'caisse' }],
          relation: 'contradict',
        };
      }),
    ).toThrow(/impasse/);
    expect(
      edited((f) => {
        (f.pieces as Json[])[0] = { piece: 'nulle-part', desk: 0, arrives: 0 };
      }),
    ).toThrow(/pièce inconnue/);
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
