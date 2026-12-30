/**
 * Ce que le HUD dit de la file des avis à qui en dépend sans lui parler (`carnet/recits.ts`: la
 * touche « À lire au carnet (C) »). `ms`: l'horloge du HUD, arrêtée en pause et image au noir.
 * `current`: le texte de l'avis qui a la place, tant qu'il n'est pas lu, coupé ou non. `waiting`: un
 * avis a la place ou attend la sienne. `banner`: le
 * rappel de décision attend son tour ou se lit; l'annonce d'une fête passe après lui.
 * `glancing`: le coup d'œil est ouvert, le rappel se déplie.
 */
export const noticeTime: {
  ms: number;
  current: unknown;
  waiting: boolean;
  glancing: boolean;
  banner: boolean;
} = {
  ms: 0,
  current: null,
  waiting: false,
  glancing: false,
  banner: false,
};
