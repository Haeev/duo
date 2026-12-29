/**
 * Qui tient le haut de l'écran (`interface.css`): l'horloge et les besoins à gauche, l'avis et
 * l'annonce d'une fête à droite, le rappel de décision ou le titre d'une scène au centre.
 */

import { noticeTime } from './temps-avis';

/** Largeur d'interface (rem) sous laquelle le rappel ne tient plus entre les besoins et l'avis. */
const CENTRE_MIN_REM = 80;

const up = (root: HTMLElement, selector: string): boolean => {
  const node = root.querySelector<HTMLElement>(selector);
  return node !== null && !node.hidden;
};

/** Le titre d'une scène est affiché. */
export function sceneTitleUp(root: HTMLElement): boolean {
  return up(root, '.scene-title');
}

/** Le menu d'Échap est ouvert: l'avis reste visible à côté, mais un lecteur d'écran lit le menu. */
export function gameMenuUp(root: HTMLElement): boolean {
  return up(root, '.lpl-gmenu-layer');
}

/** Ce qui prend l'écran, que `index.ts` pose en classes, et que le rappel et la fête laissent passer. */
const TAKEN = ['menu', 'scene', 'deco', 'noir', 'service', 'archives'] as const;

/** L'écran est pris (menu, scène, mode déco, noir, quilles): le rappel et l'annonce d'une fête attendent. */
export function screenTaken(root: HTMLElement): boolean {
  return (
    TAKEN.some((name) => root.classList.contains(`lpl-ui--${name}`)) ||
    gameMenuUp(root) ||
    sceneTitleUp(root) ||
    skittlesUp(root)
  );
}

/** Une conversation est ouverte: on lit la réplique, pas le haut de l'écran. */
export function talkUp(root: HTMLElement): boolean {
  return up(root, '.dialogue');
}

/** Un avis se lit, attend son tour ou doit revenir. */
export function noticeUp(root: HTMLElement): boolean {
  return noticeTime.waiting || up(root, '.notice');
}

/** Une partie de quilles tient tout le haut de l'écran: score au centre, tronc et répliques à gauche. */
export function skittlesUp(root: HTMLElement): boolean {
  return up(root, '.lpl-quilles') && up(root, '.lpl-quilles-haut');
}

/** Fenêtre étroite, taille d'interface comprise: le rappel se range à gauche, sous l'horloge. */
export function bannerAside(root: HTMLElement): boolean {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  // Pas encore posé dans la page: aucune largeur.
  return root.clientWidth > 0 && root.clientWidth < CENTRE_MIN_REM * rem;
}
