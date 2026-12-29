// Données propres à cette machine (ADR 0009, points 1 et 2): identifiant,
// profil, réglages. Chaque fichier porte un champ `schema` et passe par son
// schéma Valibot à la lecture.
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile } from 'node:fs/promises';
import path from 'node:path';
import * as v from 'valibot';
import { PLAYER_COLORS } from '../../shared/players';
import { checkPseudo } from '../../shared/pseudo';
import type { Profile, Settings } from '../../shared/state';
import { readJsonSafe, writeJsonSafe, type JsonRead, sharedPatience, within } from './safe-write';
import { SaveHeadSchema } from './save-head';

export const DATA_FORMAT = 1;

const FormatSchema = v.object({ schema: v.literal(1), format: v.number() });

const MachineSchema = v.object({
  schema: v.literal(1),
  machineId: v.pipe(v.string(), v.uuid()),
});

export const PseudoSchema = v.pipe(
  v.string(),
  v.check((value) => checkPseudo(value).ok, 'pseudo refusé'),
  v.transform((value) => value.normalize('NFC').trim()),
);

export const ProfileSchema = v.object({
  pseudo: PseudoSchema,
  color: v.picklist(PLAYER_COLORS),
});

const ProfileFileSchema = v.object({ schema: v.literal(1), ...ProfileSchema.entries });

export const SettingsSchema = v.object({
  reducedMotion: v.nullable(v.boolean()),
  uiScale: v.picklist([1, 1.25, 1.5]),
});

const WriteCauseSchema = v.nullable(
  v.picklist(['disk-full', 'locked', 'stuck', 'too-large', 'other']),
);

const UnsavedEndSchema = v.object({
  matchId: v.pipe(v.string(), v.maxLength(64)),
  gameId: v.pipe(v.string(), v.maxLength(64)),
  gameName: v.pipe(v.string(), v.maxLength(200)),
  where: v.picklist(['here', 'there']),
  /** `pending`: Duo s'est fermé avant de connaître l'issue. */
  fate: v.picklist(['pending', 'lost']),
  cause: WriteCauseSchema,
  lastSavedAt: v.nullable(v.number()),
  /** Arrêt brutal, constaté au lancement suivant. */
  sudden: v.optional(v.boolean(), false),
  /** `pending`, hôte: révision en vigueur à la fermeture; une autre, ensuite, prouve l'écriture. */
  head: v.optional(v.nullable(v.string()), null),
});

export type UnsavedEnd = v.InferOutput<typeof UnsavedEndSchema>;

const StrandedSchema = v.object({ head: SaveHeadSchema, other: v.boolean() });
type StrandedEntry = v.InferOutput<typeof StrandedSchema>;

const SettingsFileSchema = v.object({
  schema: v.literal(1),
  ...SettingsSchema.entries,
  networkAccepted: v.boolean(),
  setupDone: v.boolean(),
  fullscreen: v.boolean(),
  /** Version de chaque jeu à la dernière ouverture de son salon (pastille « Nouveau »). */
  seenGameVersions: v.optional(
    v.record(v.pipe(v.string(), v.maxLength(64)), v.pipe(v.string(), v.maxLength(32))),
    {},
  ),
  /** Fin de soirée dont la sauvegarde a échoué (ou n'était pas finie), tant qu'elle n'est pas lue. */
  unsavedEnd: v.optional(v.nullable(UnsavedEndSchema), null),
  /**
   * Hôte: dernière fin perdue, à redire à l'invité qui avait quitté avant de l'apprendre. Survit à la
   * lecture faite ici.
   */
  lastLostExit: v.optional(
    v.nullable(
      v.object({
        matchId: v.pipe(v.string(), v.maxLength(64)),
        gameId: v.optional(v.pipe(v.string(), v.maxLength(64)), ''),
        sudden: v.optional(v.boolean(), false),
        cause: WriteCauseSchema,
        lastSavedAt: v.nullable(v.number()),
      }),
    ),
    null,
  ),
  /** Sauvegardes retrouvées que l'hôte a choisi de laisser, par jeu (empreintes). */
  keptOver: v.optional(
    v.record(v.pipe(v.string(), v.maxLength(64)), v.array(v.pipe(v.string(), v.maxLength(64)))),
    {},
  ),
  /**
   * Partie commune qui n'est jamais arrivée ici, et que l'autre ordinateur a mise de côté
   * pour celle d'un autre duo: celui qui héberge ensuite doit le lire, même Duo relancé.
   * Clé: jeu et ordinateur d'en face.
   */
  strandedSaves: v.fallback(
    v.optional(
      v.pipe(
        v.record(v.string(), v.unknown()),
        // Un simple rappel: une entrée illisible s'écarte seule, sans les autres ni les réglages.
        v.transform((entries): Record<string, StrandedEntry> => {
          const kept: Record<string, StrandedEntry> = {};
          for (const [key, value] of Object.entries(entries)) {
            const read = v.safeParse(StrandedSchema, value);
            if (read.success && key.length <= 128) kept[key] = read.output;
          }
          return kept;
        }),
      ),
      {},
    ),
    {},
  ),
  /** Dernière partie mise de côté par Duo que le salon de chaque jeu a dite (son rang, `at`). */
  seenConflicts: v.optional(
    v.record(v.pipe(v.string(), v.maxLength(64)), v.pipe(v.number(), v.minValue(0))),
    {},
  ),
});

export type SettingsFile = v.InferOutput<typeof SettingsFileSchema>;

export const DEFAULT_SETTINGS: SettingsFile = {
  schema: 1,
  reducedMotion: null,
  uiScale: 1,
  networkAccepted: false,
  setupDone: false,
  fullscreen: false,
  seenGameVersions: {},
  seenConflicts: {},
  unsavedEnd: null,
  lastLostExit: null,
  keptOver: {},
  strandedSaves: {},
};

export interface MachineData {
  readonly machineId: string;
  readonly profile: Profile | null;
  readonly settings: SettingsFile;
  /** Fichiers abîmés mis à part pendant la lecture (M-20, journalisé). */
  readonly recovered: readonly string[];
}

export interface DataProblem {
  readonly kind: 'format-too-new';
  readonly format: number;
}

/**
 * L'antivirus de Windows tient volontiers ces fichiers au lancement, l'un après l'autre. Sans eux Duo
 * ne démarre pas: une seule attente pour tous, au-delà de laquelle l'erreur remonte, disque muet
 * compris. Rien n'est tiré à neuf.
 */
export const START_LIMIT_MS = 15_000;

export class MachineStore {
  constructor(private readonly dir: string) {}

  private file(name: string): string {
    return path.join(this.dir, name);
  }

  /** Lit tout au démarrage; crée ce qui manque. */
  load(limitMs = START_LIMIT_MS): Promise<MachineData | DataProblem> {
    // Un peu avant la limite: un fichier tenu garde sa vraie raison, un disque muet a la sienne.
    return within(this.read(sharedPatience(limitMs * 0.95)), limitMs);
  }

  private async read(patience: () => number): Promise<MachineData | DataProblem> {
    const readAtStart = <T>(
      file: string,
      schema: v.GenericSchema<unknown, T>,
    ): Promise<JsonRead<T>> => readJsonSafe(file, schema, new Date(), undefined, patience());
    const recovered: string[] = [];
    const format = await readAtStart(this.file('format.json'), FormatSchema);
    if (format.status === 'ok' && format.value.format > DATA_FORMAT) {
      return { kind: 'format-too-new', format: format.value.format };
    }
    if (format.status !== 'ok') {
      await writeJsonSafe(this.file('format.json'), { schema: 1, format: DATA_FORMAT });
    }

    const machine = await readAtStart(this.file('machine.json'), MachineSchema);
    let machineId: string;
    if (machine.status === 'ok') {
      machineId = machine.value.machineId;
      // Écrit une seule fois, il n'aurait jamais de copie: perdu, les parties d'ici deviendraient
      // celles d'« un autre ordinateur ».
      await copyFile(
        this.file('machine.json'),
        this.file('machine.json.bak'),
        constants.COPYFILE_EXCL,
      ).catch(() => undefined);
    } else {
      if (machine.status === 'invalid' && machine.quarantined !== null) {
        recovered.push(machine.quarantined);
      }
      machineId = randomUUID();
      for (let copy = 0; copy < 2; copy += 1)
        await writeJsonSafe(this.file('machine.json'), { schema: 1, machineId });
    }

    const profileRead = await readAtStart(this.file('profile.json'), ProfileFileSchema);
    let profile: Profile | null = null;
    if (profileRead.status === 'ok') {
      profile = { pseudo: profileRead.value.pseudo, color: profileRead.value.color };
    } else if (profileRead.status === 'invalid' && profileRead.quarantined !== null) {
      recovered.push(profileRead.quarantined);
    }

    const settingsRead = await readAtStart(this.file('settings.json'), SettingsFileSchema);
    let settings = DEFAULT_SETTINGS;
    if (settingsRead.status === 'ok') {
      settings = settingsRead.value;
    } else if (settingsRead.status === 'invalid' && settingsRead.quarantined !== null) {
      recovered.push(settingsRead.quarantined);
    }

    return { machineId, profile, settings, recovered };
  }

  async saveProfile(profile: Profile): Promise<void> {
    await writeJsonSafe(this.file('profile.json'), { schema: 1, ...profile });
  }

  async saveSettings(settings: SettingsFile): Promise<void> {
    await writeJsonSafe(this.file('settings.json'), settings);
  }
}

export function publicSettings(settings: SettingsFile): Settings {
  return { reducedMotion: settings.reducedMotion, uiScale: settings.uiScale };
}
