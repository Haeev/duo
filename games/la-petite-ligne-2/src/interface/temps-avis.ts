/**
 * L'horloge de la touche « À relire au carnet (C) » (`carnet/recits.ts`): elle avance avec le temps
 * des avis, donc ni en pause, ni sous un écran, ni pendant une conversation, ni jeu en arrière-plan
 * (`hud.ts`). `until`: heure jusqu'à laquelle quelqu'un la lit; au-delà, le HUD ne s'en occupe plus.
 */
export const noticeTime = { ms: 0, until: 0 };
