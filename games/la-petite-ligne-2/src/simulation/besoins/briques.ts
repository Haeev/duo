/**
 * Brique `relieve` (se débarbouiller, le baquet, boire), inscrite dans le registre
 * (`briques/registre.ts`). C'est un geste long: le gain arrive pas à pas pendant le geste
 * (`index.ts`), une direction l'interrompt et l'on garde ce qui est gagné. `use`, à la fin d'un
 * geste mené à son terme, n'ajoute rien au besoin; une toilette savonnée (`soap`) y use un savon
 * du sac (`parfum.ts`). La fin du geste ne refait pas le contrôle (le besoin vient d'être comblé).
 */
import type { BrickRegistry } from '../briques/types';
import { useSoap } from './parfum';

export const NEEDS_BRICKS: BrickRegistry = {
  relieve: {
    verb: 'Se laver',
    recheckAtEnd: false,
    gesture(_look, _player, target) {
      return { clip: target.params.clip, seconds: target.params.seconds, long: true };
    },
    refuse(look, player, target) {
      const value = look.world.players[player].needs[target.params.need];
      return value >= target.params.cap ? 'not-needed' : null;
    },
    use(sim, player, target) {
      if (target.params.soap === true) useSoap(sim, player);
    },
  },
};
