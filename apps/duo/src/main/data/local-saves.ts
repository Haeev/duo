// Sauvegardes de cette machine (ADR 0009, points 3 à 5; ADR 0030): un emplacement par jeu, des
// révisions immuables nommées par leur empreinte, puis une tête écrite en sûreté. La copie de
// l'autre machine est tenue à jour par `save-sync.ts`; ici, on ne connaît que le disque.
// Tout ce qui touche un emplacement passe par sa file: jamais deux lectures-écritures mêlées.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename } from 'node:fs/promises';
import path from 'node:path';
import * as v from 'valibot';
import type { SaveSummary } from '../../shared/state';
import {
  errorCode,
  readJsonSafe,
  removeFile,
  withRetries,
  writeFileSafe,
  writeJsonSafe,
} from './safe-write';
import {
  HeadFileSchema,
  headFromFile,
  headToFile,
  nextHead,
  sameHead,
  type HeadContent,
  type HeadFile,
  type SaveBackup,
  type SaveHead,
} from './save-head';

/** Plafond de la plateforme par emplacement (ADR 0009, point 3). */
export const PLATFORM_MAX_SAVE_BYTES = 33_554_432;

const GameIdSchema = v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]{1,31}$/));
const REVISION_FILE = /^([0-9a-f]{64})\.json$/;
/** Révisions qu'aucune tête ne cite plus, venues de Duo 0.4: gardées à part, jamais effacées. */
const UNCITED_DIR = 'anciennes';

export interface StoredSave {
  readonly summary: SaveSummary;
  readonly progress: number | null;
  readonly gameVersion: string;
  readonly dataSchema: number;
  readonly data: Uint8Array;
  /** La révision courante était illisible: c'est la version précédente qui est rendue. */
  readonly fallback: boolean;
}

export interface SaveWrite {
  readonly label: string;
  readonly progress: number | null;
  readonly dataSchema: number;
  readonly gameVersion: string;
  readonly data: Uint8Array;
}

export interface WriteOptions {
  readonly now?: Date;
  /** Machines des deux joueurs; `undefined`: comme la révision précédente. */
  readonly members?: readonly string[];
  /** Première écriture d'une partie neuve: l'ancienne est mise de côté, pas seulement précédente. */
  readonly replaces?: boolean;
  /** Plus haute révision connue chez l'autre machine. */
  readonly floor?: number;
}

/** Ce que l'emplacement a de lisible, pour le salon. */
export type SaveStatus =
  | { readonly kind: 'empty' }
  /** Tête ou révisions toutes illisibles: rien à reprendre ici, et rien n'est effacé. */
  | { readonly kind: 'unreadable' }
  | {
      readonly kind: 'ok';
      readonly summary: SaveSummary;
      readonly head: SaveHead;
      readonly fallback: boolean;
    };

/** Copie de secours présente sur ce disque, proposée à la reprise. */
export type AvailableBackup = SaveBackup & { readonly size: number };

interface OpenHead {
  readonly head: SaveHead | null;
  /** Tête absente, abîmée, ou écrite par Duo 0.4: les révisions non citées ne s'effacent pas. */
  readonly keepUncited: boolean;
  readonly unreadable: boolean;
}

export function sha256Of(data: Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

export class LocalSaves {
  private readonly queues = new Map<string, Promise<unknown>>();

  constructor(private readonly dir: string) {}

  private slotDir(gameId: string): string {
    return path.join(this.dir, 'sauvegardes-locales', v.parse(GameIdSchema, gameId), '1');
  }

  private revisionFile(gameId: string, sha256: string): string {
    return path.join(this.slotDir(gameId), `${sha256}.json`);
  }

  private exclusive<T>(gameId: string, task: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(gameId) ?? Promise.resolve();
    const next = previous.then(task, task);
    this.queues.set(
      gameId,
      next.catch(() => undefined),
    );
    return next;
  }

  private async openHead(gameId: string): Promise<OpenHead> {
    const read = await readJsonSafe(path.join(this.slotDir(gameId), 'head.json'), HeadFileSchema);
    if (read.status !== 'ok')
      return { head: null, keepUncited: true, unreadable: read.status === 'invalid' };
    return {
      head: headFromFile(read.value),
      keepUncited: read.value.backups === undefined,
      unreadable: false,
    };
  }

  private async writeHead(gameId: string, head: SaveHead, keepUncited: boolean): Promise<void> {
    await writeJsonSafe(path.join(this.slotDir(gameId), 'head.json'), headToFile(head));
    await this.sweep(gameId, head, keepUncited).catch(() => undefined);
  }

  /** Ménage: les révisions que la tête ne cite plus, et les écritures interrompues. */
  private async sweep(gameId: string, head: SaveHead, keepUncited: boolean): Promise<void> {
    const dir = this.slotDir(gameId);
    const cited = new Set([head.sha256, ...head.backups.map((copy) => copy.sha256)]);
    for (const name of await readdir(dir)) {
      if (name.endsWith('.json.tmp')) {
        await removeFile(path.join(dir, name));
        continue;
      }
      const sha256 = REVISION_FILE.exec(name)?.[1];
      if (sha256 === undefined || cited.has(sha256)) continue;
      if (keepUncited) {
        await mkdir(path.join(dir, UNCITED_DIR), { recursive: true });
        await rename(path.join(dir, name), path.join(dir, UNCITED_DIR, name));
      } else {
        await removeFile(path.join(dir, name));
      }
    }
  }

  /**
   * Octets d'une révision, `null` si elle manque ou si son empreinte ne correspond plus (le
   * fichier abîmé est gardé à part). Un fichier tenu par un autre programme lève une erreur: il
   * n'est pas abîmé, et rien ne doit le remplacer.
   */
  private async loadRevision(gameId: string, sha256: string): Promise<Uint8Array | null> {
    const file = this.revisionFile(gameId, sha256);
    let data: Buffer;
    try {
      data = await withRetries(() => readFile(file));
    } catch (error) {
      if (errorCode(error) === 'ENOENT') return null;
      throw error;
    }
    if (sha256Of(data) === sha256) return new Uint8Array(data);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    await withRetries(() => rename(file, `${file}.abime-${stamp}`));
    return null;
  }

  /** Tête en vigueur (sans la liste `previous` du fichier). */
  head(gameId: string): Promise<SaveHead | null> {
    return this.exclusive(gameId, async () => (await this.openHead(gameId)).head);
  }

  /** Tête telle que le fichier la porte, empreintes précédentes comprises. */
  async readHead(gameId: string): Promise<HeadFile | null> {
    const head = await this.head(gameId);
    return head === null ? null : headToFile(head);
  }

  revision(gameId: string, sha256: string): Promise<Uint8Array | null> {
    return this.exclusive(gameId, () => this.loadRevision(gameId, sha256));
  }

  /** Révision courante, ou la plus récente version précédente encore lisible (ADR 0009, point 5). */
  private async readable(
    gameId: string,
    head: SaveHead,
  ): Promise<{ copy: SaveHead | SaveBackup; data: Uint8Array; fallback: boolean } | null> {
    const current = await this.loadRevision(gameId, head.sha256);
    if (current !== null) return { copy: head, data: current, fallback: false };
    for (const copy of head.backups) {
      if (copy.reason !== 'previous') continue;
      const data = await this.loadRevision(gameId, copy.sha256);
      if (data !== null) return { copy, data, fallback: true };
    }
    return null;
  }

  status(gameId: string): Promise<SaveStatus> {
    return this.exclusive(gameId, async () => {
      const { head, unreadable } = await this.openHead(gameId);
      if (head === null) return { kind: unreadable ? 'unreadable' : 'empty' };
      const found = await this.readable(gameId, head);
      if (found === null) return { kind: 'unreadable' };
      return {
        kind: 'ok',
        summary: summaryOf(found.copy, head),
        head,
        fallback: found.fallback,
      };
    });
  }

  async summary(gameId: string): Promise<SaveSummary | null> {
    const status = await this.status(gameId);
    return status.kind === 'ok' ? status.summary : null;
  }

  read(gameId: string): Promise<StoredSave | null> {
    return this.exclusive(gameId, async () => {
      const { head } = await this.openHead(gameId);
      if (head === null) return null;
      const found = await this.readable(gameId, head);
      if (found === null) return null;
      return {
        summary: summaryOf(found.copy, head),
        progress: found.copy.progress,
        gameVersion: found.copy.gameVersion,
        dataSchema: found.copy.dataSchema,
        data: found.data,
        fallback: found.fallback,
      };
    });
  }

  write(gameId: string, save: SaveWrite, options: WriteOptions = {}): Promise<SaveHead> {
    return this.exclusive(gameId, async () => {
      const { head: current, keepUncited } = await this.openHead(gameId);
      const sha256 = sha256Of(save.data);
      const replaces = options.replaces === true;
      if (current?.sha256 === sha256 && !replaces) {
        // Rien de neuf à écrire, sauf si le fichier s'est abîmé entre-temps.
        if ((await this.loadRevision(gameId, sha256)) !== null) return current;
      }
      await writeFileSafe(this.revisionFile(gameId, sha256), save.data, { backup: false });
      const content: HeadContent = {
        sha256,
        label: save.label.slice(0, 40),
        progress: save.progress,
        dataSchema: save.dataSchema,
        gameVersion: save.gameVersion,
        size: save.data.byteLength,
        writtenAt: (options.now ?? new Date()).toISOString(),
        members: options.members === undefined ? (current?.members ?? null) : [...options.members],
      };
      const head = nextHead(current, content, {
        replaces,
        ...(options.floor === undefined ? {} : { floor: options.floor }),
      });
      await this.writeHead(gameId, head, keepUncited);
      return head;
    });
  }

  /** Copies de secours présentes et lisibles sur ce disque, la plus récente d'abord. */
  backups(gameId: string): Promise<AvailableBackup[]> {
    return this.exclusive(gameId, async () => {
      const { head } = await this.openHead(gameId);
      const found: AvailableBackup[] = [];
      for (const copy of head?.backups ?? []) {
        const data = await this.loadRevision(gameId, copy.sha256).catch(() => null);
        if (data !== null) found.push({ ...copy, size: data.byteLength });
      }
      return found;
    });
  }

  /** Reprend une copie de secours: elle devient la courante, la courante est mise de côté. */
  restore(gameId: string, sha256: string, floor = 0): Promise<SaveHead | null> {
    return this.exclusive(gameId, async () => {
      const { head, keepUncited } = await this.openHead(gameId);
      const copy = head?.backups.find((candidate) => candidate.sha256 === sha256);
      if (head === null || copy === undefined) return null;
      const data = await this.loadRevision(gameId, sha256);
      if (data === null) return null;
      const restored = nextHead(
        head,
        {
          sha256,
          label: copy.label ?? PREVIOUS_LABEL,
          progress: copy.progress,
          dataSchema: copy.dataSchema,
          gameVersion: copy.gameVersion,
          size: data.byteLength,
          writtenAt: copy.writtenAt ?? head.writtenAt,
          members: copy.members,
        },
        { replaces: true, floor },
      );
      await this.writeHead(gameId, restored, keepUncited);
      return restored;
    });
  }

  /** Range une révision venue de l'autre machine, sans toucher à la tête. */
  storeRevision(gameId: string, sha256: string, data: Uint8Array): Promise<void> {
    if (sha256Of(data) !== sha256) return Promise.reject(new Error('empreinte différente'));
    return this.exclusive(gameId, () =>
      writeFileSafe(this.revisionFile(gameId, sha256), data, { backup: false }),
    );
  }

  /**
   * Remplace la tête par celle que `change` calcule sur la tête du moment. Refusé (`null`) si la
   * révision qu'elle désigne n'est pas déjà là, entière: une tête ne désigne jamais un manque.
   */
  updateHead(
    gameId: string,
    change: (current: SaveHead | null) => SaveHead | null,
  ): Promise<SaveHead | null> {
    return this.exclusive(gameId, async () => {
      const { head: current, keepUncited } = await this.openHead(gameId);
      const next = change(current);
      if (next === null) return current;
      if (current !== null && sameHead(current, next)) return current;
      if ((await this.loadRevision(gameId, next.sha256)) === null) return null;
      await this.writeHead(gameId, next, keepUncited);
      return next;
    });
  }

  /**
   * Sauvegarde de Duo 0.4, qui ne dit pas à quels joueurs elle appartient. L'identifiant d'un
   * joueur est celui de sa machine (UUID): si le jeu l'a enregistré, il se retrouve dans les
   * octets. Rend les machines de la partie, `null` si le jeu ne les enregistre pas.
   */
  async membersOf(
    gameId: string,
    head: SaveHead,
    self: string,
    peer: string,
  ): Promise<readonly string[] | null> {
    if (head.members !== null) return head.members;
    const data = await this.revision(gameId, head.sha256);
    if (data === null) return null;
    const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    const [mine, theirs] = [bytes.includes(self), bytes.includes(peer)];
    if (mine && theirs) return [self, peer];
    return mine ? [self] : null;
  }
}

/** Copie sans libellé connu (Duo 0.4 ne gardait que l'empreinte des versions précédentes). */
export const PREVIOUS_LABEL = 'Version précédente';

function summaryOf(copy: SaveHead | SaveBackup, head: SaveHead): SaveSummary {
  return {
    label: copy.label ?? PREVIOUS_LABEL,
    writtenAt: Date.parse(copy.writtenAt ?? head.writtenAt),
  };
}
