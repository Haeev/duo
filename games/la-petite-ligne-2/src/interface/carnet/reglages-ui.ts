/**
 * Réglages de la machine: leurs valeurs de départ et leur port. À part des onglets, car l'interface
 * les lit dès la première image, avant que le code du carnet arrive (`../ecrans-tardifs.ts`).
 */
import type { AssistLevel } from '../../etat/joueur';
import { DEFAULT_GRAPHICS_OPTIONS, type GraphicsOptions } from '../../rendu/options';

export type UiScale = 'normal' | 'large' | 'xlarge';

/** Réglages de la machine, hors qualité graphique (portée par le rendu). */
export interface UiSettings {
  /** Volume général, 0 à 100. */
  readonly volume: number;
  readonly needsAlways: boolean;
  readonly scale: UiScale;
  readonly reducedMotion: boolean;
  /** Barre d'outils toujours dépliée (CA-17: sinon elle se replie 3 s après le dernier changement). */
  readonly toolbarAlways: boolean;
  /** Vibration d'écran sur les gros coups (arbre qui tombe, gros poisson); coupée par `reducedMotion`. */
  readonly shake: boolean;
  /** Aide des mini-jeux de ce joueur (`simulation/aide`), envoyée à l'hôte, jamais montrée à l'autre. */
  readonly assist: AssistLevel;
}

export const DEFAULT_UI_SETTINGS: UiSettings = {
  volume: 80,
  needsAlways: false,
  scale: 'normal',
  reducedMotion: false,
  toolbarAlways: false,
  shake: true,
  assist: 'normal',
};

/** Facteur de chaque taille d'interface (police racine du carnet et du HUD). */
export const UI_SCALE_FACTOR: Readonly<Record<UiScale, number>> = {
  normal: 1,
  large: 1.08,
  xlarge: 1.15,
};

export interface SettingsLimits {
  /** Le mouvement réduit est demandé par Duo ou par l'ordinateur: le carnet n'y peut rien. */
  readonly motionImposed: boolean;
  /** Duo garde ces réglages d'une partie à l'autre (faux: Duo d'avant le pont 1.3). */
  readonly durable: boolean;
}

/**
 * Port des réglages: `graphics` et `setGraphics` sont ceux du rendu (`Renderer`); le reste
 * est tenu par l'interface (volume à brancher au SDK audio par `main.ts`).
 */
export interface SettingsPort {
  ui(): UiSettings;
  setUi(next: UiSettings): void;
  graphics(): GraphicsOptions;
  setGraphics(options: GraphicsOptions): void;
  /** Ce qui, hors du carnet, borne ces réglages; absent: rien. */
  limits?(): SettingsLimits;
}

/** Réglages tenus en mémoire; `main.ts` les garde par `onUi`. Le rendu fournit `graphics`. */
export function memorySettings(
  graphics: { get(): GraphicsOptions; set(options: GraphicsOptions): void },
  initial: UiSettings,
  onUi: (next: UiSettings) => void = () => undefined,
  limits?: () => SettingsLimits,
): SettingsPort {
  let ui = initial;
  return {
    ui: () => ui,
    setUi(next) {
      ui = next;
      onUi(next);
    },
    graphics: () => graphics.get(),
    setGraphics: (options) => {
      graphics.set(options);
    },
    ...(limits === undefined ? {} : { limits }),
  };
}

/** Réglages d'une page qui n'en branche pas (démonstration, essais): rien n'est gardé. */
export function looseSettings(): SettingsPort {
  let graphics: GraphicsOptions = DEFAULT_GRAPHICS_OPTIONS;
  return memorySettings(
    {
      get: () => graphics,
      set(next) {
        graphics = next;
      },
    },
    DEFAULT_UI_SETTINGS,
  );
}
