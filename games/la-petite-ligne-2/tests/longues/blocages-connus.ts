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
    why: 'Bourses à zéro après le devis de la cuisine: le duo ne peut plus acheter à manger. Le robot vend alors du bois au menuisier; le blocage ne reste que s’il n’y arrive pas (poches pleines, don en attente chez Basile). À faim 0 le jeu refuse tout geste sauf manger (src/simulation/besoins/blocage.ts, refus « exhausted-hunger »), et à hygiène sous 21 chaque habitant ne parle plus que de l’odeur (dialogues/<habitant>-hygiene.json, priorité 90).',
    fix: 'Rien à corriger pour le robot. Pour le jeu: voir ceux-qui-partent.repas (c’est le devis qui vide les bourses).',
  },
};
