/**
 * Réglages des immeubles de ville (ADR 0027, décision C: façades plates, fenêtres peintes). Un
 * bâtiment du plan qui porte un gabarit `immeuble` (champ `form` de la carte) est dessiné ainsi:
 * chaque face est coupée en lots de façade (un immeuble de rapport chacun, à la largeur d'une
 * parcelle de ville), chaque lot est un seul quadrilatère peint, répété par travée et par étage.
 * Le relief se limite à ce qui dépasse: corniche, bandeau du rez-de-chaussée, acrotère. Valeurs de
 * rendu seulement, réglables par le directeur artistique; les couleurs sont celles du nuancier de
 * la bible (`nuancier-v02.json`, `lieux.hautefonte`), ton clair (celui que la lumière assombrit).
 */
import type { FacadeStyle } from '../../donnees/schemas/immeubles';

/** Une variante de façade: teintes et proportions de sa travée, peintes dans l'atlas. */
export interface FacadeLook {
  /** Largeur visée d'une travée (m): le lot en compte un nombre entier, la plus proche possible. */
  readonly bay: number;
  /** Mur, encadrements et bandeaux, trait encré. */
  readonly wall: string;
  readonly trim: string;
  readonly line: string;
  /** Vitre de jour, volets (`null`: pas de volets), boiserie des portes. */
  readonly glass: string;
  readonly shutter: string | null;
  readonly wood: string;
  /** Bandeau d'enseigne au-dessus des vitrines. */
  readonly sign: string;
  /** Joints peints du mur: assises de pierre, rangs de brique, ou rien (enduit). */
  readonly joints: 'assises' | 'briques' | 'aucun';
  /** Fenêtre d'étage (m): largeur, hauteur, appui au-dessus du plancher. */
  readonly window: { readonly width: number; readonly height: number; readonly sill: number };
}

export const FACADE_LOOKS: Readonly<Record<FacadeStyle, FacadeLook>> = {
  'pierre-blonde': {
    bay: 3.6,
    wall: '#EADDBE',
    trim: '#F4EAD2',
    line: '#5A4E3E',
    glass: '#5F7B88',
    shutter: '#5E8A72',
    wood: '#6B4A33',
    sign: '#3F6453',
    joints: 'assises',
    window: { width: 1.25, height: 2.15, sill: 0.8 },
  },
  'pierre-grise': {
    bay: 3.3,
    wall: '#D8D3C7',
    trim: '#ECE8DE',
    line: '#4E4A44',
    glass: '#566E7C',
    shutter: null,
    wood: '#4F3B2E',
    sign: '#D4A33E',
    joints: 'assises',
    window: { width: 1.15, height: 2.05, sill: 0.85 },
  },
  brique: {
    bay: 3.4,
    wall: '#C67A5E',
    trim: '#EADDBE',
    line: '#4A2C24',
    glass: '#5A707A',
    shutter: '#8C99A3',
    wood: '#3F6453',
    sign: '#C5443D',
    joints: 'briques',
    window: { width: 1.2, height: 2.0, sill: 0.85 },
  },
  'enduit-ocre': {
    bay: 3.8,
    wall: '#E4C894',
    trim: '#F2E4C4',
    line: '#5B4630',
    glass: '#617A84',
    shutter: '#A35A44',
    wood: '#5E3F2C',
    sign: '#5E8A72',
    joints: 'aucun',
    window: { width: 1.3, height: 2.2, sill: 0.8 },
  },
};

export const CITY_SETTINGS = {
  /** Hauteur du rez-de-chaussée commercial (m), `10-ressenti-metropole.md` 1.1. */
  groundFloor: 4.2,
  /** Hauteur d'étage admise (m): au-delà, le gabarit est incohérent et l'étage est borné. */
  floorRange: [2.6, 5.2] as const,
  /** Lot de façade: largeur visée et plus petite largeur (m); une face plus courte fait un lot. */
  lot: { target: 14, min: 8 },
  /** Part des travées du rez-de-chaussée en porte d'immeuble (les autres en vitrines). */
  entryShare: 0.18,
  /** Corniche en saillie (m), au sommet de chaque face. */
  cornice: { height: 0.55, depth: 0.4, color: '#F2E8D2' },
  /** Bandeau en saillie au-dessus du rez-de-chaussée (m). */
  band: { height: 0.24, depth: 0.14 },
  /** Toit de zinc à faible pente: faîtage en part du petit côté, borné (m), débord, teinte. */
  zinc: { ridgeShare: 0.12, ridgeMax: 3.2, overhang: 0.45, color: '#8C99A3' },
  /** Toit-terrasse: dalle et acrotère (m). */
  terrace: { parapet: 0.9, thickness: 0.3, color: '#BDB5A8', parapetColor: '#CDBB96' },
  /** Part des fenêtres allumées en pleine nuit (elles s'allument une à une avec l'ambiance). */
  litShare: 0.55,
  /** Atlas peint: côté d'une case (points), une colonne par variante, quatre rangées. */
  atlas: { cell: 320 },
} as const;

export type CitySettings = typeof CITY_SETTINGS;

/** Rangées de l'atlas: vitrine, porte, étage courant, premier étage (balcon filant). */
export const FACADE_ROWS = { shop: 0, entry: 1, floor: 2, balcony: 3 } as const;
export const FACADE_ROW_COUNT = 4;

/** Ordre des variantes dans l'atlas (une colonne chacune). */
export const FACADE_ORDER: readonly FacadeStyle[] = Object.keys(FACADE_LOOKS) as FacadeStyle[];
