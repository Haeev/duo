// Bibliothèque au lancement: un jeu dont un fichier est tenu par un autre programme (antivirus de
// Windows) n'est pas un jeu absent. Il se relit jusqu'à ce qu'il se libère, sans rien retélécharger.
import type { Journal } from '../journal';
import type { Catalog } from './catalog';

const REREAD_MS = 3000;
const REREAD_MAX_MS = 60_000;

export interface ShelfDeps {
  readonly scan: () => Promise<Catalog>;
  /** Publie les jeux lus. */
  readonly show: (catalog: Catalog) => Promise<void>;
  /** Faux pendant une partie: la bibliothèque ne change pas sous les joueurs. */
  readonly idle: () => boolean;
  readonly journal: Journal;
  readonly delayMs?: number;
}

export class GameShelf {
  private held = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private delay: number;
  private stopped = false;

  constructor(private readonly deps: ShelfDeps) {
    this.delay = deps.delayMs ?? REREAD_MS;
  }

  /** Ce jeu est là, et n'a pas encore pu se lire. */
  isHeld(id: string): boolean {
    return this.held.has(id) || this.held.has('*');
  }

  /** Relit tout, sans rien publier: au lancement, la plateforme n'existe pas encore. */
  async read(): Promise<Catalog> {
    const catalog = await this.deps.scan();
    const before = this.held.size;
    this.held = new Set(catalog.held);
    if (this.held.size > 0) {
      if (before === 0)
        this.deps.journal.write('warn', 'games', 'game-files-held', { games: [...this.held] });
      this.later();
    } else this.delay = this.deps.delayMs ?? REREAD_MS;
    return catalog;
  }

  async refresh(): Promise<void> {
    await this.deps.show(await this.read());
  }

  stop(): void {
    this.stopped = true;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private later(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this.deps.idle()) {
        this.later();
        return;
      }
      this.delay = Math.min(REREAD_MAX_MS, this.delay * 2);
      void this.refresh().catch((error: unknown) => {
        this.deps.journal.write('warn', 'games', 'catalog-reread-failed', {
          message: error instanceof Error ? error.message : String(error),
        });
        this.later();
      });
    }, this.delay);
  }
}
