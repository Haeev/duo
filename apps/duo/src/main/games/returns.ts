// Retours ratés d'une version récente (ADR 0010): le joueur l'a remplacée par une plus ancienne, elle est
// revenue d'elle-même, et s'est encore abîmée. Le compte passe d'un lancement à l'autre.
import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import * as v from 'valibot';
import { SemverSchema, compareVersions } from '@duo/paquet';
import { isAbsent, patiently, writeFileSafe } from '../data/safe-write';
import type { Journal } from '../journal';

/** Au-delà, elle ne revient plus sans que le joueur le demande. */
export const MAX_FAILED_RETURNS = 2;
const READ_PATIENCE_MS = 500;
/** Commence par un point: la bibliothèque n'y cherche pas de jeu. */
export const RETURNS_FILE = '.retours.json';

const ReturnSchema = v.object({
  /** Version récente, remplacée au choix du joueur. */
  version: SemverSchema,
  failed: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(1_000_000)),
  /** Remise en place depuis: abîmée de nouveau, ce retour-là sera raté. */
  back: v.boolean(),
});
type Return = v.InferOutput<typeof ReturnSchema>;
const FileSchema = v.object({
  schema: v.literal(1),
  games: v.record(v.pipe(v.string(), v.maxLength(100)), ReturnSchema),
});

export class ReturnLog {
  private readonly file: string;
  private games = new Map<string, Return>();
  /** « Réessayer »: la suivante a sa chance, quel que soit le compte. */
  private readonly waived = new Set<string>();

  constructor(
    gamesDir: string,
    private readonly journal: Journal,
  ) {
    this.file = path.join(gamesDir, RETURNS_FILE);
  }

  /** Au lancement. Absent ou illisible: aucun retour raté, jamais une erreur. */
  async load(): Promise<void> {
    try {
      const { file } = this;
      const text = await patiently(`texte ${file}`, () => readFile(file, 'utf8'), READ_PATIENCE_MS);
      this.games = new Map(Object.entries(v.parse(FileSchema, JSON.parse(text)).games));
    } catch (error) {
      if (!isAbsent(error)) this.warn('returns-unreadable', error);
    }
  }

  /** Le joueur remplace `broken`, abîmée, par une plus ancienne. */
  async replaced(id: string, broken: string): Promise<void> {
    const known = this.games.get(id);
    const failed = known?.version === broken ? known.failed + (known.back ? 1 : 0) : 0;
    this.waived.delete(id);
    this.games.set(id, { version: broken, failed, back: false });
    await this.save();
  }

  /** Une version vient d'être posée: la récente est de retour, ou dépassée. */
  async placed(id: string, version: string): Promise<void> {
    const known = this.games.get(id);
    if (known === undefined) return;
    const order = compareVersions(version, known.version);
    if (order < 0 || (order === 0 && known.back)) return;
    if (order > 0) this.games.delete(id);
    else this.games.set(id, { ...known, back: true });
    await this.save();
  }

  /** Lue saine au lancement: revenue la fois d'avant, elle a tenu, et ses échecs s'oublient. */
  async seenHealthy(id: string, version: string): Promise<void> {
    const known = this.games.get(id);
    if (known?.back !== true || known.version !== version) return;
    this.games.delete(id);
    await this.save();
  }

  /** Version qui attend « Réessayer »; `null`: rien n'attend. */
  parked(id: string): string | null {
    const known = this.games.get(id);
    return known === undefined || known.failed < MAX_FAILED_RETURNS || this.waived.has(id)
      ? null
      : known.version;
  }

  waive(): void {
    for (const id of this.games.keys()) this.waived.add(id);
  }

  private async save(): Promise<void> {
    try {
      if (this.games.size === 0) await rm(this.file, { force: true });
      else
        await writeFileSafe(
          this.file,
          JSON.stringify({ schema: 1, games: Object.fromEntries(this.games) }),
          { backup: false },
        );
    } catch (error) {
      // Le compte de cette séance reste en mémoire: seul le lancement suivant l'oubliera.
      this.warn('returns-not-written', error);
    }
  }

  private warn(event: string, error: unknown): void {
    this.journal.write('warn', 'games', event, {
      message: error instanceof Error ? error.message : String(error),
    });
  }
}
