/**
 * Un côté de l'écran en toutes lettres, pour un lecteur d'écran: là où l'œil voit un jeton au bord ou
 * un point au sol. `angle`: comme `otherDirection` (0 vers le haut de l'écran, sens horaire).
 */
import { TEXTS } from './textes';

export function sideWord(angle: number): string {
  const { sides } = TEXTS;
  const turn = Math.round(angle / (Math.PI / 4));
  return sides[((turn % sides.length) + sides.length) % sides.length] ?? '';
}
