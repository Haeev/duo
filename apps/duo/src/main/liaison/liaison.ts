// Ce que la plateforme attend de la liaison avec l'autre ordinateur (ADR 0007,
// module `session` de dev-reseau, paquet `packages/liaison`). La plateforme ne
// dépend que de cette interface; `LocalLiaison` en est une implémentation
// provisoire pour deux instances (sur la même machine, ou à une adresse donnée).
import type { Profile, PairingRequestView } from '../../shared/state';
import type { HistoryMessage } from '../data/history-wire';
import type { SaveMessage } from '../data/save-wire';
import type { EndSummary, HostSession, SalonGame, StopReason } from './session-machine';

export interface LocalIdentity {
  readonly machineId: string;
  readonly appVersion: string;
  readonly profile: Profile;
}

/** Jeu qu'une machine peut lancer, et sa version. */
export interface PlayableGame {
  readonly id: string;
  readonly version: string;
}

export interface PeerInfo {
  readonly machineId: string;
  /** Change à chaque lancement de Duo chez l'autre: une reprise est alors impossible. */
  readonly instanceId: string;
  readonly appVersion: string;
  readonly profile: Profile;
  /** Jeux annoncés; absent ou vide: un Duo 0.4, qui n'en dit rien. */
  readonly games?: readonly PlayableGame[];
}

/**
 * Salons vus par cette machine. `own`: le salon que j'héberge. `peer`: celui de
 * l'autre (invitation, ou salon rejoint), avec les heures converties à mon horloge.
 */
export interface SessionsView {
  readonly own: HostSession;
  readonly peer: HostSession | null;
}

/** Message de jeu relayé sans décodage (ADR 0007, point 2): texte JSON du SDK. */
export interface GameRelayMessage {
  readonly channel: number;
  readonly mode: 'reliable' | 'latest';
  readonly data: string;
}

/** Qualité du lien, telle que le jeu la reçoit (message `link` du pont, ADR 0005). */
export interface LinkQualityView {
  readonly rttMs: number;
  readonly jitterMs: number;
  readonly state: 'good' | 'unstable';
  /** Heure de session = `performance.timeOrigin + performance.now()` locale + cet écart. */
  readonly clockOffsetMs: number;
}

/** Ce que les deux machines s'échangent pour garder les mêmes données (ADR 0030). */
export type DuoDataMessage = SaveMessage | HistoryMessage;

export type LiaisonEvent =
  /** Présence: `null` quand l'autre n'est pas visible. */
  | { readonly type: 'peer'; readonly peer: PeerInfo | null }
  /** Perte et retour de la connexion pendant un salon ou une partie. */
  | { readonly type: 'link'; readonly up: boolean }
  /** État des salons et de la partie, à chaque changement. */
  | { readonly type: 'sessions'; readonly sessions: SessionsView }
  /** Message du jeu de l'autre machine. */
  | { readonly type: 'game'; readonly message: GameRelayMessage }
  /** Liaison établie ou rétablie avec l'autre Duo: les sauvegardes se comparent (ADR 0030). */
  | { readonly type: 'connected' }
  /** Sauvegardes et historique: message de l'autre machine. */
  | {
      readonly type: 'save';
      readonly message: DuoDataMessage;
      /** Tête reçue et refusée à la validation: `message` dit seulement qu'elle existe. */
      readonly refused?: true;
    }
  /** Mesure du lien, chaque seconde tant que l'autre est là, et à chaque perte ou retour. */
  | { readonly type: 'quality'; readonly quality: LinkQualityView };

export type { StopReason } from './session-machine';

export interface Liaison {
  /**
   * Écart à ajouter à `performance.timeOrigin + performance.now()` de cette machine pour
   * obtenir l'heure de session: l'horloge de l'hôte du salon ou de la partie en cours
   * (0 chez l'hôte, l'écart d'horloge mesuré par la liaison chez l'invité).
   */
  sessionOffsetMs(): number;
  /** Avance de l'horloge de l'autre machine sur celle-ci, mesurée par la liaison; 0 sans mesure. */
  peerClockAheadMs(): number;
  /** Démarre l'écoute et la recherche de l'autre ordinateur (après l'accord réseau de E03). */
  start(identity: LocalIdentity): Promise<void>;
  /** Le fichier qui retient l'autre ordinateur, illisible depuis deux lancements, a été refait. */
  onMemoryRemade?(listener: () => void): void;
  /** Ce fichier est tenu ou muet; puis il se lit. */
  onMemoryHeld?(listener: (held: boolean) => void): void;
  /** « Rejoindre » parti juste avant une coupure: oublié, l'hôte ne l'a pas confirmé. */
  onJoinLost?(listener: () => void): void;
  /** Écrit une clé encore en attente: demandé avant tout le reste quand Duo se ferme. */
  saveMemory?(): Promise<void>;
  /** Prévient l'autre (fermeture propre), puis ferme tout. */
  stop(): Promise<void>;
  setProfile(profile: Profile): void;
  /** Jeux qui se lancent ici, dits à l'autre: chacun peut alors voir un écart de version. */
  setGames(games: readonly PlayableGame[]): void;

  /** Ouvre un salon hébergé ici; l'invitation part aussitôt chez l'autre. */
  openSalon(game: SalonGame): void;
  closeSalon(): void;
  /** Le jeu du salon hébergé ici vient de changer de version. */
  selectVersion(version: string): void;
  /** Choix de la sauvegarde au salon, avec le résumé de celle que l'hôte reprendrait. */
  /** `picked`: geste de l'hôte, dit à l'autre joueur. */
  selectSave(choice: SalonGame['saveChoice'], save: SalonGame['save'], picked?: boolean): void;
  /** Rejoint le salon de l'autre (vaut « C'est parti »). */
  /** Faux si l'hôte ne répond pas en ce moment: rien n'est demandé. */
  joinSalon(): boolean;
  leaveSalon(): void;
  setReady(ready: boolean): void;

  /** Le jeu est prêt sur cette machine. */
  reportLoaded(): void;
  /** Hôte, en jeu: cette machine est éveillée. Sans effet chez l'invité. */
  beat(): void;
  requestPause(): void;
  requestResume(): void;
  /** Arrête la partie; `summary`: résumé du jeu de l'hôte (fin de partie ou de séance). */
  stopMatch(reason: StopReason, summary?: EndSummary): void;
  /**
   * Hôte seulement: résumé que le jeu donne après l'arrêt (séance arrêtée par la plateforme).
   * Il complète la fin de la partie `matchId` et part chez l'autre avec l'état du salon.
   */
  reportSummary(matchId: string, summary: EndSummary): void;
  /** Relaie un message du jeu vers l'instance de l'autre machine. */
  sendGame(message: GameRelayMessage): void;

  /** Message des sauvegardes ou de l'historique vers l'autre machine; `false` sans liaison. */
  sendSave(message: DuoDataMessage): boolean;

  subscribe(listener: (event: LiaisonEvent) => void): () => void;

  /** Rattachement d'un ordinateur non reconnu (reseau.md, 6.3); absent de la liaison locale. */
  readonly pairing?: PairingControl;
}

export interface PairingRequest extends Omit<PairingRequestView, 'open'> {
  readonly machineId: string;
}

export interface PairingControl {
  subscribe(
    listener: (request: PairingRequest | null, end: 'done' | 'refused' | 'gone' | null) => void,
  ): void;
  accept(code: string): void;
  refuse(): void;
}
