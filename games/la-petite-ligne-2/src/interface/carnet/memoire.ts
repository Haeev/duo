/**
 * Réglages gardés d'une séance à l'autre, sur la machine du joueur (`duo.storage`), et envoi du
 * cran d'aide à l'hôte. Ce qui est lu est validé: une valeur absente ou abîmée reprend le défaut.
 */
import * as v from 'valibot';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import { AssistLevelSchema, type AssistLevel } from '../../etat/joueur';
import type { ReadonlyWorld } from '../../etat/monde';
import { assistLevelOf } from '../../simulation/aide/index';
import type { Intent } from '../../simulation/noyau/entrees';
import { keepValidFields, type FieldSchemas } from '../../plateforme/champs-valides';
import type { UiSettings } from './lectures';

export interface SettingsMemoryTuning {
  readonly storageKey: string;
  /** Écart persistant entre le cran voulu et celui de l'hôte: on renvoie au plus toutes les N ms. */
  readonly resendMs: number;
}

export const SETTINGS_MEMORY: SettingsMemoryTuning = {
  storageKey: 'la-petite-ligne-2.reglages',
  resendMs: 1000,
};

/** Le peu de stockage dont on a besoin (`duo.storage` en jeu, une table en test). */
export interface SettingsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Le volume n'y est pas: le son le garde lui-même (`audio/reglages.ts`), en un seul exemplaire. */
const FIELDS: FieldSchemas<Omit<UiSettings, 'volume'>> = {
  needsAlways: v.boolean(),
  scale: v.picklist(['normal', 'large', 'xlarge']),
  reducedMotion: v.boolean(),
  toolbarAlways: v.boolean(),
  shake: v.boolean(),
  assist: AssistLevelSchema,
};

/** Réglages gardés, champ par champ par-dessus `fallback`: un champ abîmé ne coûte que lui-même. */
export function loadUiSettings(storage: SettingsStorage | null, fallback: UiSettings): UiSettings {
  try {
    const text = storage?.getItem(SETTINGS_MEMORY.storageKey) ?? null;
    if (text === null) return fallback;
    return { ...fallback, ...keepValidFields(FIELDS, JSON.parse(text), fallback) };
  } catch {
    // Stockage refusé ou texte abîmé: les défauts.
    return fallback;
  }
}

export function saveUiSettings(storage: SettingsStorage | null, ui: UiSettings): void {
  try {
    storage?.setItem(SETTINGS_MEMORY.storageKey, JSON.stringify({ ...ui, volume: undefined }));
  } catch {
    // Stockage plein ou refusé: le réglage vaut pour cette séance.
  }
}

/**
 * Envoi du cran d'aide: tant que l'état de l'hôte ne porte pas le cran voulu, on le redit (au
 * départ, après un changement, après une reprise de partie), au plus toutes les `resendMs`.
 */
export function createAssistSync(tuning: SettingsMemoryTuning = SETTINGS_MEMORY): {
  frame(nowMs: number, world: ReadonlyWorld, me: PlayerIndex, wanted: AssistLevel): Intent | null;
} {
  let sent: AssistLevel | null = null;
  let sentAt = Number.NEGATIVE_INFINITY;
  return {
    frame(nowMs, world, me, wanted) {
      if (assistLevelOf(world, me) === wanted) return null;
      if (sent === wanted && nowMs - sentAt < tuning.resendMs) return null;
      sent = wanted;
      sentAt = nowMs;
      return { type: 'set_assist', level: wanted };
    },
  };
}
