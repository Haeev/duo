/**
 * Textes des briques de la rue (lire, écouter, nourrir, attendre, regarder une vitrine), en
 * français, qui tutoient. `{nom}`, `{objet}`, `{air}`, `{quoi}`, `{n}`, `{prix}`: remplis à
 * l'affichage. Les refus courts sont dans `textes.ts` (`TEXTS.refusals`).
 */
export const STREET_TEXTS = {
  read: {
    noted: 'Noté au carnet',
    close: 'fermer',
  },
  listen: {
    listening: 'Tu écoutes « {air} »',
    fresh: 'Nouvel air entendu : « {air} »',
  },
  feed: {
    fed: 'Tu donnes {objet}',
    together: 'À deux, tout le groupe accourt !',
    bond: 'Il te reconnaît : {n} jours qu’on le nourrit',
    otherFed: '{nom} donne {objet}',
  },
  wait: {
    /** Compte à rebours de l'attente, au-dessus de la barre d'outils. */
    left: 'On attend {quoi} : {n} min',
    soon: 'On attend {quoi} : ça arrive',
    together: 'À deux, l’heure file',
    arrived: 'Voilà {quoi} !',
  },
  browse: {
    title: 'Vitrine : {commerce}',
    closed: 'La boutique est fermée, la vitrine reste éclairée.',
    need: 'Besoin du jour',
    novelty: 'Nouveauté de la semaine',
    mine: 'Sur ta liste d’envies',
    theirs: '{nom} en a envie',
    note: 'noter',
    unnote: 'rayer',
    close: 'fermer',
    empty: 'La vitrine est vide aujourd’hui.',
    noted: '{objet} : noté sur ta liste d’envies',
    unnoted: '{objet} : rayé de ta liste',
    otherNoted: '{nom} a noté {objet} sur sa liste d’envies',
  },
} as const;
