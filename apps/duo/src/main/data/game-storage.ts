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
   * Jeux dont la lecture du lancement a échoué: ce que le disque portait et que le jeu n'a jamais vu
   * (`null`: pas encore relu). Une clé qu'il a écrite est à lui: il peut la retirer.
   */
  private readonly unread = new Map<string, StorageEntries | null>();

  private readonly written = new Map<string, ReadonlySet<string>>();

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
    // Écrits par un jeu qui n'avait pas pu lire les siens, ils ne valent pas une lecture.
    if (waiting !== undefined && !this.unread.has(gameId)) return waiting.entries;
    try {
      const entries = await within(this.reread(gameId), limitMs);
      this.unread.delete(gameId);
      this.written.delete(gameId);
      return entries;
    } catch (error) {
      this.unread.set(gameId, null);
      this.written.delete(gameId);
      throw error;
    }
  }

  /** Une fois rangé ce que le jeu précédent a demandé d'écrire. */
  private async reread(gameId: string): Promise<StorageEntries> {
    if (this.pending.has(gameId)) this.write(gameId);
    await Promise.all(this.writing);
    return this.read(gameId);
  }

  private async read(gameId: string): Promise<StorageEntries> {
    const read = await readJsonSafe(this.file(gameId), FileSchema);
    return read.status === 'ok' ? read.value.entries : {};
  }

  /** Écrit; si la lecture du lancement avait échoué, complète avec ce qui est sur le disque. */
  private async store(gameId: string, entries: StorageEntries): Promise<void> {
    let all: Record<string, string> = entries;
    if (this.unread.has(gameId)) {
      const disk = this.unread.get(gameId) ?? (await this.read(gameId));
      all = { ...disk };
      for (const [key, value] of Object.entries(entries)) {
        const before = disk[key];
        all[key] = before === undefined ? value : unseen(before, value);
      }
      // Clés que le jeu a écrites ce soir puis retirées; celles qu'il n'a jamais vues restent.
      if (!storageFits(all)) all = { ...disk };
      const written = this.written.get(gameId) ?? new Set();
      for (const key of written) if (!(key in entries)) Reflect.deleteProperty(all, key);
      this.written.set(gameId, new Set([...written, ...Object.keys(entries)]));
      this.unread.set(gameId, disk);
    }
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

/**
 * Clé que le jeu a réécrite sans avoir pu la lire. Il y range souvent tout un onglet: ce qu'il n'a
 * pas changé vient de ses valeurs d'origine, pas du joueur. Les réglages du disque l'emportent donc
 * champ par champ; une valeur simple, elle, est bien celle que le joueur vient de poser.
 */
function unseen(disk: string, written: string): string {
  const [before, after] = [fieldsOf(disk), fieldsOf(written)];
  if (isList(disk)) return disk;
  return before === null || after === null ? written : JSON.stringify({ ...after, ...before });
}

function isList(text: string): boolean {
  try {
    return Array.isArray(JSON.parse(text));
  } catch {
    return false;
  }
}

function fieldsOf(text: string): object | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}
