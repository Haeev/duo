// Sauvegardes de cette machine (ADR 0009, points 3 à 5; ADR 0030): un emplacement par jeu, des
// révisions immuables nommées par leur empreinte, puis une tête écrite en sûreté. La copie de
// l'autre machine est tenue à jour par `save-sync.ts`; ici, on ne connaît que le disque.
// Tout ce qui touche un emplacement passe par sa file: jamais deux lectures-écritures mêlées.
import { createHash } from 'node:crypto';
import { access, mkdir, readdir, readFile, rename, stat } from 'node:fs/promises';
import path from 'node:path';
import * as v from 'valibot';
import { UNNAMED_SAVE, type SaveSummary } from '../../shared/state';
import {
  errorCode,
  readJsonSafe,
  removeFile,
  withRetries,
  writeFileSafe,
  writeFailureOf,
  writeJsonSafe,
} from './safe-write';
import {
  BackupSchema,
  HeadFileSchema,
  BROKEN_DATE,
  UNKNOWN_DATE,
  backupOf,
  headFromFile,
  headToFile,
  nextHead,
  sureDateOf,
  previousOf,
  sameHead,
  type BackupReason,
  type HeadContent,
  type HeadFile,
  type SaveBackup,
  type SaveHead,
} from './save-head';

/** Plafond de la plateforme par emplacement (ADR 0009, point 3). */
export const PLATFORM_MAX_SAVE_BYTES = 33_554_432;

const GameIdSchema = v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]{1,31}$/));
const OwnFormatSchema = v.object({ schema: v.pipe(v.number(), v.safeInteger(), v.minValue(1)) });
const REVISION_FILE = /^([0-9a-f]{64})\.json$/;
/** Révisions de Duo 0.4 et parties mises de côté sans place: gardées à part, jamais effacées. */
const UNCITED_DIR = 'anciennes';
/**
 * Une fiche par révision que cette machine a eue pour tête ou pour copie: nom, date, joueurs. Elle
 * suit la révision jusque dans `anciennes/`, et la rend reprenable même sans `head.json`.
 */
const CARDS_DIR = 'fiches';
/**
 * Révisions reçues de l'autre machine qu'aucune tête d'ici n'a encore citées: seules, sans tête,
 * elles disent un transfert interrompu, pas une partie perdue.
 */
const RECEIVED_DIR = 'recues';
/** Parties rangées montrées au plus, et sauvegardes ordinaires retrouvées: les plus récentes. */
const UNLISTED_MAX = 30;
const UNLISTED_SAVES_MAX = 5;
/** Saut de rang quand une fiche ne se lit pas: elle porte peut-être le dernier. */
const ORDER_JUMP = 10_000;
/** Entre la date d'une tête et celle du fichier de sa révision, au plus. */
const SAME_WRITE_MS = 60_000;
/** Taille d'`anciennes/`, par jeu, au-delà de laquelle le journal le signale. */
export const ARCHIVE_WARN_BYTES = 500_000_000;

export interface StoredSave {
  readonly summary: SaveSummary;
  readonly progress: number | null;
  readonly gameVersion: string;
  readonly dataSchema: number;
  readonly data: Uint8Array;
  /** Révision rendue. */
  readonly sha256: string;
  /** La révision courante était illisible: c'est la copie précédente qui est rendue. */
  readonly fallback: boolean;
}

export interface SaveWrite {
  readonly label: string;
  readonly progress: number | null;
  readonly dataSchema: number;
  readonly gameVersion: string;
  readonly data: Uint8Array;
}

type Replaced = Exclude<BackupReason, 'previous'>;

export interface WriteOptions {
  readonly now?: Date;
  /** Machines des deux joueurs; `undefined`: comme la révision précédente. */
  readonly members?: readonly string[];
  /**
   * Première écriture d'une autre partie: l'ancienne est mise de côté, avec cette raison. Une
   * fonction est lue au moment d'écrire, après les écritures demandées avant celle-ci.
   */
  readonly replaces?: Replaced | null | (() => Replaced | null);
  /** Révision que le jeu avait chargée, si ce n'est pas la courante (abîmée). */
  readonly loaded?: string | null;
  /** Appelé une fois la tête écrite, avant l'écriture suivante. */
  readonly onWritten?: () => void;
  /** Plus haute révision connue chez l'autre machine. */
  readonly floor?: number;
  /** Partie jamais comparée avec l'autre machine; par défaut, comme la révision précédente. */
  readonly alone?: boolean;
  /** Début de la soirée jouée en laissant de côté la partie d'en face. */
  readonly over?: Date | null;
  readonly unsure?: boolean;
  /** Les deux horloges, si elles se sont comparées: d'accord, elles disent vrai; sinon, on ne sait. */
  readonly clocks?: 'agree' | 'apart' | null;
  /** Empreinte d'une courante que personne n'a pu lire: l'écriture n'en est pas la suite. */
  readonly unread?: () => string | null;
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
      /** Tête abîmée, revenue de sa copie: la dernière sauvegarde manque à la partie. */
      readonly recovered: boolean;
      /** Sauvegarde saine, plus récente que la tête, qui n'a pas pu devenir la courante. */
      readonly newer: Card | null;
      /** Toutes celles de cette sorte, la plus récente d'abord. */
      readonly newerAll: readonly Card[];
    };

/**
 * Fiche d'une révision. `lost`: plus récente que la tête au moment d'être rangée, qui n'avait pas pu
 * la citer. Elle se propose encore tant que la partie n'a pas avancé sans elle.
 */
const CardSchema = v.object({
  ...BackupSchema.entries,
  lost: v.optional(v.boolean()),
  /** Empreinte de la tête dont elle est la suite. */
  follows: v.optional(v.string()),
  /** Rang d'écriture sur cette machine: une horloge fausse un soir ne le change pas. */
  order: v.optional(v.number()),
  /** Seule la date de son fichier la dit plus récente (Duo 0.4): jamais une certitude. */
  dated: v.optional(v.boolean()),
  /** Dans la liste seulement: rien ne la dit plus récente, le salon ne la propose pas. */
  listed: v.optional(v.boolean()),
  /** Écrite après la tête qu'elle suit, et datée d'avant: l'horloge a changé, sa date est fausse. */
  clock: v.optional(v.boolean()),
  /** L'hôte a repris une sauvegarde écrite après elle, à la suite de la même tête. */
  settled: v.optional(v.boolean()),
  /** Écrite par une partie hébergée ici, et non reçue. */
  own: v.optional(v.boolean()),
});
export type Card = v.InferOutput<typeof CardSchema>;

/** Copie de secours présente sur ce disque, proposée à la reprise. */
export type AvailableBackup = Card & {
  readonly size: number;
  /** `cited`: par la tête; `archived`: dans `anciennes/`; `found`: saine, mais citée nulle part. */
  readonly place: 'cited' | 'archived' | 'found';
  /** Tenue par un autre programme: elle existe, et se reprendra plus tard. */
  readonly held: boolean;
  /** Hors de la tête, et plus avancée que la partie en cours. */
  readonly ahead: boolean;
};

interface OpenHead {
  readonly head: SaveHead | null;
  /** Tête absente, abîmée, ou écrite par Duo 0.4: les révisions non citées ne s'effacent pas. */
  readonly keepUncited: boolean;
  /** Révisions, citées ou non, à mettre dans `anciennes/` à la prochaine écriture. */
  readonly toArchive: readonly string[];
  readonly unreadable: boolean;
}

export function sha256Of(data: Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

export class LocalSaves {
  private readonly queues = new Map<string, Promise<unknown>>();
  /** Dernier rang d'écriture donné, par jeu. */
  private readonly orders = new Map<string, number>();

  constructor(
    private readonly dir: string,
    /** Ménage qui échoue: sans danger pour la partie, dit au journal. */
    private readonly onProblem: (event: string, gameId: string, error: unknown) => void = () =>
      undefined,
    private readonly archiveWarnBytes = ARCHIVE_WARN_BYTES,
  ) {}

  /** Une partie, lisible ou non, existe déjà ici: un partenaire aussi. */
  async any(): Promise<boolean> {
    const root = path.join(this.dir, 'sauvegardes-locales');
    for (const game of await readdir(root).catch(() => [] as string[])) {
      const names = await readdir(path.join(root, game, '1')).catch(() => [] as string[]);
      if (names.some((name) => name.startsWith('head.json') || REVISION_FILE.test(name)))
        return true;
    }
    return false;
  }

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
    const file = path.join(this.slotDir(gameId), 'head.json');
    // Tête revenue de sa copie `.bak`: la dernière révision est peut-être saine et non citée. La
    // lecture suivante ne le saurait plus, donc c'est écrit avec la réparation.
    const read = await readJsonSafe(file, HeadFileSchema, new Date(), (value) => ({
      ...value,
      keepUncited: true,
      rescued: true as const,
    }));
    if (read.status === 'ok' && read.from === 'backup')
      this.onProblem('head-recovered', gameId, new Error('head.json repris de sa copie'));
    if (read.status !== 'ok')
      return {
        head: null,
        keepUncited: true,
        toArchive: [],
        unreadable:
          read.status === 'invalid' ||
          (await this.hadHead(gameId)) ||
          (await this.unlisted(gameId, null)).shown.length > 0 ||
          (await this.orphaned(gameId)),
      };
    const head = headFromFile(read.value);
    if (head.writtenAt === BROKEN_DATE) head.writtenAt = await this.fileDate(gameId, head.sha256);
    // Tête de Duo 0.4, qui n'effaçait rien: une partie recouverte par erreur (C17) peut être sa
    // courante ou l'une de ses précédentes, qui sortiraient des places en quelques écritures.
    const legacy = read.value.backups === undefined;
    if (legacy) {
      // Ses précédentes ne disent que leur empreinte: le format de la courante n'est pas le leur si
      // le jeu a été mis à jour entre-temps.
      for (const copy of head.backups)
        copy.dataSchema = await this.formatOf(gameId, copy.sha256, copy.dataSchema);
      await this.adoptOrphans(gameId, head, read.value.previous);
    }
    return {
      head,
      keepUncited: legacy || read.value.keepUncited === true,
      toArchive: [
        ...(read.value.toArchive ?? []),
        ...(legacy ? [head.sha256, ...read.value.previous] : []),
      ],
      unreadable: false,
    };
  }

  /**
   * Première ouverture après Duo 0.4, qui n'écrivait pas de fiche: une révision plus récente que la
   * tête est la dernière sauvegarde, dont la tête n'a pas pu s'écrire. Seule la date des fichiers le
   * dit: elle ne vaut que si celle de la courante colle à la sienne (dossier jamais recopié), et une
   * horloge fausse un soir la rend trompeuse. La fiche porte ce doute (`dated`). Les autres révisions
   * que la tête ne cite pas, les plus récentes d'abord, ont une ligne dans la liste (`listed`).
   */
  private async adoptOrphans(
    gameId: string,
    head: SaveHead,
    previous: readonly string[],
  ): Promise<void> {
    const dir = this.slotDir(gameId);
    try {
      const at = Date.parse(head.writtenAt);
      const received = await readdir(path.join(dir, RECEIVED_DIR)).catch(() => [] as string[]);
      const own = (await stat(this.revisionFile(gameId, head.sha256))).mtimeMs;
      const reliable = Math.abs(own - at) <= SAME_WRITE_MS;
      const left: { sha256: string; mtime: Date; size: number }[] = [];
      for (const name of await readdir(dir)) {
        const sha256 = REVISION_FILE.exec(name)?.[1];
        if (sha256 === undefined || sha256 === head.sha256 || previous.includes(sha256)) continue;
        // Reçue de l'autre machine: c'est sa partie, pas la suite de celle-ci.
        if (received.includes(name)) continue;
        const { mtime, size } = await stat(path.join(dir, name));
        left.push({ sha256, mtime, size });
      }
      left.sort((a, b) => b.mtime.getTime() - a.mtime.getTime());
      for (const { sha256, mtime, size } of left.slice(0, UNLISTED_MAX)) {
        const card = path.join(dir, CARDS_DIR, `${sha256}.json`);
        if (await exists(card)) continue;
        // Face au fichier de la courante, écrit juste avant sa tête: même quelques secondes comptent.
        const later = reliable && mtime.getTime() > own;
        const orphan: Card = {
          ...backupOf(head, 'previous', head.revision + 1),
          sha256,
          size,
          label: null,
          progress: null,
          dataSchema: await this.formatOf(gameId, sha256, head.dataSchema),
          writtenAt: reliable ? mtime.toISOString() : null,
          dated: true,
          // Plus ancienne d'après son fichier: dans la liste seulement. L'horloge a pu reculer ce
          // soir-là, et sans cette ligne les joueurs ne sauraient pas qu'elle existe.
          ...(later
            ? { revision: head.revision + 1, follows: head.sha256 }
            : { revision: Math.max(0, head.revision - 1), listed: true }),
        };
        await writeFileSafe(card, JSON.stringify(orphan), { backup: false });
      }
    } catch (error) {
      if (errorCode(error) !== 'ENOENT') this.onProblem('orphans-not-read', gameId, error);
    }
  }

  /**
   * L'hôte a choisi de la laisser: comme toute partie mise de côté, elle garde sa ligne, que les
   * sauvegardes ordinaires d'un autre soir ne lui prennent plus.
   */
  leave(gameId: string, sha256: string): Promise<void> {
    return this.exclusive(gameId, async () => {
      const file = path.join(this.slotDir(gameId), CARDS_DIR, `${sha256}.json`);
      const card = parseCard(await withRetries(() => readFile(file, 'utf8')));
      if (card?.reason !== 'previous') return;
      await writeFileSafe(file, JSON.stringify({ ...card, reason: 'replaced', lost: true }), {
        backup: false,
      });
    });
  }

  /** Une sauvegarde faite ici est présente, sans tête qui la désigne. */
  private async orphaned(gameId: string): Promise<boolean> {
    const dir = this.slotDir(gameId);
    const received = new Set(await readdir(path.join(dir, RECEIVED_DIR)).catch(() => []));
    const names = await readdir(dir).catch(() => [] as string[]);
    return names.some((name) => REVISION_FILE.test(name) && !received.has(name));
  }

  /** Une tête abîmée a été mise à part, et aucune autre n'a été écrite depuis. */
  private async hadHead(gameId: string): Promise<boolean> {
    const names = await readdir(this.slotDir(gameId)).catch(() => [] as string[]);
    return names.some((name) => name.startsWith('head.json.abime-'));
  }

  /**
   * Format d'une révision de Duo 0.4: celui qu'elle porte elle-même (`schema`), sinon celui de la
   * tête. Donnée au jeu sous un format qui n'est pas le sien, elle serait dite abîmée.
   */
  private async formatOf(gameId: string, sha256: string, current: number): Promise<number> {
    try {
      const data: unknown = JSON.parse(await readFile(this.revisionFile(gameId, sha256), 'utf8'));
      const read = v.safeParse(OwnFormatSchema, data);
      return read.success && read.output.schema < current ? read.output.schema : current;
    } catch {
      return current;
    }
  }

  /** Date du fichier d'une révision, quand sa tête en porte une fausse. */
  private async fileDate(gameId: string, sha256: string): Promise<string> {
    try {
      return (await stat(this.revisionFile(gameId, sha256))).mtime.toISOString();
    } catch {
      return UNKNOWN_DATE;
    }
  }

  /**
   * Écrit la tête, puis fait le ménage. Ce qui ne doit jamais s'effacer se range AVANT que la tête
   * neuve ne soit écrite: un rangement en échec ou interrompu reste noté dans la tête, et aucun
   * ménage n'a lieu. Trois sortes: toute révision écrite par Duo 0.4, celles d'une tête perdue, et
   * toute partie mise de côté ou refusée par le jeu qui n'a plus de place: seules les sauvegardes
   * précédentes d'une même partie s'effacent.
   */
  private async writeHead(
    gameId: string,
    head: SaveHead,
    open: OpenHead,
    /** Fiche de cette tête, si elle a déjà son rang; elle n'a peut-être pas pu s'écrire. */
    ranked?: Card,
  ): Promise<void> {
    // Reçue de l'autre machine, ou reprise: elle prend rang ici, comme une sauvegarde faite ici.
    const card: Card = ranked ?? {
      ...backupOf(head, 'previous', head.revision),
      ...(open.head === null || open.head.sha256 === head.sha256
        ? {}
        : { follows: open.head.sha256 }),
      order: await this.nextOrder(gameId),
    };
    const cited = new Set([head.sha256, ...head.backups.map((copy) => copy.sha256)]);
    const leaving = (open.head?.backups ?? []).filter(
      (copy) => !ordinary(copy) && !cited.has(copy.sha256),
    );
    // Reprise ici ou en face, ou partie mise de côté qui redevient une sauvegarde de la partie: elle
    // sortirait des places en quelques écritures, donc elle se range dès maintenant.
    const now = new Set([head.sha256, ...head.backups.filter(ordinary).map((copy) => copy.sha256)]);
    const taken = (open.head?.backups ?? []).filter(
      (copy) => copy.reason !== 'previous' && now.has(copy.sha256),
    );
    const evicted = [...leaving, ...taken].map((copy) => copy.sha256);
    if (head.restored === true && open.head?.sha256 !== head.sha256) evicted.push(head.sha256);
    await this.keepCards(gameId, head, open, leaving, card);
    const wanted = [...new Set([...open.toArchive, ...evicted])];
    // Copiées, pas déplacées: si la tête ne s'écrit pas, l'ancienne les cite encore. Le ménage qui la
    // suit retire les originaux.
    const still =
      open.head === null ? [] : [open.head.sha256, ...open.head.backups.map((copy) => copy.sha256)];
    const kept = await this.archiveCopies(gameId, wanted, new Set([...cited, ...still]));
    // Précédentes ordinaires qui sortent de leur place: les seules que Duo efface.
    const outdated = this.outdated(open, cited);
    const moved = await this.archiveUncited(gameId, head, open, new Set([...outdated, ...wanted]));
    const archived = kept.length === 0 && moved !== null;
    await writeJsonSafe(path.join(this.slotDir(gameId), 'head.json'), {
      ...headToFile(head),
      ...(archived ? {} : { keepUncited: true }),
      ...(kept.length === 0 ? {} : { toArchive: kept }),
    });
    const copied = wanted.filter((sha256) => !kept.includes(sha256) && !cited.has(sha256));
    await this.sweep(gameId, outdated, copied, cited);
    if (open.keepUncited || wanted.length > 0 || moved !== 0) await this.measureArchive(gameId);
  }

  private outdated(open: OpenHead, cited: ReadonlySet<string>): ReadonlySet<string> {
    const { head } = open;
    if (head === null) return new Set();
    const kept = new Set(open.toArchive);
    return new Set(
      [
        // Rattrapage: la courante d'hier est un ancêtre de celle d'aujourd'hui.
        head.sha256,
        ...head.backups.filter(ordinary).map((copy) => copy.sha256),
      ].filter((sha256) => !cited.has(sha256) && !kept.has(sha256)),
    );
  }

  private async uncited(gameId: string, head: SaveHead): Promise<string[]> {
    const cited = new Set([head.sha256, ...head.backups.map((copy) => copy.sha256)]);
    return (await readdir(this.slotDir(gameId))).filter((name) => {
      const sha256 = REVISION_FILE.exec(name)?.[1];
      return sha256 !== undefined && !cited.has(sha256);
    });
  }

  /**
   * Met ces révisions dans `anciennes/`: copiées si la tête les cite encore, déplacées sinon. Rend
   * celles qui n'ont pas pu l'être.
   */
  private async archiveCopies(
    gameId: string,
    shas: readonly string[],
    cited: ReadonlySet<string>,
  ): Promise<string[]> {
    if (shas.length === 0) return [];
    const dir = this.slotDir(gameId);
    const missing: string[] = [];
    for (const sha256 of shas) {
      const name = `${sha256}.json`;
      const [from, to] = [path.join(dir, name), path.join(dir, UNCITED_DIR, name)];
      try {
        await mkdir(path.join(dir, UNCITED_DIR), { recursive: true });
        if (cited.has(sha256)) {
          // Relue, vérifiée et forcée sur le disque avant que la tête ne la dise rangée: une coupure
          // de courant juste après ne doit pas laisser une copie vide pour seul exemplaire.
          const data = await withRetries(() => readFile(from));
          if (sha256Of(data) === sha256) await writeFileSafe(to, data, { backup: false });
          else {
            this.onProblem('archive-damaged', gameId, new Error(sha256));
            await writeFileSafe(`${to}.abime`, data, { backup: false });
          }
        } else await withRetries(() => rename(from, to));
      } catch (error) {
        // Fichier absent ou déjà rangé: rien à protéger de plus.
        if (errorCode(error) === 'ENOENT') continue;
        missing.push(sha256);
        this.onProblem('uncited-not-moved', gameId, error);
      }
    }
    return missing;
  }

  /**
   * Range dans `anciennes/` les révisions que la nouvelle tête ne cite pas, sauf celles qui
   * s'effacent (`outdated`) et les restes d'un transfert. Une soirée dont la tête n'a pas pu
   * s'écrire est là: rien ne la distingue mieux que sa fiche. Rend leur nombre, `null` si l'une n'a pas pu l'être.
   */
  private async archiveUncited(
    gameId: string,
    head: SaveHead,
    open: OpenHead,
    /** Celles qui s'effacent, et celles qui viennent d'être rangées. */
    settled: ReadonlySet<string>,
  ): Promise<number | null> {
    try {
      const dir = this.slotDir(gameId);
      const received = new Set(await readdir(path.join(dir, RECEIVED_DIR)).catch(() => []));
      const names = await this.uncited(gameId, head);
      const shas = names
        .filter((name) => open.keepUncited || !received.has(name))
        .map((name) => name.replace(/\.json$/, ''))
        .filter((sha256) => !settled.has(sha256));
      if (open.head !== null) await this.markLost(gameId, shas, open.head);
      const missing = await this.archiveCopies(gameId, shas, new Set());
      return missing.length === 0 ? shas.length : null;
    } catch (error) {
      this.onProblem('uncited-not-moved', gameId, error);
      return null;
    }
  }

  /** Avant de les ranger: la note du salon ne dépend plus de l'endroit où elles sont. */
  private async markLost(gameId: string, shas: readonly string[], head: SaveHead): Promise<void> {
    for (const sha256 of shas) {
      const file = path.join(this.slotDir(gameId), CARDS_DIR, `${sha256}.json`);
      const text = await withRetries(() => readFile(file, 'utf8')).catch((error: unknown) => {
        // Tenue un instant: rangée sans sa marque, elle ne se proposerait plus. Le rangement attend.
        if (errorCode(error) !== 'ENOENT') throw error;
        return '';
      });
      const card = parseCard(text);
      if (card === null || card.lost === true || !isNewer(card, head)) continue;
      await writeFileSafe(file, JSON.stringify({ ...card, lost: true }), { backup: false });
    }
  }

  /**
   * Rien ne s'efface d'`anciennes/` sans l'accord des joueurs (ADR 0030, point 1): au-delà de la
   * borne, c'est dit au journal.
   */
  private async measureArchive(gameId: string): Promise<void> {
    try {
      const dir = path.join(this.slotDir(gameId), UNCITED_DIR);
      const names = await readdir(dir).catch(() => [] as string[]);
      let bytes = 0;
      for (const name of names) bytes += (await stat(path.join(dir, name))).size;
      if (bytes > this.archiveWarnBytes)
        this.onProblem('archive-large', gameId, new Error(`${String(bytes)} octets`));
    } catch (error) {
      this.onProblem('archive-not-measured', gameId, error);
    }
  }

  /**
   * Ménage après l'écriture de la tête: les précédentes sorties de leur place, les écritures et les
   * transferts interrompus, les fiches sans révision. Un fichier refusé n'arrête pas les suivants.
   */
  private async sweep(
    gameId: string,
    outdated: ReadonlySet<string>,
    /** Rangées dans `anciennes/`: l'original n'a plus d'objet, la fiche si. */
    copied: readonly string[],
    cited: ReadonlySet<string>,
  ): Promise<void> {
    const dir = this.slotDir(gameId);
    const drop = async (file: string): Promise<void> => {
      try {
        await removeFile(file);
      } catch (error) {
        this.onProblem('sweep-failed', gameId, error);
      }
    };
    try {
      for (const name of await readdir(dir))
        if (name.endsWith('.json.tmp')) await drop(path.join(dir, name));
      const archived: string[] = await readdir(path.join(dir, UNCITED_DIR)).catch(
        (error: unknown) => {
          // Illisible un instant n'est pas vide: sans leur fiche, ces parties ne se proposent plus.
          if (errorCode(error) === 'ENOENT') return [];
          throw error;
        },
      );
      for (const sha256 of outdated) {
        // La fiche d'abord: si la révision résiste, elle ne passera pas pour une partie retrouvée.
        // Sauf si un exemplaire reste rangé (partie ancienne reprise un soir): elle le propose.
        if (!archived.includes(`${sha256}.json`))
          await drop(path.join(dir, CARDS_DIR, `${sha256}.json`));
        await drop(path.join(dir, `${sha256}.json`));
      }
      for (const sha256 of copied) await drop(path.join(dir, `${sha256}.json`));
      const present = new Set(await readdir(dir));
      const received = path.join(dir, RECEIVED_DIR);
      for (const name of await readdir(received).catch(() => [] as string[]))
        // Pas encore citée: un transfert en cours, ou resté sans suite. L'autre machine l'a.
        if (!present.has(name) || cited.has(name.replace(/\.json$/, '')))
          await drop(path.join(received, name));
      const kept = new Set([...present, ...archived]);
      for (const name of await readdir(path.join(dir, CARDS_DIR)).catch(() => [] as string[]))
        if (!kept.has(name)) await drop(path.join(dir, CARDS_DIR, name));
    } catch (error) {
      this.onProblem('sweep-failed', gameId, error);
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

  /** Une sauvegarde existe ici, et sa tête ne se lit pas: à ne pas prendre pour une absence. */
  unreadable(gameId: string): Promise<boolean> {
    return this.exclusive(gameId, async () => (await this.openHead(gameId)).unreadable);
  }

  /** Tête telle que le fichier la porte, empreintes précédentes comprises. */
  async readHead(gameId: string): Promise<HeadFile | null> {
    const head = await this.head(gameId);
    return head === null ? null : headToFile(head);
  }

  revision(gameId: string, sha256: string): Promise<Uint8Array | null> {
    return this.exclusive(gameId, () => this.loadRevision(gameId, sha256));
  }

  /** Révision courante, ou la plus récente copie précédente encore lisible (ADR 0009, point 5). */
  private async readable(
    gameId: string,
    head: SaveHead,
  ): Promise<{ copy: SaveHead | SaveBackup; data: Uint8Array; fallback: boolean } | null> {
    const current = await this.loadRevision(gameId, head.sha256);
    if (current !== null) return { copy: head, data: current, fallback: false };
    for (const copy of previousOf(head)) {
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
      const newer = await this.newerThan(gameId, head);
      return {
        kind: 'ok',
        summary: summaryOf(found.copy),
        head,
        fallback: found.fallback,
        recovered: head.rescued === true,
        newer: newer[0] ?? null,
        newerAll: newer,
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
        summary: summaryOf(found.copy),
        progress: found.copy.progress,
        gameVersion: found.copy.gameVersion,
        dataSchema: found.copy.dataSchema,
        data: found.data,
        sha256: found.copy.sha256,
        fallback: found.fallback,
      };
    });
  }

  write(gameId: string, save: SaveWrite, options: WriteOptions = {}): Promise<SaveHead> {
    return this.exclusive(gameId, async () => {
      const open = await this.openHead(gameId);
      const current = open.head;
      const sha256 = sha256Of(save.data);
      const replaces =
        (typeof options.replaces === 'function' ? options.replaces() : options.replaces) ?? null;
      if (current?.sha256 === sha256 && replaces === null) {
        // Rien de neuf à écrire, sauf si le fichier s'est abîmé entre-temps.
        if ((await this.loadRevision(gameId, sha256)) !== null) return current;
      }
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
        ...(replaces === null ? {} : { reason: replaces, loaded: options.loaded ?? null }),
        ...(options.floor === undefined ? {} : { floor: options.floor }),
        ...(options.alone === undefined ? {} : { alone: options.alone }),
        ...((options.over ?? null) === null ? {} : { over: options.over?.toISOString() ?? '' }),
        ...(options.unsure === undefined ? {} : { unsure: options.unsure }),
        unread: current !== null && options.unread?.() === current.sha256,
        // L'horloge a changé depuis: rien ne dit laquelle des dates est la vraie, sauf l'autre machine.
        clock:
          options.clocks === 'apart' ||
          (options.clocks !== 'agree' && content.writtenAt < sureDateOf(current)),
        ...(options.clocks === 'agree' ? { sureAt: content.writtenAt } : {}),
      });
      // La fiche d'abord: disque plein ou Duo tué entre les deux, une révision sans fiche ne se
      // proposerait plus jamais. Une fiche seule, elle, ne montre rien et part au ménage.
      const file = path.join(this.slotDir(gameId), CARDS_DIR, `${sha256}.json`);
      const known = parseCard(await withRetries(() => readFile(file, 'utf8')).catch(() => ''));
      // Mêmes octets qu'une sauvegarde passée: elle redevient la dernière, et garde sa raison.
      const card: Card = {
        ...backupOf(head, known?.reason ?? 'previous', head.revision),
        ...(known?.lost === true ? { lost: true } : {}),
        ...(current === null ? {} : { follows: current.sha256 }),
        order: await this.nextOrder(gameId),
        own: true,
      };
      await writeFileSafe(file, JSON.stringify(card), { backup: false }).catch((error: unknown) => {
        // Seul le dossier des fiches est tenu: la partie, elle, peut s'enregistrer.
        if (writeFailureOf(error) === 'disk-full') throw error;
        this.onProblem('card-not-written', gameId, error);
      });
      await writeFileSafe(this.revisionFile(gameId, sha256), save.data, { backup: false });
      await this.writeHead(gameId, head, open, card);
      options.onWritten?.();
      return head;
    });
  }

  private async nextOrder(gameId: string): Promise<number> {
    let last = this.orders.get(gameId);
    if (last === undefined) {
      last = 0;
      let unread = false;
      const dir = path.join(this.slotDir(gameId), CARDS_DIR);
      for (const name of await readdir(dir).catch(() => [] as string[])) {
        try {
          const text = await withRetries(() => readFile(path.join(dir, name), 'utf8'));
          last = Math.max(last, parseCard(text)?.order ?? 0);
        } catch {
          unread = true;
        }
      }
      if (unread) last += ORDER_JUMP;
    }
    this.orders.set(gameId, last + 1);
    return last + 1;
  }

  /**
   * L'hôte vient de reprendre `chosen`: les sauvegardes sans tête écrites avant elle, à la suite de
   * la même tête, sont dépassées. S'il revient à cette tête, elles ne passent pas pour la dernière. Sans rang
   * (Duo 0.4), rien ne dit laquelle a précédé l'autre: rien ne se règle.
   */
  private async settle(gameId: string, chosen: Card, others: readonly Card[]): Promise<void> {
    try {
      for (const card of others) {
        if (chosen.follows === undefined || card.follows !== chosen.follows) continue;
        if (card.order === undefined || card.order >= (chosen.order ?? 0)) continue;
        if (JSON.stringify(card.members) !== JSON.stringify(chosen.members)) continue;
        const file = path.join(this.slotDir(gameId), CARDS_DIR, `${card.sha256}.json`);
        // Relue: le rangement vient d'y poser sa marque.
        const now = parseCard(await withRetries(() => readFile(file, 'utf8')));
        if (now !== null)
          await writeFileSafe(file, JSON.stringify({ ...now, settled: true }), { backup: false });
      }
    } catch (error) {
      this.onProblem('found-not-settled', gameId, error);
    }
  }

  /** Sauvegardes faites ici après cette tête, qui n'a pas pu les citer: la dernière écrite d'abord. */
  private async newerThan(gameId: string, head: SaveHead): Promise<Card[]> {
    const { shown } = await this.unlisted(gameId, head);
    return shown
      .filter(
        ({ card, place }) =>
          (place === 'found' || card.lost === true) && card.settled !== true && isNewer(card, head),
      )
      .map(({ card }) => card)
      .sort(byOrder);
  }

  /** Des parties plus anciennes sont gardées ici sans tenir dans la liste. */
  hasMore(gameId: string): Promise<boolean> {
    return this.exclusive(
      gameId,
      async () => (await this.unlisted(gameId, (await this.openHead(gameId)).head)).more,
    );
  }

  /**
   * Fiches des révisions de cette tête. Sans danger si l'une manque: seule la reprise d'une partie
   * rangée ou retrouvée s'en sert.
   */
  private async keepCards(
    gameId: string,
    head: SaveHead,
    open: OpenHead,
    leaving: readonly SaveBackup[],
    own: Card,
  ): Promise<void> {
    const dir = path.join(this.slotDir(gameId), CARDS_DIR);
    const archived = new Set(open.toArchive);
    const known = open.head === null ? [] : [backupOf(open.head, 'previous', open.head.revision)];
    // Reprise puis dépassée, c'est une partie que les joueurs ont choisie: les sauvegardes ordinaires
    // ne lui prennent pas sa ligne.
    const parted = leaving.map((copy) =>
      copy.reason === 'previous' ? { ...copy, reason: 'replaced' as const } : copy,
    );
    const cards = [
      ...parted,
      // Rangées pour ne jamais s'effacer: des parties, pas des sauvegardes ordinaires. Duo 0.4
      // empilait sous ce nom jusqu'à une partie recouverte par erreur (C17). Avant les places de la tête, qui les diraient « précédentes ».
      ...[...known, ...(open.head?.backups ?? [])]
        .filter((copy) => archived.has(copy.sha256))
        .map((copy) =>
          copy.reason === 'previous' ? { ...copy, reason: 'replaced' as const } : copy,
        ),
      own,
      ...head.backups,
    ];
    try {
      const have = new Set(await readdir(dir).catch(() => [] as string[]));
      for (const card of cards) {
        const name = `${card.sha256}.json`;
        // Partie mise de côté: sa fiche, écrite quand elle était la courante, dit maintenant pourquoi.
        if (have.has(name) && !parted.some((copy) => copy === card)) continue;
        // Réécrite, elle garde son rang.
        const before = have.has(name)
          ? parseCard(await withRetries(() => readFile(path.join(dir, name), 'utf8')))
          : null;
        have.add(name);
        const kept = before?.order === undefined ? card : { ...card, order: before.order };
        await writeFileSafe(path.join(dir, name), JSON.stringify(kept), { backup: false });
      }
    } catch (error) {
      this.onProblem('card-not-written', gameId, error);
    }
  }

  /** Parties présentes ici que la tête ne cite pas, la plus récente d'abord. */
  private async unlisted(
    gameId: string,
    head: SaveHead | null,
  ): Promise<{
    shown: { card: Card; place: 'archived' | 'found' }[];
    all: { card: Card; place: 'archived' | 'found' }[];
    more: boolean;
  }> {
    const dir = this.slotDir(gameId);
    const cited = new Set([head?.sha256, ...(head?.backups ?? []).map((copy) => copy.sha256)]);
    const found: { card: Card; place: 'archived' | 'found' }[] = [];
    for (const name of await readdir(path.join(dir, CARDS_DIR)).catch(() => [] as string[])) {
      const sha256 = REVISION_FILE.exec(name)?.[1];
      if (sha256 === undefined || cited.has(sha256)) continue;
      const text = await withRetries(() => readFile(path.join(dir, CARDS_DIR, name), 'utf8')).catch(
        (error: unknown) => {
          this.onProblem('card-held', gameId, error);
          return '';
        },
      );
      const card = parseCard(text);
      if (card?.sha256 !== sha256) continue;
      if (await exists(path.join(dir, name))) {
        found.push({ card, place: card.listed === true ? 'archived' : 'found' });
      } else if (await exists(path.join(dir, UNCITED_DIR, name)))
        found.push({ card, place: 'archived' });
    }
    const sorted = found.sort(
      (a, b) =>
        (b.card.writtenAt ?? '').localeCompare(a.card.writtenAt ?? '') || byOrder(a.card, b.card),
    );
    // Une longue soirée de sauvegardes ordinaires ne doit pas chasser une vraie partie.
    const games = sorted.filter(({ card }) => card.reason !== 'previous');
    const saves = sorted.filter(({ card }) => card.reason === 'previous');
    const wanted = new Set([
      ...games.slice(0, UNLISTED_MAX),
      ...saves.slice(0, UNLISTED_SAVES_MAX),
      // Horloge corrigée entre-temps: les dernières écrites gardent aussi leur ligne.
      // Rien ne départage celles de Duo 0.4: la vraie dernière est peut-être la plus vieille en date.
      ...saves.filter(({ card }) => card.dated === true).slice(0, UNLISTED_MAX),
      ...[...saves].sort((a, b) => byOrder(a.card, b.card)).slice(0, UNLISTED_SAVES_MAX),
    ]);
    return {
      shown: sorted.filter((item) => wanted.has(item)),
      all: sorted,
      more: sorted.length > wanted.size || (await this.unnamed(gameId, cited)),
    };
  }

  /** Des révisions de Duo 0.4 n'ont pas de fiche: trop nombreuses pour la liste, mais bien là. */
  private async unnamed(gameId: string, cited: ReadonlySet<string | undefined>): Promise<boolean> {
    const dir = this.slotDir(gameId);
    const list = (name: string): Promise<string[]> =>
      readdir(path.join(dir, name)).catch(() => [] as string[]);
    const known = new Set([...(await list(CARDS_DIR)), ...(await list(RECEIVED_DIR))]);
    return [...(await list('.')), ...(await list(UNCITED_DIR))].some((name) => {
      const sha256 = REVISION_FILE.exec(name)?.[1];
      return sha256 !== undefined && !cited.has(sha256) && !known.has(name);
    });
  }

  private async loadAt(
    gameId: string,
    sha256: string,
    place: AvailableBackup['place'],
  ): Promise<Uint8Array | null> {
    if (place !== 'archived') return this.loadRevision(gameId, sha256);
    const file = path.join(this.slotDir(gameId), UNCITED_DIR, `${sha256}.json`);
    // Pas encore rangée (`listed`): elle est restée à sa place.
    if (!(await exists(file))) return this.loadRevision(gameId, sha256);
    const data = await withRetries(() => readFile(file));
    return sha256Of(data) === sha256 ? new Uint8Array(data) : null;
  }

  private async candidates(
    gameId: string,
    head: SaveHead | null,
  ): Promise<{ card: Card; place: AvailableBackup['place'] }[]> {
    return [
      ...(head?.backups ?? []).map((card) => ({ card, place: 'cited' as const })),
      ...(await this.unlisted(gameId, head)).shown,
    ];
  }

  /**
   * Copies de secours présentes sur ce disque: celles de la tête, la plus récente d'abord, puis les
   * parties plus anciennes. Un fichier tenu n'est pas un fichier absent: il garde sa ligne.
   */
  backups(gameId: string): Promise<AvailableBackup[]> {
    return this.exclusive(gameId, async () => {
      const { head } = await this.openHead(gameId);
      const found: AvailableBackup[] = [];
      for (const { card, place } of await this.candidates(gameId, head)) {
        const ahead = place !== 'cited' && head !== null && isAhead(card, head);
        try {
          const data = await this.loadAt(gameId, card.sha256, place);
          if (data !== null)
            found.push({ ...card, size: data.byteLength, place, held: false, ahead });
        } catch (error) {
          this.onProblem('backup-held', gameId, error);
          found.push({ ...card, size: card.size ?? 0, place, held: true, ahead });
        }
      }
      return found;
    });
  }

  /** Reprend une copie de secours: elle devient la courante, la courante est mise de côté. */
  restore(gameId: string, sha256: string, floor = 0): Promise<SaveHead | null> {
    return this.exclusive(gameId, async () => {
      const open = await this.openHead(gameId);
      const { head } = open;
      const chosen = (await this.candidates(gameId, head)).find(
        ({ card }) => card.sha256 === sha256,
      );
      if (chosen === undefined) return null;
      const { card: copy, place } = chosen;
      const data = await this.loadAt(gameId, sha256, place);
      if (data === null) return null;
      // Même celles que la partie a dépassées: revenir à leur tête les ferait passer pour la dernière.
      const lost = (await this.unlisted(gameId, head)).all.filter(
        (item) => item.place === 'found' || item.card.lost === true,
      );
      if (place === 'archived')
        await writeFileSafe(this.revisionFile(gameId, sha256), data, { backup: false });
      const restored = nextHead(
        head,
        {
          sha256,
          label: copy.label ?? UNNAMED_SAVE,
          progress: copy.progress,
          dataSchema: copy.dataSchema,
          gameVersion: copy.gameVersion,
          size: data.byteLength,
          // Sans date, elle le reste: celle de la partie quittée ferait croire à la soirée d'hier.
          writtenAt: copy.writtenAt ?? UNKNOWN_DATE,
          // Inconnus pour une copie de Duo 0.4, qui empilait aussi les parties d'un autre duo: ses
          // octets le diront avant qu'elle ne sorte d'ici (`membersOf`).
          members: copy.members,
        },
        // Tête perdue: le numéro de la fiche évite de repartir de 1.
        {
          reason: 'replaced',
          floor: Math.max(floor, copy.revision),
          restored: true,
          clock: copy.clock === true,
          // Personne n'a pu lire celle qu'on quitte: ce choix n'en est pas la suite.
          unread: head !== null && (await this.damaged(gameId, head.sha256)),
          // La soirée jouée sans l'autre partie le reste, même revenue une heure plus tôt.
          ...(head?.over === undefined ? {} : { over: head.over, unsure: head.unsure === true }),
        },
      );
      await this.writeHead(gameId, restored, open);
      await this.settle(
        gameId,
        copy,
        lost.map(({ card }) => card),
      );
      return restored;
    });
  }

  /**
   * La courante est abîmée: la précédente lisible la plus récente reprend sa place pour de bon, et la
   * tête dit qu'une sauvegarde manque. `null`: aucune ne se lit.
   */
  fallBack(gameId: string): Promise<SaveHead | null> {
    return this.exclusive(gameId, async () => {
      const open = await this.openHead(gameId);
      const { head } = open;
      const found = head === null ? null : await this.readable(gameId, head);
      if (head === null || !found?.fallback) return null;
      const { copy, data } = found;
      const next = nextHead(
        head,
        {
          sha256: copy.sha256,
          label: copy.label ?? UNNAMED_SAVE,
          progress: copy.progress,
          dataSchema: copy.dataSchema,
          gameVersion: copy.gameVersion,
          size: data.byteLength,
          writtenAt: copy.writtenAt ?? UNKNOWN_DATE,
          members: copy.members ?? head.members,
        },
        // Abîmée ici, elle est peut-être saine en face: elle reste une autre branche, jamais absorbée.
        {
          rescued: true,
          clock: copy.clock === true,
          unread: true,
          ...(head.over === undefined ? {} : { over: head.over, unsure: head.unsure === true }),
        },
      );
      await this.writeHead(gameId, next, open);
      return next;
    });
  }

  /** Sans fiche lisible, dans le doute, oui: elle se range. */
  private async madeHere(gameId: string, sha256: string): Promise<boolean> {
    const file = path.join(this.slotDir(gameId), CARDS_DIR, `${sha256}.json`);
    const card = parseCard(await withRetries(() => readFile(file, 'utf8')).catch(() => ''));
    return card === null || card.own === true;
  }

  /** Révision que rien ne rendra plus lisible ici: absente ou abîmée, et non tenue un instant. */
  private async damaged(gameId: string, sha256: string): Promise<boolean> {
    return (await this.loadRevision(gameId, sha256).catch(() => undefined)) === null;
  }

  isDamaged(gameId: string, sha256: string): Promise<boolean> {
    return this.exclusive(gameId, () => this.damaged(gameId, sha256));
  }

  /** Range une révision venue de l'autre machine, sans toucher à la tête. */
  storeRevision(gameId: string, sha256: string, data: Uint8Array): Promise<void> {
    if (sha256Of(data) !== sha256) return Promise.reject(new Error('empreinte différente'));
    return this.exclusive(gameId, async () => {
      const mark = path.join(this.slotDir(gameId), RECEIVED_DIR, `${sha256}.json`);
      if (!(await exists(this.revisionFile(gameId, sha256))))
        await writeFileSafe(mark, '', { backup: false });
      await writeFileSafe(this.revisionFile(gameId, sha256), data, { backup: false });
    });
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
      const open = await this.openHead(gameId);
      const current = open.head;
      const next = change(current);
      if (next === null) return current;
      if (current !== null && sameHead(current, next)) return current;
      if ((await this.loadRevision(gameId, next.sha256)) === null) return null;
      // La dernière faite ici, ou une tête que l'autre ne cite pas: rangée, jamais effacée sur la
      // parole de l'autre, qui pourrait la citer un instant puis la laisser sortir des places.
      const cited = [next.sha256, ...next.backups.map((copy) => copy.sha256)];
      const kept =
        current === null ||
        next.sha256 === current.sha256 ||
        (cited.includes(current.sha256) && !(await this.madeHere(gameId, current.sha256)))
          ? open
          : { ...open, toArchive: [...new Set([...open.toArchive, current.sha256])] };
      await this.writeHead(gameId, next, kept);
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

/** Sauvegarde précédente de la partie: la seule sorte que Duo efface, en perdant sa place. */
function ordinary(copy: SaveBackup): boolean {
  return copy.reason === 'previous' && copy.kept !== true;
}

function summaryOf(copy: SaveHead | SaveBackup): SaveSummary {
  return {
    label: copy.label ?? UNNAMED_SAVE,
    // Une date faussée ne se redonne pas pour vraie une fois la partie choisie.
    writtenAt: Date.parse(copy.clock === true ? UNKNOWN_DATE : (copy.writtenAt ?? UNKNOWN_DATE)),
  };
}

/**
 * Suite directe de cette tête, même réécrite avec un autre numéro (choix entre deux parties), ou
 * numéro plus grand. Tête revenue à sa précédente (`rescued`): elle a pris le numéro de la suite.
 */
export function isNewer(
  card: { readonly revision: number; readonly follows?: string | null | undefined },
  head: SaveHead,
): boolean {
  return (
    card.follows === head.sha256 ||
    card.revision > head.revision ||
    (head.rescued === true && card.revision === head.revision)
  );
}

/** La dernière écrite d'abord. Sans rang (fiches de Duo 0.4): avant toutes les autres, par date. */
function byOrder(a: Card, b: Card): number {
  return (
    (b.order ?? 0) - (a.order ?? 0) ||
    (b.writtenAt ?? '').localeCompare(a.writtenAt ?? '') ||
    b.revision - a.revision
  );
}

/** Le numéro compte les écritures de cette machine; l'avancement, quand le jeu en donne un, tranche. */
function isAhead(card: Card, head: SaveHead): boolean {
  // Son numéro a été fait d'après la seule date de son fichier: il ne prouve rien.
  if (card.dated === true) return false;
  return card.progress !== null && head.progress !== null && card.progress !== head.progress
    ? card.progress > head.progress
    : card.revision > head.revision;
}

function parseCard(text: string): Card | null {
  try {
    const read = v.safeParse(CardSchema, JSON.parse(text));
    return read.success ? read.output : null;
  } catch {
    return null;
  }
}

async function exists(file: string): Promise<boolean> {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}
