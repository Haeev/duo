/**
 * Qui tient le haut de l'écran (`interface.css`): l'horloge et les besoins à gauche, l'avis et
 * l'annonce d'une fête à droite, le rappel de décision ou le titre d'une scène au centre.
 */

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

/** Le rappel affiché est celui de cette suite. */
export function bannerSays(root: HTMLElement, title: string): boolean {
  const head = root.querySelector('.decision-rappel__titre')?.textContent ?? '';
  return up(root, '.decision-rappel') && head.endsWith(title);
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
