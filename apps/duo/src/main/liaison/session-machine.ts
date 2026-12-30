// Salon et partie, vus par la machine qui héberge (ADR 0007, point 4): machine à
// états pure. L'invité envoie des intentions, l'hôte répond par l'état complet
// numéroté. Les heures sont celles de l'horloge de l'hôte (millisecondes).

import { beat, playedUntil } from '../play-clock';

export type Seat = 'host' | 'guest';

export interface SalonGame {
  readonly id: string;
  readonly version: string;
  readonly saveChoice: 'continue' | 'new';
  /** Sauvegarde que l'hôte reprendrait (« Continuer »), pour l'affichage chez l'invité. */
  readonly save: { readonly label: string; readonly writtenAt: number } | null;
  /** Nombre de choix faits par l'hôte lui-même dans ce salon; absent: Duo 0.4, qui ne le dit pas. */
  readonly picked?: number | undefined;
}

/** Partie que le joueur avait sous les yeux en disant « C'est parti ». */
export interface SeenGame {
  readonly picked: number;
  readonly saveChoice: SalonGame['saveChoice'];
  readonly writtenAt: number | null;
}

export function seenGame(game: SalonGame): SeenGame {
  return {
    picked: game.picked ?? 0,
    saveChoice: game.saveChoice,
    writtenAt: game.save?.writtenAt ?? null,
  };
}

export interface SalonState {
  readonly game: SalonGame;
  readonly guestJoined: boolean;
  readonly ready: { readonly host: boolean; readonly guest: boolean };
  readonly countdownEndsAt: number | null;
}

export type MatchPhase = 'loading' | 'playing' | 'paused' | 'resuming';

export interface MatchState {
  readonly matchId: string;
  readonly seed: number;
  readonly game: SalonGame;
  readonly phase: MatchPhase;
  readonly loaded: { readonly host: boolean; readonly guest: boolean };
  readonly pausedBy: { readonly host: boolean; readonly guest: boolean };
  readonly resumeReady: { readonly host: boolean; readonly guest: boolean };
  readonly resumeEndsAt: number | null;
  readonly linkLost: boolean;
  /** Temps joué hors pauses, jusqu'à `playingSince`. */
  readonly playedMs: number;
  readonly playingSince: number | null;
  /** Dernier battement de l'hôte (veille de la machine); ignoré en face. */
  readonly beatAt?: number | undefined;
}

/** `save-refused`: la partie choisie n'a pas pu être reprise chez l'hôte, rien n'a commencé. */
export type EndReason =
  'stopped' | 'disconnect-stop' | 'crash' | 'load-failed' | 'save-refused' | 'end' | 'guest-gone';
export type StopReason = Exclude<EndReason, 'guest-gone'>;

/** Résumé fourni par le jeu de l'hôte à la fin (ADR 0005: `matchEnd`, `sessionEnd`). */
export interface EndSummary {
  readonly outcome: 'success' | 'failure' | 'draw' | 'win-host' | 'win-guest' | null;
  /** Jusqu'à trois statistiques, textes du jeu. */
  readonly stats: readonly { readonly label: string; readonly value: string }[];
  /**
   * Avancement déclaré par le jeu, de 0 à 1 (Duo 0.4). Facultatif sur la liaison: une
   * application plus ancienne ne l'envoie pas et l'ignore à la réception.
   */
  readonly progress?: number | undefined;
}

export interface MatchEnd {
  readonly matchId: string;
  readonly game: SalonGame;
  readonly reason: EndReason;
  readonly by: Seat | null;
  readonly durationMs: number;
  readonly summary: EndSummary | null;
}

export interface HostSession {
  readonly rev: number;
  readonly salon: SalonState | null;
  readonly match: MatchState | null;
  readonly lastEnd: MatchEnd | null;
}

export type SessionInput =
  | { readonly type: 'open'; readonly game: SalonGame }
  | { readonly type: 'close' }
  | {
      readonly type: 'select-save';
      readonly saveChoice: SalonGame['saveChoice'];
      readonly save: SalonGame['save'];
      /** Geste de l'hôte, et non d'un Duo qui suit une partie arrivée ou finie. */
      readonly picked?: boolean;
    }
  /** Le jeu de l'hôte a changé de version, salon ouvert. */
  | { readonly type: 'select-version'; readonly version: string }
  | { readonly type: 'join' }
  | { readonly type: 'leave' }
  | {
      readonly type: 'ready';
      readonly seat: Seat;
      readonly ready: boolean;
      /** Absent: Duo 0.4, qui ne le dit pas. */
      readonly seen?: SeenGame | undefined;
    }
  | { readonly type: 'loaded'; readonly seat: Seat }
  | { readonly type: 'pause'; readonly seat: Seat }
  | { readonly type: 'resume'; readonly seat: Seat }
  | {
      readonly type: 'stop';
      readonly seat: Seat;
      readonly reason: StopReason;
      readonly summary?: EndSummary | undefined;
    }
  | { readonly type: 'summary'; readonly matchId: string; readonly summary: EndSummary }
  | { readonly type: 'link'; readonly up: boolean }
  | { readonly type: 'guest-gone' }
  | { readonly type: 'tick' }
  /** L'hôte est éveillé: battement de la durée jouée. */
  | { readonly type: 'beat' };

export const COUNTDOWN_MS = 3000;

export interface SessionTools {
  readonly newMatchId: () => string;
  readonly newSeed: () => number;
}

export const EMPTY_SESSION: HostSession = { rev: 0, salon: null, match: null, lastEnd: null };

const BOTH_FALSE = { host: false, guest: false } as const;

function sameSeen(a: SeenGame, b: SeenGame): boolean {
  return a.picked === b.picked && a.saveChoice === b.saveChoice && a.writtenAt === b.writtenAt;
}

function freeze(match: MatchState, now: number): MatchState {
  return { ...match, playedMs: playedUntil(match, now), playingSince: null, beatAt: undefined };
}

function withSalonReady(salon: SalonState, ready: SalonState['ready'], now: number): SalonState {
  const bothReady = salon.guestJoined && ready.host && ready.guest;
  return {
    ...salon,
    ready,
    countdownEndsAt: bothReady ? (salon.countdownEndsAt ?? now + COUNTDOWN_MS) : null,
  };
}

function endMatch(
  state: HostSession,
  match: MatchState,
  reason: EndReason,
  by: Seat | null,
  now: number,
  summary: EndSummary | null = null,
): HostSession {
  return {
    ...state,
    match: null,
    lastEnd: {
      matchId: match.matchId,
      game: match.game,
      reason,
      by,
      durationMs: playedUntil(match, now),
      summary,
    },
  };
}

/** Applique une entrée; renvoie le même objet si rien ne change. */
function apply(
  state: HostSession,
  input: SessionInput,
  now: number,
  tools: SessionTools,
): HostSession {
  const { salon, match } = state;
  switch (input.type) {
    case 'open':
      if (match !== null) return state;
      return {
        ...state,
        lastEnd: null,
        salon: { game: input.game, guestJoined: false, ready: BOTH_FALSE, countdownEndsAt: null },
      };
    case 'close':
      if (salon === null) return state;
      return match === null
        ? { ...state, salon: null }
        : { ...endMatch(state, match, 'stopped', 'host', now), salon: null };
    case 'select-save':
      if (
        salon === null ||
        match !== null ||
        // Un geste de l'hôte compte toujours, même pour garder la partie déjà montrée.
        (input.picked !== true &&
          salon.game.saveChoice === input.saveChoice &&
          salon.game.save?.label === input.save?.label &&
          salon.game.save?.writtenAt === input.save?.writtenAt)
      ) {
        return state;
      }
      // Un nouveau choix remet les deux joueurs à « Pas encore » (UX 2.2).
      return {
        ...state,
        salon: {
          ...salon,
          game: {
            ...salon.game,
            saveChoice: input.saveChoice,
            save: input.save,
            picked: (salon.game.picked ?? 0) + (input.picked === true ? 1 : 0),
          },
          ready: BOTH_FALSE,
          countdownEndsAt: null,
        },
      };
    case 'select-version':
      if (salon === null || match !== null || salon.game.version === input.version) return state;
      return {
        ...state,
        salon: {
          ...salon,
          game: { ...salon.game, version: input.version },
          ready: BOTH_FALSE,
          countdownEndsAt: null,
        },
      };
    case 'join':
      if (salon === null || salon.guestJoined) return state;
      // Rejoindre vaut « C'est parti » (UX 2), sauf pour une partie que l'hôte a choisie avant: elle
      // n'est pas celle que l'invité s'attend à trouver.
      return {
        ...state,
        lastEnd: null,
        salon: withSalonReady(
          { ...salon, guestJoined: true },
          { host: salon.ready.host, guest: (salon.game.picked ?? 0) === 0 },
          now,
        ),
      };
    case 'leave':
      if (!salon?.guestJoined) return state;
      if (match !== null) {
        return {
          ...endMatch(state, match, 'stopped', 'guest', now),
          salon: { ...salon, guestJoined: false, ready: BOTH_FALSE, countdownEndsAt: null },
        };
      }
      return {
        ...state,
        salon: { ...salon, guestJoined: false, ready: BOTH_FALSE, countdownEndsAt: null },
      };
    case 'ready': {
      if (salon === null || match !== null) return state;
      if (input.seat === 'guest' && !salon.guestJoined) return state;
      if (salon.ready[input.seat] === input.ready) return state;
      // Croisé sur le réseau avec un changement de partie: ce oui était pour une autre.
      if (input.ready && input.seen !== undefined && !sameSeen(input.seen, seenGame(salon.game)))
        return state;
      return {
        ...state,
        salon: withSalonReady(salon, { ...salon.ready, [input.seat]: input.ready }, now),
      };
    }
    case 'loaded': {
      if (match?.phase !== 'loading' || match.loaded[input.seat]) return state;
      const loaded = { ...match.loaded, [input.seat]: true };
      const allLoaded = loaded.host && loaded.guest;
      return {
        ...state,
        match: {
          ...match,
          loaded,
          phase: allLoaded ? 'playing' : 'loading',
          playingSince: allLoaded ? now : null,
        },
      };
    }
    case 'pause': {
      if (match === null || match.phase === 'loading') return state;
      if (match.phase === 'paused' && match.pausedBy[input.seat]) return state;
      return {
        ...state,
        match: {
          ...freeze(match, now),
          phase: 'paused',
          pausedBy: {
            ...(match.phase === 'playing' ? BOTH_FALSE : match.pausedBy),
            [input.seat]: true,
          },
          resumeReady: { ...match.resumeReady, [input.seat]: false },
          resumeEndsAt: null,
        },
      };
    }
    case 'resume': {
      if (match?.phase !== 'paused' || match.linkLost || match.resumeReady[input.seat])
        return state;
      const resumeReady = { ...match.resumeReady, [input.seat]: true };
      const both = resumeReady.host && resumeReady.guest;
      return {
        ...state,
        match: {
          ...match,
          resumeReady,
          phase: both ? 'resuming' : 'paused',
          resumeEndsAt: both ? now + COUNTDOWN_MS : null,
        },
      };
    }
    case 'summary':
      // Résumé arrivé après l'arrêt (séance arrêtée par la plateforme): il complète la fin sans
      // en remplacer un déjà donné par le jeu (fin de partie ou fin de démo).
      if (state.lastEnd?.matchId !== input.matchId || state.lastEnd.summary !== null) return state;
      return { ...state, lastEnd: { ...state.lastEnd, summary: input.summary } };
    case 'stop':
      if (match === null) return state;
      return {
        ...endMatch(state, match, input.reason, input.seat, now, input.summary ?? null),
        salon: salon === null ? null : { ...salon, ready: BOTH_FALSE, countdownEndsAt: null },
      };
    case 'link':
      if (input.up) {
        return match?.linkLost === true
          ? { ...state, match: { ...match, linkLost: false } }
          : state;
      }
      if (match !== null) {
        if (match.phase === 'loading') {
          return {
            ...endMatch(state, match, 'load-failed', null, now),
            salon: salon === null ? null : { ...salon, ready: BOTH_FALSE, countdownEndsAt: null },
          };
        }
        return {
          ...state,
          match: {
            ...freeze(match, now),
            phase: 'paused',
            linkLost: true,
            resumeReady: BOTH_FALSE,
            resumeEndsAt: null,
          },
        };
      }
      if (salon?.guestJoined === true) {
        return { ...state, salon: { ...salon, ready: BOTH_FALSE, countdownEndsAt: null } };
      }
      return state;
    case 'guest-gone': {
      const left =
        salon === null
          ? null
          : { ...salon, guestJoined: false, ready: BOTH_FALSE, countdownEndsAt: null };
      if (match !== null)
        return { ...endMatch(state, match, 'guest-gone', 'guest', now), salon: left };
      return left === salon ? state : { ...state, salon: left };
    }
    case 'beat':
      return match === null ? state : { ...state, match: beat(match, now) };
    case 'tick':
      if (match?.phase === 'resuming' && match.resumeEndsAt !== null && now >= match.resumeEndsAt) {
        return {
          ...state,
          match: {
            ...match,
            phase: 'playing',
            pausedBy: BOTH_FALSE,
            resumeReady: BOTH_FALSE,
            resumeEndsAt: null,
            playingSince: now,
          },
        };
      }
      if (
        match === null &&
        salon !== null &&
        salon.countdownEndsAt !== null &&
        now >= salon.countdownEndsAt
      ) {
        return {
          ...state,
          lastEnd: null,
          salon: { ...salon, ready: BOTH_FALSE, countdownEndsAt: null },
          match: {
            matchId: tools.newMatchId(),
            seed: tools.newSeed(),
            game: salon.game,
            phase: 'loading',
            loaded: BOTH_FALSE,
            pausedBy: BOTH_FALSE,
            resumeReady: BOTH_FALSE,
            resumeEndsAt: null,
            linkLost: false,
            playedMs: 0,
            playingSince: null,
          },
        };
      }
      return state;
  }
}

export function reduceSession(
  state: HostSession,
  input: SessionInput,
  now: number,
  tools: SessionTools,
): HostSession {
  const next = apply(state, input, now, tools);
  return next === state ? state : { ...next, rev: state.rev + 1 };
}

/** Prochaine échéance à surveiller (décompte du salon ou de la reprise), ou `null`. */
export function nextDeadline(state: HostSession): number | null {
  if (state.match?.phase === 'resuming') return state.match.resumeEndsAt;
  if (state.match === null && state.salon !== null) return state.salon.countdownEndsAt;
  return null;
}

/** Transpose les heures de l'hôte en durées restantes, pour l'envoi à l'autre machine. */
export function toWire(state: HostSession, now: number): HostSession {
  const shift = (at: number | null): number | null => (at === null ? null : at - now);
  return {
    ...state,
    salon:
      state.salon === null
        ? null
        : { ...state.salon, countdownEndsAt: shift(state.salon.countdownEndsAt) },
    match:
      state.match === null
        ? null
        : {
            ...state.match,
            resumeEndsAt: shift(state.match.resumeEndsAt),
            playingSince: shift(state.match.playingSince),
          },
  };
}

/** Inverse de `toWire`, avec l'horloge de la machine qui reçoit. */
export function fromWire(state: HostSession, now: number): HostSession {
  const shift = (remaining: number | null): number | null =>
    remaining === null ? null : now + remaining;
  return {
    ...state,
    salon:
      state.salon === null
        ? null
        : { ...state.salon, countdownEndsAt: shift(state.salon.countdownEndsAt) },
    match:
      state.match === null
        ? null
        : {
            ...state.match,
            resumeEndsAt: shift(state.match.resumeEndsAt),
            playingSince: shift(state.match.playingSince),
          },
  };
}
