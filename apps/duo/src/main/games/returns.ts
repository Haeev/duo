// Retours ratés d'une version récente (ADR 0010): le joueur l'a remplacée par une plus ancienne, elle est
// revenue d'elle-même, et s'est encore abîmée. Le compte passe d'un lancement à l'autre.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import * as v from 'valibot';
import { SemverSchema, compareVersions } from '@duo/paquet';
import {
  isAbsent,
  patiently,
  removeFileSafe,
  watch,
  within,
  writeFileSafe,
} from '../data/safe-write';
import type { Journal } from '../journal';

/** Au-delà, elle ne revient plus sans que le joueur le demande. */
export const MAX_FAILED_RETURNS = 2;
const READ_PATIENCE_MS = 500;
/** Au-delà, l'écriture continue sans qu'on l'attende: Duo s'ouvre et les jeux s'installent sans elle. */
const SAVE_PATIENCE_MS = 1000;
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

  /** Lues saines au lancement: revenues la fois d'avant, elles ont tenu, et leurs échecs s'oublient. */
  async seenHealthy(
    games: Iterable<{ readonly id: string; readonly version: string }>,
  ): Promise<void> {
    let changed = false;
    for (const { id, version } of games) {
      const known = this.games.get(id);
      if (known?.back !== true || known.version !== version) continue;
      changed = this.games.delete(id);
    }
    if (changed) await this.save();
  }

  /** Version que le joueur a remplacée, et qui n'est pas revenue. */
  aside(id: string): string | null {
    const known = this.games.get(id);
    return known === undefined || known.back ? null : known.version;
  }

  /** Revenue après s'être abîmée, et pas encore relue saine à un autre lancement. */
  onTrial(id: string, version: string): boolean {
    const known = this.games.get(id);
    return known?.back === true && known.version === version;
  }

  /** Abîmée trop de fois, que le joueur l'ait déjà redemandée ou non. */
  tired(id: string): string | null {
    const known = this.games.get(id);
    return known === undefined || known.failed < MAX_FAILED_RETURNS ? null : known.version;
  }

  /** « Réessayer » a été demandé, et elle n'est pas encore revenue. */
  isWaived(id: string): boolean {
    return this.waived.has(id);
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
      const text = JSON.stringify({ schema: 1, games: Object.fromEntries(this.games) });
      const work =
        this.games.size === 0
          ? removeFileSafe(this.file)
          : writeFileSafe(this.file, text, { backup: false });
      await within(watch(work), SAVE_PATIENCE_MS);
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
