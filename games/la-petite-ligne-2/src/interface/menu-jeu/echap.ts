/**
 * Contrat d'Échap du jeu (D53, ADR 0025 partie A): un appui ferme l'écran ouvert, sinon ouvre ou
 * referme le menu du jeu. Jamais les deux: un seul chemin, sans lecture de la touche par le DOM.
 * Pur, donc testé sans navigateur (`tests/echap-faux-hote.test.ts`).
 */
export interface EscapeTargets {
  /** Vrai si un écran de l'interface (carnet, boutique, dialogue...) est ouvert. */
  screenOpen(): boolean;
  /** Ferme l'écran ouvert par son chemin de fermeture habituel (`isBack`). */
  closeScreen(): void;
  menuOpen(): boolean;
  openMenu(): void;
  closeMenu(): void;
}

/** Ce qu'un appui d'Échap a fait. */
export type EscapeResult = 'menu-closed' | 'screen-closed' | 'menu-opened';

export function handleEscape(targets: EscapeTargets): EscapeResult {
  if (targets.menuOpen()) {
    targets.closeMenu();
    return 'menu-closed';
  }
  if (targets.screenOpen()) {
    targets.closeScreen();
    return 'screen-closed';
  }
  targets.openMenu();
  return 'menu-opened';
}
