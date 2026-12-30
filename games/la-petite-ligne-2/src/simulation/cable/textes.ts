/**
 * Textes du prototype S1, mot pour mot ceux de la fiche. Aucun ne dit qui tire, ni pourquoi, ni
 * combien de coups. `from` et `to`: les coups où la ligne peut venir (jamais envoyés, jamais affichés).
 */
export interface Line {
  readonly from: number;
  readonly to: number;
  readonly text: string;
}

export const TEXTS = {
  take: 'Prendre',
  place: 'Poser le Cornet',
  /** Celui qui tient lit chaque ligne une seule fois, au premier effort senti dans sa plage. */
  feel: [
    { from: 1, to: 7, text: 'Ça tire.' },
    { from: 8, to: 13, text: 'Ça reprend son souffle.' },
    { from: 14, to: 17, text: 'Moins fort.' },
    { from: 18, to: 19, text: 'Presque rien.' },
  ],
  /** Celui qui pose le Cornet lit à chaque effort. La répartition entre les coups n'est pas dans la fiche. */
  horn: [
    { from: 1, to: 3, text: 'Quelqu’un respire.' },
    { from: 4, to: 7, text: 'Quelqu’un tire de tout son poids.' },
    { from: 8, to: 9, text: 'On se repose. On recommence.' },
    { from: 10, to: 13, text: 'Quelqu’un tire de tout son poids.' },
    { from: 14, to: 15, text: 'On se repose. On recommence.' },
    { from: 16, to: 19, text: 'Quelqu’un respire.' },
  ],
  hornSilent: 'On a cessé de tirer. Le Cornet s’est tu.',
  pull: 'Tirer un coup',
  release: 'Lâcher',
  hornLaugh: 'Un rire, à bout de souffle.',
  hornAnswered: 'Ça a répondu.',
} as const satisfies Record<string, string | readonly Line[]>;
