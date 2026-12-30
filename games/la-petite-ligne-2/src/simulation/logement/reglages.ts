// Le jeu livré n'en garde que les champs de `POSE_RULES` (`outils/notes-de-production.ts`): en lire
// un de plus demande de l'y ajouter (`tests/pose-embarquee.test.ts` le dit).
import reglesPose from '../../../donnees-src/pose/regles.json';

/**
 * Réglages du logement et du mode déco, typés et réunis ici pour le game designer. Ils migreront
 * dans `donnees/commun/reglages.json` quand L0 aura ajouté la section, sans changer les systèmes.
 */
export interface HousingTuning {
  /** Pas de la grille de pose (m): la position d'un meuble s'aimante à ce pas. */
  readonly gridStep: number;
  /** Profondeur (m) de la bande laissée libre devant la case d'arrivée d'une porte (`doorKeepClear` de `pose.ts`): le mètre du contrôle de cohérence (`portes.degagement` de `donnees-src/pose/regles.json`), lu à la même source. */
  readonly doorClearance: number;
  /** Distance (m) à la pièce pour y apporter, payer ou travailler. */
  readonly reach: number;
  /** Pas (m) du contrôle d'un trajet droit (`clearPath`): plus fin que le rayon du corps. */
  readonly pathStep: number;
  /** Vitesse du travail à deux (1 = un joueur seul). */
  readonly duoWorkRate: number;
  /** Au-delà de cette vitesse au sol (m/s), le joueur a quitté le chantier. */
  readonly workStopSpeed: number;
  /** Clip joué pendant le travail. */
  readonly workClip: string;
  /** Durée au bout de laquelle le geste de travail se lève de lui-même (s); il se lève avant, dès que le travail cesse. */
  readonly workGestureSeconds: number;
  /** Place de travail devant un chantier (`workStand` de `chantier.ts`). */
  readonly workStand: {
    /**
     * Distance (m) du centre de l'objet, le long de sa façade, par défaut (la brique peut la
     * changer). 0,45 devant l'ardoise sur chevalet: le marteau frappe le cadre au lieu de passer
     * entre les montants; le corps mord sur l'emprise, qu'il quitte sans peine (`moveBody`).
     */
    readonly distance: number;
    /**
     * Décalage de côté (m) de chacun quand les deux travaillent au même chantier. 0,19: le corps
     * (rayon 0,3) reste dans la largeur d'une case, sans mordre la cuisinière ou le lit voisins.
     */
    readonly side: number;
    /** Marge (m) entre le corps et l'emprise au point d'abord. */
    readonly margin: number;
    /** Vitesse (m/s) à laquelle on rejoint la place de travail. */
    readonly approachSpeed: number;
    /** Écart (m) au point d'abord et à la place, en dessous duquel on y est. */
    readonly tolerance: number;
  };
  readonly comfort: {
    /** Confort par pièce restaurée. */
    readonly perRoom: number;
    /** Confort d'un meuble posable sans section `deco`. */
    readonly defaultProp: number;
    /** Exemplaires d'un même meuble comptés en entier; les suivants comptent pour moitié. */
    readonly fullCopies: number;
    /** Seuils des paliers 1, 2, 3...: le palier 0 est la maison nue, jamais une faute. */
    readonly tiers: readonly number[];
    /**
     * Points de sommeil par minute en plus, par palier, à la sieste dans un lit du logement. Avec les
     * 6 points de base, le dernier palier atteint 10: le haut de la plage du cahier (4.4).
     */
    readonly napBonusPerLevel: number;
  };
  /** Cadence d'envoi du meuble en main pendant le glissé (ms): l'autre voit le geste. */
  readonly dragSendMs: number;
  /**
   * Appui au mur des familles de pose (`support: back`, `side`, `wall`, `against`), jugé sur les
   * murs de la carte. Mêmes valeurs que le contrôle de cohérence (`donnees-src/pose/regles.json`,
   * `appui`): un côté tient au mur quand la part `coverage` de sa longueur le touche.
   */
  readonly support: {
    readonly coverage: number;
    /** Distance (m) derrière le bord où l'on cherche le mur ou le meuble d'appui. */
    readonly probe: number;
    /** Pas (m) des points relevés le long du bord. */
    readonly sample: number;
  };
  /**
   * Siège qui se tourne seul vers la table voisine à la pose (`faces` des familles de pose): le
   * recouvrement minimal (m) le long du côté pour parler d'un vrai vis-à-vis, le même que le
   * contrôle de cohérence de l'Atelier (`VIS_A_VIS` de `outils/lieu/coherence.ts`).
   */
  readonly facing: { readonly minOverlap: number };
  /**
   * Fonctions de pièce des familles (`rooms`, `donnees-src/pose/fonctions.json`) que prend une pièce
   * de logement, d'après ce qu'elle permet d'installer (`unlocks`). `everyRoom`: celles de toute
   * pièce; `garden`: celles du jardin. Une famille sans `rooms` va partout.
   */
  readonly roomFunctions: {
    readonly byUnlock: Readonly<Record<'sleep' | 'cook' | 'wash' | 'store', readonly string[]>>;
    readonly everyRoom: readonly string[];
    readonly garden: readonly string[];
  };
}

export const HOUSING_TUNING: HousingTuning = {
  gridStep: 0.5,
  doorClearance: reglesPose.portes.degagement,
  reach: 2,
  pathStep: 0.25,
  duoWorkRate: 2.5,
  workStopSpeed: 0.2,
  workClip: 'hammer',
  workGestureSeconds: 600,
  workStand: { distance: 0.45, side: 0.19, margin: 0.02, approachSpeed: 2.5, tolerance: 0.02 },
  comfort: {
    perRoom: 2,
    defaultProp: 1,
    fullCopies: 2,
    tiers: [8, 18, 32, 50],
    napBonusPerLevel: 1,
  },
  dragSendMs: 100,
  support: { coverage: 0.5, probe: 0.1, sample: 0.25 },
  facing: { minOverlap: 0.2 },
  roomFunctions: {
    // Une pièce où l'on range sert aussi d'atelier (l'établi de la maison du garde y va).
    byUnlock: { sleep: ['chambre'], cook: ['cuisine'], wash: ['salle-d-eau'], store: ['atelier'] },
    everyRoom: ['libre'],
    garden: ['dehors'],
  },
};
