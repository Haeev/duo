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
  'ceux-qui-partent.repas': {
    kind: 'jeu',
    severity: 'bloquant',
    why: 'Le pot-au-feu exige la cuisine de la maison restaurée. Son devis vaut 15 000 c (donnees/lieux/aubrune/logements/maison-du-garde.json, pièce « cuisine », stages[0].cost), plus 4 planches à 160 c (commerces/menuiserie-cornu.json) et 4 pierres, puis 1 130 c d’ingrédients (carotte 160 x 2, poireau 180, pomme de terre 140 x 2 chez les Delmas; bœuf 350 chez Odette). Au rythme de l’histoire le duo arrive à cette étape au jour 8 avec environ 2 450 c: il lui manque près de 14 000 c, soit plusieurs jours de vente avant de reprendre l’histoire (le menuisier achète le bois jusqu’à 3 500 c par jour, dailyBuyCap; le café le poisson jusqu’à 8 500 c).',
    fix: 'Donnée: baisser stages[0].cost de la cuisine (de l’ordre de 2 000 à 3 000 c, ce que le duo a ce jour-là), ou faire payer une part du devis par l’histoire (effet give_money à la fin de l’acte 2, quetes/la-minute-d-ecart.json), ou annoncer le prix dès l’acte 2 (dialogues/basile-devis-cuisine.json plus tôt) pour que le duo épargne. Texte: l’objectif de l’étape (quetes/ceux-qui-partent.json, étape « repas ») devrait dire le prix.',
  },
  'les-lettres-en-retard.interets': {
    kind: 'jeu',
    severity: 'bloquant',
    why: 'L’étape demande 4 mûres « cueillies aux ronces de la tranchée ». Les ronces ne donnent des mûres qu’en été et en automne (donnees/commun/ressources/ronces.json, loot[0].seasons = ["summer", "autumn"]) et aucun commerce n’en vend (ils en achètent). La suite s’ouvre au printemps (acte 3, jour 8 ou 9; le printemps dure jusqu’au jour 14): impossible avant le jour 15.',
    fix: 'Donnée: ajouter "spring" aux saisons du butin de ronces.json (ou une ronce précoce dans la tranchée), ou mettre des mûres en vente (épicerie ou cour des Delmas), ou changer l’objet demandé pour un fruit de saison. À défaut, texte: l’objectif (quetes/les-lettres-en-retard.json, étape « interets ») doit dire que les mûres viennent en été.',
  },
  'le-fantome-du-moulin.mures': {
    kind: 'jeu',
    severity: 'bloquant',
    why: 'Même cause que les-lettres-en-retard.interets: 4 mûres pour Léon, introuvables au printemps (ronces.json, saisons été et automne). Ne se produit que si la suite est jouée avant le jour 15.',
    fix: 'La même correction que pour les-lettres-en-retard.interets (ronces.json ou mise en vente).',
  },
  'la-guerre-de-la-soupe.radis': {
    kind: 'jeu',
    severity: 'gênant',
    why: 'L’étape demande 4 radis « du potager ». Le radis ne se sème et ne pousse qu’au printemps et en automne (donnees/commun/cultures/radis.json, seasons = ["spring", "autumn"]), il met 4 jours à mûrir sans arrosage et 2 jours arrosé chaque jour (stages [2, 2]; src/simulation/outils/reglages.ts, growth dry 1, watered 2; le robot n’arrose pas) et aucun commerce n’en vend (épicerie et café en achètent). La suite s’ouvre à l’étape « repas » de l’acte 3 (jour 8): un semis fait après le jour 10 (le jour 12 s’il est arrosé) ne mûrit plus avant l’été (jour 15), où la pousse s’arrête (src/simulation/cultures/pousse.ts) et le semis est refusé (« wrong-season », potager.ts). L’étape attend alors l’automne (jour 29). Ne se produit que si l’étape est abordée trop tard dans le printemps sans radis en terre.',
    fix: 'Donnée: mettre le radis en vente (épicerie Ferrand ou cour des Delmas), ou l’autoriser en été (radis.json, seasons), ou demander à Odette un légume de la saison en cours. À défaut, texte: l’objectif (quetes/la-guerre-de-la-soupe.json, étape « radis ») doit dire que le radis ne vient qu’au printemps et en automne.',
  },
  'quotidien.argent': {
    kind: 'outillage',
    severity: 'gênant',
    why: 'Bourses à zéro après le devis de la cuisine: le duo ne peut plus acheter à manger. Le robot vend alors du bois au menuisier; le blocage ne reste que s’il n’y arrive pas (poches pleines, don en attente chez Basile). À faim 0 le jeu refuse tout geste sauf manger (src/simulation/besoins/blocage.ts, refus « exhausted-hunger »), et à hygiène sous 21 chaque habitant ne parle plus que de l’odeur (dialogues/<habitant>-hygiene.json, priorité 90).',
    fix: 'Rien à corriger pour le robot. Pour le jeu: voir ceux-qui-partent.repas (c’est le devis qui vide les bourses).',
  },
};
