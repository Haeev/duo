/**
 * Vocabulaire des immeubles de ville (ADR 0027), partagé par la carte du jeu (`lieu.ts`) et la
 * fabrication des lieux (`outils/lieu/valider.ts`, lancé par Node tel quel: ce fichier n'importe
 * rien).
 */

/** Façades peintes: une variante par lot de façade, répétée par travée. */
export const FACADE_STYLES = ['pierre-blonde', 'pierre-grise', 'brique', 'enduit-ocre'] as const;
export type FacadeStyle = (typeof FACADE_STYLES)[number];

/** Toit: deux pans de tuiles (comme une maison, le défaut), zinc à faible pente, terrasse. */
export const ROOF_STYLES = ['deux-pans', 'zinc', 'terrasse'] as const;
export type RoofStyle = (typeof ROOF_STYLES)[number];

/**
 * Rangée du rez-de-chaussée: vitrines et portes d'immeuble (`commerces`, le défaut), grandes
 * baies et porte monumentale d'un édifice (siège, administration, banque), ou façade de gare:
 * arcades vitrées en plein cintre, grand porche vitré à la porte, étages sans balcons, marquise
 * de fer et de verre devant le porche et, avec une `enseigne`, fronton à horloge et nom peint.
 */
export const GROUND_STYLES = ['commerces', 'edifice', 'gare'] as const;
export type GroundStyle = (typeof GROUND_STYLES)[number];

/** Enseigne peinte d'un édifice (le nom d'une gare sur son fronton): lettres admises, longueur. */
export const SIGN_TEXT = { pattern: /^[A-Z0-9ÀÂÇÉÈÊËÎÏÔÙÛÜ' .-]{1,24}$/u, max: 24 } as const;

/**
 * Genres de commerce d'un rez-de-chaussée `commerces`, facultatifs: identifiants des devantures
 * (`src/rendu/lieu/devantures/<genre>.json`), donnés dans l'ordre aux travées marchandes de
 * chaque face. Absents: le genre se déduit du mobilier du trottoir, sinon se tire.
 */
export const SHOP_ID = /^[a-z][a-z0-9-]{0,31}$/u;
export const SHOP_LIST_MAX = 12;

/** Côtés qui donnent sur une cour: de grandes baies, sans boutique ni porte sur la rue. */
export const YARD_SIDES = ['north', 'east', 'south', 'west'] as const;

/** Niveaux d'un immeuble, rez-de-chaussée compris; hauteur de corniche admise (m). */
export const CITY_LEVELS = { min: 1, max: 10 } as const;
export const CITY_CORNICE = { min: 3, max: 40 } as const;

/**
 * Repères de ville déclarés comme l'immeuble (gabarit du plan, `base`): tour d'horloge, kiosque
 * à journaux, quai de gare ou de tram. Hauteur admise et hauteur par défaut (m).
 */
export const LANDMARK_KINDS = ['tour', 'kiosque', 'quai'] as const;
export type LandmarkKind = (typeof LANDMARK_KINDS)[number];
export const LANDMARK_HEIGHTS: Readonly<
  Record<LandmarkKind, { readonly min: number; readonly max: number; readonly defaut: number }>
> = {
  tour: { min: 20, max: 80, defaut: 50 },
  kiosque: { min: 3, max: 6, defaut: 4 },
  quai: { min: 0.2, max: 1.2, defaut: 0.55 },
};
