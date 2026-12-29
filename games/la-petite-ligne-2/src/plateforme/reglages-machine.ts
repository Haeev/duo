/**
 * Réglages de cette machine gardés d'une partie à l'autre (constat C26, ADR 0030): ils vivent dans
 * `duo.storage`, que Duo range sur le disque, et non dans le stockage de la page, qu'il efface à la
 * fin de chaque partie (ADR 0004). Chaque lecteur valide ce qu'il relit et reprend ses défauts.
 */
import type { GameStorage } from '@duo/sdk';
import type { GraphicsStorage } from '../rendu/options';

/** Le peu de stockage que lisent les réglages: celui de Duo, celui de la page, une table en test. */
export type SettingsStore = Pick<GameStorage, 'getItem' | 'setItem'>;

export interface MachineSettingsConfig {
  /** Clé des options graphiques. */
  readonly graphicsKey: string;
  /** Clés que le jeu écrivait dans la page: reprises une fois, puis retirées de la page. */
  readonly pageKeys: readonly string[];
}

export const MACHINE_SETTINGS: MachineSettingsConfig = {
  graphicsKey: 'la-petite-ligne-2.graphismes',
  pageKeys: [
    'la-petite-ligne-2.reglages',
    'la-petite-ligne-2.son',
    'la-petite-ligne-2.musique',
    'la-petite-ligne-2.rappel-course',
    'lpl2.deco.accueil-vu',
  ],
};

/**
 * Le stockage à donner à tous les réglages. Quand Duo les garde, il reprend d'abord ce que la page
 * portait encore; une clé que Duo connaît déjà n'est jamais recouverte. Un stockage qui refuse ne
 * gêne pas la partie. Quand Duo ne garde rien (version 0.4, faux hôte), le SDK lit déjà la page.
 */
export function machineStorage(
  kept: GameStorage,
  page: Pick<Storage, 'getItem' | 'removeItem'> | null,
  config: MachineSettingsConfig = MACHINE_SETTINGS,
): SettingsStore {
  if (!kept.durable || page === null) return kept;
  for (const key of config.pageKeys) {
    try {
      const old = page.getItem(key);
      if (old === null) continue;
      if (kept.getItem(key) === null) kept.setItem(key, old);
      page.removeItem(key);
    } catch {
      // Refusé: le réglage reste dans la page, ses défauts valent pour cette partie.
    }
  }
  return kept;
}

/** Mémoire des options graphiques (`loadGraphicsOptions`, `saveGraphicsOptions`) sur ce stockage. */
export function graphicsStorageOn(
  storage: SettingsStore,
  key: string = MACHINE_SETTINGS.graphicsKey,
): GraphicsStorage {
  return {
    read: () => {
      const text = storage.getItem(key);
      return text === null ? null : (JSON.parse(text) as unknown);
    },
    write: (value) => {
      storage.setItem(key, JSON.stringify(value));
    },
  };
}

/** Mouvement réduit: un seul des trois réglages suffit (Duo, l'ordinateur, le carnet du jeu). */
export function motionReduced(asked: {
  readonly duo: boolean;
  readonly system: boolean;
  readonly carnet: boolean;
}): boolean {
  return asked.duo || asked.system || asked.carnet;
}
