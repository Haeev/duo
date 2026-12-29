/**
 * Le tramway sous la touche d'action: la portière ouverte d'une rame à quai (monter), les
 * panneaux d'un arrêt (lire l'horaire). Pur pour la visée (l'invité montre la même bulle et le
 * même refus que l'hôte); les effets sont dans `index.ts`.
 */
import type { PlaceContent } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { TramNetwork } from '../../donnees/charger-temps';
import type { TramLineDef } from '../../donnees/schemas/tramway';
import type { Fare } from '../../etat/tramway';
import type { Look } from '../briques/types';
import { ramesNow } from '../monde/trains';
import { evaluateAll } from '../regles/conditions';
import { countItem } from '../sac/inventaire';
import type { PlayerState } from '../../etat/joueur';
import { leadsSomewhere, lineOpen, networkOf } from './lecture';
import { eachDoor, type RamePose } from './rames';
import { TRAMWAY } from './reglages';

const RAME = 'tram-';
export const TRAM_VERBS = { board: 'Monter', read: 'Lire l’horaire' } as const;

/** La même ligne a une rame à plusieurs arrêts à la fois: la cible nomme aussi le sien. */
export function rameAimId(line: string, stop: string): string {
  return `${RAME}${line}-${stop}`;
}

/** Comment ce joueur paierait: libre passage, ticket en poche, pièces; `null`: il n'a rien. */
export function fareOf(look: Look, player: PlayerIndex, line: TramLineDef): Fare | null {
  const { fare } = line;
  if (
    fare.free !== null &&
    evaluateAll({ world: look.world, content: look.content, actor: player }, fare.free)
  )
    return 'badge';
  const me = look.world.players[player] as PlayerState;
  if (fare.ticket !== null && countItem(me, fare.ticket) > 0) return 'ticket';
  return me.money >= fare.cents ? 'cash' : null;
}

/** La rame à quai que désigne cette cible, `null` si elle n'est plus là. */
export function rameAt(look: Look, place: PlaceContent, id: string): RamePose | null {
  return (
    ramesNow(look, place).find((r) => r.phase === 'stopped' && rameAimId(r.line, r.stop) === id) ??
    null
  );
}

export function refuseRame(
  look: Look,
  player: PlayerIndex,
  line: TramLineDef,
  rame: RamePose,
): string | null {
  if (!lineOpen(look, line)) return 'tram-line-closed';
  if (rame.visit.leaving === null) return 'tram-to-depot';
  if (!leadsSomewhere(networkOf(look), rame.visit.leaving.service, rame.visit.leaving.rank))
    return 'tram-nowhere';
  // Dès qu'elles s'ouvrent: à un arrêt en route, elles ne restent grandes ouvertes qu'un instant.
  if (rame.open <= 0) return 'tram-doors';
  return fareOf(look, player, line) === null ? 'tram-no-fare' : null;
}

/** Présente à la visée les portières des rames à quai. */
export function eachRameAim(
  look: Look,
  place: PlaceContent,
  player: PlayerIndex,
  visit: (
    id: string,
    x: number,
    y: number,
    offer: () => { verb: string; refusal: string | null },
  ) => void,
): void {
  const network = networkOf(look);
  if (network === null) return;
  for (const rame of ramesNow(look, place)) {
    const line = network.lines[rame.line];
    if (line === undefined || rame.phase !== 'stopped') continue;
    eachDoor(line, rame, TRAMWAY.doorSide, (door) => {
      visit(rameAimId(line.id, rame.stop), door.x, door.y, () => ({
        verb: TRAM_VERBS.board,
        refusal: refuseRame(look, player, line, rame),
      }));
    });
  }
}

/** Objet de la carte vers arrêt, une fois par réseau: la visée le demande pour chaque meuble. */
const boards = new WeakMap<TramNetwork, Map<string, string>>();

/** L'arrêt dont cet objet de la carte affiche l'horaire, `null` si aucun. */
export function boardStop(look: Look, object: string): string | null {
  const network = networkOf(look);
  if (network === null) return null;
  let stops = boards.get(network);
  if (stops === undefined) {
    stops = new Map();
    for (const stop of Object.values(network.stops))
      for (const id of stop.platform?.boards ?? []) stops.set(id, stop.id);
    boards.set(network, stops);
  }
  return stops.get(object) ?? null;
}

/** La ligne visée par cet identifiant, `null` si ce n'est pas une rame. */
export function parseRameAim(look: Look, id: string): TramLineDef | null {
  if (!id.startsWith(RAME)) return null;
  const network = networkOf(look);
  for (const stop of Object.values(network?.stops ?? {}))
    for (const quay of stop.platform?.quays ?? [])
      if (rameAimId(quay.line, stop.id) === id) return network?.lines[quay.line] ?? null;
  return null;
}
