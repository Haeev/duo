/** Textes du tramway: panneau d'arrêt, Indicateur du carnet, bandeau de trajet, avis. Tutoiement. */
export const TRAM_TEXTS = {
  board: {
    title: 'Arrêt « {nom} »',
    close: 'Fermer',
    towards: 'vers {arrets}',
    next: 'Prochains départs',
    none: 'Plus de départ ce soir. Premier tram demain à {heure}',
    fare: 'Ticket: {prix}, au kiosque ou à bord',
    fareAboard: 'Trajet: {prix}, à payer à bord',
    /** Tant que d'autres quartiers sont fermés: la même tournure que l'Indicateur (`closedStop`). */
    only: 'On ne descend encore qu’à l’arrêt « {arrets} »',
    tour: 'Promenade de {minutes} minutes de jeu (départ {depart}, retour ici {heure}): on ne descend encore qu’à l’arrêt « {arrets} »',
    band: 'de {de} h à {a} h',
    hour: 'à {de} h',
  },
  book: {
    title: 'L’Indicateur',
    lead: 'Il est {heure}. Choisis un arrêt.',
    closedStop: 'On n’y descend pas encore',
    meetings: 'Rendez-vous',
    noMeeting: 'Aucun rendez-vous. Il s’en donne à qui prend le temps de parler.',
    today: 'aujourd’hui',
    tomorrow: 'demain',
    late: 'Manqué une fois. Même heure, rien n’est perdu.',
    half: 'Ta moitié du billet. {nom} a l’autre: dites-vous tout.',
    stopKeys: 'arrêt',
    open: 'horaires du tram',
    back: 'retour à la carte',
    sights: 'Vu par la vitre',
    sightsCount: '{vus} sur {n}',
    seenBoth: 'vu par vous deux',
    seenMe: 'vu par toi',
    seenOther: 'Vers {arret}: vu par {nom}, pas encore par toi.',
    toSee: 'Vers {arret}: à regarder par la vitre du tram.',
    loading: 'Tu cherches la bonne page...',
  },
  ride: {
    waiting: 'Départ à {heure}',
    next: 'Prochain arrêt',
    stopped: 'Arrêt',
    terminus: 'Terminus',
    due: 'à {heure}',
    rider: 'Un voyageur',
    alight: 'descendre',
    hurry: 'faire filer l’heure',
    unhurry: 'ne plus faire filer l’heure',
    hurrying: 'L’heure file',
    /** Dits au lecteur d'écran: la touche et ce qu'elle fait, le vœu retombé, la descente (même d'office). */
    keySaid: '{touche}: {action}',
    slowed: 'L’heure a repris son allure',
    tooLate: 'Trop près de l’arrêt pour faire filer l’heure',
    landed: 'Tu es sur le quai, arrêt « {arret} »',
    nextSaid: '{arret}, à {heure}',
    /** Le vœu de l'un attend l'autre: ce qu'il lui manque (`hurryNeed`), dit à celui qui a appuyé. */
    needs: {
      dark: '{nom} attend que son écran revienne',
      press: '{nom} n’a plus qu’à appuyer aussi',
      roll: '{nom} pourra appuyer quand sa rame roulera',
      near: '{nom} est trop près de son arrêt pour appuyer',
      shelter: '{nom} n’a plus qu’à attendre sous l’abri du tram',
    },
    /** Et à l'autre, à bord: la touche est dite à côté. */
    yourTurn: '{nom} veut faire filer l’heure: il ne manque que ton appui',
    opening: 'Les portes s’ouvrent',
    closing: 'Les portes se ferment',
    together: '{nom} est à bord',
    alone: '{nom} n’est pas à bord: la rame part à l’heure, sans attendre',
    left: '{nom} n’est pas à bord. Tu descends à {heure}',
    elsewhere: '{nom} est dans une autre rame',
  },
  notices: {
    ticket: 'Ticket poinçonné',
    cash: 'Ticket payé à bord, poinçonné: {prix}',
    badge: 'Badge de service: libre passage',
    otherBoarded: '{nom} est dans la rame',
    otherAlighted: '{nom} est de retour sur le quai',
    otherLeft: '{nom} est [[partie|parti]] en tram, de retour à {heure}',
    otherStayed: '{nom} est [[restée|resté]] à quai',
    /** Seul devant une scène que l'autre, à bord, ferait attendre. */
    sceneKept: 'L’histoire attend {nom} pour continuer ici: son tram arrive à {heure}',
    /** À deux sur place: l'heure du tram n'est qu'un repère. */
    sceneKeptBoth:
      'L’histoire continue ici à deux: {nom} doit te rejoindre, son tram arrive à {heure}',
    /** Le lieu sera fermé à cette heure-là: pas d'heure, ce que dit sa porte. */
    sceneKeptShut: 'L’histoire attend {nom} pour continuer ici. {porte}',
    /** Une scène qu'aucune étape n'attend: seul, on peut avancer. */
    momentKept:
      'Un moment à deux vous attend ici quand {nom} sera là. Tu peux continuer sans [[elle|lui]]',
    momentKeptShut: 'Un moment à deux vous attend ici quand {nom} sera là. {porte}',
    /** Les mêmes, dits à celui qui est en tram. */
    awaitsYou: '{nom} t’attend pour continuer l’histoire. Tu descends à {heure}',
    momentAwaitsYou: '{nom} t’attend pour un moment à deux. Tu descends à {heure}',
    awaitsYouShut: '{nom} t’attend pour continuer l’histoire. {porte}',
    momentAwaitsYouShut: '{nom} t’attend pour un moment à deux. {porte}',
    otherHurry: '{nom} aimerait que l’heure file',
    otherHurryAshore: '{nom} veut faire filer l’heure: il ne manque que toi, sous l’abri du tram',
    otherHurryKept:
      '{nom} veut faire filer l’heure: il ne manque que toi, sous l’abri du tram. L’histoire d’ici t’attendra',
    sight: 'Vu par la vitre: {vus} sur {n}, noté au carnet (Carte, l’Indicateur)',
    /** Le cadeau de la Compagnie, dans la phrase de la fiche: ce que le sac a pu prendre. */
    giftTickets: ['un ticket', 'deux tickets', 'trois tickets', 'quatre tickets', 'cinq tickets'],
    giftBoth: '{tickets}, et {prix} en pièces: ton sac est plein',
    giftCents: '{prix} en pièces: ton sac est trop plein pour un ticket',
    meeting: 'Un rendez-vous: ta moitié est dans l’Indicateur (carnet, Carte)',
  },
  /** Au noir, le lot du tram ne se lit pas (`noir.ts`). */
  dark: "Le tram ne s'affiche pas. Le voyage continue: tu descends {lieu} à {heure}.",
  /** La bulle devant la portière. */
  aim: {
    to: 'Monter, {ligne} vers {arrets} ({prix})',
    tour: 'Monter, {ligne}: tour de la ville, {minutes} min de jeu, retour ici à {heure} ({prix})',
    closed: 'Monter, {ligne}',
    ticket: '1 ticket',
    free: 'gratuit',
  },
  glance: '{ligne}: {heure} (dans {n} min)',
} as const;

/** « 10 h 24 », « 6 h 00 ». */
export function clock(minutes: number): string {
  const m = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60))} h ${String(m % 60).padStart(2, '0')}`;
}

/** Prix en toutes lettres: « 0,50 € ». */
export function price(cents: number): string {
  return `${(cents / 100).toFixed(2).replace('.', ',')}\u00a0€`;
}

/**
 * La typographie des fiches et des textes du tram: apostrophe courbe, espace insécable devant les
 * deux-points, et rien qui se sépare de son mot en bout de ligne (guillemets, « ? », heures).
 */
export function bound(text: string): string {
  return text
    .replace(/'/g, '’')
    .replace(/(\S) ?:(?=\s|$)/g, '$1\u00a0:')
    .replace(/(\d) h\b(?: (?=\d))?/g, (hit, digit: string) =>
      hit.endsWith(' ') ? `${digit}\u00a0h\u00a0` : `${digit}\u00a0h`,
    )
    .replace(/« /g, '«\u00a0')
    .replace(/ ([»?!])/g, '\u00a0$1');
}
