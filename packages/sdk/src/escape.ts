// Échap au jeu (pont 1.2, ADR 0025, partie A): un seul gestionnaire posé par le jeu, appelé par
// le message `escape` de Duo, par la touche lue dans la page (faux hôte) ou par le pointeur
// rendu; accusé de réception à la plateforme. Sans gestionnaire, ou face à une plateforme 1.1,
// Échap reste la pause commune immédiate.
import type { GameMessage, MenuPanel } from '@duo/protocol';
import type { PlatformMenu, Unsubscribe } from './api';

/** Perte du pointeur et Échap reçues à moins de cet écart: un seul appel du gestionnaire. */
export const ESCAPE_MERGE_MS = 300;

type Source = 'key' | 'platform' | 'pointer';

export interface EscapeDeps {
  /** La plateforme offre le pont 1.2 (lu dans `init.bridge`). */
  readonly available: boolean;
  send(message: GameMessage): void;
  /** Erreur du gestionnaire, journalisée par le SDK. */
  error(message: string, data?: unknown): void;
  /** Vrai en partie (`running`): hors partie, le pointeur rendu ne demande pas la pause. */
  running(): boolean;
  /** Horloge en millisecondes (fusion des appels); `performance.now` par défaut. */
  readonly now?: () => number;
}

export interface EscapeInternal {
  /** Pose le gestionnaire du jeu (le dernier posé gagne); rend la fonction de retrait. */
  setHandler(handler: () => void): Unsubscribe;
  /** Échap lue dans la page (faux hôte, ou carnet fermé dans un Duo qui laisse passer la touche). */
  fromKey(): void;
  /** Message `escape` de la plateforme: appelle le gestionnaire, puis accuse réception. */
  fromPlatform(seq: number): void;
  /** Pointeur rendu sans demande du jeu, fenêtre active (Échap avalée par Chromium). */
  fromPointer(): void;
  readonly platform: PlatformMenu;
}

export function createEscape(deps: EscapeDeps): EscapeInternal {
  const now = deps.now ?? ((): number => performance.now());
  let handler: (() => void) | null = null;
  let lastCall: { at: number; source: Source } | null = null;

  const owned = (): boolean => deps.available && handler !== null;

  /** Appelle le gestionnaire; faux s'il a levé une exception. */
  const invoke = (source: Source): boolean => {
    const at = now();
    const previous = lastCall;
    // Un même appui peut arriver deux fois: par le pointeur rendu et par la touche ou le message.
    if (
      previous !== null &&
      at - previous.at < ESCAPE_MERGE_MS &&
      (previous.source === 'pointer') !== (source === 'pointer')
    ) {
      lastCall = null;
      return true;
    }
    lastCall = { at, source };
    const current = handler;
    if (current === null) return true;
    try {
      current();
      return true;
    } catch (error) {
      deps.error('Échap: le gestionnaire du jeu a levé une erreur, pause commune', String(error));
      return false;
    }
  };

  const pause = (): void => {
    deps.send({ type: 'pauseRequest' });
  };

  const menu = (panel: MenuPanel): void => {
    if (deps.available) deps.send({ type: 'menuRequest', panel });
  };

  return {
    setHandler(next) {
      const announce = handler === null;
      handler = next;
      if (deps.available && announce) deps.send({ type: 'escapeOwner', owned: true });
      return () => {
        if (handler !== next) return;
        handler = null;
        lastCall = null;
        if (deps.available) deps.send({ type: 'escapeOwner', owned: false });
      };
    },
    fromKey() {
      if (!owned()) {
        pause();
        return;
      }
      if (!invoke('key')) pause();
    },
    fromPlatform(seq) {
      // Gestionnaire retiré entre l'appui et le message: l'accusé négatif rend la pause à Duo.
      const handled = owned() ? invoke('platform') : false;
      deps.send({ type: 'escapeAck', seq, handled });
    },
    fromPointer() {
      if (!owned()) {
        // Jamais hors de `running`: pendant une pause, un second `pauseRequest` vaudrait « reprendre ».
        if (deps.running()) pause();
        return;
      }
      if (!invoke('pointer')) pause();
    },
    platform: {
      available: deps.available,
      requestPause() {
        // Hors partie, le faux hôte prendrait la demande pour « reprendre »; Duo l'ignore.
        if (deps.running()) pause();
      },
      openSettings() {
        menu('settings');
      },
      leave() {
        menu('leave');
      },
    },
  };
}
