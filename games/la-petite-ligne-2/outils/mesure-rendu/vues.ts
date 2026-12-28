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

/** Taille des images et du canevas mesuré: la fenêtre du PC de référence (points CSS). */
export const TAILLE = { largeur: 1536, hauteur: 864 } as const;
