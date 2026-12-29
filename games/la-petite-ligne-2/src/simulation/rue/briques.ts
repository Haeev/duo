/**
 * Briques de la rue (inscrites dans `briques/registre.ts`): lire, écouter, nourrir, attendre,
 * regarder une vitrine. Les contrôles (`refuse`) ne lisent que l'état transmis et le contenu:
 * l'invité montre la même bulle et le même refus que l'hôte. Les effets n'ont lieu que chez
 * l'hôte; l'attente à deux et la liste d'envies se jouent dans `index.ts`.
 */
import type { Brick } from '../../donnees/schemas/briques';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { DeepReadonly } from '../../etat/monde';
import type { BrickStates } from '../../etat/briques';
import type { BrickRegistry, Look } from '../briques/registre';
import { deskKeeper } from '../briques/guichet';
import { talkBehaviour, talkTo } from '../briques/parler';
import type { BrickView } from '../briques/types';
import { freeSeat, nearestFreeSeat, settle } from '../briques/postures';
import { recordFind } from '../collections/registre';
import { shopDef } from '../commerces/prix';
import { inHours } from '../monde/calendrier';
import { SIM_HZ } from '../noyau/constantes';
import { bump, otherPlayer, recall, remember } from '../regles/memoire';
import { removeItem } from '../sac/inventaire';
import { tram } from '../tramway/porte';
import { nextPassage, readVariant } from './lecture';
import { STREET } from './reglages';

type FeedBrick = Extract<Brick, { brick: 'feed' }>;
type BrowseBrick = Extract<Brick, { brick: 'browse' }>;

/** Le commerçant derrière son étal tenu, s'il a quelque chose à dire; `null`: on regarde l'étal. */
function stallKeeper(
  look: Look,
  player: PlayerIndex,
  target: BrickView<BrowseBrick>,
): string | null {
  const shop = target.params.held === true ? shopDef(look, target.params.shop) : null;
  const keeper = shop === null ? null : deskKeeper(look, target, shop.keeper);
  return keeper !== null && talkBehaviour.refuse(look, player, keeper) === null ? keeper : null;
}

const BROWSE_VERB = 'Regarder la vitrine';

/** L'objet de `accepts` que ce joueur donnera, dans l'ordre de la fiche; `null`: il n'a rien. */
export function feedItem(look: Look, player: PlayerIndex, brick: FeedBrick): string | null {
  const state = look.world.players[player];
  const slots = state.bag === null ? state.toolbar : [...state.toolbar, ...state.bag.slots];
  for (const item of brick.accepts)
    if (slots.some((stack) => stack !== null && stack.item === item && stack.count > 0))
      return item;
  return null;
}

/** Ce joueur a déjà nourri ce groupe aujourd'hui. */
function fedToday(look: Look, player: PlayerIndex, states: DeepReadonly<BrickStates>): boolean {
  return states.feed?.days[player] === look.world.common.day;
}

/** Ce joueur a entendu cet air (sa propre écoute, pas celle de l'autre). */
function heard(look: Look, player: PlayerIndex, entry: string): boolean {
  const counts = look.world.progress.album?.f[entry];
  return counts !== undefined && counts[5 + player] !== 0;
}

export const STREET_BRICKS: BrickRegistry = {
  read: {
    verb: 'Lire',
    verbOf(_look, _player, target) {
      return target.params.verb ?? 'Lire';
    },
    refuse() {
      return null;
    },
    use(sim, player, target) {
      const { params } = target;
      // Ce que l'un lit s'inscrit au carnet commun, une fois, au nom de qui l'a lu.
      const noted =
        params.notebook !== undefined &&
        recall(sim.world, params.notebook) === null &&
        remember(sim, params.notebook, true, player);
      sim.emit({
        type: 'read_opened',
        player,
        target: target.id,
        prop: target.type,
        variant: readVariant(sim, target.id, params),
        noted,
      });
    },
  },
  listen: {
    verb: 'Écouter',
    refuse(look, _player, target) {
      const hours = target.params.hours;
      return hours !== null && !inHours(hours, look.world.minutes) ? 'nothing-playing' : null;
    },
    use(sim, player, target) {
      const entry = target.params.entry;
      const fresh = !heard(sim, player, entry);
      if (fresh) recordFind(sim, player, entry);
      sim.emit({ type: 'listened', player, target: target.id, entry, fresh });
    },
  },
  feed: {
    verb: 'Nourrir',
    verbOf(_look, _player, target) {
      return target.params.verb ?? 'Nourrir';
    },
    gesture(_look, _player, target) {
      return { clip: target.params.clip, seconds: target.params.seconds };
    },
    refuse(look, player, target) {
      if (fedToday(look, player, target.states)) return 'fed-today';
      return feedItem(look, player, target.params) === null ? 'nothing-to-give' : null;
    },
    use(sim, player, target) {
      const { params } = target;
      const item = feedItem(sim, player, params);
      if (item === null || !removeItem(sim.world.players[player], item, 1)) return;
      sim.touch('players');
      const day = sim.world.common.day;
      const tick = sim.world.tick;
      const state = (target.states.feed ??= { days: [0, 0], ticks: [0, 0] });
      const other = otherPlayer(player);
      const otherToday = state.days[other] === day;
      const together =
        otherToday && tick - (state.ticks[other] ?? 0) <= STREET.feed.togetherSeconds * SIM_HZ;
      state.days[player] = day;
      state.ticks[player] = tick;
      sim.touch('place');
      // Le lien d'un animal nommé monte d'un point par jour nourri, pas par joueur.
      let bond: number | null = null;
      if (params.bond !== undefined) {
        const key = `${STREET.feed.bondPrefix}.${params.bond}`;
        const known = recall(sim.world, key)?.v;
        bond = otherToday ? (typeof known === 'number' ? known : 0) : bump(sim, key, 'duo');
      }
      sim.emit({
        type: 'fed',
        player,
        target: target.id,
        item,
        flock: params.flock,
        together,
        bond,
      });
    },
  },
  wait: {
    verb: 'Attendre',
    refuse(look, player, target) {
      if ((target.states.wait?.[player] ?? null) !== null) return 'already-waiting';
      const engine = tram.now();
      if (engine?.shelterRame(look, target.id) === true) return 'tram-here';
      return (engine?.shelterAsleep(look, target.id) ?? null) === null ? null : 'tram-asleep';
    },
    use(sim, player, target) {
      // L'abri d'un arrêt suit l'horaire de sa ligne; ailleurs, celui de la fiche du meuble.
      const at =
        tram.now()?.shelterPassage(sim, target.id) ?? nextPassage(target.params, sim.world.minutes);
      const waiting = (target.states.wait ??= [null, null]);
      waiting[player] = at;
      sim.touch('place');
      // Un banc d'abri: qui attend s'y assoit, s'il reste une place.
      const def = sim.content.props[target.type];
      const seats = target.states.sit;
      if (def !== undefined && seats !== undefined && freeSeat(seats) >= 0) {
        const seat = nearestFreeSeat(sim, player, target, def, seats);
        if (seat >= 0) settle(sim, player, target, def, seats, seat);
      }
      sim.emit({ type: 'wait_started', player, target: target.id, at });
    },
  },
  browse: {
    verb: BROWSE_VERB,
    verbOf(look, player, target) {
      return stallKeeper(look, player, target) === null ? BROWSE_VERB : talkBehaviour.verb;
    },
    refuse(look, _player, target) {
      return shopDef(look, target.params.shop) === null ? 'no-window' : null;
    },
    use(sim, player, target) {
      const keeper = stallKeeper(sim, player, target);
      if (keeper !== null) talkTo(sim, player, keeper);
      else sim.emit({ type: 'browse_opened', player, target: target.id, shop: target.params.shop });
    },
  },
};
