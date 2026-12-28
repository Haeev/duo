/**
 * Son d'ouverture et de fermeture du carnet et d'un rangement (son.md, section des actions). Le
 * rangement s'ouvre par un événement (`store_opened`) qui joue déjà son bois: l'interface ne dit
 * que sa fermeture, qui n'a pas d'événement. Pur, testé.
 */
export type NotebookState = 'closed' | 'notebook' | 'store';

/** Le signal à jouer quand on passe d'un état à l'autre, `null`: aucun. */
export function notebookCue(before: NotebookState, after: NotebookState): string | null {
  if (before === after) return null;
  if (after === 'notebook') return 'carnet-ouvre';
  if (after === 'store') return null;
  return before === 'store' ? 'rangement-ferme' : 'carnet-ferme';
}
