// Chef d'orchestre du processus principal: tient l'état publié à la vue
// plateforme, traite ses intentions, suit la liaison et pilote l'hébergement du
// jeu. Les règles du salon vivent dans la liaison (l'hôte fait autorité); ici,
// on projette et on réconcilie.
import type { Rectangle } from 'electron';
import type { AppUpdateView } from '../shared/app-update';
import {
  COMPARING,
  DISK_BUSY,
  isLasting,
  SAVE_CHANGED,
  STILL_RUNNING,
  type IntentArgs,
  type IntentChannel,
  type IntentResult,
} from '../shared/ipc';
import type {
  AppState,
  EndView,
  GameSummary,
  GameToastKind,
  HistoryItemView,
  BlockedInvitationView,
  BrokenGameView,
  InvitationView,
  MatchView,
  NoticeView,
  PeerView,
  ClockGapView,
  Profile,
  ReleaseNote,
  SalonNews,
  SaveChoiceView,
  SaveCopyView,
  SaveFateView,
  SaveNoteView,
  SaveTroubleView,
  ScoreView,
  SalonView,
  SaveSummary,
  Toast,
  ToastKind,
  PairingRequestView,
} from '../shared/state';
import type { GameStorageFiles } from './data/game-storage';
import type { BrokenGame, MissingGame } from './games/library';
import { PLAY_CLOCK, TIMINGS, type Timings } from './config/delais';
import { HistorySync } from './data/history-sync';
import { resultOf, type HistoryEntry, type LocalHistory } from './data/local-history';
import {
  isNewer,
  type Card,
  type LocalSaves,
  type SaveStatus as SlotStatus,
} from './data/local-saves';
import { abandon, within, writeFailureOf } from './data/safe-write';
import {
  CLOCK_DOUBT_MS,
  mergeHeads,
  shownDateOf,
  UNKNOWN_DATE,
  type SaveBackup,
  type SaveHead,
} from './data/save-head';
import { SaveSync, type HostTrouble } from './data/save-sync';
import type { SlotState } from './data/save-wire';
import { SCORE_RULES, scoreOf, type ScoreRules } from './data/score';
import {
  publicSettings,
  type MachineStore,
  type SettingsFile,
  type UnsavedEnd,
} from './data/store';
import type { GameEntry } from './games/catalog';
import type { InstallOutcome } from './games/installer';
import { readReleaseNotes } from './games/release-notes';
import type { UpdatesSnapshot } from './games/updater';
import { beat, playedUntil } from './play-clock';
import { isOffline, launchGate, type GameUpdateView } from '../shared/updates';
import { compareVersions } from '@duo/paquet';

type InstallSuccess = Extract<InstallOutcome, { ok: true }>;
import {
  BRIDGE_VERSION,
  type GameSettings,
  type LoadedSave,
  type PlayerInfo,
  type Role,
} from './game-host/bridge';
import type {
  GameFailure,
  GameHost,
  GameHostEvents,
  SaveWriteRequest,
} from './game-host/game-host';
import type { Journal } from './journal';
import type {
  DuoDataMessage,
  LiaisonEvent,
  Liaison,
  PeerInfo,
  SessionsView,
  PairingRequest,
} from './liaison/liaison';
import {
  EMPTY_SESSION,
  type EndSummary,
  type HostSession,
  type MatchEnd,
  type SalonGame,
  type SalonState,
  seenGame,
} from './liaison/session-machine';
import type { MenuPanel, SaveMoment, SaveStatus, StorageEntries } from '@duo/protocol';
import { PLAYER_APPEARANCES } from '../shared/players';
import type { AppWindow, PlatformLayer } from './window';

const TOAST_MS = 6000;
/** Après des codes déclarés différents, les demandes suivantes attendent à l'accueil. */
const PAIRING_QUIET_MS = 10 * 60_000;
const HINT_MS = 4000;
const PLATFORM_MAX_SAVE_BYTES = 33_554_432;
/** Parties ou séances montrées dans le salon (« Dernières séances »). */
const HISTORY_SHOWN = 3;
/** Entrées de la fenêtre de tout l'historique, au plus. */
const HISTORY_FULL = 500;
/** Relectures d'une séance tenue par un autre programme, de plus en plus espacées. */
const DUO_SEEK_MS = 60_000;
const LOAD_FAILURES = 2;
const UNWRITTEN_RETRY_MS = 30_000;
const HISTORY_RETRY_MS = 2000;
const HISTORY_RETRY_MAX_MS = 60_000;
/** Première version, après la 0.4.0 publiée, qui tient la même partie sur les deux ordinateurs. */
const SHARES_SAVES_SINCE = '0.4.1';
type FoundNote = Extract<SaveNoteView, { kind: 'found' }>;
type Missing = NonNullable<FoundNote['missing']>;

/** Une date de fichier ne prouve rien seule, et une horloge corrigée la contredit. */
function doubtOf(
  found: { readonly dated?: boolean | undefined; readonly clock?: boolean | undefined },
  foundAt: number | null,
  currentAt: number | null,
): Pick<FoundNote, 'doubt'> {
  if (found.dated === true) return { doubt: 'date' };
  if (found.clock === true) return { doubt: 'clock' };
  // Zéro: date inconnue, qui ne contredit rien.
  const known = (foundAt ?? 0) > 0 && (currentAt ?? 0) > 0;
  return known && (foundAt ?? 0) < (currentAt ?? 0) ? { doubt: 'clock' } : {};
}

/** Une date de fichier ne cache pas une vraie suite. Sinon, `first` l'emporte. */
function surest(first: FoundNote | null, second: FoundNote | null): FoundNote | null {
  return first?.doubt === 'date' && second !== null && second.doubt !== 'date'
    ? second
    : (first ?? second);
}

function missingOf(note: Extract<SaveNoteView, { kind: 'unreceived' }>): Missing {
  const { cause, label, writtenAt, other } = note;
  return { cause, label, writtenAt, rank: label === '' ? null : other ? 'other' : 'ahead' };
}

/** L'hôte choisit avant de partir, sauf quand seule une date de fichier en fait une question. */
const YEAR_2000 = Date.UTC(2000, 0);

/** Heure du système face au temps écoulé: ne bouge que si l'ordinateur change d'heure, ou dort. */
function clockSkewMs(): number {
  return Date.now() - performance.timeOrigin - performance.now();
}

function agoOf(at: number | null): number | null {
  return at === null ? null : Math.max(0, Date.now() - at);
}

/** Une date inconnue vaut zéro: revenue de l'autre machine, elle ne devient pas « 1970 ». */
export function savedAtOf(agoMs: number | null): number | null {
  if (agoMs === null) return null;
  const at = Date.now() - agoMs;
  return at < YEAR_2000 ? 0 : at;
}

/** Les trois derniers avis brefs, et tous ceux qui attendent d'être lus. */
function shownToasts(toasts: readonly Toast[]): Toast[] {
  const brief = toasts.filter((toast) => !isLasting(toast)).slice(-3);
  return toasts.filter((toast) => isLasting(toast) || brief.includes(toast));
}

function mustChoose(note: SaveNoteView | null): boolean {
  return note?.kind === 'choice' || (note?.kind === 'found' && note.doubt !== 'date');
}

/** Une séance et sa sauvegarde de sortie s'écrivent à la suite. */
const SAME_SESSION_MS = 5 * 60_000;
/** Sauvegardes retrouvées et laissées, retenues par jeu. */
const KEPT_OVER_MAX = 8;
/** Notes que passe devant une sauvegarde retrouvée en face: elles n'arrêtent pas le départ. */
const PASSING_NOTES: readonly SaveNoteView['kind'][] = ['fallback', 'conflict', 'elsewhere'];
/** Enregistrée pendant la pause, à ce temps de jeu près: une coupure n'y perdrait rien. */
const SAME_PAUSE_MS = 1000;
/** Relectures de la tête au lancement, tant qu'un autre programme la tient. */
const RECOVER_TRIES = 5;
/** Au-delà, l'heure du système a été changée pendant que Duo tournait. */
const CLOCK_MOVED_MS = 60_000;
/** Marqueur de la partie coupée, tenu au lancement: comme les autres fichiers de Duo. */
const LIVE_PATIENCE_MS = 5000;
/** Disque lent mais vivant, déjà signalé: les écritures suivantes ont ce délai de plus. */
const SLOW_DISK_FACTOR = 6;

export interface PlatformDeps {
  readonly journal: Journal;
  readonly store: MachineStore;
  readonly saves: LocalSaves;
  readonly history: LocalHistory;
  /** Réglages que les jeux gardent sur cette machine (pont 1.3). */
  readonly gameStorage: GameStorageFiles;
  readonly liaison: Liaison;
  readonly machineId: string;
  readonly appVersion: string;
  readonly platform: AppState['platform'];
  readonly profile: Profile | null;
  readonly settings: SettingsFile;
  readonly games: readonly GameEntry[];
  /** Boîte de dialogue du système puis installation (`null`: rien choisi). */
  readonly installFromFile: () => Promise<InstallOutcome | null>;
  /**
   * Téléchargements des jeux permis (pas de partie) ou non. Depuis 0.3.1 le salon
   * les laisse continuer, pour y afficher la progression.
   */
  readonly onIdleChange: (idle: boolean) => void;
  /** Recherche des mises à jour; `null` sans catalogue (versions de test). */
  readonly updates: UpdateControls | null;
  /** Jeux installés auxquels il manque des fichiers; absent: aucun. */
  readonly brokenGames?: () => readonly BrokenGame[];
  /** Ce que la bibliothèque sait d'un jeu qu'elle ne montre pas. */
  readonly missingGame?: (id: string) => MissingGame;
  /** Un jeu a échoué en cours de route: ses fichiers sont à relire. */
  readonly recheckGames?: (id: string, deep: boolean) => void;
  /** Pose le dernier fichier refusé comme trop ancien, à la place d'un jeu abîmé. */
  readonly installOlder?: () => Promise<InstallOutcome | null>;
  /** Le catalogue a une version que ce Duo ne sait pas faire tourner. */
  readonly needsNewerDuo?: (id: string) => boolean;
  /** Version au dernier catalogue lu; `null`: aucune. `undefined`: aucun catalogue lu. */
  readonly offeredVersion?: (id: string) => string | null | undefined;
  /** Version posée, qu'un autre programme tient encore: elle ne se montre pas. */
  readonly settlingVersion?: (id: string) => string | null;
  /** Version récente abîmée plusieurs fois ici: elle attend « Réessayer ». */
  readonly parkedVersion?: (id: string) => string | null;
  /** « Réessayer » l'a redemandée, et elle n'est pas encore revenue. */
  readonly isReturnAsked?: (id: string) => boolean;
  /** Duo cherche en ce moment à la remettre depuis une archive d'ici. */
  readonly isReturning?: (id: string) => boolean;
  readonly gamesFolder?: () => 'reading' | 'unreadable' | null;
  /** Avis de nouvelle version de Duo (M-35); `null` sans fichier de version (versions de test). */
  readonly appUpdate: AppUpdateControls | null;
  /** Quitter Duo après confirmation (M-15). */
  readonly requestQuit: () => void;
  /** Délais raccourcis (tests). */
  readonly timings?: Partial<Timings>;
  /** Horloge des durées jouées (tests). */
  readonly now?: () => number;
  /** Ce qui compte dans le score; par défaut `SCORE_RULES`. */
  readonly scoreRules?: ScoreRules;
}

export interface AppUpdateControls {
  /** Ouvre le lien de l'installateur dans le navigateur par défaut. */
  download(): void;
  later(): void;
  /** Relit tout de suite la version publiée: un salon l'attend. */
  recheck?(): void;
}

export interface UpdateControls {
  /** Contrôle rapide si le dernier date de plus de quelques minutes. */
  checkIfStale(): void;
  /** Recherche tout de suite, sans rien oublier de ce qui a échoué. */
  search?(): void;
  retry(): void;
  playAnyway(gameId: string): void;
}

interface RunningMatch {
  readonly matchId: string;
  readonly role: Role;
  readonly game: GameEntry;
  readonly loadingSince: number;
  selfLoading: number;
  started: boolean;
  paused: boolean;
  hintUntil: number | null;
  peerBack: boolean;
  /** Machines des deux joueurs: celles que la sauvegarde retient. */
  members: readonly [string, string] | null;
  /** La sauvegarde est lue: celle de cette machine ne change plus que par la partie. */
  saveTaken: boolean;
  /**
   * Partie neuve lancée alors qu'une autre existe: la première écriture met l'ancienne de côté.
   * `refused`: le jeu n'a pas su la reprendre, elle ne sort plus des copies.
   */
  replaces: 'replaced' | 'refused' | null;
  /** Temps joué vu d'ici, pour une séance dont l'hôte ne dit pas la durée (`play-clock.ts`). */
  playedMs: number;
  playingSince: number | null;
  beatAt: number | undefined;
  /** Révision chargée quand la courante était abîmée: c'est elle que `replaces` met de côté. */
  loadedSha: string | null;
  /** Résumé du jeu à sa dernière sauvegarde: ce qu'un plantage laisse de la séance. */
  summary: EndSummary | null;
  /** Résumé donné avec la sauvegarde en cours d'écriture. */
  nextSummary: EndSummary | null;
  /** Le jeu joint un résumé à ses sauvegardes (SDK du pont 1.3). */
  tellsProgress: boolean;
  /** Une sauvegarde de cette séance au moins est écrite. */
  savedOnce: boolean;
  /** Le jeu a répondu à l'arrêt par son résumé. */
  answered: boolean;
  /** Départ sans la partie de l'autre, en connaissance de cause: cette soirée l'emportera. */
  over: Date | null;
  overUnsure: boolean;
  /** Courante que personne n'a pu lire ici: la partie jouée n'en est pas la suite. */
  unreadSha: string | null;
  /** L'autre Duo sait dire ce que devient la sauvegarde de sortie; su avant que le lien ne tombe. */
  readonly tellsExit: boolean;
  /** Les deux machines s'étaient comparées avant le départ. */
  compared: boolean;
  /** Partie que le salon montrait au départ, et si l'hôte avait choisi de laisser celle d'en face. */
  readonly shownSha: string | null;
  readonly withoutTheirs: boolean;
  /** Sauvegarde de sortie: attendue, écrite, ou en échec. */
  exitSave: 'none' | 'ok' | 'failed';
  /** L'invité a reçu ce qu'elle est devenue. */
  exitTold: boolean;
  lastSavedAt: number | null;
  /** Ce que les joueurs lisent: la partie elle-même d'abord, la copie de l'invité ensuite. */
  saveTrouble: SaveTroubleView | null;
  mainTrouble: SaveTroubleView | null;
  copyTrouble: SaveTroubleView | null;
  /** Les réglages que ce jeu garde ici n'ont pas pu se lire: il part de ceux d'origine. */
  settingsUnread: boolean;
  /** L'avis n'a pas encore eu son temps d'écran. */
  settingsUntold: boolean;
  /** Durée jouée à la dernière sauvegarde réussie. */
  savedPlayedMs: number | null;
  /** Une écriture sans réponse a fini par aboutir: le disque est lent, pas mort. */
  slowDisk: boolean;
  saveBand: { readonly kind: NonNullable<MatchView['saveBand']>; readonly until: number } | null;
  /** Le jeu a pris Échap (pont 1.2): elle ouvre son menu au lieu de la pause. */
  escapeOwned: boolean;
  /** Panneau local ouvert par le menu du jeu (ADR 0025, A, point 4); la partie continue. */
  localPanel: MenuPanel | null;
}

/** Fin d'une partie, dite par l'hôte ou mesurée ici. */
type FinishedMatch = Pick<MatchEnd, 'matchId' | 'reason' | 'durationMs' | 'summary'>;

/** Dernière soirée finie, et ce qu'est devenue sa sauvegarde. */
interface EndedEvening extends SaveFateView {
  readonly matchId: string;
  readonly gameId: string;
  readonly gameName: string;
  readonly role: Role;
  /** Le jeu enregistre en sortant: ne pas y arriver est un échec. */
  readonly expected: boolean;
  /** Un écran l'a dite, et le joueur l'a fermé. */
  readonly read: boolean;
}

type Active = { readonly role: Role; readonly session: HostSession } | null;

export class Platform {
  private profile: Profile | null;
  private settings: SettingsFile;
  private games = new Map<string, GameEntry>();
  /** Jeu du salon où l'on est, passé de sa version installée à celle fournie avec Duo. */
  private relayed: string | null = null;
  /** Sauvegarde lisible de chaque jeu, et la tête dont elle vient. */
  private readonly slots = new Map<string, SlotStatus>();
  private readonly timings: Timings;
  private readonly sync: SaveSync;
  private readonly historySync: HistorySync;
  /** Le lien est revenu en pleine partie: historiques à réunir à la fin. */
  private historyLate = false;
  /** Copies de secours du jeu dont le salon est ouvert; absent: à lire. */
  private readonly copies = new Map<string, readonly SaveCopyView[]>();
  private readonly copiesLoading = new Set<string>();
  /**
   * Divergences dont la partie écartée n'est pas arrivée ici. Les autres se lisent dans la tête:
   * elles se disent encore après une relance de Duo.
   */
  private readonly conflicts = new Map<string, ConflictSides>();
  /** Invité: la partie d'ici au moment où l'hôte a choisi de jouer sans elle. */
  private readonly leftBehind = new Map<
    string,
    { readonly save: SaveSummary | null; readonly rank: Missing['rank'] }
  >();
  /** Invité: ce que l'hôte a dit de ses dernières sauvegardes de sortie. */
  private readonly hostExits = new Map<string, { ok: boolean; trouble: HostTrouble }>();
  private evening: EndedEvening | null = null;
  private fateTimer: ReturnType<typeof setTimeout> | null = null;
  /** Avis de plantage affiché: la soirée dont il parle. */
  private crashMatchId: string | null = null;
  /** Soirée dont parle la fenêtre « pas enregistrée ». */
  private unsavedNotice: { readonly matchId: string; readonly gameId: string } | null = null;
  /** Soirée coupée net au dernier lancement, mais entière sur le disque. */
  private safeExit: string | null = null;
  private settingsWrites: Promise<void> = Promise.resolve();
  /** Lectures et reprises que le disque retarde, par jeu: rien ne se lance avant leur fin. */
  private readonly stalled = new Map<string, number>();
  /** Jeux dont le disque garde plus de copies que le salon n'en montre. */
  private readonly moreCopies = new Set<string>();
  /** Jeux dont la dernière partie mise de côté n'est que sur l'autre ordinateur. */
  private readonly asideAbsent = new Set<string>();
  /** Dernière tête écrite ici, à remettre à l'autre machine avant de fermer Duo. */
  private lastWritten: { readonly gameId: string; readonly head: SaveHead } | null = null;
  private bandTimer: ReturnType<typeof setTimeout> | null = null;
  private fullHistoryOpen = false;
  private peer: PeerInfo | null = null;
  private lastPeerProfile: Profile | null = null;
  private sessions: SessionsView = { own: EMPTY_SESSION, peer: null };
  private linkUp = true;
  private linkLostSince: number | null = null;
  private running: RunningMatch | null = null;
  /** Partie en cours d'arrêt: sa sauvegarde de sortie est encore acceptée (ADR 0004, 2 s). */
  private stopping: RunningMatch | null = null;
  /** Fin de `stopping`: vue du jeu détruite, sauvegarde de sortie écrite ou abandonnée. */
  private stopped: Promise<void> = Promise.resolve();
  private readonly handledMatches = new Set<string>();
  private readonly handledEnds = new Set<string>();
  private pendingStop: { matchId: string; reason: 'crash' | 'load-failed' } | null = null;
  private end: EndView | null = null;
  private notice: NoticeView | null = null;
  private toasts: Toast[] = [];
  private toastId = 0;
  private quitConfirm = false;
  private closeConfirmed = false;
  private quitting = false;
  private closing: Promise<void> | null = null;
  private closed = false;
  private wakers: (() => void)[] = [];
  private liveTimer: ReturnType<typeof setInterval> | null = null;
  private readonly historyWrites = new Set<Promise<void>>();
  /** Vraies fins qui n'ont pas pu s'inscrire: le marqueur les garde, et elles se redemandent. */
  /** Jeu que l'autre ordinateur vient de dire abîmé: la raison de son départ, qui suit. */
  private peerBroken: { readonly game: string; readonly held: boolean } | null = null;
  private readonly unwritten = new Map<string, HistoryEntry>();
  /** Démarrages ratés de suite, par jeu. */
  private readonly loadFailures = new Map<string, number>();
  private importing = false;
  /** Écart de version que le salon montre, et les recherches finies avant lui. */
  private gapSeen: { readonly key: string; readonly after: number } | null = null;
  private checksDone = 0;
  private unwrittenTimer: ReturnType<typeof setTimeout> | null = null;
  /** Résumés de fin qui attendent une écriture. */
  private readonly reports = new Set<Promise<void>>();
  /** Invité, partie finie: ce qu'on attend de l'hôte, et jusqu'à quand. */
  private exitSaveWait: {
    readonly gameId: string;
    readonly matchId: string;
    readonly until: number;
  } | null = null;
  private readonly saveWrites = new Set<Promise<unknown>>();
  /** Écriture sans réponse du disque, et la dernière demandée depuis: les autres sont dépassées. */
  private blocked: { next: (() => Promise<unknown>) | null } | null = null;
  /** Historique demandé pendant une lecture: à relire ensuite. */
  private readonly historyStale = new Set<string>();
  /** Jeux dont les fichiers se remplacent en ce moment, et la version posée. */
  private readonly installing = new Map<string, string>();
  private readonly historyRetries = new Map<string, number>();
  /** Relectures déjà prévues: une seule à la fois par jeu. */
  private readonly historyWaiting = new Set<string>();
  private lastLayer: PlatformLayer['kind'] | null = null;
  private liaisonStarted = false;
  private window: AppWindow | null = null;
  private gameHost: GameHost | null = null;
  private publishQueued = false;
  private pairing: PairingRequest | null = null;
  /** Ordinateurs que le joueur a remis à plus tard: l'accueil les rappelle, sans rouvrir la fenêtre. */
  private readonly postponed = new Set<string>();
  /** Avance de l'heure d'en face sur celle d'ici, et ce que valait `clockSkewMs` à cet instant. */
  private peerClock: { peerId: string | null; aheadMs: number; skewMs: number } | null = null;
  private saidSkewMs = 0;
  /** Après un refus: la fenêtre ne surgit plus, et l'accueil montre la demande. */
  private quietTimer: ReturnType<typeof setTimeout> | null = null;
  private lastIdle = true;
  private lastFree = true;
  /** « C'est parti » retiré par l'installation de ce jeu: rendu si elle n'a rien changé. */
  private readyAside: {
    readonly gameId: string;
    readonly version: string;
    /** Partie que ce « C'est parti » acceptait. */
    readonly offer: string;
  } | null = null;
  /** Un salon attend un Duo plus récent: sa version publiée se relit chaque minute. */
  private duoTimer: ReturnType<typeof setInterval> | null = null;
  private updates: UpdatesSnapshot = { check: { kind: 'never' }, games: new Map() };
  /** Résultat de la dernière recherche finie: une nouvelle ne dit encore rien. */
  private lastCheck: 'never' | 'ok' | 'unreachable' = 'never';
  private appUpdate: AppUpdateView | null = null;
  /** Lu en ligne: aucun Duo plus récent n'est publié. */
  private duoIsLatest = false;
  private hintTimer: ReturnType<typeof setTimeout> | null = null;
  private autosaveTimer: ReturnType<typeof setInterval> | null = null;
  /** Pastille « Nouveau » figée à l'entrée dans le salon, jusqu'à sa fermeture. */
  private salonNews: { gameId: string; version: string; isNew: boolean } | null = null;
  /** Notes de version par `id@version`; `null`: pas de notes; `loading`: lecture en cours. */
  private readonly releaseNotes = new Map<string, readonly ReleaseNote[] | null | 'loading'>();
  /** Dernières entrées de l'historique par jeu; absent: à lire. */
  private readonly historyCache = new Map<
    string,
    {
      readonly entries: readonly HistoryEntry[];
      readonly items: readonly HistoryItemView[];
      readonly total: ScoreView | null;
    }
  >();
  private readonly historyLoading = new Set<string>();
  /** Entrées écrites pendant cette exécution, par partie: le résumé du jeu peut les compléter. */
  private readonly recorded = new Map<string, { entry: HistoryEntry; summarized: boolean }>();
  /** Partie dont l'écran de fin est affiché, pour y reporter un résumé arrivé après coup. */
  private endMatchId: string | null = null;

  constructor(private readonly deps: PlatformDeps) {
    this.timings = { ...TIMINGS, ...deps.timings };
    this.profile = deps.profile;
    this.settings = deps.settings;
    for (const game of deps.games) this.games.set(game.manifest.id, game);
    this.sync = new SaveSync({
      saves: deps.saves,
      selfId: deps.machineId,
      games: () =>
        [...this.games.values()]
          .filter((game) => game.manifest.saves !== null)
          .map((game) => game.manifest.id),
      maxBytes: (gameId) => this.games.get(gameId)?.manifest.saves?.maxBytes ?? 0,
      send: (message) => deps.liaison.sendSave(message),
      frozen: (gameId) => {
        const match = this.running ?? this.stopping;
        return match?.role === 'host' && match.saveTaken && match.game.manifest.id === gameId;
      },
      onChange: async (gameId) => {
        const running = this.running;
        if (running?.game.manifest.id === gameId) this.setTrouble(running, 'copy', null);
        await this.refreshSave(gameId);
      },
      onConflict: (gameId, kept, other, here) => {
        if (here) this.conflicts.delete(gameId);
        else this.conflicts.set(gameId, sidesOf(kept, other));
      },
      onWithout: (gameId, on) => {
        if (on)
          this.leftBehind.set(gameId, {
            save: this.leftOut(gameId, false),
            rank: this.rankHere(gameId),
          });
        else this.leftBehind.delete(gameId);
        // L'hôte a changé d'avis sur la partie à jouer: l'invité relit avant de redire oui.
        const salon = this.sessions.peer?.salon;
        if (on && salon?.game.id === gameId && salon.guestJoined && salon.ready.guest)
          deps.liaison.setReady(false);
      },
      onCopyFailure: (gameId, error) => {
        const running = this.running;
        if (running?.game.manifest.id !== gameId || running.role !== 'guest') return;
        this.setTrouble(running, 'copy', writeFailureOf(error));
      },
      onClaim: async (gameId, members) => {
        const changed = await deps.history.assign(gameId, members, 'unknown');
        if (changed > 0) this.loadHistory(gameId);
      },
      onStranded: (key, stranded) => {
        const others = Object.entries(this.settings.strandedSaves).filter(([id]) => id !== key);
        const strandedSaves = Object.fromEntries(
          stranded === null ? others : [...others, [key, stranded]],
        );
        void this.updateSettings({ strandedSaves }).catch((error: unknown) => {
          this.logSettingsError(error);
        });
      },
      onCopies: (gameId) => {
        void this.refreshSave(gameId);
      },
      onProgress: () => {
        this.publish();
      },
      journal: deps.journal,
      slotState: (gameId) => this.slotState(gameId),
      onSlotState: (gameId) => {
        this.holdDeparture(gameId);
        const { left } = this.sync.slotThere(gameId);
        if (left !== null) this.leaveFound(gameId, left);
        // Un choix fait ici pour cette retrouvée se dit à celui qui l'a.
        this.sync.saySlot(gameId);
        const { notice } = this;
        if (notice?.kind === 'peer-save-refused' && this.sync.slotThere(gameId).stuck)
          this.notice = { ...notice, stuck: true };
      },
      onHostTrouble: (match, trouble) => {
        this.hearHostTrouble(match, trouble);
      },
      onExit: (match, ok, trouble) => {
        this.hostExits.set(match, { ok, trouble });
        for (const key of [...this.hostExits.keys()].slice(0, -8)) this.hostExits.delete(key);
        this.settleUnsavedEnd(match, ok, trouble);
        this.tellHostExit(match);
      },
      compareTimeoutMs: this.timings.compareMs,
      stallMs: this.timings.stallMs,
    });
    this.sync.recall(deps.settings.strandedSaves);
    this.historySync = new HistorySync({
      history: deps.history,
      selfId: deps.machineId,
      games: () => [...this.games.keys()],
      send: (message) => deps.liaison.sendSave(message),
      ready: () => this.sync.allSettled(this.timings.syncWaitMs),
      // Une séance de Duo 0.4 ne dit pas avec qui: elle suit la partie du jeu.
      sharesGame: (gameId) => this.ofPeer(this.slotHead(gameId)),
      onChange: (gameId) => {
        this.loadHistory(gameId);
      },
      peerAheadMs: () => deps.liaison.peerClockAheadMs(),
      journal: deps.journal,
    });
    deps.liaison.pairing?.subscribe((request, end) => {
      this.onPairing(request, end);
    });
    deps.history.onPartial = (gameId, partial) => {
      this.onHistoryPartial(gameId, partial);
    };
    deps.history.onRefused = (gameId, error) => {
      this.deps.journal.write('warn', 'platform', 'history-entry-refused', {
        game: gameId,
        error: String(error),
      });
    };
    deps.liaison.onMemoryHeld?.((held) => {
      if (held) this.toast('memory-held');
      else this.dropToasts('memory-held');
      this.publish();
    });
    deps.liaison.onJoinLost?.(() => {
      this.toast('join-late');
      this.publish();
    });
    deps.liaison.onMemoryRemade?.(() => {
      this.dropToasts('memory-held');
      this.toast('memory-remade');
      this.publish();
    });
    deps.liaison.subscribe((event) => {
      this.onLiaison(event);
    });
  }

  /** Événements du jeu, branchés sur l'hébergement par `index.ts`. */
  readonly gameEvents: GameHostEvents = {
    loading: (progress) => {
      if (this.running === null) return;
      this.running.selfLoading = progress;
      this.publish();
    },
    ready: () => {
      if (this.running === null) return;
      this.running.selfLoading = 1;
      this.deps.journal.write('info', 'platform', 'game-ready', {
        game: this.running.game.manifest.id,
      });
      this.deps.liaison.reportLoaded();
      this.publish();
    },
    failure: (failure) => {
      this.onGameFailure(failure);
    },
    escape: () => {
      if (this.running?.started === true && !this.running.paused) this.deps.liaison.requestPause();
    },
    escapeRoutable: () => this.running?.started === true && !this.running.paused,
    escapeOwner: (owned) => {
      if (this.running === null) return;
      this.running.escapeOwned = owned;
      this.publish();
    },
    menuRequest: (panel) => {
      const running = this.running;
      // Seulement partie démarrée et hors pause: la pause et la coupure ont leurs propres écrans.
      if (running?.started !== true || running.paused) return;
      running.localPanel = panel;
      this.deps.journal.write('info', 'platform', 'local-panel', { panel });
      this.publish();
    },
    toggleFullscreen: () => {
      this.window?.toggleFullscreen();
    },
    net: (channel, mode, data) => {
      this.deps.liaison.sendGame({ channel, mode, data });
    },
    saveWrite: (request) => {
      return this.onSaveWrite(request);
    },
    saveFailed: (moment, status) => {
      const running = this.running ?? this.stopping;
      if (running?.role !== 'host') return;
      this.onSaveFailure(running, moment, status === 'too-large' ? 'too-large' : 'other');
    },
    saveRefused: (message) => {
      const running = this.running;
      if (running?.role === 'host' && !running.started) this.refuseSave(running, message);
    },
    saveIgnored: () => {
      const running = this.running;
      // Dite au chargement, une fois: après le départ, ce n'est plus de la sauvegarde reçue.
      if (running?.role !== 'host' || running.started || running.replaces === 'refused') return;
      this.deps.journal.write('warn', 'saves', 'save-ignored-by-game', {
        game: running.game.manifest.id,
      });
      running.replaces = 'refused';
    },
    storageWrite: (entries) => {
      const running = this.running ?? this.stopping;
      if (running !== null) this.deps.gameStorage.save(running.game.manifest.id, entries);
    },
    sessionProgress: (message) => {
      const running = this.running ?? this.stopping;
      if (running?.role !== 'host') return;
      running.tellsProgress = true;
      running.nextSummary = { outcome: null, stats: message.stats, progress: message.progress };
    },
    matchEnd: (message) => {
      const running = this.running;
      if (running?.role !== 'host') return;
      const outcome = message.outcome;
      this.deps.liaison.stopMatch('end', {
        outcome:
          outcome.kind === 'win'
            ? outcome.winner === this.deps.machineId
              ? 'win-host'
              : 'win-guest'
            : outcome.kind,
        stats: message.stats,
        progress: message.progress,
      });
    },
    sessionEnd: (message) => {
      this.deps.journal.write('info', 'platform', 'session-end', {
        finished: message.finished,
        stats: message.stats.length,
      });
      const summary: EndSummary = {
        outcome: null,
        stats: message.stats,
        progress: message.progress,
      };
      // Le jeu termine la séance de lui-même (fin de la démo): fin pour les deux machines.
      if (message.finished && this.running?.role === 'host') {
        this.deps.liaison.stopMatch('end', summary);
        return;
      }
      // Réponse à l'arrêt (« Retour au salon », coupure): le résumé complète la fin déjà
      // décidée, ici et chez l'autre (historique, écran de fin).
      const target = this.running ?? this.stopping;
      if (!message.finished && target?.role === 'host') {
        target.answered = true;
        this.reportEnd(target, summary);
      }
    },
  };

  attachWindow(window: AppWindow): void {
    this.window = window;
    this.applyLayer();
  }

  detachWindow(): void {
    this.window = null;
  }

  attachGameHost(host: GameHost): void {
    this.gameHost = host;
  }

  get liaisonReady(): boolean {
    return this.settings.networkAccepted && this.profile !== null;
  }

  /** Démarre la liaison si l'accord réseau est donné (CA-PF-079) et le profil créé. */
  async startLiaisonIfAllowed(): Promise<void> {
    if (this.liaisonStarted || !this.liaisonReady || this.profile === null) return;
    this.liaisonStarted = true;
    this.tellGames();
    await this.deps.liaison.start({
      machineId: this.deps.machineId,
      appVersion: this.deps.appVersion,
      profile: this.profile,
    });
    this.deps.journal.write('info', 'platform', 'liaison-started');
  }

  /**
   * Vrai si la fermeture demandée (`window`: croix; `quit`: menu, Cmd+Q) doit attendre: une
   * confirmation en pleine partie (M-15), ou la fin d'une fermeture déjà commencée. La fenêtre
   * porte la vue du jeu, qui écrit encore sa sauvegarde de sortie.
   */
  interceptClose(source: 'window' | 'quit'): boolean {
    if (this.closed) return false;
    if (this.quitting) return true;
    if (this.running !== null && !this.closeConfirmed) {
      this.quitConfirm = true;
      if (this.running.started && !this.running.paused) this.deps.liaison.requestPause();
      this.publish();
      return true;
    }
    if (source === 'quit' || !this.unfinished()) return false;
    this.deps.requestQuit();
    return true;
  }

  /**
   * Une partie vient de finir et tout n'est pas rangé: la fenêtre reste, avec « Duo enregistre et
   * se ferme ». Sur Mac, Duo survit à sa fenêtre: seule la vue du jeu la retient.
   */
  private unfinished(): boolean {
    if (this.running !== null || this.stopping !== null) return true;
    return this.deps.platform !== 'darwin' && this.unsaved();
  }

  /** Écriture en cours, ou copie encore en route entre les deux machines. */
  private unsaved(): boolean {
    const last = this.lastWritten;
    return (
      this.saveWrites.size > 0 ||
      this.historyWrites.size > 0 ||
      this.reports.size > 0 ||
      this.awaitsExitSave() ||
      (last !== null && !this.sync.isDelivered(last.gameId, last.head))
    );
  }

  /** Invité: la sauvegarde de sortie de l'hôte n'est pas encore entière ici. */
  private awaitsExitSave(): boolean {
    const wait = this.exitSaveWait;
    return (
      wait !== null &&
      this.linkUp &&
      this.peer !== null &&
      Date.now() < wait.until &&
      this.sync.phase !== 'unsupported' &&
      this.sync.phase !== 'silent' &&
      (!this.sync.exitTold(wait.matchId) || this.sync.isBusy(wait.gameId))
    );
  }

  /**
   * Arrêt propre, `limitMs` au plus: un disque qui ne répond plus ne doit pas rendre Duo impossible
   * à fermer. Une seconde demande attend la même fin que la première.
   */
  shutdown(limitMs = this.timings.closingTotalMs): Promise<void> {
    this.closing ??= this.close();
    const { closing } = this;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.deps.journal.write('error', 'platform', 'closing-abandoned', { limitMs });
        // Le marqueur de partie en cours et l'autre machine rendront ce qui n'a pas pu s'écrire.
        abandon(closing);
        this.closed = true;
        resolve();
      }, limitMs);
      closing.then(resolve, reject).finally(() => {
        clearTimeout(timer);
      });
    });
  }

  /** Quelque chose reste à ranger: le système peut attendre un peu. */
  get busy(): boolean {
    return !this.closed && (this.quitting || this.unfinished() || this.unsaved());
  }

  /** Le système s'arrête ou ferme la session: même fin, sans question, dans le délai qu'il laisse. */
  systemShutdown(): Promise<void> {
    this.closeConfirmed = true;
    void this.keepLive();
    return this.shutdown(this.timings.systemClosingMs);
  }

  /**
   * Quitter Duo est une façon ordinaire de finir la soirée: même fin que « Retour au salon »,
   * depuis chaque place, avant de couper la liaison (HR12).
   */
  private async close(): Promise<void> {
    this.endQuiet();
    // La clé d'un duo neuf d'abord: le système ne laisse que quelques secondes, et sans elle le code
    // serait redemandé.
    void this.deps.liaison.saveMemory?.();
    this.quitting = true;
    this.quitConfirm = false;
    this.publish();
    this.markPendingEnd();
    try {
      await this.endBeforeClosing();
      await this.atMost(Promise.all(this.saveWrites), this.timings.closingWritesMs);
      await Promise.all(this.reports);
      if (this.lastWritten !== null) {
        const { gameId, head } = this.lastWritten;
        await this.sync.delivered(gameId, head, this.timings.deliveryMs);
      }
      await this.atMost(Promise.all(this.historyWrites), this.timings.closingWritesMs);
    } catch (error) {
      this.deps.journal.write('error', 'platform', 'closing-failed', {
        message: error instanceof Error ? error.message : String(error),
      });
    }
    this.sync.disconnect();
    this.historySync.disconnect();
    // Un disque plein refuse aussi les réglages: l'autre machine doit quand même apprendre ce départ.
    const steps: (() => Promise<unknown>)[] = [
      () => this.atMost(this.deps.gameStorage.flush(), this.timings.closingWritesMs),
      () => this.atMost(this.settingsWrites, this.timings.closingWritesMs),
      () => this.deps.liaison.stop(),
      () => this.deps.journal.flush(),
    ];
    for (const step of steps)
      await step().catch((error: unknown) => {
        this.deps.journal.write('error', 'platform', 'closing-step-failed', {
          message: error instanceof Error ? error.message : String(error),
        });
      });
    // Quoi qu'il arrive, la fenêtre peut maintenant se fermer.
    this.closed = true;
  }

  private atMost(work: Promise<unknown>, ms: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        abandon(work);
        resolve();
      }, ms);
      work
        .then(() => {
          resolve();
        }, reject)
        .finally(() => {
          clearTimeout(timer);
        });
    });
  }

  private async endBeforeClosing(): Promise<void> {
    const running = this.running;
    if (running !== null) {
      this.deps.liaison.stopMatch(this.linkUp ? 'stopped' : 'disconnect-stop');
      await this.waitUntil(() => this.running !== running, this.timings.closingEndMs);
    }
    if (running !== null && this.running === running) {
      // L'hôte ne répond plus: une séance commencée s'inscrit au moins ici.
      if (running.started) this.recordLocal(running, this.linkUp ? 'stopped' : 'disconnect-stop');
      this.stopTimers();
      await this.gameHost?.stop('quit', running.started && running.role === 'host');
      this.running = null;
    }
    await this.stopped;
    // Le résumé du jeu passe par l'hôte: il arrive après la fin, chez l'invité comme ici.
    const last = running === null ? undefined : this.recorded.get(running.matchId);
    if (last?.entry.play === 'session' && this.linkUp) {
      const matchId = last.entry.matchId;
      await this.waitUntil(
        () => this.recorded.get(matchId)?.summarized !== false || !this.linkUp,
        this.timings.closingSummaryMs,
      );
    }
    // Invité, même si la partie est finie depuis un instant: la sauvegarde de sortie de l'hôte.
    await this.waitUntil(() => !this.awaitsExitSave(), this.timings.exitSaveMs);
  }

  /** Attend `check`, revu à chaque publication, `timeoutMs` au plus. */
  private async waitUntil(check: () => boolean, timeoutMs: number): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (!check()) {
      const left = deadline - Date.now();
      if (left <= 0) return;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, left);
        this.wakers.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
  }

  get isQuitting(): boolean {
    return this.quitting;
  }

  snapshot(): AppState {
    return {
      appVersion: this.deps.appVersion,
      platform: this.deps.platform,
      profile: this.profile,
      setup: { networkAccepted: this.settings.networkAccepted, done: this.settings.setupDone },
      settings: publicSettings(this.settings),
      fullscreen: this.settings.fullscreen,
      peer: this.peerView(),
      games: [...this.games.values()]
        .filter((game) => game.compatible && this.brokenGame(game.manifest.id) === null)
        .map((game) => this.summary(game)),
      salon: this.salonView(),
      invitation: this.invitationView(),
      brokenGames: this.brokenList().map((game) => this.brokenView(game)),
      gamesFolder: this.deps.gamesFolder?.() ?? null,
      importing: this.importing,
      blockedInvitation: this.blockedInvitationView(),
      match: this.matchView(),
      end: this.end,
      notice: this.noticeView(),
      toasts: this.toasts,
      pairing: this.pairingView(),
      clocks: this.clockGap(),
      quitConfirm: this.quitConfirm,
      closing: this.quitting,
      closingTrouble: this.quitting ? this.closingTrouble() : null,
      updateCheck: this.updates.check,
      // Jamais pendant une partie (ADR 0011): l'avis revient au retour au salon.
      appUpdate: this.canUpdate() ? this.appUpdate : null,
      ...(this.duoIsLatest ? { duoIsLatest: true as const } : {}),
    };
  }

  async handleIntent<C extends IntentChannel>(
    channel: C,
    arg: IntentArgs[C],
  ): Promise<IntentResult> {
    const result = await this.dispatch(channel, arg);
    this.publish();
    return result;
  }

  private async dispatch<C extends IntentChannel>(
    channel: C,
    rawArg: IntentArgs[C],
  ): Promise<IntentResult> {
    // Fermeture commencée: plus rien ne se lance ni ne s'écrit d'autre.
    if (this.quitting) return { ok: false, error: 'Duo se ferme' };
    const { liaison } = this.deps;
    // Le type de l'argument suit le canal; le `switch` le précise pour chaque cas.
    const arg = rawArg;
    switch (channel) {
      case 'profile:save': {
        const profile = arg as IntentArgs['profile:save'];
        await this.deps.store.saveProfile(profile);
        this.profile = profile;
        liaison.setProfile(profile);
        return { ok: true };
      }
      case 'setup:network-accept':
        await this.updateSettings({ networkAccepted: true });
        await this.startLiaisonIfAllowed();
        return { ok: true };
      case 'setup:complete':
        await this.updateSettings({ setupDone: true });
        return { ok: true };
      case 'settings:update': {
        const update = arg as IntentArgs['settings:update'];
        await this.updateSettings({
          ...(update.reducedMotion === undefined ? {} : { reducedMotion: update.reducedMotion }),
          ...(update.uiScale === undefined ? {} : { uiScale: update.uiScale }),
        });
        return { ok: true };
      }
      case 'salon:open':
        this.deps.updates?.checkIfStale();
        return this.openSalon((arg as IntentArgs['salon:open']).gameId);
      case 'salon:close': {
        const gameId = this.sessions.own.salon?.game.id;
        liaison.closeSalon();
        // L'accord valait pour ce salon.
        if (gameId !== undefined) this.sync.withdraw(gameId);
        return { ok: true };
      }
      case 'salon:save-choice': {
        const gameId = this.sessions.own.salon?.game.id;
        const save = gameId === undefined ? null : this.saveSummary(gameId);
        const choice = (arg as IntentArgs['salon:save-choice']).choice;
        liaison.selectSave(save === null ? 'new' : choice, save, true);
        return { ok: true };
      }
      case 'salon:restore-save':
        return this.whole((gameId) =>
          this.restoreSave(gameId, (arg as IntentArgs['salon:restore-save']).id),
        );
      case 'salon:keep-save':
        return this.keepSave((arg as IntentArgs['salon:keep-save'])?.id ?? null);
      case 'salon:history':
        this.fullHistoryOpen = (arg as IntentArgs['salon:history']).open;
        return { ok: true };
      case 'salon:retry-saves':
        this.sync.retry();
        return { ok: true };
      case 'salon:accept-older': {
        const game = this.sessions.own.salon?.game;
        if (game === undefined || !this.sync.accept(game.id))
          return { ok: false, error: 'rien à accepter' };
        this.deps.journal.write('warn', 'saves', 'older-accepted', { game: game.id });
        // Un choix comme un autre: chacun le relit avant de dire « C'est parti », même l'invité qui
        // n'est pas encore arrivé.
        liaison.selectSave(game.saveChoice, game.save, true);
        return { ok: true };
      }
      case 'salon:await-older': {
        const gameId = this.sessions.own.salon?.game.id;
        if (gameId === undefined) return { ok: false, error: 'pas de salon ouvert ici' };
        this.sync.withdraw(gameId);
        liaison.setReady(false);
        return { ok: true };
      }
      case 'salon:choose-save':
        return this.whole((gameId) =>
          this.chooseSave(gameId, arg as IntentArgs['salon:choose-save']),
        );
      case 'salon:join': {
        const gameId = this.sessions.peer?.salon?.game.id;
        if (this.blockedInvitationView() !== null) return { ok: false, error: 'jeu indisponible' };
        if (gameId !== undefined && this.updateHolds(gameId)) {
          return { ok: false, error: 'mise à jour du jeu en cours' };
        }
        // Après le contrôle: la recherche que ce geste déclenche ne doit pas le refuser.
        this.deps.updates?.checkIfStale();
        if (liaison.joinSalon()) return { ok: true };
        this.toast('join-late');
        return { ok: false, error: 'hôte injoignable' };
      }
      case 'salon:leave':
        liaison.leaveSalon();
        return { ok: true };
      case 'salon:ready': {
        const ready = (arg as IntentArgs['salon:ready']).ready;
        this.readyAside = null;
        // Même règle que l'interface: pas de lancement pendant une mise à jour ou entre deux versions.
        const salon = this.salonView();
        if (
          ready &&
          salon !== null &&
          (this.blockedByUpdate(salon.game.id) || salon.versionGap !== null)
        ) {
          return { ok: false, error: 'mise à jour du jeu en cours ou versions différentes' };
        }
        if (ready && salon?.role === 'host' && this.saveBlocks(salon)) {
          return { ok: false, error: 'sauvegarde pas encore prête' };
        }
        liaison.setReady(ready);
        return { ok: true };
      }
      case 'match:pause':
        liaison.requestPause();
        return { ok: true };
      case 'match:resume':
        liaison.requestResume();
        return { ok: true };
      case 'match:panel-close':
        if (this.running !== null) this.running.localPanel = null;
        return { ok: true };
      case 'match:stop':
        // Arrêt pendant une coupure: raison distincte, l'historique le classe « interrompue » (ADR 0009, point 8).
        liaison.stopMatch(this.linkUp ? 'stopped' : 'disconnect-stop');
        return { ok: true };
      case 'end:dismiss':
        this.end = null;
        this.readFate(this.endMatchId);
        return { ok: true };
      case 'toast:dismiss': {
        const { id } = arg as IntentArgs['toast:dismiss'];
        this.toasts = this.toasts.filter((toast) => toast.id !== id);
        return { ok: true };
      }
      case 'pairing:accept':
        liaison.pairing?.accept((arg as IntentArgs['pairing:accept']).code);
        return { ok: true };
      case 'pairing:refuse':
        liaison.pairing?.refuse();
        return { ok: true };
      case 'pairing:later':
        if (this.pairing !== null) this.postponed.add(this.pairing.machineId);
        return { ok: true };
      case 'pairing:open':
        if (this.pairing !== null) this.postponed.delete(this.pairing.machineId);
        this.endQuiet();
        return { ok: true };
      case 'notice:dismiss': {
        const about =
          this.notice?.kind === 'unsaved-end' && this.notice.how !== 'unconfirmed'
            ? this.unsavedNotice?.matchId
            : this.notice?.kind === 'game-crashed'
              ? this.crashMatchId
              : null;
        this.notice = null;
        this.readFate(about ?? null);
        this.sayUnsavedEnd();
        return { ok: true };
      }
      case 'app:quit-confirm':
        this.quitConfirm = false;
        this.closeConfirmed = true;
        this.deps.requestQuit();
        return { ok: true };
      case 'app:quit-cancel':
        this.quitConfirm = false;
        return { ok: true };
      case 'window:toggle-fullscreen':
        this.window?.toggleFullscreen();
        return { ok: true };
      case 'window:set-fullscreen':
        this.window?.setFullscreen((arg as IntentArgs['window:set-fullscreen']).fullscreen);
        return { ok: true };
      case 'library:install-older':
        return this.installOlder();
      case 'library:install-file':
        return this.installFromFile();
      case 'library:opened':
        this.deps.updates?.checkIfStale();
        return { ok: true };
      case 'update:retry':
        this.deps.updates?.retry();
        return { ok: true };
      case 'update:play-anyway':
        this.deps.updates?.playAnyway((arg as IntentArgs['update:play-anyway']).gameId);
        return { ok: true };
      case 'app-update:download':
        this.deps.appUpdate?.download();
        return { ok: true };
      case 'app-update:later':
        this.deps.appUpdate?.later();
        return { ok: true };
    }
  }

  // Jeux installés (ADR 0010) ----------------------------------------------------

  /** Pas de partie en cours ni en arrêt: les mises à jour peuvent se télécharger et s'installer. */
  canUpdate(): boolean {
    return this.running === null && this.stopping === null;
  }

  /** Ni partie, ni décompte vers une partie: les fichiers d'un jeu peuvent changer. */
  mayReplaceGames(): boolean {
    const counting = [this.sessions.own.salon, this.sessions.peer?.salon ?? null].some(
      (salon) => (salon?.countdownEndsAt ?? null) !== null,
    );
    return this.canUpdate() && !counting;
  }

  /** Au repos et sans salon: la bibliothèque peut changer sous les joueurs. */
  canRereadGames(): boolean {
    return this.canUpdate() && this.salonView() === null;
  }

  /** Import, mise à jour ou réparation de ce jeu: aucune partie n'en démarre d'ici la fin. */
  setInstalling(id: string, version: string, working: boolean): void {
    if (working) {
      this.installing.set(id, version);
      // Déjà dit « C'est parti »: l'arrivée de l'autre lancerait la partie au milieu de l'installation.
      const salon = this.salonView();
      if (salon?.game.id === id && salon.selfReady) {
        this.readyAside = {
          gameId: id,
          version: this.gameVersion(id) ?? '',
          offer: this.offeredNow(),
        };
        this.deps.liaison.setReady(false);
      }
    } else {
      this.installing.delete(id);
      this.giveReadyBack(id);
    }
    this.publish();
  }

  /** L'installation a échoué: le joueur avait dit « C'est parti », il n'a pas à le redire. */
  private giveReadyBack(id: string): void {
    const aside = this.readyAside;
    if (aside?.gameId !== id || this.installing.has(id)) return;
    const salon = this.salonView();
    const same = salon?.game.id === id && this.gameVersion(id) === aside.version;
    // En ligne, l'échec se lit d'abord: « Jouer quand même » rend aussi le « C'est parti ».
    if (same && this.blockedByUpdate(id)) return;
    this.readyAside = null;
    if (!same || salon.versionGap !== null) return;
    // Le oui valait pour la partie montrée alors: une autre se relit d'abord.
    if (this.offeredNow() !== aside.offer) return;
    if (salon.role === 'host' && this.saveBlocks(salon)) return;
    this.deps.liaison.setReady(true);
  }

  /** Partie proposée au salon, telle que « C'est parti » l'accepte. */
  private offeredNow(): string {
    const game = this.active()?.session.salon?.game;
    return game === undefined ? '' : JSON.stringify(seenGame(game));
  }

  announceNoArchive(name: string): void {
    this.gameToast('archive-not-kept', name, '');
  }

  /** Avis de nouvelle version de Duo, ou `null` pour le retirer. */
  setAppUpdate(view: AppUpdateView | null, latest = false): void {
    this.appUpdate = view;
    this.duoIsLatest = latest;
    this.publish();
  }

  /** État des mises à jour publié par la recherche. */
  setUpdates(snapshot: UpdatesSnapshot): void {
    const before = this.updates.check;
    this.updates = snapshot;
    const { check } = snapshot;
    // Chaque recherche finie rend un nouvel objet, même silencieuse; une progression garde le même.
    if (check.kind !== 'checking' && check !== before) this.checksDone += 1;
    // Un serveur qui répond mal prouve qu'Internet marche.
    if (check.kind !== 'checking')
      this.lastCheck = check.kind === 'unreachable' && !isOffline(check) ? 'ok' : check.kind;
    if (this.readyAside !== null) this.giveReadyBack(this.readyAside.gameId);
    this.publish();
  }

  private updateOf(gameId: string): GameUpdateView | null {
    const version = this.installing.get(gameId);
    return version === undefined
      ? (this.updates.games.get(gameId) ?? null)
      : { kind: 'installing', version };
  }

  private blockedByUpdate(gameId: string): boolean {
    return launchGate(this.updateOf(gameId), this.updates.check).kind !== 'open';
  }

  /** Rejoindre n'attend pas la fin d'une recherche: seulement une mise à jour qu'elle a trouvée. */
  private updateHolds(gameId: string): boolean {
    const gate = launchGate(this.updateOf(gameId), this.updates.check).kind;
    return gate === 'updating' || gate === 'failed';
  }

  /** Version que Duo fait tourner pour ce jeu, `null` s'il est absent. */
  gameVersion(id: string): string | null {
    return this.games.get(id)?.manifest.version ?? null;
  }

  /** Catalogue relu après une installation: jamais pendant une partie. */
  async setGames(games: readonly GameEntry[]): Promise<void> {
    const before = this.games;
    this.games = new Map(games.map((game) => [game.manifest.id, game]));
    this.watchRelay(before);
    this.leaveBrokenSalon();
    this.tellGames();
    await this.refreshSaveSummaries();
    // Un jeu arrivé ou mis à jour depuis la connexion n'a pas été comparé (ou pas avec le plafond
    // de cette version): l'autre machine a peut-être sa partie.
    const added = games.some(
      (game) =>
        game.manifest.saves !== null &&
        before.get(game.manifest.id)?.manifest.version !== game.manifest.version,
    );
    if (added && this.peer !== null) this.compareWith(this.peer.machineId);
    // Salon de l'hôte: il annonce tout de suite la nouvelle version, sans se refermer.
    const salon = this.sessions.own.salon;
    const installed = salon === null ? undefined : this.games.get(salon.game.id);
    if (
      salon !== null &&
      installed !== undefined &&
      this.sessions.own.match === null &&
      installed.manifest.version !== salon.game.version
    ) {
      this.deps.liaison.selectVersion(installed.manifest.version);
    }
    this.withdrawReady();
    this.publish();
  }

  /** La version fournie avec Duo prend la place de l'installée, abîmée, dans le salon où l'on est. */
  private watchRelay(before: ReadonlyMap<string, GameEntry>): void {
    const id = this.active()?.session.salon?.game.id;
    if (id === undefined) return;
    const now = this.games.get(id)?.source;
    if (now !== 'bundled') this.relayed = null;
    else if (before.get(id)?.source === 'installed') this.relayed = id;
  }

  /** Son jeu ne peut plus se lancer ici: le salon se ferme chez les deux, et la réparation peut commencer. */
  private leaveBrokenSalon(): void {
    const active = this.active();
    const id = active?.session.salon?.game.id;
    if (active === null || id === undefined || active.session.match !== null) return;
    // La version fournie avec Duo a pris le relais, peut-être avant que la partie soit finie ici: salon
    // ouvert, la récente ne se réparerait pas, et les deux joueurs resteraient avec deux versions.
    const replaced =
      this.relayed === id
        ? (this.deps.brokenGames?.().find((game) => game.id === id) ?? null)
        : null;
    const broken = this.brokenGame(id) ?? replaced;
    if (this.games.has(id) && broken === null) return;
    this.relayed = null;
    const retained = broken?.held === true ? { held: true as const } : {};
    // « Retour au salon » serait faux: il se ferme.
    if (this.notice === null || this.notice.kind === 'load-failed')
      this.notice = {
        kind: 'game-broken',
        ...retained,
        gameName: broken?.name ?? this.games.get(id)?.manifest.name ?? id,
      };
    else if (this.notice.kind === 'game-crashed' && this.notice.where === 'self')
      this.notice = { ...this.notice, ...retained, salonClosed: true };
    if (compareVersions(this.peer?.appVersion ?? '0.0.0', SHARES_SAVES_SINCE) >= 0)
      this.deps.liaison.sendSave({ k: 'broken', game: id, ...retained });
    if (active.role === 'host') this.deps.liaison.closeSalon();
    else this.deps.liaison.leaveSalon();
  }

  /** Réglages d'un jeu qui n'ont pas pu s'écrire (M-22). */
  announceSettingsFailure(gameId: string): void {
    this.gameToast('game-settings-failed', this.games.get(gameId)?.manifest.name ?? '', '');
  }

  /** Notification d'un jeu téléchargé et installé. */
  announceInstalled(outcome: InstallSuccess): void {
    // La même version remise en place: ce n'est ni un jeu neuf ni une mise à jour.
    if (outcome.previous === outcome.version) {
      this.announceRepaired(outcome.name, outcome.version);
      return;
    }
    const older =
      outcome.previous !== null && compareVersions(outcome.version, outcome.previous) < 0;
    this.gameToast(
      older
        ? (this.deps.parkedVersion?.(outcome.id) ?? null) === null
          ? 'game-older'
          : 'game-older-parked'
        : outcome.previous === null
          ? 'game-installed'
          : 'game-updated',
      outcome.name,
      outcome.version,
    );
  }

  private async installFromFile(): Promise<IntentResult> {
    // Le salon d'en face, simple invitation, n'empêche rien: c'est souvent lui qui réclame ce fichier.
    if (!this.canRereadGames() || !this.mayReplaceGames()) {
      this.gameToast('install-busy', '', '');
      return { ok: true };
    }
    return this.tellImport(await this.deps.installFromFile());
  }

  private async installOlder(): Promise<IntentResult> {
    if (this.notice?.kind !== 'older-package') return { ok: false, error: 'rien à installer' };
    this.notice = null;
    if (!this.canRereadGames() || !this.mayReplaceGames()) {
      this.gameToast('install-busy', '', '');
      return { ok: true };
    }
    return this.tellImport((await this.deps.installOlder?.()) ?? null);
  }

  private tellImport(outcome: InstallOutcome | null): IntentResult {
    if (outcome === null) return { ok: true };
    if (outcome.ok) {
      this.announceInstalled(outcome);
      return { ok: true };
    }
    const about = outcome.reason === 'not-newer' ? outcome.id : null;
    const served = about === null ? undefined : this.games.get(about);
    const damaged = this.deps.brokenGames?.().some(({ id }) => id === about) === true;
    switch (outcome.reason) {
      case 'invalid':
        this.gameToast('install-invalid', '', '');
        break;
      case 'not-newer':
        // La récente est abîmée, celle du fichier est entière: au joueur de choisir.
        if (
          this.deps.installOlder !== undefined &&
          outcome.offered !== undefined &&
          compareVersions(outcome.offered, outcome.version) < 0 &&
          // Celle fournie avec Duo se joue déjà, et l'emporterait sur le fichier.
          (served?.source !== 'bundled' ||
            compareVersions(outcome.offered, served.manifest.version) > 0) &&
          damaged
        ) {
          this.notice = {
            kind: 'older-package',
            gameName: outcome.name,
            version: outcome.offered,
            broken: outcome.version,
            peer: this.peerCopy(outcome.id),
            playing:
              served?.source === 'bundled' && served.compatible ? served.manifest.version : null,
          };
          this.publish();
          break;
        }
        this.gameToast(
          damaged || this.brokenGame(outcome.id) !== null ? 'install-older' : 'install-not-newer',
          outcome.name,
          outcome.version,
        );
        break;
      case 'unsupported':
        this.gameToast('install-unsupported', outcome.name, '');
        break;
      case 'busy':
        this.gameToast('install-busy', '', '');
        break;
      case 'io':
        this.gameToast(
          outcome.cause === 'disk-full'
            ? 'install-failed'
            : outcome.cause === 'locked'
              ? 'install-held'
              : 'install-error',
          '',
          '',
        );
        break;
    }
    return { ok: true };
  }

  /** Version de ce jeu chez l'autre joueur, si son Duo la dit. */
  private peerCopy(id: string): { readonly name: string; readonly version: string } | null {
    const version = this.peer?.games?.find((game) => game.id === id)?.version;
    const name = this.peer?.profile.pseudo;
    return version === undefined || name === undefined ? null : { name, version };
  }

  setImporting(working: boolean): void {
    this.importing = working;
    this.publish();
  }

  announceSettling(name: string, version: string): void {
    this.gameToast('install-settling', name, version);
  }

  announceRepaired(name: string, version: string): void {
    this.gameToast('game-repaired', name, version);
  }

  /** Retenu par un autre programme, il s'ouvre de nouveau. */
  announceReleased(id: string, name: string): void {
    const waiting = this.sessions.peer?.salon?.game.id === id;
    this.gameToast(waiting ? 'game-released-join' : 'game-released', name, '');
  }

  announceUnreadable(name: string, held = false): void {
    // Une version plus ancienne, fournie avec Duo, se joue à sa place.
    const played = [...this.games.values()].find(
      ({ source, manifest }) => source === 'bundled' && manifest.name === name,
    );
    if (played === undefined) this.gameToast(held ? 'game-held' : 'game-unreadable', name, '');
    else
      this.gameToast(
        held ? 'game-newer-held' : 'game-newer-unreadable',
        name,
        played.manifest.version,
      );
    this.publish();
  }

  private gameToast(kind: GameToastKind, game: string, version: string): void {
    this.toastId += 1;
    const id = this.toastId;
    this.toasts = shownToasts([...this.toasts, { id, kind, game, version }]);
    setTimeout(() => {
      this.toasts = this.toasts.filter((item) => item.id !== id);
      this.publish();
    }, TOAST_MS);
    this.publish();
  }

  onFullscreenChange(fullscreen: boolean): void {
    if (this.settings.fullscreen === fullscreen) return;
    void this.updateSettings({ fullscreen }).catch((error: unknown) => {
      this.logSettingsError(error);
    });
    this.publish();
  }

  private logSettingsError(error: unknown): void {
    this.deps.journal.write('warn', 'platform', 'settings-save-failed', {
      message: error instanceof Error ? error.message : String(error),
    });
  }

  onResize(bounds: Rectangle): void {
    this.gameHost?.setBounds(bounds);
  }

  publish(): void {
    if (this.publishQueued) return;
    this.publishQueued = true;
    queueMicrotask(() => {
      this.publishQueued = false;
      for (const wake of this.wakers.splice(0)) wake();
      try {
        const idle = this.canUpdate();
        if (idle !== this.lastIdle) {
          this.lastIdle = idle;
          this.deps.onIdleChange(idle);
        }
        // Décompte annulé: une installation refusée pendant ce temps reprend.
        const free = this.mayReplaceGames();
        if (free && !this.lastFree) this.deps.onIdleChange(true);
        this.lastFree = free;
        const state = this.snapshot();
        this.window?.publish(state);
        this.seekDuo(state.salon?.versionGap?.needsDuo === true);
        this.seekVersion(state.salon?.versionGap ?? null);
        const { salon } = this.sessions.own;
        if (salon !== null) this.sync.saySlot(salon.game.id);
        this.applyLayer();
      } catch (error) {
        this.deps.journal.write('error', 'platform', 'publish-failed', {
          message: error instanceof Error ? (error.stack ?? error.message) : String(error),
        });
      }
    });
  }

  /** « Mets Duo à jour »: encore faut-il l'avoir trouvé, et la recherche ordinaire attend six heures. */
  private seekDuo(wanted: boolean): void {
    if (wanted === (this.duoTimer !== null)) return;
    if (this.duoTimer !== null) clearInterval(this.duoTimer);
    this.duoTimer = null;
    if (!wanted || this.closing !== null) return;
    this.deps.appUpdate?.recheck?.();
    this.duoTimer = setInterval(() => {
      if (this.appUpdate === null) this.deps.appUpdate?.recheck?.();
    }, DUO_SEEK_MS);
    this.duoTimer.unref();
  }

  async refreshSaveSummaries(): Promise<void> {
    for (const game of this.games.values()) await this.refreshSave(game.manifest.id);
  }

  /** Relit l'emplacement d'un jeu, et tient (`follow`) le choix du salon d'accord avec lui. */
  private async refreshSave(gameId: string, follow = true): Promise<void> {
    if ((this.games.get(gameId)?.manifest.saves ?? null) === null) return;
    try {
      this.slots.set(gameId, await this.deps.saves.status(gameId));
    } catch (error) {
      // Dossier tenu par un autre programme: on garde ce que l'on savait.
      this.deps.journal.write('warn', 'saves', 'status-failed', {
        game: gameId,
        message: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    this.copies.delete(gameId);
    this.sync.saySlot(gameId);
    this.holdDeparture(gameId);
    await this.locateAside(gameId);
    const { salon, match } = this.sessions.own;
    if (follow && salon?.game.id === gameId && match === null && !this.quitting) {
      const save = this.saveSummary(gameId);
      const same =
        save?.label === salon.game.save?.label && save?.writtenAt === salon.game.save?.writtenAt;
      // La partie a changé depuis le choix: on propose de la continuer, jamais de l'écraser.
      if (!same) this.deps.liaison.selectSave(save === null ? 'new' : 'continue', save);
    }
    this.publish();
  }

  /** La partie mise de côté par Duo est-elle aussi sur ce disque, ou seulement chez l'autre ? */
  private async locateAside(gameId: string): Promise<void> {
    const head = this.slotHead(gameId);
    const newest = head?.backups.find((copy) => setAsideByDuo(copy, head));
    if (newest === undefined) {
      this.asideAbsent.delete(gameId);
      return;
    }
    let data: Uint8Array | null;
    try {
      data = await this.deps.saves.revision(gameId, newest.sha256);
    } catch {
      // Tenue par un autre programme: elle est ici.
      this.asideAbsent.delete(gameId);
      return;
    }
    if (data === null) this.asideAbsent.add(gameId);
    else {
      this.asideAbsent.delete(gameId);
      this.conflicts.delete(gameId);
    }
  }

  private saveSummary(gameId: string): SaveSummary | null {
    const slot = this.slots.get(gameId);
    return slot?.kind === 'ok' ? slot.summary : null;
  }

  /** La partie de cet emplacement est-elle aussi celle du joueur présent ? */
  private ofPeer(head: SaveHead | null): boolean {
    const members = head?.members ?? null;
    return members === null || this.peer === null || members.includes(this.peer.machineId);
  }

  private slotHead(gameId: string): SaveHead | null {
    const slot = this.slots.get(gameId);
    return slot?.kind === 'ok' ? slot.head : null;
  }

  /**
   * Comparaison en cours, deux parties entre lesquelles choisir, partie écrite par une version plus
   * récente du jeu (M-34), ou partie de l'autre pas reçue ici, sans confirmation.
   */
  private saveBlocks(salon: SalonView): boolean {
    const note = salon.saveNote;
    return (
      salon.saveSyncing ||
      this.isStalled(salon.game.id) ||
      mustChoose(note) ||
      (salon.saveChoice === 'continue' && note?.kind === 'newer') ||
      (note?.kind === 'unreceived' && !note.accepted)
    );
  }

  private saveNote(game: GameEntry): SaveNoteView | null {
    const { id, version } = game.manifest;
    const slot = this.slots.get(id);
    if (this.isStalled(id)) return { kind: 'stuck', where: 'here' };
    const theirs = this.sync.choice(id);
    if (theirs !== null && slot?.kind === 'ok')
      return {
        kind: 'choice',
        here: this.choiceView(id, slot.head),
        there: this.choiceView(id, theirs),
      };
    const missed = this.sync.unreceived(id);
    const accepted = this.sync.isAccepted(id);
    const newer =
      slot?.kind === 'ok' && compareVersions(slot.head.gameVersion, version) > 0
        ? slot.head.gameVersion
        : null;
    // Une fois accepté de jouer sans elle, la partie d'ici reste soumise à ses propres règles (M-34).
    if (missed !== null && !(accepted && newer !== null))
      return {
        kind: 'unreceived',
        label: missed.head?.label ?? '',
        writtenAt: missed.head === null ? null : shownDateOf(missed.head),
        cause: missed.cause,
        other: missed.other,
        accepted,
        ...(missed.refused === true ? { refused: true } : {}),
      };
    const elsewhere = this.sync.isBusy(id) ? null : this.sync.elsewhere(id);
    if (slot === undefined || slot.kind === 'empty')
      return elsewhere === null ? null : { kind: 'elsewhere', where: elsewhere };
    if (slot.kind === 'unreadable') return { kind: 'unreadable' };
    if (newer !== null) return { kind: 'newer', version: newer };
    const found = this.foundNoteHere(id);
    if (found !== null) return found;
    if (slot.fallback || slot.recovered) return { kind: 'fallback', label: slot.summary.label };
    const conflict = this.conflicts.get(id);
    if (conflict !== undefined) return { kind: 'conflict', ...conflict, absent: true };
    const aside = this.unseenAside(id, slot.head);
    if (aside !== null)
      return {
        kind: 'conflict',
        ...sidesOf(slot.head, aside),
        ...(this.asideAbsent.has(id) ? { absent: true } : {}),
        ...(aside.reason === 'conflict' ? {} : { foreign: true }),
      };
    // Une partie des deux joueurs est ici: elle va passer devant celle d'en face, et ce sera dit.
    if (elsewhere === null || (elsewhere === 'there' && this.ofPeer(slot.head))) return null;
    return { kind: 'elsewhere', where: elsewhere };
  }

  private foundNoteHere(gameId: string): FoundNote | null {
    const slot = this.slots.get(gameId);
    const found = this.foundHere(gameId);
    if (found === null || slot?.kind !== 'ok') return null;
    return {
      kind: 'found',
      where: 'here',
      left: this.sync.slotThere(gameId).left === found.sha256,
      id: found.sha256,
      label: found.label ?? '',
      writtenAt: shownDateOf(found),
      progress: found.progress,
      current: slot.summary.label,
      currentAt: slot.summary.writtenAt,
      currentProgress: slot.fallback ? null : slot.head.progress,
      ...doubtOf(found, shownDateOf(found), slot.summary.writtenAt),
    };
  }

  /** Sauvegarde retrouvée ici, plus récente que la courante, que l'hôte n'a pas choisi de laisser. */
  private foundHere(gameId: string): Card | null {
    const slot = this.slots.get(gameId);
    if (slot?.kind !== 'ok') return null;
    const { newerAll, head } = slot;
    // Jouée avec un autre ordinateur: ce n'est pas la suite de la partie des joueurs présents. Elle
    // reste dans la liste, avec cette mention, et n'en cache pas une autre.
    const peer = this.peer?.machineId;
    const common = peer !== undefined && this.ofPeer(head);
    // L'hôte joue sans la partie d'en face: arrivée ici sans pouvoir s'inscrire, c'est toujours elle.
    const agreed = this.sync.isAccepted(gameId);
    const left = agreed ? [this.sync.unreceived(gameId)?.head?.sha256] : [];
    const current = this.sync.peerSha(gameId);
    const newer =
      newerAll.find(
        (card) =>
          (!common || card.members?.includes(peer) !== false) &&
          !left.includes(card.sha256) &&
          // Reçue d'en face sans avoir pu s'inscrire: déjà proposée là-bas, elle n'en cache pas une autre.
          card.sha256 !== current,
      ) ?? null;
    if (newer === null || this.keptOver(gameId, newer.sha256)) return null;
    // Laissée de côté, elle ne dispense plus de dire celle-ci.
    if (agreed) return newer;
    // La partie d'en face est déjà là, ou plus loin: seule la tête d'ici n'a pas pu la suivre.
    const theirs = this.sync.peerSha(gameId);
    const behind =
      theirs !== null && theirs !== head.sha256 && newer.revision <= this.sync.peerRevision(gameId);
    return behind ? null : newer;
  }

  private keptOver(gameId: string, sha256: string): boolean {
    return this.settings.keptOver[gameId]?.includes(sha256) === true;
  }

  /**
   * La même, sur l'autre ordinateur. L'hôte la mesure à sa propre tête, et y a peut-être déjà
   * répondu; l'invité lit ce que l'hôte dit.
   */
  private foundThere(gameId: string, self: Role): FoundNote | null {
    const { found } = this.sync.slotThere(gameId);
    if (found === null) return null;
    if (self === 'host') {
      const slot = this.slots.get(gameId);
      if (slot?.kind !== 'ok' || this.keptOver(gameId, found.sha)) return null;
      if (!isNewer(found, slot.head)) return null;
      return this.foundNote({
        ...found,
        current: {
          label: slot.summary.label,
          writtenAt: slot.summary.writtenAt,
          progress: slot.fallback ? null : slot.head.progress,
        },
      });
    }
    return this.foundNote(found);
  }

  private foundNote(found: NonNullable<SlotState['found']>): FoundNote {
    return {
      kind: 'found',
      where: 'there',
      left: false,
      id: found.sha,
      label: found.label,
      writtenAt: found.writtenAt,
      progress: found.progress,
      current: found.current.label,
      currentAt: found.current.writtenAt ?? 0,
      currentProgress: found.current.progress,
      ...doubtOf(found, found.writtenAt, found.current.writtenAt),
    };
  }

  /** Ce que l'autre salon doit savoir de cet emplacement. La partie d'un autre duo ne se dit pas. */
  private slotState(gameId: string): SlotState {
    const slot = this.slots.get(gameId);
    const found = this.foundHere(gameId);
    const peer = this.peer?.machineId;
    const ours =
      peer !== undefined &&
      found !== null &&
      slot?.kind === 'ok' &&
      // Sauvegarde de Duo 0.4, qui ne disait pas ses joueurs: ceux de la partie dont elle est la
      // suite directe. Inconnus aussi, cette partie est tenue pour commune (`mayLeave`).
      (found.members === null
        ? found.follows === slot.head.sha256
        : found.members.includes(peer)) &&
      this.ofPeer(slot.head);
    const theirs = this.sync.slotThere(gameId).found?.sha;
    const game = this.games.get(gameId);
    const choosing =
      game !== undefined && this.inSalon(gameId) && mustChoose(this.noteFor(game, 'host'));
    return {
      stuck: this.isStalled(gameId),
      ...(choosing ? { choosing } : {}),
      left: theirs !== undefined && this.keptOver(gameId, theirs) ? theirs : null,
      found:
        found === null || !ours
          ? null
          : {
              sha: found.sha256,
              revision: found.revision,
              follows: found.follows ?? null,
              ...(found.dated === true ? { dated: true } : {}),
              ...(found.clock === true ? { clock: true } : {}),
              label: found.label ?? '',
              writtenAt: shownDateOf(found),
              progress: found.progress,
              current: {
                label: slot.summary.label,
                writtenAt: slot.summary.writtenAt,
                progress: slot.fallback ? null : slot.head.progress,
              },
            },
    };
  }

  private leaveFound(gameId: string, sha256: string): void {
    this.deps.saves.leave(gameId, sha256).then(
      () => {
        this.copies.delete(gameId);
        this.publish();
      },
      (error: unknown) => {
        this.deps.journal.write('warn', 'saves', 'found-not-set-aside', {
          game: gameId,
          message: String(error),
        });
      },
    );
  }

  /** L'hôte s'était dit prêt avant de savoir qu'il y avait un choix à faire. */
  private holdDeparture(gameId: string): void {
    const { salon } = this.sessions.own;
    if (!this.inSalon(gameId) || salon?.ready.host !== true) return;
    if (mustChoose(this.salonView()?.saveNote ?? null)) this.deps.liaison.setReady(false);
  }

  /** L'hôte garde la partie proposée: la retrouvée ira dans la liste, et ce choix ne se redemande pas. */
  private keepSave(id: string | null): IntentResult {
    const { salon, match } = this.sessions.own;
    const note = this.salonView()?.saveNote ?? null;
    if (salon === null || match !== null || note?.kind !== 'found')
      return { ok: false, error: 'rien à garder' };
    // La note a changé pendant le geste: rien ne s'écarte sans avoir été lu.
    if (id !== null && id !== note.id) return { ok: false, error: SAVE_CHANGED };
    const gameId = salon.game.id;
    const kept = [...(this.settings.keptOver[gameId] ?? []), note.id].slice(-KEPT_OVER_MAX);
    this.deps.journal.write('info', 'saves', 'found-left', { game: gameId, where: note.where });
    void this.updateSettings({ keptOver: { ...this.settings.keptOver, [gameId]: kept } }).catch(
      (error: unknown) => {
        this.logSettingsError(error);
      },
    );
    if (note.where === 'here') this.leaveFound(gameId, note.id);
    this.sync.saySlot(gameId);
    // « Continuer celle-ci » nomme la partie proposée, même après « Nouvelle partie ».
    const save = this.saveSummary(gameId);
    this.deps.liaison.selectSave(save === null ? 'new' : 'continue', save, true);
    return { ok: true };
  }

  /**
   * Dernière partie que Duo a mise de côté de lui-même, tant que ce salon ne l'a pas dite: lue dans
   * la tête, elle ne se perd pas quand Duo se ferme avant que les joueurs n'ouvrent le salon.
   */
  private unseenAside(gameId: string, head: SaveHead): SaveBackup | null {
    const newest = head.backups.find((copy) => setAsideByDuo(copy, head)) ?? null;
    return newest === null || newest.at <= (this.settings.seenConflicts[gameId] ?? -1)
      ? null
      : newest;
  }

  /** Le salon l'a dit, et les joueurs ont lancé une partie, choisi, ou repris une copie. */
  private markAsideSeen(gameId: string, head: SaveHead | null): void {
    this.conflicts.delete(gameId);
    this.sync.forgetSetAside(gameId);
    const seen = head?.backups.find((copy) => setAsideByDuo(copy, head))?.at;
    if (seen === undefined || seen <= (this.settings.seenConflicts[gameId] ?? -1)) return;
    void this.updateSettings({
      seenConflicts: { ...this.settings.seenConflicts, [gameId]: seen },
    }).catch((error: unknown) => {
      this.logSettingsError(error);
    });
  }

  private choiceView(gameId: string, head: SaveHead): SaveChoiceView {
    const writtenAt = Date.parse(head.writtenAt);
    const session = this.historyFor(gameId).items.find(
      (item) => Math.abs(item.endedAt - writtenAt) <= SAME_SESSION_MS,
    );
    return {
      label: head.label,
      progress: head.progress,
      writtenAt: shownDateOf(head) ?? 0,
      durationMs: session?.durationMs ?? null,
    };
  }

  /**
   * Choix ou reprise: « en route » si le disque tarde, et mené au bout s'il finit par répondre. Rien
   * ne se lance entre-temps, et l'aboutissement se dit à l'hôte comme à l'invité.
   */
  private async whole(start: (gameId: string) => Promise<IntentResult>): Promise<IntentResult> {
    const { salon, match } = this.sessions.own;
    if (salon === null || match !== null) return { ok: false, error: 'pas de salon ouvert ici' };
    const gameId = salon.game.id;
    // Une seconde demande derrière la première ferait changer la partie deux fois de suite.
    if (this.isStalled(gameId)) return { ok: false, error: DISK_BUSY };
    const work = start(gameId);
    try {
      return await this.answered(work, gameId);
    } catch (error) {
      this.deps.journal.write('warn', 'saves', 'choice-not-stored', { message: String(error) });
      if (writeFailureOf(error) !== 'stuck')
        return { ok: false, error: 'enregistrement impossible' };
      const ended = (result: IntentResult): void => {
        if (!result.ok) this.toast('save-unchanged');
        else if (this.inSalon(gameId))
          this.toast('save-changed', this.saveSummary(gameId)?.label ?? null);
        this.publish();
      };
      void work.then(ended, (late: unknown) => {
        ended({ ok: false, error: String(late) });
      });
      return { ok: false, error: STILL_RUNNING };
    }
  }

  /** Le salon de ce jeu est ouvert ici, sans partie en cours. */
  private inSalon(gameId: string): boolean {
    const { salon, match } = this.sessions.own;
    return salon?.game.id === gameId && match === null && !this.quitting;
  }

  /** Propose la partie choisie ou reprise, si les joueurs sont toujours dans ce salon. */
  private offerPicked(gameId: string): void {
    const save = this.saveSummary(gameId);
    if (save !== null && this.inSalon(gameId)) this.deps.liaison.selectSave('continue', save, true);
  }

  private isStalled(gameId: string): boolean {
    return this.stalled.has(gameId);
  }

  /** Travail que le disque retient: le salon le dit et garde le départ jusqu'à sa fin. */
  private stall(gameId: string, work: Promise<unknown>): void {
    this.stalled.set(gameId, (this.stalled.get(gameId) ?? 0) + 1);
    const done = (): void => {
      const left = (this.stalled.get(gameId) ?? 1) - 1;
      if (left > 0) this.stalled.set(gameId, left);
      else {
        this.stalled.delete(gameId);
        this.sync.saySlot(gameId);
        void this.refreshSave(gameId);
      }
      this.publish();
    };
    work.then(done, done);
    this.sync.saySlot(gameId);
    this.publish();
  }

  private async chooseSave(
    gameId: string,
    { keep, here, there }: IntentArgs['salon:choose-save'],
  ): Promise<IntentResult> {
    // Une tête neuve a pu arriver d'en face pendant la lecture.
    const [mine, theirs] = [this.slotHead(gameId), this.sync.choice(gameId)];
    if (
      (here !== undefined && here !== mine?.sha256) ||
      (there !== undefined && there !== theirs?.sha256)
    )
      return { ok: false, error: SAVE_CHANGED };
    const head = await this.sync.choose(gameId, keep);
    if (head === null) return { ok: false, error: 'rien à choisir' };
    this.deps.journal.write('info', 'saves', 'chosen', { game: gameId, keep });
    this.lastWritten = { gameId, head };
    this.markAsideSeen(gameId, head);
    await this.refreshSave(gameId, false);
    this.offerPicked(gameId);
    return { ok: true };
  }

  /** Copies de secours pour le salon; lues à la demande, puis à chaque changement. */
  private copiesFor(gameId: string): readonly SaveCopyView[] {
    const known = this.copies.get(gameId);
    if (known !== undefined) return known;
    if (!this.copiesLoading.has(gameId)) {
      this.copiesLoading.add(gameId);
      const slot = this.slots.get(gameId);
      void this.deps.saves
        .backups(gameId)
        .then(
          (copies) => {
            // Version précédente déjà proposée par « Continuer »: pas deux fois.
            const shown = slot?.kind === 'ok' && slot.fallback ? slot.summary : null;
            this.copies.set(
              gameId,
              copies
                .map((copy): SaveCopyView => ({
                  id: copy.sha256,
                  label: copy.label ?? '',
                  writtenAt: copy.writtenAt === null ? null : Date.parse(copy.writtenAt),
                  reason:
                    copy.place === 'cited'
                      ? copy.reason
                      : copy.lost === true
                        ? 'found'
                        : copy.place,
                  held: copy.held,
                  progress: copy.progress,
                  ahead: copy.ahead,
                  ...(copy.clock === true ? { clock: true as const } : {}),
                  elsewhere:
                    this.peer !== null &&
                    copy.members !== null &&
                    !copy.members.includes(this.peer.machineId),
                }))
                .filter(
                  (copy) => copy.label !== shown?.label || copy.writtenAt !== shown.writtenAt,
                ),
            );
          },
          (error: unknown) => {
            this.copies.set(gameId, []);
            this.deps.journal.write('warn', 'saves', 'copies-failed', {
              game: gameId,
              message: String(error),
            });
          },
        )
        .then(() => this.deps.saves.hasMore(gameId))
        .then((more) => {
          if (more) this.moreCopies.add(gameId);
          else this.moreCopies.delete(gameId);
        })
        .catch(() => undefined)
        .finally(() => {
          this.copiesLoading.delete(gameId);
          this.publish();
        });
    }
    return [];
  }

  private async restoreSave(gameId: string, sha256: string): Promise<IntentResult> {
    if (this.sync.isBusy(gameId) || this.sync.choice(gameId) !== null)
      return { ok: false, error: COMPARING };
    const head = await this.deps.saves.restore(gameId, sha256, this.sync.peerRevision(gameId));
    if (head === null) return { ok: false, error: 'copie introuvable' };
    this.deps.journal.write('info', 'saves', 'restored', { game: gameId, revision: head.revision });
    this.lastWritten = { gameId, head };
    await this.sync.announceStored(gameId);
    this.recoverLostExit(gameId, head);
    this.markAsideSeen(gameId, head);
    await this.refreshSave(gameId, false);
    this.offerPicked(gameId);
    return { ok: true };
  }

  // Projections ---------------------------------------------------------------

  private summary(game: GameEntry): GameSummary {
    const { manifest } = game;
    const newer =
      game.source === 'bundled'
        ? this.deps.brokenGames?.().find(({ id }) => id === manifest.id)
        : undefined;
    return {
      id: manifest.id,
      name: manifest.name,
      version: manifest.version,
      mode: manifest.mode,
      play: manifest.play,
      durationMinutes: manifest.durationMinutes,
      description: manifest.description,
      // La version dans l'adresse: après la mise à jour d'un jeu, la bibliothèque recharge sa
      // vignette au lieu de garder l'ancienne image en mémoire sous la même adresse.
      thumbnailUrl: `duo-game://${manifest.id}/${manifest.thumbnail}?v=${encodeURIComponent(manifest.version)}`,
      actions: manifest.actions.map((action) => ({
        id: action.id,
        label: action.label,
        keys: action.keys,
        mouse: action.mouse ?? [],
      })),
      saves:
        manifest.saves === null
          ? null
          : { help: manifest.saves.help ?? null, onExit: manifest.saves.moments.includes('exit') },
      lastSave: this.saveSummary(manifest.id),
      update: this.updateOf(manifest.id),
      ...this.newerOf(newer),
      ...this.parkedOf(manifest.id, manifest.version),
    };
  }

  private parkedOf(id: string, version: string): Partial<GameSummary> {
    const parked = this.deps.parkedVersion?.(id) ?? null;
    if (parked === null || compareVersions(version, parked) >= 0) return {};
    return {
      parkedVersion: parked,
      ...(this.deps.isReturnAsked?.(id) === true ? { returnAsked: true as const } : {}),
      ...(this.deps.isReturning?.(id) === true ? { returning: true as const } : {}),
    };
  }

  private newerOf(newer: BrokenGame | undefined): Partial<GameSummary> {
    if (newer === undefined) return {};
    const view = this.brokenView(newer);
    const retained = newer.held === true ? { newerHeld: true as const } : {};
    return view.state === 'mending'
      ? { newerBroken: 'mending', ...retained }
      : { newerBroken: 'waiting', newerView: view, ...retained };
  }

  private peerView(): PeerView {
    if (this.peer !== null) return { status: 'present', profile: this.peer.profile };
    if (this.lastPeerProfile !== null) return { status: 'absent', profile: this.lastPeerProfile };
    return { status: 'unknown' };
  }

  private active(): Active {
    const { own, peer } = this.sessions;
    if (own.salon !== null || own.match !== null) return { role: 'host', session: own };
    if (peer?.salon?.guestJoined === true) return { role: 'guest', session: peer };
    return null;
  }

  private salonView(): SalonView | null {
    const active = this.active();
    // Plus de salon ni de partie: la prochaine ouverture recalcule la pastille.
    if (active === null) {
      this.salonNews = null;
      this.fullHistoryOpen = false;
    }
    const salon = active?.session.salon ?? null;
    if (active === null || salon === null) return null;
    const game = this.games.get(salon.game.id);
    if (game === undefined) return null;
    const self = active.role;
    const other: Role = self === 'host' ? 'guest' : 'host';
    const joined = self === 'guest' || salon.guestJoined;
    const gameId = game.manifest.id;
    const history = this.historyFor(gameId);
    const hasSaves = game.manifest.saves !== null;
    const head = this.slotHead(gameId);
    const note = this.noteFor(game, self);
    const theirs = this.sync.choice(gameId);
    // Un Duo d'en face trop ancien l'est quelle que soit la partie d'ici.
    const known =
      hasSaves && this.peer !== null && (this.ofPeer(head) || this.sync.phase === 'unsupported')
        ? this.sync.peerCopy(gameId, head?.sha256 ?? null)
        : 'unknown';
    // L'invité n'a rien à savoir de la copie, sauf que l'autre Duo n'en partage aucune (HR10).
    const copy =
      note?.kind === 'unreceived' ||
      note?.kind === 'choice' ||
      (self === 'guest' && known !== 'unsupported')
        ? 'unknown'
        : known;
    return {
      role: self,
      game: this.summary(game),
      news: this.newsFor(game),
      history: history.items.slice(0, HISTORY_SHOWN),
      total: history.total,
      fullHistory: this.fullHistoryOpen ? history.items : null,
      saveChoice: salon.game.saveChoice,
      save: salon.game.save,
      localSave: self === 'guest' && known === 'unsupported' ? this.saveSummary(gameId) : null,
      setAside: self === 'host' && hasSaves ? this.copiesFor(gameId) : [],
      moreCopies: self === 'host' && this.moreCopies.has(gameId),
      saveNote: note,
      ...(note?.kind === 'choice' && head !== null && theirs !== null
        ? { choiceIds: { here: head.sha256, there: theirs.sha256 } }
        : {}),
      saveProgress: this.progressOf(gameId, salon.game.save),
      saveSyncing: hasSaves && this.sync.isBusy(gameId),
      hostChooses: self === 'guest' && this.sync.slotThere(gameId).choosing === true,
      peerCopy: copy === 'unknown' ? null : copy,
      selfReady: salon.ready[self],
      peerReady: salon.ready[other],
      peerSeat: !joined ? 'waiting' : this.linkUp && this.peer !== null ? 'joined' : 'lost',
      countdownEndsAt: salon.countdownEndsAt,
      versionGap: joined ? this.versionGap(self, salon.game) : null,
    };
  }

  private noteFor(game: GameEntry, self: Role): SaveNoteView | null {
    const note = this.saveNote(game);
    const id = game.manifest.id;
    const cause = this.sync.undelivered(id);
    const without = this.sync.playsWithout(id);
    const undelivered = (): SaveNoteView | null => {
      if (cause === null && !without) return null;
      const left = this.leftOut(id, without);
      return {
        kind: 'undelivered',
        label: left?.label ?? '',
        writtenAt: left?.writtenAt ?? null,
        cause: cause ?? 'transfer',
        without,
        ...(without && this.leftBehind.get(id)?.rank === 'ahead' ? { ahead: true } : {}),
      };
    };
    // La copie que l'autre n'a pas pu écrire se dit déjà sous la partie (`peerCopy`).
    if (self === 'host') {
      // Sans la partie d'en face, d'accord: reste à choisir celle que l'on joue ici.
      const agreed = note?.kind === 'unreceived' && note.accepted;
      const here = agreed ? this.foundNoteHere(id) : note?.kind === 'found' ? note : null;
      if (note === null || agreed || here !== null || PASSING_NOTES.includes(note.kind)) {
        const there = this.foundThere(id, self);
        const found = surest(here, there);
        if (found !== null && this.slotHead(id) !== null) {
          if (agreed) return { ...found, missing: missingOf(note) };
          return this.isLatest(id, found) ? { ...found, latest: true } : found;
        }
      }
      return note ?? (cause === 'unread' ? undelivered() : null);
    }
    if (this.sync.slotThere(id).stuck) return { kind: 'stuck', where: 'there' };
    // L'invité ne lance rien: seul le concerne ce qui touche aussi l'autre ordinateur (M-21).
    if (note?.kind === 'choice') return note;
    // À égalité, celle que l'hôte a sous les yeux: c'est lui qui choisit.
    const mine = note?.kind === 'found' ? note : null;
    const theirs = this.foundThere(id, self);
    // Celle d'ici que l'hôte a déjà laissée ne cache pas ce qu'il lit maintenant.
    const there = mine?.left === true ? (theirs ?? mine) : surest(theirs, mine);
    // L'hôte joue sans la partie d'ici, et doit encore choisir: les deux salons disent la même chose.
    if (without && there !== null && !there.left) {
      const left = this.leftOut(id, without);
      return {
        ...there,
        missing: {
          cause: cause ?? 'transfer',
          label: left?.label ?? '',
          writtenAt: left?.writtenAt ?? null,
          rank: this.leftBehind.get(id)?.rank ?? null,
        },
      };
    }
    // L'hôte joue une partie d'un autre duo: c'est elle qui se dit. Ce qui manque ici attendra que
    // l'on héberge.
    const elsewhere = this.sync.elsewhere(id);
    if (
      note?.kind === 'unreceived' &&
      (elsewhere === 'there-kept' || (elsewhere === 'there' && note.cause === 'set-aside'))
    )
      return { kind: 'elsewhere', where: elsewhere };
    // L'hôte a pu renoncer à une partie dont il ne sait rien (comparaison sans réponse).
    if (cause !== null || without) return undelivered();
    if (there !== null) return there;
    // Une sauvegarde perdue l'est pour les deux.
    if (note?.kind === 'fallback' && this.slotHead(id)?.rescued === true) return note;
    return note?.kind === 'conflict' || note?.kind === 'unreceived' || note?.kind === 'elsewhere'
      ? note
      : null;
  }

  /**
   * Partie d'ici que l'autre ordinateur n'a pas: la courante, sauf si elle est à un autre duo, ou si
   * l'hôte vient de la remplacer en jouant sans elle. `null`: rien de sûr à nommer.
   */
  private leftOut(gameId: string, without: boolean): SaveSummary | null {
    const head = this.slotHead(gameId);
    const peer = this.peer?.machineId;
    // Depuis, l'hôte a pu en choisir une autre, arrivée ici: ce n'est pas elle qu'il laisse.
    const left = without ? this.leftBehind.get(gameId) : undefined;
    if (left !== undefined) return left.save;
    if (head === null || peer === undefined || this.ofPeer(head)) return this.saveSummary(gameId);
    const aside = head.backups.find(
      (copy) => copy.reason !== 'previous' && copy.members?.includes(peer) === true,
    );
    const writtenAt = aside === undefined ? null : shownDateOf(aside);
    if (aside === undefined || aside.label === null || writtenAt === null) return null;
    return { label: aside.label, writtenAt };
  }

  /** Invité: ce que vaut la partie d'ici face à celle que l'hôte va jouer. */
  private rankHere(gameId: string): Missing['rank'] {
    const [own, theirs] = [this.slotHead(gameId), this.sync.peerHead(gameId)];
    if (own === null || theirs === null || !this.ofPeer(own)) return null;
    const { relation } = mergeHeads(own, theirs);
    return relation === 'first' ? 'ahead' : relation === 'diverged' ? 'other' : null;
  }

  /** Rien d'autre à comparer: aucune sauvegarde connue, ici ou en face, ne peut la dépasser. */
  private isLatest(gameId: string, found: FoundNote): boolean {
    const slot = this.slots.get(gameId);
    if (slot?.kind !== 'ok') return false;
    const { head, newerAll } = slot;
    // Même laissée par l'hôte, une autre retrouvée existe: rien ne les classe d'un ordinateur à
    // l'autre, ni quand une date parle seule.
    const rivals =
      found.where === 'there'
        ? newerAll.filter((card) => card.sha256 !== found.id)
        : newerAll.filter((card) => card.sha256 !== found.id && card.dated === true);
    const across = found.where === 'here' ? this.sync.slotThere(gameId).found : null;
    return (
      rivals.length === 0 &&
      (across === null || across.sha === found.id) &&
      // Une partie différente, écartée à l'instant: rien ne dit laquelle est la plus récente.
      !this.conflicts.has(gameId) &&
      this.unseenAside(gameId, head) === null &&
      found.doubt === undefined &&
      this.sync.phase === 'ready' &&
      !this.sync.isBusy(gameId) &&
      this.sync.unreceived(gameId) === null &&
      this.sync.elsewhere(gameId) === null
    );
  }

  /** Avancement de la partie du salon, si c'est bien celle de cet emplacement. */
  private progressOf(gameId: string, save: SaveSummary | null): number | null {
    const slot = this.slots.get(gameId);
    if (save === null || slot?.kind !== 'ok' || slot.fallback) return null;
    return slot.summary.writtenAt === save.writtenAt ? slot.head.progress : null;
  }

  /**
   * Version du jeu en face: celle que son Duo annonce, ou celle du salon qu'il héberge. Un Duo 0.4
   * invité ne dit rien: seul le jeu, une fois lancé, pourra comparer.
   */
  private versionGap(self: Role, salonGame: SalonGame): SalonView['versionGap'] {
    const selfVersion = this.gameVersion(salonGame.id);
    if (selfVersion === null) return null;
    const told = this.peer?.games?.find(({ id }) => id === salonGame.id)?.version;
    const peerVersion =
      self === 'guest' && salonGame.version !== selfVersion
        ? salonGame.version
        : (told ?? selfVersion);
    if (peerVersion === selfVersion) return null;
    const kind = compareVersions(selfVersion, peerVersion) < 0 ? 'self-older' : 'peer-older';
    if (kind === 'peer-older') return { kind, peerVersion, selfVersion };
    const offered = this.deps.offeredVersion?.(salonGame.id);
    const missing =
      offered !== undefined &&
      this.lastCheck === 'ok' &&
      this.isSearched(peerVersion) &&
      (offered === null ||
        compareVersions(offered, peerVersion) < 0 ||
        // Le catalogue a dépassé la version d'en face: rien ne dit qu'elle, demande un autre Duo.
        (offered !== peerVersion && this.deps.needsNewerDuo?.(salonGame.id) === true));
    // Le catalogue ne dit ce qu'il faut que pour la version qu'il propose, et non pour celle d'en face.
    const needsDuo =
      !missing &&
      (offered === undefined || offered === peerVersion) &&
      this.deps.needsNewerDuo?.(salonGame.id) === true;
    return {
      kind,
      peerVersion,
      selfVersion,
      ...(needsDuo ? { needsDuo: true as const } : {}),
      ...(missing ? { notFound: true as const } : {}),
      ...(this.deps.settlingVersion?.(salonGame.id) === peerVersion
        ? { settling: true as const }
        : {}),
    };
  }

  /** Le catalogue a été relu depuis que cet écart se montre: il a pu changer entre-temps. */
  private isSearched(peerVersion: string): boolean {
    if (this.deps.updates?.search === undefined) return true;
    return this.gapSeen?.key === peerVersion && this.checksDone > this.gapSeen.after;
  }

  private seekVersion(gap: SalonView['versionGap']): void {
    const key = gap?.kind === 'self-older' ? gap.peerVersion : null;
    if (key === (this.gapSeen?.key ?? null)) return;
    this.gapSeen = key === null ? null : { key, after: this.checksDone };
    if (key !== null) this.deps.updates?.search?.();
  }

  /** Rejoindre vaut « C'est parti »: entre deux versions, ce oui se retire, autant de fois qu'il revient. */
  private withdrawReady(): void {
    const active = this.active();
    const salon = active?.session.salon ?? null;
    if (active === null || salon?.guestJoined !== true || active.session.match !== null) return;
    if (salon.ready[active.role] && this.versionGap(active.role, salon.game) !== null)
      this.deps.liaison.setReady(false);
  }

  private tellGames(): void {
    this.deps.liaison.setGames(
      [...this.games.values()]
        .filter(({ compatible, manifest }) => compatible && this.brokenGame(manifest.id) === null)
        .map(({ manifest: { id, version } }) => ({ id, version })),
    );
  }

  private newsFor(game: GameEntry): SalonNews {
    const { id, version } = game.manifest;
    if (this.salonNews?.gameId !== id || this.salonNews.version !== version) {
      const seen = this.settings.seenGameVersions[id];
      this.salonNews = { gameId: id, version, isNew: seen !== version };
      if (seen !== version) {
        void this.updateSettings({
          seenGameVersions: { ...this.settings.seenGameVersions, [id]: version },
        }).catch((error: unknown) => {
          this.logSettingsError(error);
        });
      }
      this.loadReleaseNotes(game);
    }
    const notes = this.releaseNotes.get(`${id}@${version}`);
    return {
      version,
      whatsNew: game.manifest.whatsNew.trim(),
      notes: notes === undefined || notes === 'loading' ? null : notes,
      isNew: this.salonNews.isNew,
    };
  }

  private loadReleaseNotes(game: GameEntry): void {
    const key = `${game.manifest.id}@${game.manifest.version}`;
    if (this.releaseNotes.has(key)) return;
    this.releaseNotes.set(key, 'loading');
    void readReleaseNotes(game.root).then((read) => {
      this.releaseNotes.set(key, read.status === 'ok' ? read.notes : null);
      if (read.status === 'invalid') {
        this.deps.journal.write('warn', 'platform', 'release-notes-invalid', {
          game: game.manifest.id,
          reason: read.reason,
        });
      }
      this.publish();
    });
  }

  /** Un jeu servi par une autre source, embarquée ou de développement, se joue: rien ne lui manque. */
  private brokenList(): readonly BrokenGame[] {
    return (this.deps.brokenGames?.() ?? []).filter(({ id }) => {
      const served = this.games.get(id);
      return served === undefined || served.source === 'installed';
    });
  }

  private brokenGame(id: string): BrokenGame | null {
    return this.brokenList().find((game) => game.id === id) ?? null;
  }

  private brokenView({ id, name, mending, cause, held }: BrokenGame): BrokenGameView {
    const update = this.updateOf(id);
    const coming = update !== null && update.kind !== 'failed' && update.kind !== 'done';
    // Toute première recherche: on ne sait pas encore ce qui manque.
    const first = this.updates.check.kind === 'checking' && this.lastCheck === 'never';
    const view = { id, name, update: coming ? update : null, ...(held ? { held } : {}) };
    if (mending || coming || first) return { ...view, state: 'mending' };
    switch (cause) {
      case 'disk-full':
        return { ...view, state: 'disk-full' };
      case 'locked':
        return { ...view, state: 'failed', why: 'held' };
      case 'stuck':
      case 'taken':
      case 'refused':
      case 'unsupported':
      case 'not-found':
        return { ...view, state: 'failed', why: cause };
      case null:
      case 'no-copy':
      case 'download':
        // Internet n'est promis que s'il manque: la recherche recommence alors chaque minute.
        return { ...view, state: this.lastCheck === 'unreachable' ? 'offline' : 'failed' };
      case 'other':
        return { ...view, state: 'failed' };
    }
  }

  /** Salon d'en face que cet ordinateur ne peut pas rejoindre: le jeu y est abîmé, ou absent. */
  private blockedInvitationView(): BlockedInvitationView | null {
    const salon = this.sessions.peer?.salon ?? null;
    if (salon === null || salon.guestJoined || this.peer === null) return null;
    const broken = this.brokenGame(salon.game.id);
    if (broken === null && this.games.has(salon.game.id)) return null;
    const missing = this.deps.missingGame?.(salon.game.id);
    return {
      from: this.peer.profile,
      gameId: salon.game.id,
      gameName: broken?.name ?? missing?.name ?? null,
      broken: broken !== null,
      reason: this.blockedReason(salon.game.id, broken, missing),
      ...(broken?.held === true ? { held: true as const } : {}),
      ...(broken === null && missing?.why !== undefined ? { why: missing.why } : {}),
    };
  }

  private blockedReason(
    id: string,
    broken: BrokenGame | null,
    missing: MissingGame | undefined,
  ): NonNullable<BlockedInvitationView['reason']> {
    if (broken !== null) return this.brokenView(broken).state === 'mending' ? 'mending' : 'broken';
    const update = this.updateOf(id);
    if (update !== null && update.kind !== 'failed') return 'downloading';
    if (missing?.reading === true) return 'reading';
    return missing?.unavailable === true ? 'unavailable' : 'absent';
  }

  private invitationView(): InvitationView | null {
    const salon = this.sessions.peer?.salon ?? null;
    if (salon === null || salon.guestJoined || this.peer === null) return null;
    const game = this.games.get(salon.game.id);
    if (game === undefined || this.brokenGame(salon.game.id) !== null) return null;
    const { saveChoice, save } = salon.game;
    return {
      from: this.peer.profile,
      game: this.summary(game),
      saveChoice,
      save: saveChoice === 'new' ? null : save,
    };
  }

  private matchView(): MatchView | null {
    const running = this.running;
    const active = this.active();
    const match = active?.session.match ?? null;
    if (running === null || active === null || match?.matchId !== running.matchId) return null;
    const self = active.role;
    const other: Role = self === 'host' ? 'guest' : 'host';
    return {
      role: self,
      game: this.summary(running.game),
      phase: !this.linkUp ? 'link-lost' : match.phase,
      selfLoading: running.selfLoading,
      peerLoading: match.loaded[other] ? 1 : null,
      loadingSince: running.loadingSince,
      pausedBy: { self: match.pausedBy[self], peer: match.pausedBy[other] },
      resumeReady: { self: match.resumeReady[self], peer: match.resumeReady[other] },
      resumeEndsAt: match.resumeEndsAt,
      linkLostSince: this.linkLostSince,
      peerBack: running.peerBack,
      hintUntil: running.hintUntil,
      escapeOwned: running.escapeOwned,
      localPanel: running.localPanel,
      saveTrouble: running.saveTrouble,
      saveBand: running.saveBand?.kind ?? null,
      settingsUnread: running.settingsUnread,
    };
  }

  // Liaison ------------------------------------------------------------------

  private onPairing(request: PairingRequest | null, end: 'done' | 'refused' | 'gone' | null): void {
    const before = this.pairing;
    this.pairing = request;
    // Démentis par la suite: l'ordinateur est revenu, ou les deux sont reliés.
    if (request !== null && before === null) this.dropToasts('pairing-gone');
    if (before !== null && end === 'done') {
      this.endQuiet();
      this.dropToasts('pairing-gone', 'pairing-refused');
      this.toast(before.kind === 'unknown' ? 'paired-apart' : 'paired', { name: before.name });
    } else if (before !== null && end === 'refused') {
      this.startQuiet();
      this.toast('pairing-refused', { name: before.name });
    } else if (before?.accepted === true && end === 'gone') {
      // Il avait dit oui: à son retour, le nouveau code s'affiche sans attendre à l'accueil.
      this.postponed.delete(before.machineId);
      this.toast('pairing-gone', { name: before.name });
    }
    this.publish();
  }

  /**
   * Un refus fait taire la fenêtre pour tous, le temps d'un silence, et ne vaut pas « Plus tard »: le
   * vrai partenaire se représente peut-être sous l'identifiant que l'on vient de refuser.
   */
  private startQuiet(): void {
    this.endQuiet();
    this.quietTimer = setTimeout(() => {
      this.quietTimer = null;
      this.publish();
    }, PAIRING_QUIET_MS);
  }

  private endQuiet(): void {
    if (this.quietTimer !== null) clearTimeout(this.quietTimer);
    this.quietTimer = null;
  }

  private dropToasts(...kinds: readonly ToastKind[]): void {
    this.toasts = this.toasts.filter((toast) => 'game' in toast || !kinds.includes(toast.kind));
  }

  private pairingView(): PairingRequestView | null {
    if (this.pairing === null) return null;
    const { machineId, ...view } = this.pairing;
    return { ...view, open: this.quietTimer === null && !this.postponed.has(machineId) };
  }

  private onLiaison(event: LiaisonEvent): void {
    switch (event.type) {
      case 'peer':
        // L'historique montré est celui des deux joueurs présents.
        if (event.peer?.machineId !== this.peer?.machineId) {
          this.peer = event.peer;
          // Relu aussi: mais une séance tenue ce soir reste celle que l'on montrait.
          for (const [gameId, { entries }] of [...this.historyCache]) {
            this.historyCache.set(gameId, this.historyOf(entries));
            this.loadHistory(gameId);
          }
        }
        this.peer = event.peer;
        if (event.peer !== null) {
          this.lastPeerProfile = event.peer.profile;
          this.dropToasts('pairing-gone');
        } else {
          this.sync.disconnect();
          this.historySync.disconnect();
        }
        this.withdrawReady();
        break;
      case 'connected':
        if (this.peer !== null) this.compareWith(this.peer.machineId);
        break;
      case 'save':
        this.receiveData(event.message, event.refused === true);
        return;
      case 'link':
        this.linkUp = event.up;
        this.linkLostSince = event.up ? null : Date.now();
        if (event.up) {
          if (this.running !== null) this.running.peerBack = true;
          else if (this.salonView() !== null) this.toast('back');
          // Plantage pendant la coupure: l'hôte l'apprend au retour du lien, pour cette partie seule.
          const stop = this.pendingStop;
          if (stop !== null && this.active()?.session.match?.matchId === stop.matchId)
            this.deps.liaison.stopMatch(stop.reason);
        }
        this.reconcileMatch();
        break;
      case 'sessions':
        this.deps.journal.write('debug', 'platform', 'sessions', {
          own: `${event.sessions.own.rev}:${event.sessions.own.match?.phase ?? (event.sessions.own.salon === null ? 'aucun' : 'salon')}`,
          peer:
            event.sessions.peer === null
              ? 'aucun'
              : `${event.sessions.peer.rev}:${event.sessions.peer.match?.phase ?? (event.sessions.peer.salon === null ? 'aucun' : 'salon')}`,
        });
        this.announceSalonChanges(this.sessions, event.sessions);
        this.sessions = event.sessions;
        this.withdrawReady();
        this.reconcileMatch();
        if (this.active()?.session.salon?.game.id !== this.relayed) this.relayed = null;
        if (this.relayed !== null) this.leaveBrokenSalon();
        this.absorbSummaries();
        break;
      case 'game':
        if (this.running !== null) {
          this.gameHost?.send({
            type: 'net',
            channel: event.message.channel,
            data: event.message.data,
          });
        }
        break;
      case 'quality':
        // L'heure de cet ordinateur vient de changer: l'autre doit le savoir.
        if (Math.abs(clockSkewMs() - this.saidSkewMs) > CLOCK_MOVED_MS) this.sayClock();
        // Qualité du lien et heure de session pour le jeu (`duo.net.quality()`, `sessionTimeMs()`).
        if (this.running !== null) this.gameHost?.send({ type: 'link', ...event.quality });
        return;
    }
    this.publish();
  }

  /** Remet d'accord les sauvegardes, puis les historiques, avec la machine en face. */
  private compareWith(peerId: string): void {
    if ((this.peerClock?.peerId ?? peerId) !== peerId) this.peerClock = null;
    this.sayClock();
    const version = this.peer?.appVersion ?? SHARES_SAVES_SINCE;
    this.sync.connect(
      peerId,
      compareVersions(version, SHARES_SAVES_SINCE) >= 0,
      this.peer?.instanceId,
    );
    // Le lien est revenu: l'invité a pu manquer l'avis, ou le retour à la normale.
    const running = this.running;
    if (running?.role === 'host' && running.started) this.tellTrouble(running);
    this.retellExit();
    // En pleine partie, l'historique attend la fin: rien à montrer, et le jeu reprend à peine.
    if (this.canUpdate()) this.historySync.connect(peerId);
    else {
      this.historySync.attach(peerId);
      this.historyLate = true;
    }
  }

  private receiveData(message: DuoDataMessage, refused: boolean): void {
    switch (message.k) {
      case 'h-list':
      case 'h-refs':
      case 'h-want':
      case 'h-entries':
        this.historySync.receive(message);
        return;
      case 'broken':
        this.peerBroken = { game: message.game, held: message.held === true };
        return;
      case 'clock': {
        const before = this.heardAheadMs();
        this.peerClock = {
          // Peut précéder l'annonce de la présence.
          peerId: this.peer?.machineId ?? null,
          aheadMs: message.at - Date.now(),
          skewMs: clockSkewMs(),
        };
        // Une heure corrigée se dit aussitôt dans les deux sens; sans changement, rien ne répond.
        if (before === null || Math.abs(this.peerClock.aheadMs - before) > CLOCK_MOVED_MS) {
          this.sayClock();
          this.publish();
        }
        return;
      }
      case 'compare':
      case 'compared':
      case 'head':
      case 'want':
      case 'part':
      case 'missing':
      case 'have':
      case 'unread':
      case 'busy':
      case 'trouble':
      case 'elsewhere':
      case 'without':
      case 'slot':
      case 'exit':
        this.sync.receive(message, refused);
    }
  }

  private peerName(): string {
    return this.peer?.profile.pseudo ?? this.lastPeerProfile?.pseudo ?? '';
  }

  private announceSalonChanges(before: SessionsView, after: SessionsView): void {
    const ownBefore = before.own.salon;
    const ownAfter = after.own.salon;
    if (
      ownBefore !== null &&
      ownAfter !== null &&
      after.own.match === null &&
      before.own.match === null
    ) {
      if (!ownBefore.guestJoined && ownAfter.guestJoined) {
        this.peerBroken = null;
        this.toast('joined');
      }
      if (
        ownBefore.guestJoined &&
        !ownAfter.guestJoined &&
        after.own.lastEnd === before.own.lastEnd
      ) {
        this.toast(
          this.peerBroken?.game !== ownBefore.game.id
            ? 'left-salon'
            : this.peerBroken.held
              ? 'left-held'
              : 'left-broken',
        );
        this.peerBroken = null;
      }
      // « Jouer sans elle » était convenu avec le joueur présent.
      if (ownBefore.guestJoined && !ownAfter.guestJoined) this.sync.withdraw(ownAfter.game.id);
      if (changedByDuo(ownBefore, ownAfter)) this.toast('save-changed', offered(ownAfter.game));
      else if (
        ownBefore.countdownEndsAt !== null &&
        ownAfter.countdownEndsAt === null &&
        ownBefore.ready.guest &&
        !ownAfter.ready.guest &&
        ownAfter.guestJoined &&
        this.versionGap('host', ownAfter.game) === null
      ) {
        this.toast('asked-wait');
      }
    }
    const peerBefore = before.peer?.salon ?? null;
    const peerAfter = after.peer?.salon ?? null;
    const peerMatchActive = before.peer?.match !== null && before.peer?.match !== undefined;
    if (peerBefore !== null && peerAfter === null && !peerMatchActive && this.peer !== null) {
      this.toast(
        this.peerBroken?.game !== peerBefore.game.id
          ? 'closed-salon'
          : this.peerBroken.held
            ? 'closed-held'
            : 'closed-broken',
      );
      this.peerBroken = null;
    }
    if (peerBefore !== null && peerAfter?.guestJoined === true) {
      const [was, is] = [peerBefore.game, peerAfter.game];
      // Un geste de l'hôte, pas un Duo qui suit de lui-même la partie finie ou arrivée. Duo 0.4 ne le
      // dit pas: on garde alors sa règle.
      const chosen =
        is.picked === undefined ? was.saveChoice !== is.saveChoice : is.picked > (was.picked ?? 0);
      if (chosen) this.toast('other-save', offered(is));
      else if (peerBefore.guestJoined && changedByDuo(peerBefore, peerAfter))
        this.toast('save-changed', offered(is));
      else if (
        peerBefore.countdownEndsAt !== null &&
        peerAfter.countdownEndsAt === null &&
        peerBefore.ready.host &&
        !peerAfter.ready.host &&
        after.peer?.match === null &&
        this.versionGap('guest', peerAfter.game) === null
      ) {
        this.toast('asked-wait');
      }
    }
  }

  /** Aligne la vue jeu sur la partie décidée par l'hôte. */
  private reconcileMatch(): void {
    const active = this.active();
    const match = active?.session.match ?? null;
    const running = this.running;

    if (running !== null && match?.matchId !== running.matchId) {
      const lastEnd = active?.session.lastEnd ?? null;
      this.finishRunning(running, lastEnd?.matchId === running.matchId ? lastEnd : null);
    }

    if (
      active !== null &&
      match !== null &&
      this.running === null &&
      match.phase === 'loading' &&
      !this.handledMatches.has(match.matchId)
    ) {
      this.launch(active.role, match.matchId, match.seed, match.game);
    }

    const current = this.running;
    if (current === null || match?.matchId !== current.matchId || this.gameHost === null) return;
    if (match.phase !== 'loading' && !current.started) {
      current.started = true;
      this.loadFailures.delete(current.game.manifest.id);
      current.hintUntil = Date.now() + HINT_MS;
      // Départ tout de suite, en heure de session: celle de l'hôte, par l'écart que mesure
      // la liaison (ADR 0007, point 4), sur la même base que le SDK de la page.
      this.gameHost.send({
        type: 'start',
        atSessionMs:
          performance.timeOrigin + performance.now() + this.deps.liaison.sessionOffsetMs(),
      });
      this.deps.journal.write('info', 'platform', 'match-start', {
        game: current.game.manifest.id,
      });
      this.armHintTimer();
      this.armAutosave(current);
      this.playFrom(current);
      this.armLiveMark();
      // Un échec de sauvegarde passe devant: celui-ci suivra.
      if (current.settingsUntold && current.saveBand === null)
        this.showSaveBand(current, 'settings-unread');
    }
    if (current.started) {
      const shouldPause = match.phase !== 'playing' || !this.linkUp;
      if (shouldPause !== current.paused) {
        current.paused = shouldPause;
        this.holdClock(current);
        if (!shouldPause) this.playFrom(current);
        if (shouldPause) {
          void this.keepLive();
          // La pause commune passe devant le panneau local, qui ne revient pas à la reprise.
          current.localPanel = null;
          const by = match.pausedBy.host ? 'host' : match.pausedBy.guest ? 'guest' : null;
          this.gameHost.send({
            type: 'pause',
            reason: this.linkUp ? 'request' : 'disconnect',
            by: by === null || !this.linkUp ? null : this.playerId(by, current.role),
          });
          // Sauvegarde automatique à chaque pause, si le jeu la déclare (ADR 0005, saveRequest).
          if (current.role === 'host' && this.declares(current.game, 'auto')) {
            this.gameHost.send({ type: 'saveRequest', moment: 'auto' });
          }
        } else {
          this.gameHost.send({ type: 'resume' });
          current.peerBack = false;
        }
        this.deps.journal.write('info', 'platform', shouldPause ? 'match-paused' : 'match-resumed');
      }
    }
  }

  /** Horloge du temps joué: celle du processus, qu'une remise à l'heure du système ne recule pas. */
  private now(): number {
    return this.deps.now?.() ?? performance.timeOrigin + performance.now();
  }

  private playedMs(running: RunningMatch): number {
    return playedUntil(running, this.now());
  }

  private holdClock(running: RunningMatch): void {
    running.playedMs = this.playedMs(running);
    running.playingSince = null;
    running.beatAt = undefined;
  }

  private playFrom(running: RunningMatch): void {
    running.playingSince = this.now();
    running.beatAt = running.playingSince;
    this.deps.liaison.beat();
  }

  /** La machine s'endort (capot fermé): le compteur s'arrête, la partie se met en pause. */
  suspend(): void {
    const running = this.running;
    if (running?.started !== true) return;
    this.deps.journal.write('info', 'platform', 'system-suspend');
    this.holdClock(running);
    if (!running.paused) this.deps.liaison.requestPause();
    void this.keepLive();
  }

  /** Réveil: si la pause n'a pas pu être demandée (lien coupé), le jeu repart d'ici. */
  wake(): void {
    const running = this.running;
    if (running?.started !== true || running.paused || running.playingSince !== null) return;
    this.playFrom(running);
  }

  /** Marqueur de la partie en cours, pour l'inscrire au lancement suivant si Duo est coupé net. */
  private async keepLive(): Promise<void> {
    const running = this.running;
    if (running?.started !== true) return;
    try {
      await this.deps.history.keepLive(
        this.entryOf(running, {
          matchId: running.matchId,
          reason: 'crash',
          durationMs: this.playedMs(running),
          summary: running.summary,
        }),
        running.paused &&
          running.savedPlayedMs !== null &&
          this.playedMs(running) - running.savedPlayedMs < SAME_PAUSE_MS,
      );
    } catch (error) {
      this.deps.journal.write('warn', 'platform', 'live-mark-failed', {
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private armLiveMark(): void {
    if (this.liveTimer !== null) clearInterval(this.liveTimer);
    this.liveTimer = setInterval(() => {
      if (this.running !== null) Object.assign(this.running, beat(this.running, this.now()));
      this.deps.liaison.beat();
      this.sayClock();
      void this.keepLive();
    }, this.timings.beatMs);
    void this.keepLive();
  }

  private stopTimers(): void {
    if (this.liveTimer !== null) clearInterval(this.liveTimer);
    this.liveTimer = null;
    if (this.hintTimer !== null) clearTimeout(this.hintTimer);
    this.hintTimer = null;
  }

  /** Au lancement: séance restée ouverte au dernier arrêt brutal de cette machine (HR12). */
  async recoverInterrupted(limitMs = 2 * LIVE_PATIENCE_MS): Promise<void> {
    await within(this.recoverAll(limitMs), limitMs).catch((error: unknown) => {
      this.deps.journal.write('warn', 'platform', 'match-recovery-late', {
        message: String(error),
      });
    });
  }

  private async recoverAll(limitMs: number): Promise<void> {
    try {
      void this.deps.history.recoverPending().catch(() => undefined);
      const known = this.settings.unsavedEnd?.matchId;
      await this.recoverUnsavedEnd();
      const live = await within(
        this.deps.history.recoverLive(Math.min(LIVE_PATIENCE_MS, limitMs)),
        limitMs,
      );
      const entry = live?.entry ?? null;
      if (entry !== null && entry.matchId !== known) {
        const head = await within(
          this.deps.saves.head(entry.gameId),
          this.timings.writeGuardMs,
        ).catch(() => undefined);
        // Une vraie fin, gardée là faute d'avoir pu s'inscrire, n'a rien d'un arrêt brutal.
        if (head !== undefined && entry.reason === 'crash')
          this.tellSudden(entry, live?.settled === true, head);
      }
      if (entry !== null)
        this.deps.journal.write('warn', 'platform', 'match-recovered', { game: entry.gameId });
    } catch (error) {
      this.deps.journal.write('warn', 'platform', 'match-recovery-failed', {
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /** Identifiant de membre du joueur assis à `seat` (prototype: l'identifiant de sa machine). */
  private playerId(seat: Role, selfRole: Role): string {
    return seat === selfRole ? this.deps.machineId : (this.peer?.machineId ?? 'autre-ordinateur');
  }

  private declares(game: GameEntry, moment: 'auto' | 'exit' | 'level-end' | 'manual'): boolean {
    return game.manifest.saves?.moments.includes(moment) === true;
  }

  /** Sauvegarde automatique à la période du manifeste, chez l'hôte, pendant le jeu. */
  private armAutosave(running: RunningMatch): void {
    if (this.autosaveTimer !== null) clearInterval(this.autosaveTimer);
    this.autosaveTimer = null;
    const seconds = running.game.manifest.saves?.autosaveSeconds;
    if (running.role !== 'host' || seconds === undefined || !this.declares(running.game, 'auto'))
      return;
    this.autosaveTimer = setInterval(() => {
      if (this.running === running && !running.paused) {
        this.gameHost?.send({ type: 'saveRequest', moment: 'auto' });
      }
    }, seconds * 1000);
  }

  private launch(role: Role, matchId: string, seed: number, salonGame: SalonGame): void {
    const game = this.games.get(salonGame.id);
    const window = this.window;
    const profile = this.profile;
    if (game === undefined || window === null || this.gameHost === null || profile === null) {
      this.deps.liaison.stopMatch('load-failed');
      return;
    }
    this.handledMatches.add(matchId);
    if (this.versionGap(role, salonGame) !== null) {
      this.handledEnds.add(matchId);
      this.pendingStop = { matchId, reason: 'load-failed' };
      this.notice = { kind: 'versions-differ', gameName: game.manifest.name };
      this.deps.journal.write('warn', 'platform', 'versions-differ', { game: salonGame.id });
      this.deps.liaison.stopMatch('load-failed');
      return;
    }
    this.pendingStop = null;
    // Lu, puisque les joueurs lancent; ce qu'une autre note cachait se dira au retour.
    const shown = this.noteFor(game, role)?.kind;
    const head = this.slotHead(game.manifest.id);
    if (shown === 'conflict') this.markAsideSeen(game.manifest.id, head);
    if (shown === 'elsewhere') this.sync.forgetSetAside(game.manifest.id);
    this.end = null;
    this.notice = null;
    this.running = {
      matchId,
      role,
      game,
      loadingSince: Date.now(),
      selfLoading: 0,
      started: false,
      paused: false,
      hintUntil: null,
      peerBack: false,
      members: this.peer === null ? null : [this.deps.machineId, this.peer.machineId],
      saveTaken: false,
      replaces: null,
      playedMs: 0,
      playingSince: null,
      beatAt: undefined,
      loadedSha: null,
      summary: null,
      nextSummary: null,
      tellsProgress: false,
      savedOnce: false,
      answered: false,
      over: null,
      overUnsure: false,
      unreadSha: null,
      compared: false,
      tellsExit: this.sync.phase !== 'unsupported',
      shownSha: head?.sha256 ?? null,
      withoutTheirs: this.sync.isAccepted(game.manifest.id),
      exitSave: 'none',
      exitTold: false,
      lastSavedAt: null,
      saveTrouble: null,
      mainTrouble: null,
      copyTrouble: null,
      settingsUnread: false,
      settingsUntold: false,
      savedPlayedMs: null,
      slowDisk: false,
      saveBand: null,
      escapeOwned: false,
      localPanel: null,
    };
    const peerProfile: Profile = this.peer?.profile ??
      this.lastPeerProfile ?? { pseudo: '?', color: 'crescent' };
    const other: Role = role === 'host' ? 'guest' : 'host';
    const self: PlayerInfo = {
      id: this.playerId(role, role),
      role,
      name: profile.pseudo,
      color: profile.color,
      colorHex: PLAYER_APPEARANCES[profile.color].color,
      local: true,
    };
    const peer: PlayerInfo = {
      id: this.playerId(other, role),
      role: other,
      name: peerProfile.pseudo,
      color: peerProfile.color,
      colorHex: PLAYER_APPEARANCES[peerProfile.color].color,
      local: false,
    };
    const saveSlot = game.manifest.saves === null ? null : 1;
    // Version de test seulement (ADR 0013): paramètres ajoutés à l'adresse du jeu, par
    // exemple le rendu léger de La Petite Ligne dans le Chromium logiciel du cloud.
    const testQuery = DUO_TEST ? (process.env.DUO_TEST_GAME_QUERY ?? '') : '';
    const entryUrl = `duo-game://${game.manifest.id}/${game.manifest.entry}`;
    const launched = this.running;
    void this.prepare(launched, salonGame).then((prepared) => {
      if (this.running !== launched || this.gameHost === null) return;
      if (prepared === 'unreadable') {
        this.refuseSave(launched, null);
        return;
      }
      if (typeof prepared === 'string') {
        // Le salon montrait peut-être une partie qui n'est plus la courante.
        void this.refreshSave(launched.game.manifest.id);
        this.backToSalon(launched, {
          kind: 'save-not-received',
          gameName: launched.game.manifest.name,
          cause: prepared === 'not-received' ? launchMiss(this.sync, game.manifest.id) : prepared,
        });
        return;
      }
      const { save, storage } = prepared;
      this.gameHost.launch(
        game.manifest.id,
        testQuery === '' ? entryUrl : `${entryUrl}?${testQuery}`,
        {
          type: 'init',
          bridge: BRIDGE_VERSION,
          matchId,
          role,
          localPlayerId: self.id,
          players: role === 'host' ? [self, peer] : [peer, self],
          seed,
          game: { id: game.manifest.id, version: game.manifest.version },
          settings: this.gameSettings(),
          saveSlot: role === 'host' ? saveSlot : null,
          save,
          storage,
          // Heure de session = horloge de la page + cet écart (0 chez l'hôte); tenu à jour
          // ensuite par les messages `link`.
          clockOffsetMs: this.deps.liaison.sessionOffsetMs(),
        },
        window.contentBounds(),
      );
    });
  }

  /** Ce que le jeu reçoit au lancement: la sauvegarde choisie (hôte) et ses réglages gardés ici. */
  private async prepare(
    running: RunningMatch,
    salonGame: SalonGame,
  ): Promise<
    | { save: LoadedSave | null; storage: StorageEntries }
    | 'unreadable'
    | 'not-received'
    | 'replaced'
    | 'found'
    | 'stuck'
  > {
    const gameId = running.game.manifest.id;
    // Sans réponse du disque, le jeu part avec ses réglages d'origine: `GameStorageFiles` retient
    // qu'il ne les a pas lus, et ne les recouvrira pas.
    const storage = await this.deps.gameStorage
      .load(gameId, this.timings.writeGuardMs)
      .catch((error: unknown) => {
        this.deps.journal.write('warn', 'platform', 'game-storage-read-failed', {
          game: gameId,
          message: String(error),
        });
        running.settingsUnread = true;
        running.settingsUntold = true;
        return {};
      });
    if (running.role !== 'host' || running.game.manifest.saves === null)
      return { save: null, storage };
    try {
      // L'autre machine a peut-être une version plus avancée de la partie, en route.
      await this.sync.settled(gameId, this.timings.syncWaitMs);
      const missed = this.sync.unreceived(gameId);
      if (
        this.sync.isBusy(gameId) ||
        this.sync.choice(gameId) !== null ||
        (missed !== null && !this.sync.isAccepted(gameId))
      )
        return 'not-received';
      // « C'est parti » dit juste avant que la note n'arrive. Même règle que le salon: on ne refuse
      // que ce qu'il montre et propose.
      const said = this.noteFor(running.game, 'host');
      if (said?.kind === 'found' && mustChoose(said)) return 'found';
      // Ce soir l'emporte sur la partie laissée en face (ADR 0030, point 3).
      if (missed !== null) this.dateEvening(running, missed.head);
      running.compared = this.sync.phase === 'ready';
      // L'accord valait pour ce départ: le prochain se redemande si rien n'est arrivé.
      this.sync.withdraw(gameId);
      await this.answered(this.sync.recognize(gameId), gameId).catch((error: unknown) => {
        if (writeFailureOf(error) === 'stuck') throw error;
        this.deps.journal.write('warn', 'saves', 'recognize-failed', {
          game: gameId,
          message: error instanceof Error ? error.message : String(error),
        });
      });
      running.saveTaken = true;
      const stored = await this.answered(this.deps.saves.read(gameId), gameId);
      const head = await this.answered(this.deps.saves.head(gameId), gameId);
      if (stored === null || stored.fallback) running.unreadSha = head?.sha256 ?? null;
      const members = head?.members ?? null;
      // « Nouvelle partie » choisie en connaissance de cause; sinon, une partie arrivée entre-temps
      // de l'autre machine se continue.
      const fresh = salonGame.saveChoice === 'new' && (salonGame.save !== null || stored === null);
      if (fresh) {
        running.replaces = head === null ? null : 'replaced';
        running.loadedSha = stored?.fallback === true ? stored.sha256 : null;
        return { save: null, storage };
      }
      if (stored === null) return 'unreadable';
      if (head !== null && otherThanShown(running, head)) return 'replaced';
      if (stored.fallback) {
        running.loadedSha = stored.sha256;
        this.deps.journal.write('warn', 'saves', 'fallback-loaded', { game: gameId });
      }
      // Partie commencée avec quelqu'un d'autre: la suite est celle des joueurs présents.
      running.replaces =
        members !== null && running.members?.every((id) => members.includes(id)) !== true
          ? 'replaced'
          : null;
      running.lastSavedAt = stored.summary.writtenAt;
      const data = new ArrayBuffer(stored.data.byteLength);
      new Uint8Array(data).set(stored.data);
      const save: LoadedSave = {
        slot: 1,
        label: stored.summary.label.slice(0, 40),
        ...(stored.progress === null ? {} : { progress: stored.progress }),
        dataSchema: stored.dataSchema,
        gameVersion: stored.gameVersion,
        data,
      };
      return { save, storage };
    } catch (error) {
      this.deps.journal.write('error', 'saves', 'load-failed', {
        game: gameId,
        message: error instanceof Error ? error.message : String(error),
      });
      return writeFailureOf(error) === 'stuck' ? 'stuck' : 'unreadable';
    }
  }

  /** Une lecture sans réponse ne laisse pas les joueurs devant un écran figé, et garde le départ. */
  private async answered<T>(work: Promise<T>, gameId: string): Promise<T> {
    try {
      return await within(work, this.timings.writeGuardMs);
    } catch (error) {
      if (writeFailureOf(error) === 'stuck') this.stall(gameId, work);
      throw error;
    }
  }

  /**
   * Date de la soirée jouée sans l'autre partie, dans l'horloge la plus avancée des deux, et après
   * toute soirée de cette sorte que l'on connaît. Horloges trop éloignées: la date ne suffira pas.
   */
  private dateEvening(running: RunningMatch, theirs: SaveHead | null): void {
    const ahead = this.heardAheadMs() ?? 0;
    const known = [this.slotHead(running.game.manifest.id), theirs].map((head) =>
      head?.over === undefined ? 0 : Date.parse(head.over) + 1,
    );
    running.over = new Date(Math.max(Date.now() + Math.max(0, ahead), ...known));
    running.overUnsure = Math.abs(ahead) > CLOCK_DOUBT_MS;
  }

  /** L'heure d'en face, comparée à celle d'ici: elle vaut encore quand le lien se coupe. */
  private clocks(): 'agree' | 'apart' | null {
    const ahead = this.heardAheadMs();
    if (ahead === null) return null;
    return Math.abs(ahead) > CLOCK_DOUBT_MS ? 'apart' : 'agree';
  }

  private heardAheadMs(): number | null {
    const heard = this.peerClock;
    // Remise à l'heure ici depuis, ou longue veille: la comparaison ne vaut plus.
    if (heard === null || Math.abs(clockSkewMs() - heard.skewMs) > CLOCK_DOUBT_MS) return null;
    return heard.aheadMs;
  }

  /** Écart d'heure à montrer, tant que l'autre est là. */
  private clockGap(): ClockGapView | null {
    if (this.peer === null || this.peerClock === null || this.clocks() !== 'apart') return null;
    const here = Date.now();
    const there = here + this.peerClock.aheadMs;
    // Une heure d'avant une date où les deux s'accordaient ne peut pas être la bonne. Une sauvegarde
    // jamais comparée ne prouve rien: elle vient peut-être d'une horloge en avance.
    const known = Math.max(
      0,
      ...[...this.slots.values()].map((slot) =>
        slot.kind === 'ok' ? Date.parse(slot.head.checkedAt ?? UNKNOWN_DATE) : 0,
      ),
    );
    const [mine, theirs] = [here, there].map((at) => at < known - CLOCK_DOUBT_MS);
    return { wrong: mine === theirs ? 'unknown' : mine === true ? 'self' : 'peer', here, there };
  }

  private sayClock(): void {
    this.saidSkewMs = clockSkewMs();
    const version = this.peer?.appVersion ?? null;
    if (version !== null && compareVersions(version, SHARES_SAVES_SINCE) >= 0)
      this.deps.liaison.sendSave({ k: 'clock', at: Date.now() });
  }

  /** La sauvegarde ne peut pas être reprise: retour au salon, avec la raison; rien n'est écrit. */
  private refuseSave(running: RunningMatch, message: string | null): void {
    this.deps.journal.write('warn', 'saves', 'save-refused', {
      game: running.game.manifest.id,
      byGame: message !== null,
    });
    this.backToSalon(running, {
      kind: 'save-refused',
      gameName: running.game.manifest.name,
      message,
    });
  }

  /** Lancement abandonné avant la première image: les deux retournent au salon. */
  private backToSalon(running: RunningMatch, notice: NoticeView): void {
    this.handledEnds.add(running.matchId);
    this.notice = notice;
    this.running = null;
    this.gameHost?.destroy();
    this.deps.liaison.stopMatch('save-refused');
    this.sync.resume();
    this.publish();
  }

  /** Réglages de cette machine remis au jeu (pas encore d'écran de réglages: valeurs par défaut). */
  private gameSettings(): GameSettings {
    return {
      volumes: { master: 1, music: 1, effects: 1, interface: 1 },
      uiScale: this.settings.uiScale,
      reducedMotion: this.settings.reducedMotion ?? false,
      bindings: {},
    };
  }

  private showEnd(running: RunningMatch, end: MatchEnd): void {
    this.end = this.endView(running, end);
    this.endMatchId = end.matchId;
  }

  // Historique (prototype, ADR 0009 point 8) -----------------------------------

  /** Historique et score d'un jeu pour le salon; lus une fois, puis tenus à jour. */
  private historyFor(gameId: string): {
    readonly items: readonly HistoryItemView[];
    readonly total: ScoreView | null;
  } {
    const known = this.historyCache.get(gameId);
    if (known === undefined) this.loadHistory(gameId);
    return known ?? { items: [], total: null };
  }

  private historyOf(entries: readonly HistoryEntry[]): {
    readonly entries: readonly HistoryEntry[];
    readonly items: readonly HistoryItemView[];
    readonly total: ScoreView | null;
  } {
    const elsewhere = (entry: HistoryEntry): boolean => !this.together(entry);
    return {
      entries,
      items: entries.slice(0, HISTORY_FULL).map((entry) => historyItem(entry, elsewhere(entry))),
      total: scoreOf(entries, this.deps.scoreRules ?? SCORE_RULES, elsewhere),
    };
  }

  private loadHistory(gameId: string): void {
    if (this.historyLoading.has(gameId)) {
      this.historyStale.add(gameId);
      return;
    }
    this.historyLoading.add(gameId);
    void this.deps.history
      .all(gameId)
      .then(
        (read) => {
          // Des séances manquent à cette lecture: celles que l'on montrait restent, avec les neuves.
          const known = this.historyCache.get(gameId)?.entries ?? [];
          const seen = new Set(read.map((entry) => entry.matchId));
          const entries = this.deps.history.isPartial(gameId)
            ? this.deps.history.order([
                ...read,
                ...known.filter((entry) => !seen.has(entry.matchId)),
              ])
            : read;
          this.historyCache.set(gameId, this.historyOf(entries));
        },
        (error: unknown) => {
          this.historyCache.set(gameId, { entries: [], items: [], total: null });
          this.deps.journal.write('warn', 'platform', 'history-read-failed', {
            game: gameId,
            error: String(error),
          });
        },
      )
      .finally(() => {
        this.historyLoading.delete(gameId);
        if (this.historyStale.delete(gameId)) this.loadHistory(gameId);
        this.publish();
      });
  }

  /** Vu à toute lecture, même celle de l'échange entre ordinateurs, salon ouvert ou non. */
  private onHistoryPartial(gameId: string, partial: boolean): void {
    if (partial) {
      this.retryHistory(gameId);
      return;
    }
    this.historyRetries.delete(gameId);
    // Libérée depuis la connexion: l'autre ordinateur ne la connaît pas encore.
    this.historySync.offer(gameId);
    if (this.historyCache.has(gameId)) this.loadHistory(gameId);
  }

  /** Fichier de séance tenu par un autre programme: le total se refait dès qu'il se libère. */
  private retryHistory(gameId: string): void {
    if (this.historyWaiting.has(gameId)) return;
    this.historyWaiting.add(gameId);
    const tries = this.historyRetries.get(gameId) ?? 0;
    this.historyRetries.set(gameId, tries + 1);
    setTimeout(
      () => {
        this.historyWaiting.delete(gameId);
        // Elle rappelle `onHistoryPartial`: tenue encore, une relecture de plus se prévoit.
        if (this.closing === null) this.loadHistory(gameId);
      },
      Math.min(HISTORY_RETRY_MAX_MS, HISTORY_RETRY_MS * 2 ** tries),
    ).unref();
  }

  /**
   * Inscrit la partie qui vient de finir, sur chaque machine; les deux entrées se complètent
   * ensuite (`HistorySync`). Un échec du chargement n'est pas une partie: rien n'est inscrit
   * (ADR 0009, point 8).
   */
  private recordHistory(running: RunningMatch, end: FinishedMatch): void {
    const { reason } = end;
    if (reason === 'load-failed' || reason === 'save-refused' || !running.started) return;
    const entry = this.entryOf(running, { ...end, reason });
    this.recorded.set(end.matchId, { entry, summarized: end.summary !== null });
    // Quelques parties suffisent: un résumé arrive dans les secondes qui suivent la fin.
    for (const key of [...this.recorded.keys()].slice(0, -8)) this.recorded.delete(key);
    this.writeHistory(entry);
  }

  /** Fin que l'hôte n'a pas pu dire (plantage ici, hôte disparu): durée mesurée sur cette machine. */
  private recordLocal(running: RunningMatch, reason: HistoryEntry['reason']): void {
    this.recordHistory(running, {
      matchId: running.matchId,
      reason,
      durationMs: this.playedMs(running),
      summary: running.summary,
    });
  }

  private entryOf(
    running: RunningMatch,
    end: FinishedMatch & { readonly reason: HistoryEntry['reason'] },
  ): HistoryEntry {
    const manifest = running.game.manifest;
    return {
      schema: 1,
      matchId: end.matchId,
      gameId: manifest.id,
      gameVersion: manifest.version,
      play: manifest.play,
      role: running.role,
      endedAt: new Date().toISOString(),
      durationMs: Math.max(0, end.durationMs),
      measured: true,
      reason: end.reason,
      outcome: end.summary?.outcome ?? null,
      progress: end.summary?.progress ?? null,
      stats: [...(end.summary?.stats ?? [])],
      ...(running.members === null ? {} : { members: [...running.members] }),
    };
  }

  /**
   * Séance des deux joueurs présents. Les autres se montrent aussi, avec leur mention: ce peut être
   * la même personne, sur un ordinateur remplacé ou dont le dossier a été refait.
   */
  private together(entry: HistoryEntry): boolean {
    if (this.peer === null) return true;
    return entry.members === undefined
      ? this.ofPeer(this.slotHead(entry.gameId))
      : entry.members.includes(this.peer.machineId);
  }

  /** Résumé du jeu arrivé après la fin (séance arrêtée par la plateforme): il complète l'entrée. */
  private absorbSummaries(): void {
    for (const lastEnd of [this.sessions.own.lastEnd, this.sessions.peer?.lastEnd ?? null]) {
      const summary = lastEnd?.summary ?? null;
      if (lastEnd === null || summary === null) continue;
      const known = this.recorded.get(lastEnd.matchId);
      if (known === undefined || known.summarized) continue;
      const entry: HistoryEntry = {
        ...known.entry,
        outcome: summary.outcome,
        progress: summary.progress ?? known.entry.progress,
        stats: [...summary.stats],
      };
      this.recorded.set(lastEnd.matchId, { entry, summarized: true });
      this.writeHistory(entry);
      if (this.endMatchId === lastEnd.matchId && this.end !== null) {
        this.end = { ...this.end, stats: summary.stats };
      }
    }
  }

  /** Fins refusées par le disque: redemandées tant que Duo est ouvert, puis au lancement suivant. */
  private retryUnwritten(): void {
    if (this.unwrittenTimer !== null || this.closing !== null) return;
    this.unwrittenTimer = setTimeout(() => {
      this.unwrittenTimer = null;
      for (const entry of [...this.unwritten.values()]) this.writeHistory(entry);
    }, UNWRITTEN_RETRY_MS);
    this.unwrittenTimer.unref();
  }

  private writeHistory(entry: HistoryEntry): void {
    const write = this.deps.history.record(entry).then(
      async (stored) => {
        if (this.unwritten.delete(entry.matchId))
          await this.deps.history.dropPending(entry.matchId).catch(() => undefined);
        this.historySync.announce(stored);
        this.loadHistory(entry.gameId);
        // La vraie fin est inscrite: le marqueur ne doit plus la raconter autrement. Tant que le
        // résumé manque, il porte encore le dernier connu, au cas où tout s'arrête là.
        if (this.running === null && !this.reportPending(entry))
          await this.deps.history.keepLive(null).catch(() => undefined);
      },
      async (error: unknown) => {
        this.unwritten.set(entry.matchId, entry);
        // Le marqueur ne garde qu'une partie, et la suivante le prendra: celle-ci a son propre fichier.
        const kept = await this.deps.history.keepPending(entry).then(
          () => true,
          () => false,
        );
        if (kept && this.running === null)
          await this.deps.history.keepLive(null).catch(() => undefined);
        this.retryUnwritten();
        this.deps.journal.write('error', 'platform', 'history-write-failed', {
          game: entry.gameId,
          error: String(error),
        });
      },
    );
    this.historyWrites.add(write);
    void write.finally(() => this.historyWrites.delete(write));
  }

  /** Écran de fin vu de cette machine: « Tu as gagné ! » ou « Sacha a gagné » (UX 4.3). */
  private endView(running: RunningMatch, end: MatchEnd): EndView {
    const outcome = end.summary?.outcome ?? null;
    let view: EndView['outcome'] = null;
    let winner: string | null = null;
    switch (outcome) {
      case 'win-host':
      case 'win-guest': {
        const winnerSeat: Role = outcome === 'win-host' ? 'host' : 'guest';
        view = winnerSeat === running.role ? 'won' : 'lost';
        winner = view === 'lost' ? this.peerName() : null;
        break;
      }
      case 'draw':
      case 'success':
      case 'failure':
        view = outcome;
        break;
      case null:
        break;
    }
    return {
      game: this.summary(running.game),
      kind: running.game.manifest.play === 'session' ? 'session' : 'match',
      durationMs: end.durationMs,
      saved: false,
      ...fateOf(this.evening, running.matchId),
      outcome: view,
      winner,
      stats: end.summary?.stats ?? [],
    };
  }

  /** Invité: l'hôte dira ce qu'est devenue sa sauvegarde de sortie; Duo ne se ferme pas avant. */
  private awaitExitSave(running: RunningMatch): void {
    if (running.role !== 'guest' || !running.started || !this.declares(running.game, 'exit'))
      return;
    this.exitSaveWait = {
      gameId: running.game.manifest.id,
      matchId: running.matchId,
      until: Date.now() + this.timings.exitSaveMs,
    };
  }

  /** Invité: la durée dite par l'hôte, sauf si elle compte une veille ou une coupure (Duo 0.4). */
  private measuredEnd(running: RunningMatch, end: MatchEnd): MatchEnd {
    const here = this.playedMs(running);
    return running.role === 'guest' && end.durationMs > here + PLAY_CLOCK.hostMarginMs
      ? { ...end, durationMs: here }
      : end;
  }

  /** Refusée en face faute de la même version, et non pour un vrai échec de chargement. */
  private differsFrom({ game }: RunningMatch): boolean {
    const { id, version } = game.manifest;
    const told = this.peer?.games?.find((known) => known.id === id)?.version;
    return told !== undefined && told !== version;
  }

  private finishRunning(running: RunningMatch, told: MatchEnd | null): void {
    const end = told === null ? null : this.measuredEnd(running, told);
    this.running = null;
    this.pendingStop = null;
    this.beginEvening(running);
    this.stopTimers();
    const host = this.gameHost;
    const gameName = running.game.manifest.name;
    const isSession = running.game.manifest.play === 'session';
    const selfSeat = running.role;

    if (end !== null && !this.handledEnds.has(end.matchId)) {
      this.handledEnds.add(end.matchId);
      this.recordHistory(running, end);
      const byPeer = end.by !== null && end.by !== selfSeat;
      switch (end.reason) {
        case 'stopped':
        case 'disconnect-stop':
          if (byPeer) this.toast('stopped-match');
          // Une séance se termine normalement par « Retour au salon »; une partie arrêtée n'a pas d'écran de fin (UX 4.1).
          if (isSession && running.started) this.showEnd(running, end);
          break;
        case 'end':
          this.showEnd(running, end);
          break;
        case 'crash':
          this.notice = {
            kind: 'game-crashed',
            gameName,
            where: byPeer ? 'peer' : 'self',
            ...fateOf(this.evening, running.matchId),
          };
          this.crashMatchId = running.matchId;
          break;
        case 'save-refused':
          this.notice = {
            kind: 'peer-save-refused',
            gameName,
            stuck: this.sync.slotThere(running.game.manifest.id).stuck,
          };
          break;
        case 'load-failed':
          this.notice =
            byPeer && this.differsFrom(running)
              ? { kind: 'versions-differ', gameName }
              : { kind: 'load-failed', gameName, where: byPeer ? 'peer' : 'self' };
          break;
        case 'guest-gone':
          this.toast('quit-duo');
          break;
      }
    } else if (end === null) {
      // L'hôte a quitté Duo ou s'est relancé: la partie n'existe plus.
      this.recordLocal(running, 'guest-gone');
      this.toast('quit-duo');
    }

    // L'hôte a pu le dire avant que la fin ne s'affiche ici.
    this.tellHostExit(running.matchId);
    this.deps.journal.write('info', 'platform', 'match-finished', {
      game: running.game.manifest.id,
      reason: end?.reason ?? 'vanished',
    });
    if (host === null) return;
    const saveOnStop =
      running.role === 'host' &&
      running.game.manifest.saves !== null &&
      // Un plantage d'ici passe par `onGameFailure`: ce jeu-ci est sain, ce qu'il a compté s'enregistre.
      running.started;
    const reason =
      end?.reason === 'crash' ? 'peer-crash' : end?.reason === 'end' ? 'end' : 'stopped';
    this.stopping = running;
    // Séance arrêtée par la plateforme: le jeu de l'hôte répond par son résumé (`sessionEnd`).
    const awaitEnd =
      running.role === 'host' &&
      running.started &&
      isSession &&
      end !== null &&
      end.reason !== 'end';
    this.stopped = host.stop(reason, saveOnStop, awaitEnd).then(() => {
      if (this.stopping === running) this.stopping = null;
      if (saveOnStop) void this.tellExit(running);
      // Page figée, jeu tombé pendant l'arrêt: ce que la dernière sauvegarde contient.
      if (running.role === 'host' && running.started && !running.answered)
        this.reportEnd(running, null);
      void this.offerSave(running);
    });
  }

  /**
   * Résumé de la séance arrêtée: celui du jeu (`given`) si sa sauvegarde de sortie est écrite, sinon
   * celui de la dernière qui l'est, d'où la partie repartira. Attend une écriture encore en route.
   */
  private reportEnd(running: RunningMatch, given: EndSummary | null): void {
    const report = (): void => {
      const kept =
        running.exitSave === 'failed' || this.saveWrites.size > 0
          ? (running.summary ?? this.withoutProgress(running, given))
          : (given ?? running.summary);
      if (kept !== null) this.deps.liaison.reportSummary(running.matchId, kept);
      this.clearLive();
    };
    if (this.saveWrites.size === 0) {
      report();
      return;
    }
    const work = this.atMost(Promise.all(this.saveWrites), this.timings.closingWritesMs).then(
      report,
    );
    this.reports.add(work);
    void work.finally(() => this.reports.delete(work));
  }

  /** Le jeu n'attend l'écriture que 2 s: l'invité, lui, doit savoir comment elle a fini. */
  private async tellExit(running: RunningMatch): Promise<void> {
    await this.atMost(Promise.all(this.saveWrites), this.timings.closingWritesMs);
    running.exitTold = true;
    this.reportExitSave(running);
    this.sync.sayExit(running.matchId, running.exitSave === 'ok', this.troubleOf(running));
  }

  /** Sauvegarde de sortie perdue, sans résumé intermédiaire. */
  private withoutProgress(running: RunningMatch, given: EndSummary | null): EndSummary | null {
    // Un vieux jeu (pont 1.2) n'en donne jamais: s'il a enregistré, son résumé est presque juste.
    if (running.savedOnce && !running.tellsProgress) return given;
    return given === null ? null : { outcome: null, stats: [] };
  }

  private reportPending(entry: HistoryEntry): boolean {
    return (
      entry.role === 'host' &&
      this.recorded.get(entry.matchId)?.summarized === false &&
      (this.stopping?.matchId === entry.matchId || this.reports.size > 0)
    );
  }

  /** Efface le marqueur de partie en cours, une fois la vraie fin inscrite. */
  private clearLive(): void {
    const cleared = Promise.all(this.historyWrites).then(async () => {
      if (this.running === null && this.unwritten.size === 0)
        await this.deps.history.keepLive(null).catch(() => undefined);
    });
    this.historyWrites.add(cleared);
    void cleared.finally(() => this.historyWrites.delete(cleared));
  }

  /** Partie finie, quelle que soit sa fin: le salon de l'hôte propose de continuer ce qui est écrit. */
  private async offerSave(running: RunningMatch): Promise<void> {
    await this.refreshSaveSummaries();
    if (this.quitting) return;
    const { salon, match } = this.sessions.own;
    const save = salon === null ? null : this.saveSummary(salon.game.id);
    if (running.role === 'host' && salon !== null && match === null && save !== null)
      this.deps.liaison.selectSave('continue', save);
    this.sync.resume();
    if (this.historyLate && this.peer !== null) this.historySync.connect(this.peer.machineId);
    this.historyLate = false;
    this.publish();
  }

  private onGameFailure(failure: GameFailure): void {
    const running = this.running;
    if (running === null) return;
    const reason = running.started ? 'crash' : 'load-failed';
    this.beginEvening(running);
    this.crashMatchId = reason === 'crash' ? running.matchId : null;
    this.handledEnds.add(running.matchId);
    this.pendingStop = { matchId: running.matchId, reason };
    // Ce que le jeu dit de sa propre erreur: utile au studio, jamais aux joueurs d'abord.
    const told = failure.reason === 'fatal' ? failure.detail.trim() : '';
    const detail = told === '' ? {} : { detail: told };
    this.notice =
      reason === 'crash'
        ? {
            kind: 'game-crashed',
            gameName: running.game.manifest.name,
            where: 'self',
            ...detail,
            ...fateOf(this.evening, running.matchId),
          }
        : {
            kind: 'load-failed',
            gameName: running.game.manifest.name,
            where: 'self',
            ...detail,
          };
    this.deps.journal.write('error', 'platform', 'game-stopped-by-failure', {
      reason: failure.reason,
    });
    this.holdClock(running);
    this.running = null;
    this.stopTimers();
    this.gameHost?.destroy();
    this.deps.liaison.stopMatch(reason);
    const { id } = running.game.manifest;
    const failures = reason === 'load-failed' ? (this.loadFailures.get(id) ?? 0) + 1 : 0;
    this.loadFailures.set(id, failures);
    // Un plantage en pleine partie, ou deux démarrages ratés: des fichiers à la bonne taille peuvent
    // encore être faux, et le jeu tomberait à chaque fois au même endroit.
    this.deps.recheckGames?.(id, reason === 'crash' || failures >= LOAD_FAILURES);
    void this.settleFailure(running);
    this.tellHostExit(running.matchId);
    this.publish();
  }

  /** Après un plantage: ce que la séance laisse, une fois écrite la sauvegarde encore en route. */
  private async settleFailure(running: RunningMatch): Promise<void> {
    if (this.saveWrites.size > 0)
      await this.atMost(Promise.all(this.saveWrites), this.timings.closingWritesMs);
    // Jeu de l'hôte tombé: aucune sauvegarde de sortie ne viendra.
    if (running.role === 'host') {
      running.exitTold = true;
      this.reportExitSave(running);
      this.sync.sayExit(running.matchId, false, this.troubleOf(running));
    }
    this.recordLocal(running, 'crash');
    if (running.role === 'host' && running.summary !== null)
      this.deps.liaison.reportSummary(running.matchId, running.summary);
    await this.offerSave(running);
  }

  /** Hôte: ce qui est vraiment arrivé à la sauvegarde de sortie. */
  private reportExitSave(running: RunningMatch): void {
    const saved = running.exitSave === 'ok';
    this.settleEvening(running.matchId, {
      fate: saved ? 'saved' : 'lost',
      saveTrouble: saved ? null : running.mainTrouble,
      lastSavedAt: saved ? null : running.lastSavedAt,
    });
  }

  /** Une partie commencée finit: sa sauvegarde de sortie est attendue, ici ou de l'hôte. */
  private beginEvening(running: RunningMatch): void {
    this.awaitExitSave(running);
    if (!running.started) return;
    const { manifest } = running.game;
    const untold =
      manifest.saves === null ||
      (running.role === 'guest' && (!running.tellsExit || !this.declares(running.game, 'exit')));
    this.evening = {
      matchId: running.matchId,
      gameId: manifest.id,
      gameName: manifest.name,
      role: running.role,
      expected: this.declares(running.game, 'exit'),
      read: false,
      fate: untold ? 'none' : 'pending',
      saveTrouble: null,
      lastSavedAt: running.lastSavedAt,
    };
    if (this.fateTimer !== null) clearTimeout(this.fateTimer);
    this.fateTimer = null;
    if (untold) return;
    if (running.role !== 'guest') return;
    // L'hôte le dit au plus tard quand il renonce à attendre son disque.
    this.fateTimer = setTimeout(() => {
      this.fateTimer = null;
      this.doubtEvening();
    }, this.timings.closingWritesMs + this.timings.exitSaveMs);
  }

  /** Invité: l'hôte n'a rien dit de sa sauvegarde, et ne le dira plus tout de suite. */
  private doubtEvening(): void {
    if (this.evening?.role !== 'guest' || this.evening.fate !== 'pending') return;
    this.evening = { ...this.evening, fate: 'unconfirmed' };
    this.showFate();
    this.sayUnconfirmed();
    this.publish();
  }

  /** L'hôte a disparu avec la partie: aucun écran n'en parle, et il manque peut-être des minutes. */
  private sayUnconfirmed(): void {
    const { evening } = this;
    if (evening?.expected !== true || this.notice !== null || this.running !== null) return;
    if (this.quitting || (this.end !== null && this.endMatchId === evening.matchId)) return;
    this.notice = {
      kind: 'unsaved-end',
      gameName: evening.gameName,
      how: 'unconfirmed',
      found: false,
      where: 'there',
      cause: null,
      lastSavedAt: evening.lastSavedAt,
    };
  }

  /** Le sort de la sauvegarde est connu, ou change: une écriture très en retard a pu aboutir. */
  private settleEvening(matchId: string, fate: SaveFateView, sudden = false): void {
    const { evening } = this;
    if (evening?.matchId !== matchId) return;
    // Rien de neuf, sinon la cause: le joueur l'a déjà lue.
    if (evening.fate === 'saved') return;
    const late = evening.fate === 'lost' && fate.fate === 'saved';
    this.evening = { ...evening, ...fate };
    this.showFate();
    if (evening.role === 'host' && evening.expected && fate.fate === 'lost')
      this.keepLostExit({
        matchId,
        gameId: evening.gameId,
        sudden: false,
        cause: fate.saveTrouble?.cause ?? null,
        lastSavedAt: fate.lastSavedAt,
      });
    if (fate.fate === 'saved') {
      if (
        this.notice?.kind === 'unsaved-end' &&
        (this.notice.how === 'unconfirmed' || this.unsavedNotice?.matchId === matchId)
      )
        this.notice = null;
      if (late) this.toast('saved-late');
      if (this.settings.unsavedEnd?.matchId === matchId) this.keepUnsavedEnd(null);
      if (this.settings.lastLostExit?.matchId === matchId) this.keepLostExit(null);
    } else if (evening.expected && !evening.read) {
      this.keepUnsavedEnd({
        matchId,
        gameId: evening.gameId,
        gameName: evening.gameName,
        where: evening.role === 'host' ? 'here' : 'there',
        fate: 'lost',
        sudden,
        cause: fate.saveTrouble?.cause ?? null,
        lastSavedAt: fate.lastSavedAt,
        head: null,
      });
      this.sayUnsavedEnd();
    }
    this.publish();
  }

  /** Reporte le sort de la sauvegarde sur l'écran qui parle de cette soirée. */
  private showFate(): void {
    const { evening } = this;
    if (evening === null) return;
    if (this.end !== null && this.endMatchId === evening.matchId)
      this.end = {
        ...this.end,
        ...fateOf(evening, evening.matchId),
        saved: evening.fate === 'saved',
      };
    if (this.notice?.kind === 'game-crashed' && this.crashMatchId === evening.matchId)
      this.notice = { ...this.notice, ...fateOf(evening, evening.matchId) };
  }

  /** Un écran de cette soirée vient d'être fermé: ce qu'il disait est lu, sinon une fenêtre le dira. */
  private readFate(matchId: string | null): void {
    if (matchId === null) return;
    const { evening } = this;
    if (evening?.matchId === matchId && evening.fate === 'lost')
      this.evening = { ...evening, read: true };
    if (
      this.settings.unsavedEnd?.matchId === matchId &&
      this.settings.unsavedEnd.fate === 'lost' &&
      (evening?.matchId !== matchId || evening.fate === 'lost')
    )
      this.keepUnsavedEnd(null);
  }

  /** Fenêtre de la soirée perdue, si aucun autre écran ne la dit déjà. */
  private sayUnsavedEnd(): void {
    const lost = this.settings.unsavedEnd;
    if (lost?.fate !== 'lost' || this.running !== null) return;
    // L'issue est maintenant connue: elle remplace l'avis qui l'attendait.
    if (
      this.notice !== null &&
      !(this.notice.kind === 'unsaved-end' && this.notice.how === 'unconfirmed')
    )
      return;
    if (this.end !== null && this.endMatchId === lost.matchId) return;
    this.unsavedNotice = { matchId: lost.matchId, gameId: lost.gameId };
    this.notice = {
      kind: 'unsaved-end',
      gameName: lost.gameName,
      how: lost.sudden ? 'sudden' : 'failed',
      found: false,
      where: lost.where,
      cause: lost.cause,
      lastSavedAt: lost.lastSavedAt,
    };
  }

  /** La fenêtre ne dit pas « vous repartirez de » quand le salon propose mieux. */
  private noticeView(): NoticeView | null {
    const { notice } = this;
    if (notice?.kind !== 'unsaved-end' || notice.where !== 'here') return notice;
    const gameId = this.unsavedNotice?.gameId;
    return { ...notice, found: gameId !== undefined && this.foundHere(gameId) !== null };
  }

  /** La sauvegarde donnée pour perdue vient d'être reprise: plus personne n'a à lire le contraire. */
  private recoverLostExit(gameId: string, head: SaveHead): void {
    const { lastLostExit: lost, unsavedEnd } = this.settings;
    if (lost === null || Date.parse(head.writtenAt) <= (lost.lastSavedAt ?? 0)) return;
    if (lost.gameId !== gameId) return;
    if (this.evening?.matchId === lost.matchId)
      this.evening = { ...this.evening, fate: 'saved', read: true };
    this.showFate();
    this.keepLostExit(null);
    if (unsavedEnd?.matchId === lost.matchId) this.keepUnsavedEnd(null);
    this.sayExitOf(lost.matchId, true, null, null);
  }

  /** Marqueur de partie resté d'un arrêt brutal (batterie, Duo tué): ce qui manque se dit aussi. */
  private tellSudden(entry: HistoryEntry, settled: boolean, head: SaveHead | null): void {
    const game = this.games.get(entry.gameId);
    if (entry.role !== 'host' || game === undefined || !this.declares(game, 'exit')) return;
    const lastSavedAt = head === null ? null : Date.parse(head.writtenAt);
    // Enregistrée après le dernier battement: la sauvegarde de sortie avait eu le temps d'aboutir.
    const { matchId, gameId } = entry;
    if (lastSavedAt !== null && (settled || lastSavedAt > Date.parse(entry.endedAt))) {
      // L'invité, lui, attend encore de le savoir.
      this.safeExit = matchId;
      return;
    }
    this.keepLostExit({ matchId, gameId, sudden: true, cause: null, lastSavedAt });
    this.keepUnsavedEnd({
      matchId,
      gameId,
      gameName: game.manifest.name,
      where: 'here',
      fate: 'lost',
      sudden: true,
      cause: null,
      lastSavedAt,
      head: null,
    });
    this.sayUnsavedEnd();
  }

  private keepUnsavedEnd(unsavedEnd: UnsavedEnd | null): void {
    if (unsavedEnd === null && this.settings.unsavedEnd === null) return;
    void this.updateSettings({ unsavedEnd }).catch((error: unknown) => {
      this.logSettingsError(error);
    });
  }

  private keepLostExit(lastLostExit: SettingsFile['lastLostExit']): void {
    void this.updateSettings({ lastLostExit }).catch((error: unknown) => {
      this.logSettingsError(error);
    });
  }

  /** Duo se ferme: si l'issue n'est pas connue à temps, le lancement suivant la cherchera. */
  private markPendingEnd(): void {
    const { running, evening } = this;
    if (running?.started === true && this.declares(running.game, 'exit')) {
      const { manifest } = running.game;
      this.keepUnsavedEnd({
        matchId: running.matchId,
        gameId: manifest.id,
        gameName: manifest.name,
        where: running.role === 'host' ? 'here' : 'there',
        fate: 'pending',
        sudden: false,
        cause: running.mainTrouble?.cause ?? null,
        lastSavedAt: running.lastSavedAt,
        head: this.slotHead(manifest.id)?.sha256 ?? null,
      });
    } else if (
      evening?.expected === true &&
      (evening.fate === 'pending' || evening.fate === 'unconfirmed')
    ) {
      this.keepUnsavedEnd({
        matchId: evening.matchId,
        gameId: evening.gameId,
        gameName: evening.gameName,
        where: evening.role === 'host' ? 'here' : 'there',
        fate: 'pending',
        sudden: false,
        cause: null,
        lastSavedAt: evening.lastSavedAt,
        head: this.slotHead(evening.gameId)?.sha256 ?? null,
      });
    }
  }

  /** Au lancement: la dernière fermeture a-t-elle laissé une soirée non enregistrée, et non lue ? */
  private async recoverUnsavedEnd(tries = RECOVER_TRIES): Promise<void> {
    const left = this.settings.unsavedEnd;
    if (left === null) return;
    // Seul l'hôte peut dire ce qu'est devenue sa sauvegarde: il le redira à la connexion.
    if (left.fate === 'pending' && left.where === 'there') return;
    if (left.fate === 'pending') {
      let head: SaveHead | null;
      try {
        head = await within(this.deps.saves.head(left.gameId), this.timings.writeGuardMs);
      } catch {
        // Tête tenue un instant (antivirus au démarrage): on ne sait pas encore, on n'alarme pas.
        if (tries > 1) this.recoverLater(left.matchId, tries - 1);
        return;
      }
      if (head !== null && head.sha256 !== left.head) {
        this.keepUnsavedEnd(null);
        return;
      }
      const { cause, lastSavedAt } = left;
      this.keepUnsavedEnd({ ...left, fate: 'lost' });
      this.keepLostExit({
        matchId: left.matchId,
        gameId: left.gameId,
        sudden: false,
        cause,
        lastSavedAt,
      });
    }
    this.sayUnsavedEnd();
    this.publish();
  }

  /** Avant toute partie suivante: ensuite, la tête ne dirait plus rien de cette soirée-là. */
  private recoverLater(matchId: string, tries: number): void {
    setTimeout(() => {
      const still = this.settings.unsavedEnd;
      if (still?.matchId !== matchId || still.fate !== 'pending') return;
      if (this.quitting || this.running !== null || this.evening !== null) return;
      void this.recoverUnsavedEnd(tries).then(() => {
        this.retellExit();
      });
    }, this.timings.writeGuardMs);
  }

  /** Invité, au lancement suivant: l'hôte redit ce qu'est devenue la soirée quittée trop tôt. */
  private settleUnsavedEnd(matchId: string, ok: boolean, trouble: HostTrouble): void {
    const left = this.settings.unsavedEnd;
    if (left?.matchId !== matchId || this.evening?.matchId === matchId) return;
    if (ok) {
      if (this.notice?.kind === 'unsaved-end' && this.unsavedNotice?.matchId === matchId)
        this.notice = null;
      this.keepUnsavedEnd(null);
    } else if (left.fate === 'pending') {
      this.keepUnsavedEnd({
        ...left,
        fate: 'lost',
        sudden: trouble.sudden === true,
        cause: trouble.cause,
        lastSavedAt: savedAtOf(trouble.agoMs),
      });
      this.sayUnsavedEnd();
    }
    this.publish();
  }

  /** Hôte: l'autre n'était peut-être plus là quand l'issue s'est sue, ou Duo a été relancé depuis. */
  private retellExit(): void {
    const lost = this.settings.lastLostExit;
    if (lost !== null)
      this.sayExitOf(lost.matchId, false, lost.cause, lost.lastSavedAt, lost.sudden);
    if (this.safeExit !== null) this.sayExitOf(this.safeExit, true, null, null);
    const { evening } = this;
    if (evening?.role === 'host' && evening.expected && evening.fate === 'saved')
      this.sayExitOf(evening.matchId, true, null, null);
  }

  private sayExitOf(
    matchId: string,
    ok: boolean,
    cause: SaveTroubleView['cause'] | null,
    lastSavedAt: number | null,
    sudden = false,
  ): void {
    this.sync.sayExit(matchId, ok, {
      ...(sudden ? { sudden } : {}),
      cause,
      agoMs: agoOf(lastSavedAt),
    });
  }

  /** L'écran de fermeture ne promet pas un enregistrement qui échoue. */
  private closingTrouble(): SaveTroubleView | null {
    const live = (this.running ?? this.stopping)?.mainTrouble ?? null;
    const { evening } = this;
    return live ?? (evening?.read === false ? evening.saveTrouble : null);
  }

  private onSaveFailure(
    running: RunningMatch,
    moment: SaveMoment,
    cause: SaveTroubleView['cause'],
  ): void {
    this.setTrouble(running, 'save', cause);
    if (moment !== 'exit') return;
    running.exitSave = 'failed';
    // Réponse arrivée après la fin de l'attente: l'écran de fin est déjà là.
    this.reportExitSave(running);
    // L'invité n'a pas à attendre un disque muet; une écriture tardive le démentira.
    this.sync.sayExit(running.matchId, false, this.troubleOf(running));
    running.exitTold = true;
  }

  private troubleOf(running: RunningMatch): HostTrouble {
    return {
      cause: running.mainTrouble?.cause ?? null,
      agoMs: agoOf(running.lastSavedAt),
    };
  }

  /** L'invité perdrait sa soirée sans l'avoir su: ce que l'hôte lit, il le lit aussi. */
  private tellTrouble(running: RunningMatch): void {
    if (running.role === 'host') this.sync.sayTrouble(running.matchId, this.troubleOf(running));
  }

  private hearHostTrouble(matchId: string, trouble: HostTrouble): void {
    const running = this.running;
    if (running?.role !== 'guest' || running.matchId !== matchId) return;
    running.lastSavedAt = savedAtOf(trouble.agoMs);
    this.setTrouble(running, 'host', trouble.cause);
  }

  /** Invité: écran de fin, une fois connu le sort de la sauvegarde de sortie. */
  private tellHostExit(matchId: string): void {
    const exit = this.hostExits.get(matchId);
    if (exit === undefined || this.evening?.role !== 'guest') return;
    const { cause, agoMs } = exit.trouble;
    const lastSavedAt = savedAtOf(agoMs);
    this.settleEvening(
      matchId,
      {
        fate: exit.ok ? 'saved' : 'lost',
        saveTrouble: exit.ok || cause === null ? null : { what: 'host', cause, lastSavedAt },
        lastSavedAt: exit.ok ? null : lastSavedAt,
      },
      exit.trouble.sudden === true,
    );
  }

  /**
   * M-22: dit une fois par-dessus le jeu, puis rappelé sur l'écran de pause tant que ça dure. La
   * partie passe devant la copie; quand la panne montrée change de nature, elle se redit. `cause`
   * nulle: cette panne-là est finie.
   */
  private setTrouble(
    running: RunningMatch,
    what: SaveTroubleView['what'],
    cause: SaveTroubleView['cause'] | null,
  ): void {
    const trouble = cause === null ? null : { what, cause, lastSavedAt: running.lastSavedAt };
    if (what === 'copy') running.copyTrouble = trouble;
    else running.mainTrouble = trouble;
    const before = running.saveTrouble;
    const now = running.mainTrouble ?? running.copyTrouble;
    running.saveTrouble = now;
    if (now === null) {
      if (before !== null) this.showSaveBand(running, 'recovered');
    } else if (now.what !== before?.what) this.showSaveBand(running, 'failed');
    if (what === 'save') this.tellTrouble(running);
    this.publish();
  }

  private showSaveBand(running: RunningMatch, kind: NonNullable<MatchView['saveBand']>): void {
    const { saveBandMs } = this.timings;
    running.saveBand = { kind, until: Date.now() + saveBandMs };
    if (this.bandTimer !== null) clearTimeout(this.bandTimer);
    this.bandTimer = setTimeout(() => {
      this.bandTimer = null;
      running.saveBand = null;
      if (kind === 'settings-unread') running.settingsUntold = false;
      else if (running.settingsUntold && running.started)
        this.showSaveBand(running, 'settings-unread');
      this.publish();
    }, saveBandMs);
  }

  /**
   * Écriture demandée par le jeu. Sans réponse du disque, l'échec est dit sans attendre, et l'avis
   * s'efface si elle aboutit. Derrière elle, une seule demande attend: la plus récente.
   */
  private async onSaveWrite(request: SaveWriteRequest): Promise<SaveStatus> {
    const running = this.running ?? this.stopping;
    const summary = running?.nextSummary ?? null;
    if (running !== null) running.nextSummary = null;
    const store = (): Promise<SaveStatus> => this.storeSave(request, running, summary);
    if (this.blocked !== null && running?.role === 'host') {
      this.blocked.next = () => this.guarded(store(), request.moment, running);
      this.onSaveFailure(running, request.moment, 'stuck');
      return 'write-error';
    }
    return this.guarded(store(), request.moment, running);
  }

  private async guarded(
    work: Promise<SaveStatus>,
    moment: SaveMoment,
    running: RunningMatch | null,
  ): Promise<SaveStatus> {
    this.track(work);
    try {
      // Disque lent: chaque sauvegarde de la soirée ne refait pas la même alerte.
      const patient = running?.slowDisk === true && moment !== 'exit';
      return await within(work, this.timings.writeGuardMs * (patient ? SLOW_DISK_FACTOR : 1));
    } catch (error) {
      this.deps.journal.write('error', 'platform', 'save-stuck', { moment });
      if (running?.role === 'host') this.onSaveFailure(running, moment, writeFailureOf(error));
      const blocked: NonNullable<Platform['blocked']> = { next: null };
      this.blocked = blocked;
      this.track(
        work.then((status) => {
          if (this.blocked === blocked) this.blocked = null;
          if (running !== null && status === 'ok') running.slowDisk = true;
          return blocked.next?.();
        }),
      );
      return 'write-error';
    }
  }

  private track(write: Promise<unknown>): void {
    this.saveWrites.add(write);
    void write.finally(() => this.saveWrites.delete(write));
  }

  private async storeSave(
    request: SaveWriteRequest,
    running: RunningMatch | null,
    summary: EndSummary | null,
  ): Promise<SaveStatus> {
    const saves = running?.game.manifest.saves ?? null;
    if (running?.role !== 'host') return 'refused';
    if (!saves?.moments.includes(request.moment)) return 'moment-not-declared';
    if (request.data.byteLength > Math.min(saves.maxBytes, PLATFORM_MAX_SAVE_BYTES)) {
      this.onSaveFailure(running, request.moment, 'too-large');
      return 'too-large';
    }
    const { id, version } = running.game.manifest;
    const replaced = { done: false };
    try {
      const head = await this.deps.saves.write(
        id,
        {
          label: request.label,
          progress: request.progress,
          dataSchema: request.dataSchema,
          gameVersion: version,
          data: request.data,
        },
        {
          // Lu et oublié dans la file de l'emplacement: une seule écriture met l'ancienne partie de
          // côté, la première qui réussit.
          replaces: () => running.replaces,
          loaded: running.loadedSha,
          onWritten: () => {
            replaced.done = running.replaces !== null;
            running.replaces = null;
            running.loadedSha = null;
            running.unreadSha = null;
            running.savedOnce = true;
            if (summary !== null) running.summary = summary;
          },
          floor: this.sync.peerRevision(id),
          // Comparée ce soir, ou jouée exprès sans l'autre: son numéro vaut pour les deux machines.
          alone: !running.compared && running.over === null,
          over: running.over,
          unsure: running.overUnsure,
          clocks: this.clocks(),
          unread: () => running.unreadSha,
          ...(running.members === null ? {} : { members: running.members }),
        },
      );
      running.lastSavedAt = Date.parse(head.writtenAt);
      running.savedPlayedMs = this.playedMs(running);
      void this.keepLive();
      if (running.mainTrouble !== null) this.setTrouble(running, 'save', null);
      this.lastWritten = { gameId: id, head };
      // L'ancienne partie a laissé sa place par le choix des joueurs: rien à leur apprendre.
      if (replaced.done) this.markAsideSeen(id, head);
      this.slots.set(id, {
        kind: 'ok',
        head,
        fallback: false,
        recovered: false,
        newer: null,
        newerAll: [],
        summary: { label: head.label, writtenAt: shownDateOf(head) ?? 0 },
      });
      this.copies.delete(id);
      // Sauvegarde de la pause, pendant la fermeture: ce n'est pas encore celle de sortie.
      const left = this.settings.unsavedEnd;
      if (request.moment !== 'exit' && left?.matchId === running.matchId && left.fate === 'pending')
        this.keepUnsavedEnd({ ...left, head: head.sha256, lastSavedAt: running.lastSavedAt });
      this.sync.announce(id, head);
      this.deps.journal.write('info', 'platform', 'save-written', {
        game: id,
        bytes: request.data.byteLength,
        moment: request.moment,
      });
      if (request.moment === 'exit') {
        running.exitSave = 'ok';
        this.reportExitSave(running);
        // Écrite après l'avis d'échec: l'invité garderait un écran de fin faux.
        if (running.exitTold) this.sync.sayExit(running.matchId, true, this.troubleOf(running));
      }
      return 'ok';
    } catch (error) {
      this.deps.journal.write('error', 'platform', 'save-failed', {
        moment: request.moment,
        message: error instanceof Error ? error.message : String(error),
      });
      this.onSaveFailure(running, request.moment, writeFailureOf(error));
      return 'write-error';
    }
  }

  private openSalon(gameId: string): IntentResult {
    const game = this.games.get(gameId);
    if (!game?.compatible || this.brokenGame(gameId) !== null)
      return { ok: false, error: 'jeu indisponible' };
    const save = game.manifest.saves === null ? null : this.saveSummary(gameId);
    // Une copie tenue la dernière fois ne l'est peut-être plus.
    this.copies.delete(gameId);
    this.sync.withdraw(gameId);
    this.end = null;
    this.deps.liaison.openSalon({
      id: gameId,
      version: game.manifest.version,
      saveChoice: save === null ? 'new' : 'continue',
      save,
      picked: 0,
    });
    this.deps.journal.write('info', 'platform', 'salon-opened', { game: gameId });
    return { ok: true };
  }

  private async updateSettings(update: Partial<SettingsFile>): Promise<void> {
    this.settings = { ...this.settings, ...update };
    // L'une après l'autre, et toujours les derniers: deux écritures ne se doublent pas.
    this.settingsWrites = this.settingsWrites
      .catch(() => undefined)
      .then(() => this.deps.store.saveSettings(this.settings));
    await this.settingsWrites;
  }

  /** `save`: partie proposée maintenant; `null`: partie neuve. */
  private toast(kind: ToastKind, about?: string | null | { readonly name: string }): void {
    const save = typeof about === 'object' && about !== null ? undefined : about;
    const name = typeof about === 'object' && about !== null ? about.name : this.peerName();
    if (
      name === '' &&
      !['memory-held', 'memory-remade', 'save-changed', 'save-unchanged', 'saved-late'].includes(
        kind,
      )
    )
      return;
    this.toastId += 1;
    const id = this.toastId;
    const toast: Toast = { id, kind, name, ...(save === undefined ? {} : { save }) };
    // Un avis à lire par sorte: le dernier remplace celui d'avant.
    if (isLasting(toast)) this.dropToasts(kind);
    this.toasts = shownToasts([...this.toasts, toast]);
    if (isLasting(toast)) return;
    setTimeout(() => {
      this.toasts = this.toasts.filter((item) => item.id !== id);
      this.publish();
    }, TOAST_MS);
  }

  private armHintTimer(): void {
    if (this.hintTimer !== null) clearTimeout(this.hintTimer);
    this.hintTimer = setTimeout(() => {
      this.hintTimer = null;
      if (this.running !== null) this.running.hintUntil = null;
      this.publish();
    }, HINT_MS + 50);
  }

  /** Vue plateforme: pleine, bandeau d'indication ou masquée, selon la partie. */
  private applyLayer(): void {
    const window = this.window;
    if (!window?.alive) return;
    const running = this.running;
    let layer: PlatformLayer;
    if (
      running === null ||
      this.end !== null ||
      this.notice !== null ||
      this.quitConfirm ||
      this.quitting
    ) {
      layer = { kind: 'full', focus: true };
    } else if (!running.started || running.paused || running.localPanel !== null) {
      layer = { kind: 'full', focus: true };
    } else if (running.saveBand !== null) {
      layer = { kind: 'band' };
    } else if (running.hintUntil !== null && Date.now() < running.hintUntil) {
      layer = { kind: 'hint' };
    } else {
      layer = { kind: 'hidden' };
    }
    window.setLayer(layer);
    if (layer.kind !== this.lastLayer) {
      this.deps.journal.write('debug', 'platform', 'layer', { layer: layer.kind });
    }
    if (layer.kind !== 'full' && this.lastLayer === 'full') this.gameHost?.focus();
    this.lastLayer = layer.kind;
  }
}

/** Une entrée de l'historique vue de cette machine (issue relative à sa place). */
export function historyItem(entry: HistoryEntry, elsewhere = false): HistoryItemView {
  return {
    matchId: entry.matchId,
    endedAt: Date.parse(entry.endedAt),
    durationMs: entry.durationMs,
    result: resultOf(entry),
    progress: entry.progress,
    stats: entry.stats,
    elsewhere,
  };
}

interface ConflictSides {
  readonly kept: string;
  readonly keptAt: number | null;
  readonly other: string;
  readonly otherAt: number | null;
}

function sidesOf(kept: SaveHead, other: SaveHead | SaveBackup): ConflictSides {
  return {
    kept: kept.label,
    keptAt: shownDateOf(kept),
    other: other.label ?? '',
    otherAt: shownDateOf(other),
  };
}

/** Écartée par Duo, et non par un choix des joueurs: une autre partie, ou celle d'un autre duo. */
function setAsideByDuo(copy: SaveBackup, head: SaveHead): boolean {
  if (copy.reason === 'conflict') return true;
  const { members } = head;
  return (
    copy.reason === 'replaced' &&
    members !== null &&
    copy.members?.some((id) => !members.includes(id)) === true
  );
}

/**
 * Une autre partie a pris la place de celle que le salon montrait, entre « C'est parti » et le
 * chargement. Sa simple suite, elle, se continue.
 */
function otherThanShown(running: RunningMatch, head: SaveHead): boolean {
  const { shownSha } = running;
  if (shownSha === null || shownSha === head.sha256) return false;
  return (
    running.withoutTheirs ||
    head.backups.some((copy) => copy.sha256 === shownSha && copy.reason !== 'previous')
  );
}

function fateOf(evening: EndedEvening | null, matchId: string): SaveFateView {
  return evening?.matchId !== matchId
    ? { fate: 'none', saveTrouble: null, lastSavedAt: null }
    : {
        fate: evening.fate,
        saveTrouble: evening.saveTrouble,
        lastSavedAt: evening.lastSavedAt,
      };
}

/** Partie que ce salon propose; `null`: une neuve. */
function offered(game: SalonGame): string | null {
  return game.saveChoice === 'new' ? null : (game.save?.label ?? null);
}

/** Duo a changé de lui-même la partie proposée, et annulé ainsi un « C'est parti ». */
function changedByDuo(before: SalonState, after: SalonState): boolean {
  const [was, is] = [before.game, after.game];
  return (
    (before.ready.host || before.ready.guest) &&
    !after.ready.host &&
    !after.ready.guest &&
    was.id === is.id &&
    was.picked === is.picked &&
    (was.saveChoice !== is.saveChoice ||
      was.save?.label !== is.save?.label ||
      was.save?.writtenAt !== is.save?.writtenAt)
  );
}

/** Pourquoi le départ n'a pas eu lieu: ce que le salon permet encore en dépend. */
function launchMiss(
  sync: SaveSync,
  gameId: string,
): Extract<NoticeView, { kind: 'save-not-received' }>['cause'] {
  if (sync.choice(gameId) !== null) return 'choice';
  return sync.unreceived(gameId)?.cause ?? 'transfer';
}
