// Bibliothèque au lancement: un jeu dont un fichier est tenu par un autre programme (antivirus de
// Windows) n'est pas un jeu absent. Il se relit jusqu'à ce qu'il se libère, sans rien retélécharger.
import type { Journal } from '../journal';
import type { Catalog, GameEntry } from './catalog';

const REREAD_MS = 3000;
const REREAD_MAX_MS = 60_000;
/** Relectures, de plus en plus espacées: une minute et demie environ. */
const BROKEN_AFTER = 5;

export interface ShelfDeps {
  readonly scan: () => Promise<Catalog>;
  /** Publie les jeux lus. */
  readonly show: (catalog: Catalog) => Promise<void>;
  /** Faux pendant une partie: la bibliothèque ne change pas sous les joueurs. */
  readonly idle: () => boolean;
  /** Un jeu ne se lit plus, malgré plusieurs relectures: il pourra se réinstaller. */
  readonly broken: () => void;
  readonly journal: Journal;
  readonly delayMs?: number;
}

export class GameShelf {
  private held = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private delay: number;
  private stopped = false;
  private started = false;
  private tries = 0;
  private shown = new Map<string, GameEntry>();

  constructor(private readonly deps: ShelfDeps) {
    this.delay = deps.delayMs ?? REREAD_MS;
  }

  /** Ce jeu est là, et n'a pas encore pu se lire. */
  isHeld(id: string): boolean {
    return !this.isBroken(id) && this.mayBeHeld(id);
  }

  /** Tenu depuis trop d'essais pour un simple antivirus. */
  isBroken(id: string): boolean {
    return this.tries >= BROKEN_AFTER && this.mayBeHeld(id);
  }

  private mayBeHeld(id: string): boolean {
    return this.held.has(id) || this.held.has('*');
  }

  /** La plateforme est là: les relectures peuvent lui parler. */
  start(): void {
    this.started = true;
    if (this.held.size > 0) this.later();
  }

  /** Relit tout, sans rien publier. Un jeu tenu garde ce que l'on savait de lui: il ne disparaît pas. */
  async read(): Promise<Catalog> {
    const catalog = await this.deps.scan();
    const before = this.held.size;
    this.held = new Set(catalog.held);
    if (this.held.size > 0) {
      if (before === 0)
        this.deps.journal.write('warn', 'games', 'game-files-held', { games: [...this.held] });
      if (this.started) this.later();
    } else {
      this.delay = this.deps.delayMs ?? REREAD_MS;
      this.tries = 0;
    }
    const read = new Set(catalog.games.map((game) => game.manifest.id));
    const kept = [...this.shown].filter(([id]) => !read.has(id) && this.mayBeHeld(id));
    return { ...catalog, games: [...catalog.games, ...kept.map(([, game]) => game)] };
  }

  async refresh(): Promise<void> {
    await this.publish(await this.read());
  }

  /** Ce que la bibliothèque montre désormais. */
  note(catalog: Catalog): void {
    this.shown = new Map(catalog.games.map((game) => [game.manifest.id, game]));
  }

  private async publish(catalog: Catalog): Promise<void> {
    this.note(catalog);
    await this.deps.show(catalog);
  }

  private async reread(): Promise<void> {
    this.tries += 1;
    const catalog = await this.read();
    // Une partie a pu commencer pendant la lecture: rien ne change sous elle.
    if (!this.deps.idle()) {
      this.later();
      return;
    }
    await this.publish(catalog);
    if (this.tries === BROKEN_AFTER && this.held.size > 0) {
      this.deps.journal.write('error', 'games', 'game-files-broken', { games: [...this.held] });
      this.deps.broken();
    }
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
      void this.reread().catch((error: unknown) => {
        this.deps.journal.write('warn', 'games', 'catalog-reread-failed', {
          message: error instanceof Error ? error.message : String(error),
        });
        this.later();
      });
    }, this.delay);
  }
}
