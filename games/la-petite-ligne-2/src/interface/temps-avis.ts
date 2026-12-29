/**
 * Ce que le HUD dit de la file des avis à qui en dépend sans lui parler (`carnet/recits.ts`: la
 * touche « À relire au carnet (C) »). `ms`: l'horloge du HUD, arrêtée en pause et image au noir.
 * `current`: le texte de l'avis qui a la place, tant qu'il n'est pas lu, coupé ou non.
 */
export const noticeTime: { ms: number; current: unknown } = { ms: 0, current: null };
