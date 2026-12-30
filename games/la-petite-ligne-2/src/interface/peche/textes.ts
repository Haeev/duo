/** Textes de la pêche (la fête de la prise: une ligne, cahier 4.7). */
export const FISHING_TEXTS = {
  /** Fiche d'une espèce nouvelle. */
  newCatch: 'Nouveau au carnet !',
  record: 'Record',
  together: 'Épuisette de {nom}',
  /** Fête vue de l'épuisette (pêche à deux). */
  rodBy: 'Canne de {nom}',
  /** Appât de la ligne, pendant la visée (`{touche}`: la touche pour en changer). */
  bait: 'Appât: {appat} ({touche} pour changer)',
  noBait: 'Sans appât ({touche} pour changer)',
  /** Clavier parti pendant qu'on tenait la canne ou le moulinet. */
  dropped: 'Canne lâchée\u00a0: rappuie pour reprendre.',
  /** Clavier parti sans rien tenir: la ligne attend aussi. */
  waiting: 'Ta ligne t’a attendu\u00a0: appuie pour reprendre.',
  /** Rangée par l'hôte après une longue absence. */
  putAway:
    'Ligne rangée\u00a0: elle attendait depuis trop longtemps. Rien n’est perdu, ni l’appât.',
  /** Pêche à deux: l'autre a quitté son clavier. Le temps, lui, continue. */
  mateAway: {
    rod: '{nom} a lâché sa canne.',
    net: '{nom} a posé l’épuisette.',
  },
  /** Pêche à deux: consignes de chaque rôle (les deux écrans ne montrent pas la même chose). */
  pairRod: 'Tu sens où elle tire, sans la voir. Tiens {espace} quand elle tire, dis de quel côté.',
  pairNet:
    'Tu vois l’ombre, sans rien sentir. {gauche} et {droite}: l’épuisette. {espace} quand elle remonte.',
  pairStrength: 'Ses forces',
  /** Plongeon raté, sur les deux écrans: rien n'est perdu, elle replonge. */
  netMissed: {
    deep: 'Trop tôt: elle était au fond. Attends qu’elle remonte.',
    side: 'À côté ! Elle a replongé. Écoute de quel côté elle tire.',
    slack: 'La canne ne tenait pas: elle a replongé. Tiens bon en même temps.',
  },
  /** Elle a cassé la ligne: aucune punition, on peut réessayer. */
  pairEscaped: 'Elle a filé. Elle reviendra: réessayez ce soir ou demain.',
  /** La même, parce que l'un des deux avait quitté son clavier. */
  pairEscapedAway:
    'Elle a filé pendant l’absence\u00a0: l’appât est rendu. Réessayez ce soir ou demain.',
} as const;

/** Taille en centimètres, à la française: « 23,4 cm ». */
export function formatSize(sizeMm: number): string {
  const cm = Math.round(sizeMm) / 10;
  return `${cm.toFixed(1).replace('.', ',')} cm`;
}
