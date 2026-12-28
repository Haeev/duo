/**
 * Lecture pure des dossiers d'archives, la même chez l'hôte et chez l'invité. `archiveView` est la
 * seule porte de l'interface: elle ne rend que ce que le pupitre de CE joueur a sous les yeux. De
 * l'autre pupitre, on sait qu'un choix est fait, jamais lequel; le reste se dit à voix haute.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type {
  ArchiveCaseDef,
  ArchiveContent,
  ArchiveLinkDef,
  ArchivePieceDef,
  ArchiveRef,
  Relation,
} from '../../donnees/schemas/rapprochements';
import type { DeepReadonly, ReadonlyWorld } from '../../etat/monde';
import type { ArchiveState, DeskIndex } from '../../etat/rapprochements';
import { assistFactor } from '../aide/index';
import { SIM_HZ } from '../noyau/constantes';
import { evaluateAll } from '../regles/conditions';
import { recall } from '../regles/memoire';
import type { ArchiveMiss } from './evenements';
import { ARCHIVES } from './reglages';

export interface ArchiveLook {
  readonly content: Content;
  readonly world: ReadonlyWorld;
}
export type ReadonlyArchive = DeepReadonly<ArchiveState>;

const NONE: ArchiveContent = { cases: {}, pieces: {} };

export function archivesAt(content: Content, place: string): ArchiveContent {
  return content.book.archives[place] ?? NONE;
}

export function caseKey(id: string): string {
  return `${ARCHIVES.memory.head}.${id}`;
}

export function isCaseClosed(world: ReadonlyWorld, id: string): boolean {
  return recall(world, caseKey(id))?.v === ARCHIVES.memory.done;
}

/** Dossiers du lieu courant que l'on peut ouvrir ou reprendre. */
export function openCases(look: ArchiveLook): readonly ArchiveCaseDef[] {
  const { cases } = archivesAt(look.content, look.world.common.place);
  return Object.values(cases).filter(
    (def) => !isCaseClosed(look.world, def.id) && evaluateAll({ ...look, actor: null }, def.when),
  );
}

export interface Seat {
  readonly def: ArchiveCaseDef;
  readonly state: ReadonlyArchive;
  readonly desk: DeskIndex;
}

/** Le dossier et le pupitre où ce joueur est installé, `null` ailleurs. */
export function seatOf(look: ArchiveLook, player: PlayerIndex): Seat | null {
  const placeId = look.world.common.place;
  const states = look.world.places[placeId]?.archives;
  if (states === undefined) return null;
  const { cases } = archivesAt(look.content, placeId);
  for (const [id, state] of Object.entries(states)) {
    const def = cases[id];
    if (def === undefined) continue;
    for (const desk of [0, 1] as const)
      if (state.desks[desk].player === player) return { def, state, desk };
  }
  return null;
}

/** Rapprochements qui restent à faire et dont tous les papiers sont arrivés. */
export function pendingLinks(
  def: ArchiveCaseDef,
  state: Pick<ReadonlyArchive, 'links' | 'papers'>,
): readonly ArchiveLinkDef[] {
  const here = new Set(state.papers.map((p) => p.id));
  const reachable = (side: readonly ArchiveRef[]): boolean => side.some((r) => here.has(r.piece));
  return def.links.filter((l) => !state.links.includes(l.id) && reachable(l.a) && reachable(l.b));
}

const same = (a: ArchiveRef, b: ArchiveRef): boolean => a.piece === b.piece && a.field === b.field;
const onSide = (side: readonly ArchiveRef[], ref: ArchiveRef): boolean =>
  side.some((r) => same(r, ref));

export type Verdict =
  { readonly link: ArchiveLinkDef } | { readonly why: ArchiveMiss; readonly aside?: number };

/** Compare deux choix et la relation nommée. L'ordre des pupitres ne compte pas. */
export function judge(
  def: ArchiveCaseDef,
  pieces: ArchiveContent['pieces'],
  found: readonly string[],
  one: ArchiveRef,
  two: ArchiveRef,
  relation: Relation,
): Verdict {
  const pairs = [
    [one, two],
    [two, one],
  ] as const;
  const matching = def.links.filter((l) =>
    pairs.some(([a, b]) => onSide(l.a, a) && onSide(l.b, b)),
  );
  const fresh = matching.filter((l) => !found.includes(l.id));
  const exact = fresh.find((l) => l.relation === relation);
  if (exact !== undefined) return { link: exact };
  if (fresh.length > 0) return { why: 'relation' };
  if (matching.length > 0) return { why: 'known' };
  // Le bon papier, montré par un champ alors que c'est son silence entier qui parle.
  const whole = (ref: ArchiveRef): ArchiveRef => ({ piece: ref.piece, field: null });
  const nearly = def.links.some(
    (l) =>
      !found.includes(l.id) &&
      l.relation === 'lack' &&
      pairs.some(
        ([a, b]) =>
          (onSide(l.a, a) && onSide(l.b, whole(b))) || (onSide(l.a, whole(a)) && onSide(l.b, b)),
      ),
  );
  if (nearly) return { why: 'whole' };
  const aside = def.asides.findIndex((s) => pairs.some(([a, b]) => same(s.a, a) && same(s.b, b)));
  if (aside >= 0) return { why: 'aside', aside };
  const field = (ref: ArchiveRef): ArchivePieceDef['fields'][number] | undefined =>
    pieces[ref.piece]?.fields.find((f) => f.id === ref.field);
  const [f, g] = [field(one), field(two)];
  if (relation === 'agree' && f !== undefined && f.kind === g?.kind && f.value === g.value)
    return { why: 'idle' };
  return { why: 'unrelated' };
}

/** Pourquoi ce papier ne peut pas aller là, `null`: il y va. */
export function moveRefusal(
  look: ArchiveLook,
  seat: Seat,
  piece: string,
  to: 'open' | 'pile' | 'tube',
): string | null {
  const paper = seat.state.papers.find((p) => p.id === piece);
  if (paper?.desk !== seat.desk) return 'gone';
  if (paper.at === 'tube' && paper.until > look.world.tick) return 'archive-on-the-way';
  if (to === 'open') {
    const open = seat.state.papers.filter((p) => p.desk === seat.desk && p.at === 'open');
    return paper.at !== 'open' && open.length >= ARCHIVES.capacity ? 'archive-desk-full' : null;
  }
  if (to === 'tube') {
    const def = archivesAt(look.content, look.world.common.place).pieces[piece];
    return def?.onSite === false ? null : 'archive-on-site';
  }
  return null;
}

export interface PaperView {
  readonly def: ArchivePieceDef;
  /** Champs que l'aide désigne. */
  readonly glow: readonly string[];
  /** L'aide désigne le papier entier. */
  readonly glowWhole: boolean;
}

/** Un rapprochement établi: les deux côtés sont désormais connus de tous. */
export interface ThreadView {
  readonly id: string;
  readonly relation: Relation;
  readonly thread: string;
  readonly fact: string;
  readonly ends: readonly [ThreadEnd, ThreadEnd];
}
export interface ThreadEnd {
  readonly title: string;
  readonly look: ArchivePieceDef['look'];
  /** Le champ relié, `null`: le papier entier. */
  readonly text: string | null;
}

export interface HintView {
  readonly level: number;
  /** Phrase du premier niveau (ou de l'aide écrite), `null`: aucun indice en cours. */
  readonly text: string | null;
  /** Deuxième niveau: ceux de MES papiers qu'il faut regarder. */
  readonly titles: readonly string[];
  /** Secondes avant de pouvoir demander la suite. */
  readonly wait: number;
  /** La prochaine demande fait faire le rapprochement par l'archiviste. */
  readonly rescue: boolean;
}

export interface ArchiveView {
  readonly def: Pick<ArchiveCaseDef, 'id' | 'title' | 'question' | 'keeper' | 'lesson'>;
  readonly carrier: string;
  readonly desk: DeskIndex;
  readonly deskNames: readonly [string, string];
  /** Les deux pupitres sont les deux côtés d'une même table. */
  readonly sameTable: boolean;
  readonly pile: readonly { readonly id: string; readonly title: string }[];
  readonly open: readonly PaperView[];
  /** Arrivés ou en chemin vers moi; `seconds` à 0: à prendre. */
  readonly inbox: readonly {
    readonly id: string;
    readonly title: string;
    readonly seconds: number;
  }[];
  /** Papiers que j'ai envoyés et qui n'ont pas encore été pris. */
  readonly leaving: number;
  readonly pick: ArchiveRef | null;
  readonly ready: boolean;
  /** Qui nomme la relation: moi, l'autre, ou personne. */
  readonly naming: 'mine' | 'theirs' | null;
  readonly partner: {
    readonly player: PlayerIndex | null;
    readonly picked: boolean;
    readonly ready: boolean;
  };
  readonly threads: readonly ThreadView[];
  readonly total: number;
  readonly hint: HintView;
}

/** Les rapprochements établis d'un dossier, pour le Tableau. */
export function threadsOf(
  archives: ArchiveContent,
  def: ArchiveCaseDef,
  found: readonly string[],
): readonly ThreadView[] {
  const end = (side: readonly ArchiveRef[]): ThreadEnd => {
    const ref = side[0];
    const piece = ref === undefined ? undefined : archives.pieces[ref.piece];
    return {
      title: piece?.title ?? '',
      look: piece?.look ?? 'card',
      text: piece?.fields.find((f) => f.id === ref?.field)?.text ?? null,
    };
  };
  return found.flatMap((id) => {
    const link = def.links.find((l) => l.id === id);
    if (link === undefined) return [];
    const { relation, thread, fact } = link;
    return [{ id, relation, thread, fact, ends: [end(link.a), end(link.b)] as const }];
  });
}

const secondsUntil = (tick: number, until: number): number =>
  Math.max(0, Math.ceil((until - tick) / SIM_HZ));

function hintView(
  look: ArchiveLook,
  player: PlayerIndex,
  seat: Seat,
): HintView & {
  readonly refs: readonly ArchiveRef[];
} {
  const { def, state, desk } = seat;
  const { tick } = look.world;
  const next = pendingLinks(def, state)[0];
  const { level, since } = state.hint;
  const factor = assistFactor(look.world, player);
  const hesitates = tick - state.desks[desk].since > ARCHIVES.assist.hesitation * SIM_HZ;
  const written = level >= 1 || (hesitates && factor >= ARCHIVES.assist.write);
  const glowing = level >= ARCHIVES.hint.levels || (hesitates && factor >= ARCHIVES.assist.blink);
  const mine = new Set(state.papers.filter((p) => p.desk === desk).map((p) => p.id));
  const refs = [next?.a[0], next?.b[0]].filter(
    (r): r is ArchiveRef => r !== undefined && mine.has(r.piece),
  );
  const { pieces } = archivesAt(look.content, look.world.common.place);
  return {
    level,
    text: written ? (next?.hint ?? null) : null,
    titles: level >= 2 ? [...new Set(refs.map((r) => pieces[r.piece]?.title ?? ''))] : [],
    wait: level === 0 ? 0 : secondsUntil(tick, since + ARCHIVES.hint.wait * SIM_HZ),
    rescue: level >= ARCHIVES.hint.levels,
    refs: glowing ? refs : [],
  };
}

/** Ce que voit ce joueur à son pupitre, `null` s'il n'y est pas. */
export function archiveView(look: ArchiveLook, player: PlayerIndex): ArchiveView | null {
  const seat = seatOf(look, player);
  if (seat === null) return null;
  const { def, state, desk } = seat;
  const { tick } = look.world;
  const archives = archivesAt(look.content, look.world.common.place);
  const other: DeskIndex = desk === 0 ? 1 : 0;
  const title = (id: string): string => archives.pieces[id]?.title ?? '';
  const mine = state.papers.filter((p) => p.desk === desk);
  const { refs, ...hint } = hintView(look, player, seat);
  const partner = state.desks[other];
  return {
    def: {
      id: def.id,
      title: def.title,
      question: def.question,
      keeper: def.keeper,
      lesson: def.lesson,
    },
    carrier: def.carrier.name,
    desk,
    deskNames: [def.desks[0].name, def.desks[1].name],
    sameTable: def.desks[0].object === def.desks[1].object,
    pile: mine.filter((p) => p.at === 'pile').map((p) => ({ id: p.id, title: title(p.id) })),
    open: mine.flatMap((p) => {
      const piece = archives.pieces[p.id];
      if (p.at !== 'open' || piece === undefined) return [];
      const pointed = refs.filter((r) => r.piece === p.id);
      return [
        {
          def: piece,
          glow: pointed.flatMap((r) => (r.field === null ? [] : [r.field])),
          glowWhole: pointed.some((r) => r.field === null),
        },
      ];
    }),
    inbox: mine
      .filter((p) => p.at === 'tube')
      .map((p) => ({ id: p.id, title: title(p.id), seconds: secondsUntil(tick, p.until) })),
    leaving: state.papers.filter((p) => p.desk === other && p.at === 'tube').length,
    pick: state.desks[desk].pick,
    ready: state.desks[desk].ready,
    naming: state.naming === null ? null : state.naming === desk ? 'mine' : 'theirs',
    partner: {
      player: partner.player,
      picked: partner.pick !== null,
      ready: partner.ready,
    },
    threads: threadsOf(archives, def, state.links),
    total: def.links.length,
    hint,
  };
}

/** Une page du Tableau: un dossier conclu, ou en cours, et ce qui y est relié. */
export interface BoardPage {
  readonly id: string;
  readonly title: string;
  readonly question: string;
  readonly closed: boolean;
  readonly total: number;
  readonly threads: readonly ThreadView[];
  /** Vide tant que le dossier n'est pas conclu. */
  readonly conclusion: readonly string[];
}

/** Le Tableau du lieu courant: les dossiers entamés puis conclus, dans l'ordre des fiches. */
export function boardPages(look: ArchiveLook): readonly BoardPage[] {
  const placeId = look.world.common.place;
  const archives = archivesAt(look.content, placeId);
  return Object.values(archives.cases).flatMap((def) => {
    const closed = isCaseClosed(look.world, def.id);
    const state = look.world.places[placeId]?.archives?.[def.id];
    if (!closed && state === undefined) return [];
    const found = closed ? def.links.map((l) => l.id) : (state?.links ?? []);
    return [
      {
        id: def.id,
        title: def.title,
        question: def.question,
        closed,
        total: def.links.length,
        threads: threadsOf(archives, def, found),
        conclusion: closed ? def.conclusion : [],
      },
    ];
  });
}
