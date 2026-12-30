/** Réglages de l'audience: distances en mètres, durées en secondes. */

export interface HearingRules {
  /** Questions posées dans la manche. */
  readonly count: number;
  /** Questions ouvertes à la fois, au plus (une par siège dans tous les cas). */
  readonly openAtOnce: number;
  /** Une nouvelle question vient au plus tard après ce délai, s'il reste un siège libre. */
  readonly every: number;
  /** Souffle entre une question close et la suivante quand plus rien n'est ouvert. */
  readonly breath: number;
  /** Attention d'un siège à l'ouverture de sa question; `null`: il attend sans se lasser. */
  readonly patience: number | null;
}

/** La manche telle que la proposition l'a dessinée: deux questions se chevauchent, l'attention baisse. */
export const PRESSED: HearingRules = {
  count: 4,
  openAtOnce: 2,
  every: 22,
  breath: 3,
  patience: 55,
};
/** L'autre dessin (passe 2 bis): une question à la fois, sans attention qui baisse. */
export const CALM: HearingRules = { ...PRESSED, openAtOnce: 1, patience: null };

export const ROOM = {
  width: 9,
  wicket: 4.5,
  /** Un siège à chaque bout de la salle; derrière lui, côté dossier, on lit sa feuille. */
  seats: [0.8, 8.2],
  /** Six papiers sur la table, trois de chaque côté du guichet. */
  papers: [1.7, 2.6, 3.5, 5.5, 6.4, 7.3],
  reach: 0.42,
  speed: 3.2,
} as const;

export const ATTENTION = {
  /** Perdue quand on tend le mauvais papier. */
  wrong: 8,
  /** Regagnée en meublant: de moins en moins pour la même question. */
  talk: [9, 6, 3, 0],
  /** Un siège parle: rien ne baisse, on a le temps de le lire. */
  speaking: 3.5,
  /** En dessous de cette part, il regarde l'heure (ou s'endort). */
  weary: 0.45,
} as const;
