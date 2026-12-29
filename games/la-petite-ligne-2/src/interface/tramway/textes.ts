/** Textes du tramway: panneau d'arrêt, Indicateur du carnet, bandeau de trajet, avis. Tutoiement. */
export const TRAM_TEXTS = {
  board: {
    title: 'Arrêt « {nom} »',
    close: 'Fermer',
    towards: 'vers {arrets}',
    next: 'Prochains départs',
    none: 'Plus de départ aujourd’hui',
    closedLine: 'réservée',
    /** Tant que d'autres quartiers sont fermés: la même tournure que l'Indicateur (`closedStop`). */
    only: 'Tour d’essai: on ne descend encore qu’à l’arrêt « {arrets} »',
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
    unhurry: 'regarder la ville',
    hurrying: 'L’heure file',
    waitOther: 'Il faut que {nom} attende aussi un tram, ou soit à bord et le veuille',
  },
  notices: {
    ticket: 'Ticket poinçonné',
    cash: 'Ticket pris à bord, poinçonné',
    badge: 'Badge de service: libre passage',
    otherBoarded: '{nom} est dans la rame',
    otherAlighted: '{nom} est de retour sur le quai',
    otherHurry: '{nom} aimerait que l’heure file',
    meeting: 'Un rendez-vous: ta moitié est dans l’Indicateur (carnet, Carte)',
  },
  glance: '{ligne}: {heure} (dans {n} min)',
} as const;

/** « 10 h 24 », « 6 h 00 ». */
export function clock(minutes: number): string {
  const m = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60))} h ${String(m % 60).padStart(2, '0')}`;
}

/** Guillemets, « ? » et heures ne se séparent pas de leur mot en bout de ligne. */
export function bound(text: string): string {
  return text
    .replace(/(\d) h\b(?: (?=\d))?/g, (hit, digit: string) =>
      hit.endsWith(' ') ? `${digit}\u00a0h\u00a0` : `${digit}\u00a0h`,
    )
    .replace(/« /g, '«\u00a0')
    .replace(/ ([»?!])/g, '\u00a0$1');
}
