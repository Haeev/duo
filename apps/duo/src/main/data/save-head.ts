// Tête d'un emplacement de sauvegarde (ADR 0009, points 3 et 7; ADR 0030): numéro de révision,
// ancêtres, copies de secours, et la règle qui remet deux copies d'accord. Fonctions pures, sans
// disque ni réseau: les deux machines appliquent la même règle aux mêmes têtes et arrivent au
// même résultat, quel que soit l'hôte et sans comparer leurs horloges.
import * as v from 'valibot';

export const HEAD_LIMITS = {
  ancestors: 64,
  previous: 3,
  setAside: 5,
  refused: 3,
  /** Très au-dessus de toute partie réelle, très au-dessous des entiers exacts (2^53). */
  revision: 1_000_000_000,
  /**
   * Avance qu'une tête reçue peut avoir sur la nôtre: des années de sauvegardes. Au-delà, elle est
   * fausse, et la suivre épuiserait les numéros.
   */
  jump: 1_000_000,
} as const;

const Sha = v.pipe(v.string(), v.regex(/^[0-9a-f]{64}$/));
const Count = v.pipe(v.number(), v.safeInteger(), v.minValue(0));
const Revision = v.pipe(Count, v.maxValue(HEAD_LIMITS.revision));
const Label = v.pipe(v.string(), v.maxLength(40));
const Progress = v.nullable(v.pipe(v.number(), v.minValue(0), v.maxValue(1)));
const Schema = v.pipe(v.number(), v.safeInteger(), v.minValue(1));
const Version = v.pipe(v.string(), v.maxLength(32));
/**
 * Date réelle, sous la seule forme que Duo écrit (`toISOString`): elle finit dans `Date.parse`, dont
 * un NaN bloquerait le salon, dans des noms de fichiers et dans des tris de textes.
 */
export const DateSchema = v.pipe(
  v.string(),
  v.maxLength(32),
  v.regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/),
  v.check((text) => Number.isFinite(Date.parse(text)), 'date impossible'),
);
/** Machines des deux joueurs de la partie; `null`: inconnues (sauvegarde de Duo 0.4). */
const Members = v.nullable(
  v.pipe(v.array(v.pipe(v.string(), v.minLength(1), v.maxLength(64))), v.maxLength(2)),
);

/**
 * `previous`: sauvegarde précédente de la même partie; `replaced`: partie remplacée par une partie
 * neuve ou par une copie reprise; `conflict`: partie écartée quand les deux ordinateurs avaient
 * deux parties différentes; `refused`: partie qu'un jeu n'a pas su relire et a recouverte de
 * lui-même (jeux d'avant le pont 1.3): elle a ses propres places, que rien d'autre ne prend.
 */
export const BACKUP_REASONS = ['previous', 'replaced', 'conflict', 'refused'] as const;
export type BackupReason = (typeof BACKUP_REASONS)[number];

/** Places de chaque sorte de copie. */
function placesOf(reason: BackupReason): { readonly pool: string; readonly max: number } {
  if (reason === 'previous') return { pool: 'previous', max: HEAD_LIMITS.previous };
  if (reason === 'refused') return { pool: 'refused', max: HEAD_LIMITS.refused };
  return { pool: 'aside', max: HEAD_LIMITS.setAside };
}

const BackupSchema = v.object({
  sha256: Sha,
  reason: v.picklist(BACKUP_REASONS),
  /** Révision de la tête au moment où la copie a été mise de côté (ordre des copies). */
  at: Revision,
  revision: Revision,
  /** `null`: copie d'une version de Duo qui ne gardait que l'empreinte. */
  label: v.nullable(Label),
  progress: Progress,
  dataSchema: Schema,
  gameVersion: Version,
  size: v.nullable(Count),
  writtenAt: v.nullable(DateSchema),
  members: Members,
});
export type SaveBackup = v.InferOutput<typeof BackupSchema>;

const coreEntries = {
  schema: v.literal(1),
  revision: v.pipe(Revision, v.minValue(1)),
  sha256: Sha,
  label: Label,
  progress: Progress,
  dataSchema: Schema,
  gameVersion: Version,
  size: Count,
  writtenAt: DateSchema,
};

/** Date d'une tête dont la sienne est fausse: `LocalSaves` la remplace par celle du fichier. */
export const UNKNOWN_DATE = '1970-01-01T00:00:00.000Z';

const BACKUP_PLACES = HEAD_LIMITS.previous + HEAD_LIMITS.setAside + HEAD_LIMITS.refused;

/** Tête complète: celle qu'on écrit et celle qui voyage d'une machine à l'autre. */
export const SaveHeadSchema = v.object({
  ...coreEntries,
  ancestors: v.pipe(v.array(Sha), v.maxLength(HEAD_LIMITS.ancestors)),
  members: Members,
  backups: v.pipe(v.array(BackupSchema), v.maxLength(BACKUP_PLACES)),
});
export type SaveHead = v.InferOutput<typeof SaveHeadSchema>;

/** Copie de secours relue du disque: ce qui se remplace n'y rend pas toute la tête illisible. */
const StoredBackupSchema = v.object({
  ...BackupSchema.entries,
  at: v.fallback(v.nullable(Revision), null),
  revision: v.fallback(v.nullable(Revision), null),
  label: v.fallback(BackupSchema.entries.label, null),
  progress: v.fallback(Progress, null),
  size: v.fallback(BackupSchema.entries.size, null),
  writtenAt: v.fallback(BackupSchema.entries.writtenAt, null),
  members: v.fallback(Members, null),
});

/**
 * Fichier `head.json`: la tête, plus `previous`, que Duo 0.4 exige à la lecture. Les champs
 * ajoutés depuis sont facultatifs: une tête de Duo 0.4 se relit telle quelle, sans migration du
 * dossier, et Duo 0.4 relit une tête d'aujourd'hui en ignorant ce qu'il ne connaît pas. Une date
 * ou un numéro faux n'y rend pas la partie illisible: ils sont remplacés, la révision est là.
 */
const StoredHeadSchema = v.object({
  ...coreEntries,
  revision: v.fallback(v.nullable(coreEntries.revision), null),
  writtenAt: v.fallback(DateSchema, UNKNOWN_DATE),
  previous: v.array(Sha),
  ancestors: v.optional(SaveHeadSchema.entries.ancestors),
  members: v.optional(Members),
  backups: v.optional(v.array(v.unknown())),
  /**
   * Des révisions que la tête ne cite pas attendent d'être rangées dans `anciennes/`: aucune ne
   * s'efface tant que ce marqueur est là.
   */
  keepUncited: v.optional(v.boolean()),
  /** Révisions qui ne doivent jamais s'effacer et ne sont pas encore dans `anciennes/`. */
  toArchive: v.optional(v.array(Sha)),
});

/**
 * Numéro faux: on repart du plus grand que le fichier connaît, jamais de 1, sinon la partie en
 * cours passerait pour la plus vieille des copies. Copie irrécupérable: retirée de la liste, et
 * les révisions que plus rien ne cite sont alors gardées.
 */
export const HeadFileSchema = v.pipe(
  StoredHeadSchema,
  v.transform((stored) => {
    const { backups: raw, revision, ...rest } = stored;
    const read = raw?.map((item) => v.safeParse(StoredBackupSchema, item));
    const copies = read?.flatMap((item) => (item.success ? [item.output] : []));
    const known = Math.max(
      1,
      revision ?? 0,
      ...(copies ?? []).flatMap((copy) => [copy.at ?? 0, copy.revision ?? 0]),
    );
    const backups = copies?.slice(0, BACKUP_PLACES).map((copy): SaveBackup => ({
      ...copy,
      at: copy.at ?? known,
      revision: copy.revision ?? copy.at ?? known,
    }));
    const lost = backups !== undefined && backups.length !== raw?.length;
    return {
      ...rest,
      revision: revision ?? known,
      ...(backups === undefined ? {} : { backups }),
      ...(lost ? { keepUncited: true } : {}),
    };
  }),
);
export type HeadFile = v.InferOutput<typeof HeadFileSchema>;

export function headToFile(head: SaveHead): HeadFile {
  return {
    ...head,
    previous: head.backups.filter((copy) => copy.reason === 'previous').map((copy) => copy.sha256),
  };
}

export function headFromFile(file: HeadFile): SaveHead {
  const { previous, ancestors, members, backups, ...rest } = file;
  const core = { ...rest };
  delete core.keepUncited;
  delete core.toArchive;
  return {
    ...core,
    ancestors: ancestors ?? unique(previous).slice(0, HEAD_LIMITS.ancestors),
    members: members ?? null,
    backups:
      backups ??
      unique(previous)
        .filter((sha256) => sha256 !== core.sha256)
        .slice(0, HEAD_LIMITS.previous)
        .map((sha256, index) => ({
          sha256,
          reason: 'previous' as const,
          at: Math.max(0, core.revision - index),
          revision: Math.max(0, core.revision - 1 - index),
          label: null,
          progress: null,
          dataSchema: core.dataSchema,
          gameVersion: core.gameVersion,
          size: null,
          writtenAt: null,
          members: null,
        })),
  };
}

function unique(items: readonly string[]): string[] {
  return [...new Set(items)];
}

function byAge(a: SaveBackup, b: SaveBackup): number {
  if (a.at !== b.at) return b.at - a.at;
  if (a.revision !== b.revision) return b.revision - a.revision;
  return a.sha256 < b.sha256 ? -1 : 1;
}

const weight = (reason: BackupReason): number =>
  reason === 'refused' ? 0 : reason === 'previous' ? 2 : 1;

/** Les plus récentes de chaque sorte, dans la limite de ses places (ADR 0009, point 3; ADR 0030). */
function capped(
  copies: readonly SaveBackup[],
  current: string,
  /** Copies mises de côté à l'instant: servies d'abord, quel que soit leur numéro. */
  fresh: ReadonlySet<string> = new Set(),
): SaveBackup[] {
  const seen = new Set<string>([current]);
  const taken = new Map<string, number>();
  const kept: SaveBackup[] = [];
  // Une même révision citée deux fois garde la raison la plus parlante.
  const ordered = [...copies].sort(
    (a, b) =>
      weight(a.reason) - weight(b.reason) ||
      Number(fresh.has(b.sha256)) - Number(fresh.has(a.sha256)) ||
      byAge(a, b),
  );
  for (const copy of ordered) {
    const { pool, max } = placesOf(copy.reason);
    const used = taken.get(pool) ?? 0;
    if (seen.has(copy.sha256) || used >= max) continue;
    taken.set(pool, used + 1);
    seen.add(copy.sha256);
    kept.push(copy);
  }
  return kept.sort(byAge);
}

/** La révision courante d'une tête, comme copie de secours. */
export function backupOf(head: SaveHead, reason: SaveBackup['reason'], at: number): SaveBackup {
  return {
    sha256: head.sha256,
    reason,
    at,
    revision: head.revision,
    label: head.label,
    progress: head.progress,
    dataSchema: head.dataSchema,
    gameVersion: head.gameVersion,
    size: head.size,
    writtenAt: head.writtenAt,
    members: head.members,
  };
}

export type HeadContent = Omit<SaveHead, 'schema' | 'revision' | 'ancestors' | 'backups'>;

/** Ce qu'une tête dit de sa révision courante, sans sa lignée. */
export function contentOf(head: SaveHead): HeadContent {
  return {
    sha256: head.sha256,
    label: head.label,
    progress: head.progress,
    dataSchema: head.dataSchema,
    gameVersion: head.gameVersion,
    size: head.size,
    writtenAt: head.writtenAt,
    members: head.members,
  };
}

/**
 * Tête suivante: `content` devient la courante, l'ancienne courante rejoint les copies de secours.
 * `floor`: plus haute révision connue de l'autre machine, que la nouvelle dépasse toujours (ce
 * qu'on joue ce soir l'emporte sur une copie que l'on n'a pas pu aller chercher).
 */
export function nextHead(
  current: SaveHead | null,
  content: HeadContent,
  options: {
    /** Pourquoi l'ancienne courante quitte sa place; `previous` par défaut (même partie). */
    readonly reason?: BackupReason;
    /**
     * Copie de secours que le jeu avait vraiment chargée (la courante était abîmée): c'est elle, la
     * partie remplacée, donc elle prend la même raison.
     */
    readonly loaded?: string | null;
    readonly floor?: number;
  },
): SaveHead {
  const reason = options.reason ?? 'previous';
  const revision = Math.min(
    HEAD_LIMITS.revision,
    Math.max(current?.revision ?? 0, options.floor ?? 0) + 1,
  );
  return {
    schema: 1,
    revision,
    ...content,
    ancestors:
      current === null
        ? []
        : unique([current.sha256, ...current.ancestors]).slice(0, HEAD_LIMITS.ancestors),
    backups:
      current === null
        ? []
        : capped(
            [
              backupOf(current, reason, revision),
              ...current.backups.map((copy) =>
                copy.sha256 === options.loaded ? { ...copy, reason, at: revision } : copy,
              ),
            ],
            content.sha256,
            new Set([
              current.sha256,
              ...((options.loaded ?? null) === null ? [] : [options.loaded ?? '']),
            ]),
          ),
  };
}

export type HeadRelation = 'same' | 'first' | 'second' | 'diverged';

export interface HeadMerge {
  /**
   * `same`: même contenu; `first` ou `second`: celle-là descend de l'autre (simple rattrapage,
   * sans rien dire); `diverged`: aucune ne descend de l'autre, la perdante est mise de côté.
   */
  readonly relation: HeadRelation;
  readonly winner: 'first' | 'second';
  readonly head: SaveHead;
}

/** Vrai si `a` passe devant `b` à lignée égale: plus grand numéro, puis plus petite empreinte. */
function ahead(a: SaveHead, b: SaveHead): boolean {
  if (a.revision !== b.revision) return a.revision > b.revision;
  if (a.sha256 !== b.sha256) return a.sha256 < b.sha256;
  return a.writtenAt >= b.writtenAt;
}

/** Remet deux têtes d'accord (ADR 0009, point 7): commutatif, sans horloge. */
export function mergeHeads(first: SaveHead, second: SaveHead): HeadMerge {
  const firstKnows = first.ancestors.includes(second.sha256);
  const secondKnows = second.ancestors.includes(first.sha256);
  let relation: HeadRelation;
  let winner: 'first' | 'second';
  if (first.sha256 === second.sha256) {
    relation = 'same';
    winner = ahead(first, second) ? 'first' : 'second';
  } else if (firstKnows !== secondKnows) {
    relation = winner = firstKnows ? 'first' : 'second';
  } else {
    // Chacune cite l'autre: une copie de secours a été reprise entre-temps, le numéro départage.
    winner = ahead(first, second) ? 'first' : 'second';
    relation = firstKnows ? winner : 'diverged';
  }
  const [won, lost] = winner === 'first' ? [first, second] : [second, first];
  const copies = [...won.backups, ...lost.backups];
  if (relation === 'diverged') {
    // Une seule copie par partie écartée: la plus avancée de sa lignée suffit.
    const known = new Set(lost.ancestors);
    const kept = copies.filter((copy) => copy.reason !== 'conflict' || !known.has(copy.sha256));
    copies.splice(0, copies.length, backupOf(lost, 'conflict', won.revision), ...kept);
  }
  return {
    relation,
    winner,
    head: {
      ...won,
      members: won.members ?? (relation === 'diverged' ? null : lost.members),
      ancestors: unique(
        relation === 'diverged'
          ? [lost.sha256, ...won.ancestors, ...lost.ancestors]
          : [...won.ancestors, ...lost.ancestors],
      ).slice(0, HEAD_LIMITS.ancestors),
      backups: capped(copies, won.sha256),
    },
  };
}

export function sameHead(a: SaveHead, b: SaveHead): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
