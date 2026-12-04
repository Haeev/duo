/** Réglages de l'interface du mode déco (maquette 4.1), typés et réunis ici. */
export interface DecoUiSettings {
  /** Au-delà de ce déplacement (px) bouton tenu, un clic devient un glisser: le lâcher pose. */
  readonly dragPixels: number;
  /** Panneau d'inventaire à gauche (px CSS) et marges gardées libres autour de la pièce (px). */
  readonly panelWidth: number;
  readonly framePadding: { readonly top: number; readonly right: number; readonly bottom: number };
  /**
   * Hauteurs de visée (m) des meubles qui ne sont pas au sol: un cadre au mur se pointe entre ces
   * hauteurs, un objet posé sur un meuble entre celles-ci. Au sol: la hauteur de son modèle.
   */
  readonly pickHeights: {
    readonly wall: readonly [number, number];
    readonly top: readonly [number, number];
    readonly floorDefault: number;
  };
  /** Une saisie sans réponse de l'hôte au bout de ce délai (ms) est abandonnée (refusée chez lui). */
  readonly pendingMs: number;
  /** Hauteur (m) au-dessus du bord arrière d'un meuble où s'accroche son étiquette. */
  readonly tagHeight: number;
  /** Durée (ms) d'un avis passager dans la bulle (meuble tenu par l'autre, refus de l'hôte). */
  readonly noteMs: number;
  /** Clé de stockage local: la carte d'accueil a été vue sur cette machine. */
  readonly welcomeKey: string;
  /**
   * Onglets de l'inventaire: ils n'apparaissent qu'au-delà de `minTypes` types de meubles rangés
   * (une dizaine, la maquette). Chaque onglet réunit des familles de pose (`familles.json`); un
   * meuble d'une famille non listée tombe dans l'onglet `rest`. L'ordre est celui de l'écran.
   */
  readonly tabs: {
    readonly minTypes: number;
    readonly groups: readonly { readonly id: string; readonly families: readonly string[] }[];
    readonly rest: string;
  };
}

export const DECO_UI: DecoUiSettings = {
  dragPixels: 6,
  panelWidth: 256,
  framePadding: { top: 24, right: 24, bottom: 76 },
  pickHeights: { wall: [0.9, 2.1], top: [0.55, 1.4], floorDefault: 0.9 },
  pendingMs: 1500,
  noteMs: 4000,
  tagHeight: 1.2,
  welcomeKey: 'lpl2.deco.accueil-vu',
  tabs: {
    minTypes: 10,
    groups: [
      { id: 'seats', families: ['siege', 'banc'] },
      { id: 'tables', families: ['table', 'chevet', 'plan-de-travail', 'poste', 'comptoir'] },
      { id: 'storage', families: ['armoire', 'coffre', 'etal'] },
      { id: 'room', families: ['lit', 'toilette', 'miroir'] },
      {
        id: 'decor',
        families: ['mural', 'objet-pose', 'tapis', 'panneau', 'fete', 'exterieur'],
      },
    ],
    rest: 'other',
  },
};
