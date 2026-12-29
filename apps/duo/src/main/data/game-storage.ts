// Réglages qu'un jeu garde sur cette machine (pont 1.3, ADR 0030): un fichier par jeu, qui survit
// à la fin de la partie, au contraire du stockage de la page (ADR 0004). Jamais répliqué: le
// volume ou la qualité graphique d'une machine ne regardent pas l'autre.
import path from 'node:path';
import * as v from 'valibot';
import { StorageEntriesSchema, storageFits, type StorageEntries } from '@duo/protocol';
import { readJsonSafe, within, writeJsonSafe } from './safe-write';

const FileSchema = v.object({ schema: v.literal(1), entries: StorageEntriesSchema });
const GameIdSchema = v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]{1,31}$/));
/** Un curseur glissé change dix fois par seconde: on écrit quand il se pose. */
const WRITE_DELAY_MS = 300;
/** Lecture sans réponse: le jeu part sans ses réglages plutôt que de rester sur « Chargement ». */
const READ_LIMIT_MS = 10_000;

interface Pending {
  readonly entries: StorageEntries;
  readonly timer: ReturnType<typeof setTimeout>;
}

export class GameStorageFiles {
  private readonly pending = new Map<string, Pending>();
  private readonly writing = new Set<Promise<void>>();
  /**
   * Jeux dont la lecture du lancement a échoué: ce que le disque portait et que le jeu n'a jamais
   * vu ni écrit (`null`: pas encore relu). Une clé qu'il a écrite est à lui: il peut la retirer.
   */
  private readonly unread = new Map<string, StorageEntries | null>();

  constructor(
    private readonly dir: string,
    private readonly onFailure: (gameId: string, error: unknown) => void,
  ) {}

  private file(gameId: string): string {
    return path.join(this.dir, 'reglages-des-jeux', `${v.parse(GameIdSchema, gameId)}.json`);
  }

  /** Réglages du jeu; vides s'il n'en a pas, ou si le fichier est illisible (gardé à part). */
  async load(gameId: string, limitMs = READ_LIMIT_MS): Promise<StorageEntries> {
    const waiting = this.pending.get(gameId);
    if (waiting !== undefined) return waiting.entries;
    try {
      const entries = await within(this.read(gameId), limitMs);
      this.unread.delete(gameId);
      return entries;
    } catch (error) {
      this.unread.set(gameId, null);
      throw error;
    }
  }

  private async read(gameId: string): Promise<StorageEntries> {
    const read = await readJsonSafe(this.file(gameId), FileSchema);
    return read.status === 'ok' ? read.value.entries : {};
  }

  /** Écrit; si la lecture du lancement avait échoué, complète avec ce qui est sur le disque. */
  private async store(gameId: string, entries: StorageEntries): Promise<void> {
    const unread = this.unread.get(gameId);
    const known = unread === undefined ? {} : (unread ?? (await this.read(gameId)));
    const kept = Object.fromEntries(Object.entries(known).filter(([key]) => !(key in entries)));
    if (unread !== undefined) this.unread.set(gameId, kept);
    const all = { ...kept, ...entries };
    await writeJsonSafe(this.file(gameId), {
      schema: 1,
      entries: storageFits(all) ? all : entries,
    });
  }

  save(gameId: string, entries: StorageEntries): void {
    const waiting = this.pending.get(gameId);
    if (waiting !== undefined) clearTimeout(waiting.timer);
    this.pending.set(gameId, {
      entries,
      timer: setTimeout(() => {
        this.write(gameId);
      }, WRITE_DELAY_MS),
    });
  }

  private write(gameId: string): void {
    const waiting = this.pending.get(gameId);
    if (waiting === undefined) return;
    clearTimeout(waiting.timer);
    const done = this.store(gameId, waiting.entries)
      .catch((error: unknown) => {
        this.onFailure(gameId, error);
      })
      .finally(() => {
        this.writing.delete(done);
        // Gardé en attente jusqu'ici: une relecture entre-temps voit la dernière valeur.
        if (this.pending.get(gameId) === waiting) this.pending.delete(gameId);
      });
    this.writing.add(done);
  }

  /** Écrit tout de suite ce qui attend (fermeture de Duo). */
  async flush(): Promise<void> {
    for (const gameId of [...this.pending.keys()]) this.write(gameId);
    await Promise.all(this.writing);
  }
}
