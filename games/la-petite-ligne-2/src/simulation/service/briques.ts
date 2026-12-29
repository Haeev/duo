/**
 * Brique `apron` (inscrite dans `briques/registre.ts`): un crochet à tabliers. Hors service, on y
 * prend le poste de ce crochet; quand chacun a le sien, le service commence. Pendant le service,
 * le crochet sert à échanger les casquettes (`offres.ts`).
 */
import type { BrickRegistry } from '../briques/registre';
import type { Look } from '../briques/types';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ServiceDef } from '../../donnees/schemas/service';
import { closedReason, serviceOf } from './lecture';
import { restaurant } from './porte';

function defOf(look: Look, service: string): ServiceDef | null {
  return look.content.places[look.world.common.place]?.services[service] ?? null;
}

function holds(look: Look, player: PlayerIndex): boolean {
  return (serviceOf(look)?.state.posts[player] ?? null) !== null;
}

export const SERVICE_BRICKS: BrickRegistry = {
  apron: {
    verb: 'Prendre le tablier',
    verbOf(look, player, target) {
      if (holds(look, player)) return 'Rendre le tablier';
      return target.params.post === 'salle' ? 'Tablier de salle' : 'Tablier de cuisine';
    },
    refuse(look, player, target) {
      const def = defOf(look, target.params.service);
      if (def === null) return 'gone';
      if (holds(look, player)) return null;
      const state = serviceOf(look)?.state;
      if (state?.posts.includes(target.params.post) === true) return 'service-post-taken';
      return closedReason(look, def);
    },
    use(sim, player, target) {
      restaurant.now()?.takeApron(sim, player, target.params.service, target.params.post);
    },
  },
};
