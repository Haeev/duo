/** Réglages communs à tous les dossiers d'archives (hautefonte/02, section 6). */
export const ARCHIVES = {
  /** Papiers lus en même temps à un pupitre: il faut en poser un pour en prendre un autre. */
  capacity: 2,
  /** Distance au meuble (m) au-delà de laquelle on n'est plus au pupitre. */
  leaveDistance: 2.4,
  /** Un papier nouveau arrive par le tube (s). */
  delivery: 2,
  hint: {
    /** Dernier niveau; au-delà, l'archiviste fait le rapprochement lui-même. */
    levels: 3,
    /** Secondes entre deux indices, et avant l'issue de secours. */
    wait: 15,
  },
  /** Aide réglable du joueur: hésitation (s), puis crans qui font clignoter et qui écrivent l'indice. */
  assist: { hesitation: 20, blink: 1.25, write: 1.5 },
  memory: { head: 'archives', done: 'fait' },
} as const;
