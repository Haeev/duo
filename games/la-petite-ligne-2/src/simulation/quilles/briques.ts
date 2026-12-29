/**
 * Brique `skittles` (inscrite dans `briques/registre.ts`): sur l'objet où l'on paie (le tronc posé
 * sur le tonneau du café), la touche d'action lance une partie, à deux si l'autre est à portée
 * (il a quelques secondes pour la rejoindre), seul sinon. La bulle dit le prix, ou pourquoi c'est
 * fermé (heure, temps, tenancier absent).
 */
import type { BrickRegistry } from '../briques/registre';
import { startSkittles } from './index';
import { closedReason, gameOf, tillOf } from './lecture';

/** « 2 € », « 1,50 € »: le prix tel qu'on le dit au comptoir. */
function price(cents: number): string {
  const euros = Math.floor(cents / 100);
  const rest = cents % 100;
  return rest === 0 ? `${String(euros)} €` : `${String(euros)},${String(rest).padStart(2, '0')} €`;
}

export const SKITTLES_BRICKS: BrickRegistry = {
  skittles: {
    verb: 'Jouer aux quilles',
    verbOf(look, _player, target) {
      const game = gameOf(look.content, look.world, target.params.game);
      if (game === null) return 'Jouer aux quilles';
      if (tillOf(look.world, game) <= 0 || game.stakes.entryCents === 0)
        return 'Jouer pour l’honneur';
      return `Jouer aux quilles (${price(game.stakes.entryCents)})`;
    },
    // Le prix change d'une planche à l'autre; payer ou jouer pour rien, non.
    keyOf(look, _player, target) {
      const game = gameOf(look.content, look.world, target.params.game);
      const free = game !== null && (tillOf(look.world, game) <= 0 || game.stakes.entryCents === 0);
      return free ? 'quilles-honneur' : 'quilles';
    },
    refuse(look, _player, target) {
      const game = gameOf(look.content, look.world, target.params.game);
      if (game === null) return 'gone';
      return closedReason(look.content, look.world, game);
    },
    use(sim, player, target) {
      startSkittles(sim, player, target.params.game, true);
    },
  },
};
