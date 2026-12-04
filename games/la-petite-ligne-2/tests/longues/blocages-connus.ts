/**
 * Blocages connus du robot de l'histoire: chacun avec sa cause vérifiée dans les données ou le
 * code, et la correction proposée. Le test long échoue dès qu'un blocage apparaît hors de cette
 * liste. Un blocage corrigé dans le jeu se retire d'ici (le bilan le signale: `knownButNotMet`).
 *
 * `kind`: `jeu` (un vrai joueur bute aussi) ou `outillage` (le robot ne sait pas faire ce geste;
 * rien à corriger dans le jeu, c'est le robot qui est à compléter).
 */
export interface KnownBlocker {
  readonly kind: 'jeu' | 'outillage';
  readonly severity: 'bloquant' | 'gênant' | 'texte trompeur' | 'sans objet';
  /** Cause exacte: fichier, champ, valeur. */
  readonly why: string;
  /** Correction proposée: fichier et changement (donnée, texte ou code). */
  readonly fix: string;
}

export const KNOWN_BLOCKERS: Readonly<Record<string, KnownBlocker>> = {
  'quotidien.argent': {
    kind: 'outillage',
    severity: 'gênant',
    why: 'Bourses à zéro après le devis de la cuisine (150 €, payé jusqu’au dernier centime): le duo ne peut plus acheter à manger. Le robot vend alors du bois au menuisier; le blocage ne reste que s’il n’y arrive pas (poches pleines, don en attente chez Basile). À faim 0 le jeu refuse tout geste sauf manger (src/simulation/besoins/blocage.ts, refus « exhausted-hunger »), et à hygiène sous 21 chaque habitant ne parle plus que de l’odeur (dialogues/<habitant>-hygiene.json, priorité 90).',
    fix: 'Rien à corriger pour le robot: un joueur garde de quoi manger (le robot épargne 5 € de plus que le devis, partie.ts, SAVING_MARGIN).',
  },
  'la-guerre-de-la-soupe.truite': {
    kind: 'jeu',
    severity: 'gênant',
    why: 'L’étape demande une truite fario. Elle ne mord qu’au coin aval, par temps de pluie, couvert ou brume (donnees/commun/prises/truite.json: temps rain, overcast, mist; rareté rare). Avec la cuisine à 150 €, l’épargne repousse la suite de deux à trois jours: elle tombe sur des jours clairs ou d’orage (jours 15 à 17 de la passe du 2026-12-04) et le robot attend sans prise. Un joueur attend de même un temps gris, que l’objectif annonce. L’analyse des quêtes le signale déjà (alerte saison-variable).',
    fix: 'Recours ajouté (2026-12-04): après deux jours sans truite, Colette renvoie à Achille (colette-truite-patience), qui lui donne une truite, une seule fois (achille-truite-secours; sans prix: la truite se revend 26,20 € et le test d’économie des commerces interdit de la vendre moins). Entrée à retirer au prochain passage du robot, une fois le long test relancé.',
  },
};
