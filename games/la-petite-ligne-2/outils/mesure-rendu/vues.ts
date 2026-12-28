/**
 * Les points de vue fixes d'Aubrune où le rendu se compare avant et après une retouche de coût
 * (lot J de l'audit du 28 décembre 2026): mêmes places, mêmes largeurs, même heure à chaque fois.
 */
export interface VueFixe {
  readonly nom: string;
  readonly lieu: string;
  readonly cible?: { readonly x: number; readonly y: number };
  /** Largeur de vue au sol (m): 14 (la vue du jeu), 28 (la plus large); absente: celle du jeu. */
  readonly largeur?: number;
  readonly heure: string;
  /** Lacet de la caméra (degrés); absent: celui du jeu. */
  readonly lacet?: number;
  readonly meteo?: 'clair' | 'pluie' | 'neige';
}

export const VUES: readonly VueFixe[] = [
  { nom: 'place', lieu: 'aubrune', cible: { x: 204, y: 116 }, largeur: 14, heure: '12:00' },
  {
    nom: 'quai-arrivee',
    lieu: 'aubrune',
    cible: { x: 204, y: 102.5 },
    largeur: 14,
    heure: '10:00',
  },
  { nom: 'ferme', lieu: 'aubrune', cible: { x: 222, y: 160 }, largeur: 28, heure: '12:00' },
  { nom: 'riviere', lieu: 'aubrune', cible: { x: 204, y: 129 }, largeur: 28, heure: '16:00' },
  {
    nom: 'centre-bourg',
    lieu: 'aubrune',
    cible: { x: 259.5, y: 108 },
    largeur: 28,
    heure: '12:00',
  },
  { nom: 'voie-ouest', lieu: 'aubrune', cible: { x: 44, y: 97.5 }, largeur: 28, heure: '12:00' },
  { nom: 'interieur-cafe', lieu: 'cafe', heure: '12:00' },
  { nom: 'nuit-lampes', lieu: 'aubrune', cible: { x: 204, y: 112 }, largeur: 28, heure: '22:00' },
];

/** Ce que les huit vues ne montrent pas: carte d'abri (pluie, neige), soleil bas, caméra tournée. */
export const CONTROLES: readonly VueFixe[] = [
  {
    nom: 'pluie-bourg',
    lieu: 'aubrune',
    cible: { x: 259.5, y: 108 },
    largeur: 28,
    heure: '10:00',
    meteo: 'pluie',
  },
  {
    nom: 'neige-ferme',
    lieu: 'aubrune',
    cible: { x: 204, y: 156 },
    largeur: 20,
    heure: '15:00',
    lacet: 200,
    meteo: 'neige',
  },
  {
    nom: 'matin-bois',
    lieu: 'aubrune',
    cible: { x: 34, y: 100 },
    largeur: 14,
    heure: '07:30',
    lacet: 120,
  },
  {
    nom: 'soir-cote',
    lieu: 'aubrune',
    cible: { x: 188, y: 47 },
    largeur: 28,
    heure: '18:30',
    lacet: 300,
  },
];

const VILLE_LIEUX = [
  ['place', 125, 354, 28],
  ['parvis', 140, 336, 18],
  ['brasserie', 141, 370, 18],
  ['tour', 161, 347, 18],
  ['lampisterie', 116, 396, 18],
  ['aiguilleurs', 48, 398, 18],
  ['consigne', 104, 322, 18],
] as const;

/**
 * Hautefonte, fabriquée à la main dans `donnees/` le temps de la mesure (`donnees-src/lieux/
 * hautefonte/README.md`): la ville au plein jour, au flot du matin et la nuit.
 */
export const VILLE: readonly VueFixe[] = ['12:15', '08:15', '22:30'].flatMap((heure) =>
  VILLE_LIEUX.map(([nom, x, y, largeur]) => ({
    nom: `${nom}-${heure.replace(':', 'h')}`,
    lieu: 'hautefonte',
    cible: { x, y },
    largeur,
    heure,
  })),
);

/** Taille des images et du canevas mesuré: la fenêtre du PC de référence (points CSS). */
export const TAILLE = { largeur: 1536, hauteur: 864 } as const;
