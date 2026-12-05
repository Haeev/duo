/**
 * Onomatopées dessinées au-dessus de la tête des habitants (`couche.ts`). Le déclencheur est déjà
 * dans l'état partagé: la simulation pose `emote` sur l'habitant (`habitants/presence.ts`,
 * réaction « dirty » quand un joueur sent mauvais, au palier `VILLAGERS.dirtyTiers`) pendant
 * `VILLAGERS.emoteSeconds`. Ajouter une onomatopée dessinée, c'est ajouter une ligne ici.
 * Budget de la machine de référence (Intel UHD): un seul lot de quads, un appel de dessin.
 */
import { SLATE_SETTINGS } from '../lieu/reglages-ardoises';

export interface EmoteSign {
  /** Lettrage dessiné dans la texture (bible artistique, onomatopées). */
  readonly text: string;
  /** Penchée, en radians. */
  readonly tilt: number;
}

/** Identifiant d'émotion de l'habitant vers son signe. */
export const EMOTE_SIGNS: Readonly<Record<string, EmoteSign>> = {
  smell: { text: 'pff', tilt: -0.12 },
};

export interface SignSettings {
  /** Hauteur du quad (m); sa largeur est le double (texture 2:1). */
  readonly size: number;
  /** Hauteur du centre au-dessus du sol (m): la tête d'un adulte (1,7 m) plus un peu d'air. */
  readonly height: number;
  /** Plafond de signes en même temps (un seul lot). */
  readonly max: number;
  /** Apparition (jaillit) et disparition (s), de la bible artistique. */
  readonly popSeconds: number;
  readonly fadeSeconds: number;
  readonly inkColor: string;
  readonly fillColor: string;
  /** Police embarquée (Grandstander, celle des ardoises) et repli si elle manque. */
  readonly font: { readonly family: string; readonly fallback: string; readonly weight: number };
  /** Corps du lettrage dans la texture (points), et penchée. */
  readonly fontSize: number;
  /** Ordre de dessin, après le retour des gestes (9). */
  readonly renderOrder: number;
}

export const SIGN_SETTINGS: SignSettings = {
  size: 1.0,
  height: 2.35,
  max: 6,
  popSeconds: 0.18,
  fadeSeconds: 0.25,
  inkColor: '#231a17',
  fillColor: '#f3ecd8',
  font: { family: SLATE_SETTINGS.font.family, fallback: 'cursive', weight: 900 },
  fontSize: 62,
  renderOrder: 10,
};
