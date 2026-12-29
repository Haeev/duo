/** Textes des quilles (conception, paragraphe 9), tutoiement. `{x}`: valeur remplie par l'écran. */
export const SKITTLES_TEXTS = {
  objective:
    'Couche les quilles en six boules. Le chef de gare au chapeau rouge, touché en premier, vaut dix de plus.',
  role: {
    thrower:
      '{gauche} {droite}: viser · {effetG} {effetD}: effet · {agir}: tenir pour doser, lâcher pour lancer',
    watcher: 'Guide ta moitié, elle ne voit pas la trace. Clique une quille pour l’annoncer.',
    solo: 'La bulle dit où penche la planche.',
  },
  keys: {
    aim: 'viser',
    spin: 'effet',
    throw: 'tenir, lâcher',
    announce: 'annoncer',
    quit: 'quitter',
  },
  head: {
    ball: 'Boule {n} / {total}',
    points: '{n} points',
    record: 'Record {n}',
    solo: 'Seul {n}',
  },
  till: 'Tronc: {montant}',
  stake: 'mise payée',
  honor: 'Pour l’honneur',
  emptyTill: 'Le tronc sonne creux: pour l’honneur.',
  gauge: { soft: 'Mou', gentle: 'Doux', firm: 'Franc', jump: 'Elle saute !' },
  spin: 'Effet',
  slope: 'Pli',
  sunday: 'planche du dimanche',
  /** `{place}`: où elle est, vue du lanceur (`pinPlace`): aucune quille n'est numérotée. */
  announced: 'Annoncée: quille {place}',
  /** Clavier parti pendant le dosage (autre fenêtre, carnet de séance, pause). */
  dropped: 'Lancer annulé: dose de nouveau',
  noAnnounce: 'Aucune annonce',
  waitScreen: 'Ça arrive chez {nom}…',
  waitBall: 'La boule roule…',
  yourTurn: 'À toi de lancer',
  theirTurn: 'À {nom} de lancer',
  banners: {
    'all-down': 'Grand train !',
    chief: 'Le Départ !',
    announced: 'Quille annoncée !',
    gutter: 'Dans la rigole',
    soft: 'Trop mou',
    jump: 'Elle a sauté',
  } as Readonly<Record<string, string>>,
  invite: '{nom} lance une partie de quilles',
  join: 'Rejoindre',
  decline: 'Non merci',
  left: '{nom} a quitté la partie: tu finis les boules.',
  /** Sorti pendant que la dernière boule roule. */
  leftAtEnd: '{nom} a quitté la partie.',
  end: {
    title: 'Fin de partie',
    total: '{n} points',
    prize: 'Lot: {montant}',
    prizeShared: 'Lot: {montant}, partagé',
    noPrize: 'Pas de lot cette fois',
    refund: 'Mise rendue',
    record: 'Nouveau record: {n} !',
    recordHolder: 'Record: {n} ({qui})',
    reward: 'Colette vous offre la quille d’honneur.',
    again: 'Rejouer',
    close: 'Fermer',
    help: 'Colette propose la planche du dimanche: la planche penche deux fois moins.',
    helpYes: 'Volontiers',
    helpNo: 'Non merci',
  },
} as const;

/** Remplit `{clé}` par les valeurs données. */
export function fillText(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{([a-zA-Z]+)\}/g, (all, key: string) => {
    const value = values[key];
    return value === undefined ? all : String(value);
  });
}
