// Table des canaux de la vue plateforme (ADR 0003, point 4). Le preload n'expose
// que ces canaux; le principal valide chaque argument (schémas dans
// main/ipc-schemas.ts) et vérifie que l'émetteur est la vue plateforme.
// À la fusion, cette table rejoint @duo/protocol.
import type { PlayerColor } from './players';
import type { AppState, SaveChoice, Settings, Toast, ToastKind } from './state';

export interface IntentArgs {
  'profile:save': { pseudo: string; color: PlayerColor };
  'setup:network-accept': null;
  'setup:complete': null;
  'settings:update': { readonly [K in keyof Settings]?: Settings[K] | undefined };
  'salon:open': { gameId: string };
  'salon:close': null;
  'salon:save-choice': { choice: SaveChoice };
  /** Hôte: reprend une copie de secours; la partie en cours est mise de côté. */
  'salon:restore-save': { id: string };
  /** Hôte: garde la partie proposée, malgré une sauvegarde plus récente retrouvée. */
  /** `id`: la retrouvée que l'écran montrait; `null`: celle du moment. */
  'salon:keep-save': { readonly id: string } | null;
  /** Ouvre ou ferme la fenêtre de tout l'historique du jeu. */
  'salon:history': { open: boolean };
  /** Recommence l'échange des sauvegardes avec l'autre ordinateur. */
  'salon:retry-saves': null;
  /** Lancer sans la partie plus avancée de l'autre ordinateur, en connaissance de cause. */
  'salon:accept-older': null;
  /** Hôte: revient sur ce choix. */
  'salon:await-older': null;
  /** Hôte: laquelle des deux parties différentes continue. */
  /** `here` et `there`: les deux parties lues; refusé si l'une a changé depuis (`SAVE_CHANGED`). */
  'salon:choose-save': {
    readonly keep: 'here' | 'there';
    readonly here?: string | undefined;
    readonly there?: string | undefined;
  };
  'salon:join': null;
  'salon:leave': null;
  'salon:ready': { ready: boolean };
  'match:pause': null;
  'match:resume': null;
  'match:stop': null;
  /** Ferme le panneau local ouvert par le menu du jeu (ADR 0025): retour au jeu. */
  'match:panel-close': null;
  'end:dismiss': null;
  'notice:dismiss': null;
  /** « J'ai compris » d'un avis qui reste à l'écran. */
  'toast:dismiss': { readonly id: number };
  /** Rattachement: même code, codes différents, plus tard, ou rouvrir la fenêtre. */
  'pairing:accept': { readonly code: string };
  'pairing:refuse': null;
  'pairing:later': null;
  'pairing:open': null;
  'app:quit-confirm': null;
  'app:quit-cancel': null;
  'window:toggle-fullscreen': null;
  'window:set-fullscreen': { fullscreen: boolean };
  'library:install-file': null;
  /** « Remettre la version ... », après un fichier plus ancien que le jeu abîmé. */
  'library:install-older': null;
  /** Bibliothèque affichée: contrôle rapide des mises à jour si le dernier est ancien. */
  'library:opened': null;
  'update:retry': null;
  'update:play-anyway': { gameId: string };
  /** Avis de nouvelle version de Duo (M-35): ouvre le lien de l'installateur dans le navigateur. */
  'app-update:download': null;
  /** « Plus tard »: l'avis ne revient pas avant une version plus récente ou le prochain lancement. */
  'app-update:later': null;
}

export type IntentChannel = keyof IntentArgs;

export const INTENT_CHANNELS = [
  'profile:save',
  'setup:network-accept',
  'setup:complete',
  'settings:update',
  'salon:open',
  'salon:close',
  'salon:save-choice',
  'salon:restore-save',
  'salon:keep-save',
  'salon:history',
  'salon:retry-saves',
  'salon:accept-older',
  'salon:await-older',
  'salon:choose-save',
  'salon:join',
  'salon:leave',
  'salon:ready',
  'match:pause',
  'match:resume',
  'match:stop',
  'match:panel-close',
  'end:dismiss',
  'notice:dismiss',
  'toast:dismiss',
  'pairing:accept',
  'pairing:refuse',
  'pairing:later',
  'pairing:open',
  'app:quit-confirm',
  'app:quit-cancel',
  'window:toggle-fullscreen',
  'window:set-fullscreen',
  'library:install-file',
  'library:install-older',
  'library:opened',
  'update:retry',
  'update:play-anyway',
  'app-update:download',
  'app-update:later',
] as const satisfies readonly IntentChannel[];

// Garde de compilation: chaque canal de IntentArgs figure dans la liste.
type MissingChannel = Exclude<IntentChannel, (typeof INTENT_CHANNELS)[number]>;
export const INTENT_CHANNELS_COMPLETE: [MissingChannel] extends [never] ? true : never = true;

export function isIntentChannel(value: unknown): value is IntentChannel {
  return typeof value === 'string' && (INTENT_CHANNELS as readonly string[]).includes(value);
}

/** Réponse d'une intention: acceptée, ou refusée avec une raison (journalisée). */
export type IntentResult = { readonly ok: true } | { readonly ok: false; readonly error: string };

/** Raison d'un geste que le disque retarde: ni fait, ni abandonné. */
export const STILL_RUNNING = 'en route';
/** Refus d'un choix: la sauvegarde montrée n'est plus la même. */
export const SAVE_CHANGED = 'sauvegarde changée';
/** Geste refusé d'emblée: le disque n'a pas fini le précédent. Rien n'a été tenté. */
export const DISK_BUSY = 'disque occupé';
/** Geste refusé d'emblée: les deux ordinateurs comparent leurs sauvegardes. */
export const COMPARING = 'comparaison en cours';

/** Canaux internes du preload. */
export const IPC_INTENT_PREFIX = 'duo:intent:';
export const IPC_GET_STATE = 'duo:state:get';
export const IPC_STATE = 'duo:state';

/** API exposée par `preload-platform` sous `window.duo`. */
export interface DuoApi {
  invoke<C extends IntentChannel>(channel: C, arg: IntentArgs[C]): Promise<IntentResult>;
  getState(): Promise<AppState>;
  onState(listener: (state: AppState) => void): () => void;
}

/** Avis à lire sans se presser: ils restent jusqu'à « J'ai compris ». */
const LASTING_TOASTS: readonly ToastKind[] = [
  'paired-apart',
  'pairing-refused',
  'pairing-gone',
  'memory-remade',
  'memory-held',
];

export const isLasting = (toast: Toast): boolean =>
  !('game' in toast) && LASTING_TOASTS.includes(toast.kind);
