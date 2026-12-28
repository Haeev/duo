/**
 * Le tramway sous la touche d'action: la portière ouverte d'une rame à quai (monter), les
 * panneaux d'un arrêt (lire l'horaire). Pur pour la visée (l'invité montre la même bulle et le
 * même refus que l'hôte); les effets sont dans `index.ts`.
 */
import type { PlaceContent } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { TramLineDef } from '../../donnees/schemas/tramway';
import type { Fare } from '../../etat/tramway';
import type { Look } from '../briques/types';
import { ramesNow } from '../monde/trains';
import { evaluateAll } from '../regles/conditions';
import { countItem } from '../sac/inventaire';
import type { PlayerState } from '../../etat/joueur';
import { lineOpen, networkOf } from './lecture';
import { eachDoor, type RamePose } from './rames';
import { TRAMWAY } from './reglages';

const RAME = 'tram-';
export const TRAM_VERBS = { board: 'Monter', read: 'Lire l’horaire' } as const;

export function rameAimId(line: string): string {
  return RAME + line;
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
export function rameAt(look: Look, place: PlaceContent, line: string): RamePose | null {
  return ramesNow(look, place).find((r) => r.line === line && r.phase === 'stopped') ?? null;
}

export function refuseRame(
  look: Look,
  player: PlayerIndex,
  line: TramLineDef,
  rame: RamePose,
): string | null {
  if (!lineOpen(look, line)) return 'tram-line-closed';
  if (rame.visit.leaving === null) return 'tram-to-depot';
  if (rame.open < 1) return 'tram-doors';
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
      visit(rameAimId(line.id), door.x, door.y, () => ({
        verb: TRAM_VERBS.board,
        refusal: refuseRame(look, player, line, rame),
      }));
    });
  }
}

/** L'arrêt dont cet objet de la carte affiche l'horaire, `null` si aucun. */
export function boardStop(look: Look, object: string): string | null {
  for (const stop of Object.values(networkOf(look)?.stops ?? {}))
    if (stop.platform?.boards.includes(object) === true) return stop.id;
  return null;
}

/** La ligne visée par cet identifiant, `null` si ce n'est pas une rame. */
export function parseRameAim(look: Look, id: string): TramLineDef | null {
  if (!id.startsWith(RAME)) return null;
  return networkOf(look)?.lines[id.slice(RAME.length)] ?? null;
}
