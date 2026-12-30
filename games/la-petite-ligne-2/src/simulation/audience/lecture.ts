/**
 * Ce que chaque poste a le droit de voir: l'écran et les robots ne lisent l'audience que par ici.
 * La barre n'a ni la feuille des sièges ni les papiers entiers; le dossier n'a ni les questions ni
 * les visages.
 */
import { onTable, spotOf, type Body, type Hearing, type Speech, type Spot } from './moteur';
import { ATTENTION } from './reglages';

/** Un papier vu de la barre: son nom et la ligne montrée, rien d'autre. */
export interface ShownPaper {
  readonly name: string;
  readonly line: string;
}
export type Pose = 'calme' | 'ecoute' | 'lasse' | 'ferme';

export interface BarreView {
  readonly post: 'barre';
  readonly body: Body;
  readonly spot: Spot | null;
  readonly seats: readonly {
    readonly name: string;
    readonly pose: Pose;
    readonly gesture: string;
    /** La question en cours, `null` s'il n'attend rien. */
    readonly ask: string | null;
    readonly speech: Speech | null;
  }[];
  readonly held: ShownPaper | null;
  readonly wicket: ShownPaper | null;
}
export interface DossierView {
  readonly post: 'dossier';
  readonly body: Body;
  readonly spot: Spot | null;
  /** La feuille du siège derrière lequel on se tient; `''`: rien d'écrit. */
  readonly note: { readonly seat: number; readonly text: string } | null;
  readonly papers: readonly { readonly name: string; readonly here: boolean }[];
  readonly held: {
    readonly paper: number;
    readonly name: string;
    readonly lines: readonly string[];
    readonly line: number;
  } | null;
  readonly wicket: string | null;
}

export function barreView(hearing: Hearing): BarreView {
  const shown = (held: Hearing['wicket']): ShownPaper | null => {
    const paper = held === null ? undefined : hearing.sheet.papers[held.paper];
    if (held === null || paper === undefined) return null;
    return { name: paper.name, line: paper.lines[held.line]?.text ?? '' };
  };
  return {
    post: 'barre',
    body: hearing.bodies.barre,
    spot: spotOf(hearing, 'barre'),
    seats: hearing.sheet.seats.map((seat, i) => {
      const open = hearing.open.find((q) => q.seat === i);
      const patience = hearing.rules.patience;
      const weary = patience !== null && (open?.attention ?? patience) < patience * ATTENTION.weary;
      const last = hearing.closed.filter((c) => c.seat === i).at(-1);
      const pose: Pose =
        open !== undefined ? (weary ? 'lasse' : 'ecoute') : last?.won === false ? 'ferme' : 'calme';
      const gesture =
        pose === 'lasse' ? seat.poses[1] : pose === 'ferme' ? seat.poses[2] : seat.poses[0];
      return {
        name: seat.name,
        pose,
        gesture,
        ask: open?.question.ask ?? null,
        speech: hearing.speech[i] ?? null,
      };
    }),
    held: shown(hearing.held.barre),
    wicket: shown(hearing.wicket),
  };
}

export function dossierView(hearing: Hearing): DossierView {
  const spot = spotOf(hearing, 'dossier');
  const held = hearing.held.dossier;
  const paper = held === null ? undefined : hearing.sheet.papers[held.paper];
  return {
    post: 'dossier',
    body: hearing.bodies.dossier,
    spot,
    note:
      spot?.kind === 'seat'
        ? {
            seat: spot.seat,
            text: hearing.open.find((q) => q.seat === spot.seat)?.question.note ?? '',
          }
        : null,
    papers: hearing.sheet.papers.map((p, i) => ({ name: p.name, here: onTable(hearing, i) })),
    held:
      held === null || paper === undefined
        ? null
        : {
            paper: held.paper,
            name: paper.name,
            lines: paper.lines.map((l) => l.text),
            line: held.line,
          },
    wicket:
      hearing.wicket === null ? null : (hearing.sheet.papers[hearing.wicket.paper]?.name ?? null),
  };
}
