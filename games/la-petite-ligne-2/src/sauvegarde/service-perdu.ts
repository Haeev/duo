/**
 * Un service de restaurant qui ne peut plus reprendre: illisible (`format.ts`), ou lisible mais dont
 * la fiche a changé depuis. Lui seul est perdu; ses pourboires vont aux deux bourses, et les joueurs
 * le lisent. Lisible et sa fiche encore là, ses primes aussi, comme à un service interrompu en jeu.
 */
import type { Content } from '../donnees/charger';
import type { ServiceDef } from '../donnees/schemas/service';
import type { WorldState } from '../etat/monde';
import type { ServiceState } from '../etat/service';
import { hourText } from '../simulation/quetes/retour';
import { closedReason, laterToday } from '../simulation/service/lecture';
import { halves, primesOf } from '../simulation/service/primes';
import { RULES } from '../simulation/regles/reglages';
import type { LostService } from './format';
import { fillText, SAVE_TEXTS } from './textes';

/** Tout ce que ce service nomme existe encore: créneau et ses heures, étoile, tables, feux, plats et clients. */
function stillFits(
  content: Content,
  world: WorldState,
  place: string,
  def: ServiceDef,
  state: ServiceState,
): boolean {
  const slot = state.session === null ? def : def.sessions?.find(({ id }) => id === state.session);
  if (slot === undefined) return false;
  // Hors de ses heures, il fermerait au premier pas, compté comme raté.
  const { minutes } = world;
  if (state.phase === 'open' && (minutes < slot.from || minutes >= slot.to)) return false;
  const stations = new Set([...def.room.cook, ...def.room.prep]);
  const known = content.places[place]?.clients ?? {};
  const dishes = [
    ...state.menu,
    ...state.clients.map((client) => client.dish),
    ...state.tickets.map((ticket) => ticket.dish),
  ];
  return (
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
    if (def !== undefined && stillFits(content, world, id, def, service)) continue;
    delete place.service;
    const bonus = def === undefined ? 0 : primesOf(def, service).bonus;
    lost.push({ place: id, service: service.id, tips: service.tally.tips + bonus });
  }
  return lost;
}

/** Quand en refaire un, d'après la fiche et l'heure; vide si le restaurant n'ouvre plus à ce duo. */
function nextChance(content: Content, world: WorldState, def: ServiceDef | undefined): string {
  if (def === undefined) return '';
  const look = { content, world };
  const reason = closedReason(look, def);
  if (reason === null) return ` ${SAVE_TEXTS.nextNow}`;
  if (reason === 'service-locked') return '';
  const later = laterToday(look, def);
  if (later === null) return ` ${SAVE_TEXTS.nextTomorrow}`;
  return ` ${fillText(SAVE_TEXTS.nextToday, { heure: hourText(later) })}`;
}

/** Verse ce que les services perdus avaient rapporté, moitié chacun, et dit ce qui s'est passé. */
export function settleLostServices(
  content: Content,
  world: WorldState,
  lost: readonly LostService[],
): string | null {
  const [first] = lost;
  if (first === undefined) return null;
  const tips = lost.reduce((sum, one) => sum + one.tips, 0);
  const shares = halves(tips);
  for (const player of [0, 1] as const) {
    const purse = world.players[player];
    purse.money = Math.min(RULES.money.max, purse.money + shares[player]);
  }
  const def = content.places[first.place]?.services[first.service ?? ''];
  const where = def?.where;
  return fillText(SAVE_TEXTS.lostService, {
    where: where === undefined ? '' : ` ${where}`,
    next: nextChance(content, world, def),
    kept: tips > 0 ? SAVE_TEXTS.keptTips : SAVE_TEXTS.keptRest,
  });
}
