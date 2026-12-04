/**
 * Limites de sol adoucies (rendu encré des grands lieux): quels couples de natures de sol ont une
 * frontière lissée, et de combien elle peut s'écarter de la grille. Affaire d'affichage
 * seulement: collisions et cases franchissables restent celles de la grille, c'est pourquoi
 * l'écart est borné (`reach` + `ragged`, une trentaine de centimètres).
 *
 * Ajouter un couple à lisser: une entrée dans `pairs` (recette dans le README du dossier).
 */

/**
 * Sélecteur d'une nature de sol: son nom (`chemin`), `surface:<surface>` pour toutes les natures
 * de cette surface (`surface:herbe`), ou `*` pour toute nature au bord souple.
 */
export type EdgeSelector = string;

/** Un couple de natures dont la frontière commune est lissée (dans les deux sens). */
export interface EdgePair {
  readonly pourquoi: string;
  readonly a: readonly EdgeSelector[];
  readonly b: readonly EdgeSelector[];
}

/** Réglages des limites de sol adoucies (un lieu d'essai peut en passer d'autres). */
export interface EdgeSettings {
  /**
   * Couples lissés. Une frontière qui n'est dans aucun couple reste sur la grille, et un sol au
   * bord `rigide` (dallage, quai, rue, emprise de bâtiment: `reglages-relief.ts`) garde toujours
   * ses bords droits.
   */
  readonly pairs: readonly EdgePair[];
  /** Natures au bord souple qui gardent pourtant leurs bords droits. */
  readonly straight: readonly string[];
  /**
   * Écart maximal (m) entre la frontière lissée et la grille, ondulation comprise (moins d'une
   * demi-case). Le nuanceur y ajoute le tremblé du trait: `ragged` (m) au plus sur chaque axe.
   * Au pire, `reach + ragged x 1,41`: 0,32 m.
   */
  readonly reach: number;
  readonly ragged: number;
  /** Noeuds du treillis par mètre (1 à 4): à 2, un coin de case s'arrondit au lieu de se couper. */
  readonly steps: number;
  /** Passes de lissage: chaque noeud de frontière va vers le milieu de ses deux voisins. */
  readonly passes: number;
  /**
   * Le noeud ne va vers ce milieu qu'en travers de la frontière, sans glisser le long d'elle:
   * tout son écart sert à redresser un escalier (chemins lissés). Absent: librement.
   */
  readonly across?: boolean;
  /**
   * Plus petit jacobien admis du point lu (0 à 1): là où deux noeuds voisins bougent trop
   * différemment, le sol se replierait (une bande montrée deux fois, à l'envers); leurs écarts
   * sont réduits jusqu'à ce seuil. Absent: aucun contrôle (écarts assez petits pour ne jamais
   * replier).
   */
  readonly unfold?: number;
  /**
   * Ondulations tirées de la place, de la plus lente à la plus serrée: écart (m) et pas du bruit
   * (m). Une frontière droite ne l'est jamais tout à fait. Puis `finish` passes de lissage lui
   * rendent sa rondeur.
   */
  readonly waves: readonly { readonly height: number; readonly span: number }[];
  readonly finish: number;
  /** Part du décalage reprise par les noeuds voisins de la frontière, puis par les suivants. */
  readonly carry: readonly number[];
  /** Pleine échelle du décalage rangé sur un octet (m): au moins `reach`. */
  readonly span: number;
}

/**
 * Pleine échelle (m) d'un octet de la texture du décalage que lit la teinte du sol: limites
 * adoucies (`EDGE_SETTINGS`) plus chemins lissés (`PATH_EDGES`), qui ne bougent jamais le même
 * noeud et s'en tiennent chacun à moins d'une demi-case de la grille.
 */
export const GROUND_SHIFT_SPAN = 0.5;

/** Chemins lissés: un second champ de limites, pour le seul bord des chemins de terre. */
export interface PathEdges {
  readonly pourquoi: string;
  /** Natures des chemins: leur bord n'est plus dans le champ des limites adoucies, mais ici. */
  readonly natures: readonly string[];
  /** Rien ne bouge à moins de tant de cases de l'eau (la rive y a son propre lissage). */
  readonly waterGap: number;
  /** Réglages du champ; ses couples sont ceux des chemins (`natures`) et des sols qui les bordent. */
  readonly settings: EdgeSettings;
}

export const PATH_EDGES: PathEdges = {
  pourquoi:
    'un chemin de terre en biais suit le pas des gens, pas les marches de la grille (revue n° 2 du 2026-12-04, défaut N4): son bord, relief et teinte, est un fil tendu à 45 cm au plus des cases, assez pour effacer des marches d’un mètre; on ne marche toujours que sur les cases',
  natures: ['chemin', 'sentier'],
  waterGap: 1,
  settings: {
    pairs: [
      {
        pourquoi: 'le bord d’un chemin de terre, contre le pré ou une cour',
        a: ['chemin', 'sentier'],
        b: ['surface:herbe', 'surface:terre', 'surface:sable', 'surface:gravier'],
      },
    ],
    straight: ['voie'],
    reach: 0.45,
    ragged: 0.08,
    steps: 2,
    // Un palier de 6 m entre deux marches: 12 noeuds, le fil ne se tend qu'en quelques centaines
    // de passes (quelques millisecondes à l'ouverture du lieu).
    passes: 600,
    across: true,
    unfold: 0.25,
    waves: [{ height: 0.12, span: 1.5 }],
    finish: 2,
    carry: [0.9, 0.6, 0.3],
    span: 0.5,
  },
};

export const EDGE_SETTINGS: EdgeSettings = {
  pairs: [
    {
      pourquoi: 'une berge est rongée par le courant: ni angle droit ni marche',
      a: ['surface:eau'],
      b: ['*'],
    },
    {
      pourquoi:
        'un chemin, une cour de terre, une grève de galets: leur bord s’use et mord sur l’herbe',
      a: ['surface:terre', 'surface:sable', 'surface:gravier'],
      b: ['surface:herbe', 'surface:terre', 'surface:sable', 'surface:gravier'],
    },
    {
      pourquoi: 'deux herbes (pré, friche, lisière) se mêlent sans ligne tirée au cordeau',
      a: ['surface:herbe'],
      b: ['surface:herbe'],
    },
  ],
  // La voie: un lit de ballast réglé, parallèle aux rails.
  straight: ['voie'],
  reach: 0.21,
  ragged: 0.08,
  steps: 2,
  passes: 40,
  waves: [{ height: 0.17, span: 1.5 }],
  finish: 1,
  carry: [0.9, 0.6, 0.3],
  span: 0.3,
};
