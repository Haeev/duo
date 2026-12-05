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

/** Niveaux d'un immeuble, rez-de-chaussée compris; hauteur de corniche admise (m). */
export const CITY_LEVELS = { min: 1, max: 8 } as const;
export const CITY_CORNICE = { min: 3, max: 40 } as const;
