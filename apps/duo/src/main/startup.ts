// Démarrage qui échoue avant la première fenêtre: sans ceci, Duo resterait invisible en gardant son
// verrou d'instance, et le relancer ne montrerait rien.
import { fr } from '../renderer/textes';
import { hasAbandonedWork, within, writeFailureOf } from './data/safe-write';

export interface StartupExits {
  /** Écrit au journal, et attend que ce soit sur le disque. */
  journal(message: string): Promise<void>;
  tell(title: string, body: string): void;
  /** `stuck`: le disque n'a pas répondu, et retient encore le processus. */
  leave(stuck: boolean): void;
}

/** Ce que Duo emploie d'`app`. */
export interface AppEvents {
  on(event: 'second-instance' | 'activate' | 'quit', listener: () => void): unknown;
}

/**
 * Écouteurs posés avant toute lecture: un disque muet peut retenir le lancement avant la fenêtre.
 * `activate`: Mac, Duo relancé ou icône du Dock cliquée; il vient aussi au tout premier lancement.
 */
export function listenEarly(
  events: AppEvents,
  hooks: { open(): void; reopen(): void; kill(): void },
): void {
  events.on('second-instance', () => {
    hooks.open();
  });
  events.on('activate', () => {
    hooks.reopen();
  });
  // Une opération restée sans réponse retiendrait encore le processus, et son verrou: Duo ne pourrait
  // plus se relancer.
  events.on('quit', () => {
    if (hasAbandonedWork()) hooks.kill();
  });
}

/** Au-delà, un écran vide passerait pour un double-clic manqué. */
const SAY_AFTER_MS = 3000;

/** Referme le signe; `visible`: faux si le joueur l'a fermé lui-même. */
export type ShownSign = (() => void) & { readonly visible?: () => boolean };

/** Le journal est peut-être sur le disque qui ne répond pas. */
const JOURNAL_MS = 2000;

/** Signe d'attente du lancement: seul, il attend `SAY_AFTER_MS`; relancé par le joueur, il vient aussitôt. */
export class StartupSign {
  private close: ShownSign | null = null;
  private over = false;
  private readonly timer: ReturnType<typeof setTimeout>;

  constructor(
    /** Le montre à l'écran; rend de quoi le refermer. */
    private readonly wait: (text: string) => ShownSign,
    afterMs = SAY_AFTER_MS,
  ) {
    this.timer = setTimeout(() => {
      this.show();
    }, afterMs);
  }

  show(): void {
    // Fermé à la croix, il se remontre à qui insiste.
    if (this.over || (this.close !== null && this.close.visible?.() !== false)) return;
    this.close = this.wait(fr`Duo attend qu'un autre programme libère ses fichiers.`);
  }

  /** Déjà venu, puis fermé par le joueur: il revient. Jamais d'avance. */
  showAgain(): void {
    if (this.close !== null) this.show();
  }

  /** La fenêtre de Duo est là, ou le démarrage a échoué. */
  end(): void {
    this.over = true;
    clearTimeout(this.timer);
    this.close?.();
    this.close = null;
  }
}

function reasonOf(error: unknown): string {
  switch (writeFailureOf(error)) {
    case 'locked':
    case 'stuck':
      return fr`Un autre programme tient les fichiers de Duo, souvent l'antivirus. Attends quelques secondes, puis relance Duo.`;
    case 'disk-full':
      return fr`Il n'y a plus de place sur le disque. Libère un peu d'espace, puis relance Duo.`;
    case 'other':
      return fr`Duo n'a pas pu lire ses fichiers. Relance-le ; si cela recommence, redémarre l'ordinateur.`;
  }
}

export async function startSafely(
  start: () => Promise<void>,
  exits: StartupExits,
  sign: StartupSign | null = null,
): Promise<void> {
  try {
    await start();
    sign?.end();
  } catch (error) {
    sign?.end();
    const written = await within(
      exits.journal(error instanceof Error ? (error.stack ?? error.message) : String(error)),
      JOURNAL_MS,
    ).then(
      () => true,
      () => false,
    );
    exits.tell(
      fr`Duo n'a pas pu démarrer`,
      `${reasonOf(error)}\n\n${fr`Tes sauvegardes n'ont pas été touchées.`}`,
    );
    exits.leave(!written || writeFailureOf(error) === 'stuck' || hasAbandonedWork());
  }
}
