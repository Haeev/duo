// Démarrage qui échoue avant la première fenêtre: sans ceci, Duo resterait invisible en gardant son
// verrou d'instance, et le relancer ne montrerait rien.
import { fr } from '../renderer/textes';
import { writeFailureOf } from './data/safe-write';

export interface StartupExits {
  /** Écrit au journal, et attend que ce soit sur le disque. */
  journal(message: string): Promise<void>;
  tell(title: string, body: string): void;
  leave(): void;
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

export async function startSafely(start: () => Promise<void>, exits: StartupExits): Promise<void> {
  try {
    await start();
  } catch (error) {
    await exits.journal(error instanceof Error ? (error.stack ?? error.message) : String(error));
    exits.tell(
      fr`Duo n'a pas pu démarrer`,
      `${reasonOf(error)}\n\n${fr`Tes sauvegardes n'ont pas été touchées.`}`,
    );
    exits.leave();
  }
}
