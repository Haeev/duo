/**
 * Textes du menu du jeu (Échap, interface.md section 16). Tutoiement, espaces insécables avant
 * « : ; ! ? ». La logique n'en écrit aucun.
 */
export const GAME_MENU_TEXTS = {
  title: 'Menu du jeu',
  /** Phrase d'aide sous l'entrée; `null`: pas de phrase. */
  entries: {
    resume: { label: 'Reprendre', help: null },
    pause: { label: 'Pause', help: 'Met la partie en pause pour vous deux.' },
    settings: { label: 'Réglages et touches', help: null },
    leave: {
      label: 'Quitter la partie',
      help: 'Duo te demande de confirmer, puis vous ramène au salon.',
    },
  },
  keys: { choose: 'choisir', validate: 'valider', close: 'refermer', escape: 'Échap' },
} as const;
