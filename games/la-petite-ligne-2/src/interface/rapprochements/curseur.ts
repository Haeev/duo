/** Curseur de l'écran des papiers: pur, local à chaque machine, atteint tout au clavier seul. */
import type { ArchiveView } from '../../simulation/rapprochements/lecture';
import type { ARCHIVE_TEXTS } from './textes';

type LessonStep = keyof typeof ARCHIVE_TEXTS.lesson;

/** Ligne « envoyer » au bas d'un papier. */
export const SEND = '>';

/** Où est le curseur: la colonne de gauche (chemise puis courrier), ou un papier et sa ligne. */
export type Cursor =
  | { readonly zone: 'side'; readonly row: number }
  | { readonly zone: 'paper'; readonly piece: string; readonly row: string };

export type Move = 'left' | 'right' | 'up' | 'down';

export const sideIds = (view: ArchiveView): string[] => [
  ...view.pile.map((p) => p.id),
  ...view.inbox.map((p) => p.id),
];

/** Lignes d'un papier ouvert: ses champs dans l'ordre du texte, puis « envoyer » s'il peut partir. */
export function paperRows(view: ArchiveView, piece: string, zoomed = false): string[] {
  const def = view.open.find((p) => p.def.id === piece)?.def;
  if (def === undefined) return [];
  const order = def.lines.flatMap((l) => [...l.matchAll(/\{([^}]*)\}/g)].map((m) => m[1] ?? ''));
  // La loupe ne montre que le papier: rien à envoyer de là.
  return def.onSite || zoomed ? order : [...order, SEND];
}

/** Ramène le curseur sur quelque chose qui existe (un papier parti, une chemise vidée). */
export function settleCursor(view: ArchiveView, cursor: Cursor, zoomed = false): Cursor {
  if (cursor.zone === 'paper') {
    const rows = paperRows(view, cursor.piece, zoomed);
    if (rows.includes(cursor.row)) return cursor;
    const first = view.open[0]?.def.id;
    const piece = rows.length > 0 ? cursor.piece : first;
    if (piece !== undefined)
      return { zone: 'paper', piece, row: paperRows(view, piece)[0] ?? SEND };
    return { zone: 'side', row: 0 };
  }
  const count = sideIds(view).length;
  if (count === 0 && view.open[0] !== undefined)
    return settleCursor(view, { zone: 'paper', piece: view.open[0].def.id, row: '' });
  return { zone: 'side', row: Math.max(0, Math.min(count - 1, cursor.row)) };
}

/** Q et D changent de colonne (chemise, papier de gauche, papier de droite), Z et S de ligne. */
export function moveCursor(view: ArchiveView, cursor: Cursor, move: Move, zoomed = false): Cursor {
  if (move === 'up' || move === 'down') {
    const step = move === 'up' ? -1 : 1;
    if (cursor.zone === 'side') return settleCursor(view, { zone: 'side', row: cursor.row + step });
    const rows = paperRows(view, cursor.piece, zoomed);
    const at = Math.max(0, Math.min(rows.length - 1, rows.indexOf(cursor.row) + step));
    return { ...cursor, row: rows[at] ?? cursor.row };
  }
  const columns = [null, ...view.open.map((p) => p.def.id)];
  const at = cursor.zone === 'side' ? 0 : columns.indexOf(cursor.piece);
  const next = columns[at + (move === 'left' ? -1 : 1)];
  if (next === undefined) return cursor;
  return settleCursor(
    view,
    next === null ? { zone: 'side', row: 0 } : { zone: 'paper', piece: next, row: '' },
  );
}

/** Ce que l'écran conseille au tout premier dossier, selon où l'on en est. */
export function lessonStep(view: ArchiveView): LessonStep {
  if (view.naming === 'mine') return 'naming';
  if (view.ready) return 'ready';
  if (view.pick !== null) return 'picked';
  if (view.open.length === 0) return 'open';
  if (view.partner.player !== null) return 'read';
  return view.sameTable ? 'alone' : 'aloneAway';
}
