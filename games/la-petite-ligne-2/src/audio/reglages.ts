/**
 * Réglages du joueur: un volume par catégorie, un volume général et la coupure. Le volume général
 * de la plateforme (SDK) s'applique par-dessus; ceux-ci sont propres au jeu (onglet des réglages).
 */
import * as v from 'valibot';
import { keepValidFields, type FieldSchemas } from '../plateforme/champs-valides';
import type { Category, Tuning } from './schemas';

const Level = v.pipe(v.number(), v.minValue(0), v.maxValue(1));
const FIELDS = {
  master: Level,
  effects: Level,
  interface: Level,
  babble: Level,
  ambience: Level,
  muted: v.boolean(),
} satisfies FieldSchemas<Record<string, unknown>>;
export type AudioSettings = {
  readonly [K in keyof typeof FIELDS]: v.InferOutput<(typeof FIELDS)[K]>;
};

export function defaultSettings(tuning: Tuning): AudioSettings {
  return { ...tuning.defaults, muted: false };
}

export function categoryGain(settings: AudioSettings, category: Category): number {
  return settings.muted ? 0 : settings.master * settings[category];
}

/** Lit les réglages enregistrés; un champ absent ou abîmé reprend son défaut, les autres restent. */
export function loadSettings(
  tuning: Tuning,
  storage: Pick<Storage, 'getItem'> | null,
): AudioSettings {
  const fallback = defaultSettings(tuning);
  if (storage === null) return fallback;
  try {
    const text = storage.getItem(tuning.storageKey);
    if (text === null) return fallback;
    return keepValidFields<AudioSettings>(FIELDS, JSON.parse(text) as unknown, fallback);
  } catch {
    return fallback;
  }
}

export function saveSettings(
  tuning: Tuning,
  storage: Pick<Storage, 'setItem'> | null,
  settings: AudioSettings,
): void {
  try {
    storage?.setItem(tuning.storageKey, JSON.stringify(settings));
  } catch {
    // Stockage plein ou refusé: les réglages valent pour la séance seulement.
  }
}
