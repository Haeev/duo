/**
 * Un service de restaurant qui ne peut plus reprendre: illisible (`format.ts`), ou lisible mais dont
 * la fiche a changé depuis. Lui seul est perdu; ses pourboires vont aux deux bourses, comme à sa
 * fermeture, et les joueurs le lisent.
 */
import type { Content } from '../donnees/charger';
import type { ServiceDef } from '../donnees/schemas/service';
import type { WorldState } from '../etat/monde';
import type { ServiceState } from '../etat/service';
import { RULES } from '../simulation/regles/reglages';
import type { LostService } from './format';
import { fillText, SAVE_TEXTS } from './textes';

/** Tout ce que ce service nomme existe encore: créneau, étoile, tables, feux, plats et clients. */
function stillFits(content: Content, place: string, def: ServiceDef, state: ServiceState): boolean {
  const stations = new Set([...def.room.cook, ...def.room.prep]);
  const known = content.places[place]?.clients ?? {};
  const dishes = [
    ...state.menu,
    ...state.clients.map((client) => client.dish),
    ...state.tickets.map((ticket) => ticket.dish),
  ];
  return (
    (state.session === null || def.sessions?.some(({ id }) => id === state.session) === true) &&
    def.levels.some(({ stars }) => stars === state.stars) &&
    state.tables.every(({ id }) => id <= def.room.tables.length) &&
    state.tickets.every(({ station }) => station === null || stations.has(station)) &&
    state.clients.every(({ type }) => type in known) &&
    dishes.every((dish) => dish in content.recipes)
  );
}

/** Retire de l'état les services que leur fiche ne permet plus de finir. */
export function dropOutdatedServices(content: Content, world: WorldState): LostService[] {
  const lost: LostService[] = [];
  for (const [id, place] of Object.entries(world.places)) {
    const { service } = place;
    const here = content.places[id];
    if (service === undefined || here === undefined) continue;
    const def = here.services[service.id];
    if (def !== undefined && stillFits(content, id, def, service)) continue;
    delete place.service;
    lost.push({ place: id, service: service.id, tips: service.tally.tips });
  }
  return lost;
}

/** Verse les pourboires des services perdus, moitié chacun, et dit ce qui s'est passé. */
export function settleLostServices(
  content: Content,
  world: WorldState,
  lost: readonly LostService[],
): string | null {
  const [first] = lost;
  if (first === undefined) return null;
  const tips = lost.reduce((sum, one) => sum + one.tips, 0);
  const half = Math.floor(tips / 2);
  for (const [player, share] of [
    [world.players[0], tips - half],
    [world.players[1], half],
  ] as const)
    player.money = Math.min(RULES.money.max, player.money + share);
  const where = content.places[first.place]?.services[first.service ?? '']?.where;
  return fillText(SAVE_TEXTS.lostService, {
    where: where === undefined ? '' : ` ${where}`,
    kept: tips > 0 ? SAVE_TEXTS.keptTips : SAVE_TEXTS.keptRest,
  });
}
