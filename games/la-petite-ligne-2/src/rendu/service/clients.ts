/**
 * Les clients d'un service, dessinés comme des habitants (même assemblage, mêmes poses): la couche
 * des personnages reçoit un lieu où ils sont assis à leur table ou debout à l'entrée. La salle
 * seule les voit: à la cuisine, ils n'entrent même pas dans la scène.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { Look } from '../../donnees/schemas/personnage';
import type { PlaceState, VillagerState } from '../../etat/lieu';
import type { DeepReadonly, ReadonlyWorld } from '../../etat/monde';
import { postOf, serviceOf } from '../../simulation/service/lecture';

const PREFIX = 'client';
/** File d'attente (m): écart entre deux clients, et celui d'un couple, côte à côte. */
const QUEUE = { step: 0.9, beside: 0.7 } as const;
const TOWARD = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] } as const;

const COMPANION = 'compagnon';

function clientId(kind: string, order: number, companion = false): string {
  const id = `${PREFIX}.${kind}.${String(order)}`;
  return companion ? `${id}.${COMPANION}` : id;
}

/** L'apparence d'un client d'après son identifiant de personnage, `null`: ce n'en est pas un. */
export function clientLook(
  content: Content,
  place: string,
  id: string,
): { readonly look: Look | null; readonly kind: string } | null {
  const [head, kind, , who] = id.split('.');
  if (head !== PREFIX || kind === undefined) return null;
  const type = content.places[place]?.clients[kind];
  return { kind, look: (who === COMPANION ? type?.companion : type?.look) ?? null };
}

function figure(x: number, y: number, facing: number, seat: string | null): VillagerState {
  return {
    met: [false, false],
    talkingWith: null,
    body: { x, y, facing, speed: 0 },
    life: {
      presence: 'here',
      entry: 0,
      activity: null,
      pose: seat === null ? 'stand' : 'sit',
      gesture: null,
      seat: seat === null ? null : [seat, 0],
      emote: null,
      emoteUntil: 0,
      gaze: null,
    },
  };
}

/** Le lieu tel que le voit ce joueur: avec ses clients s'il est en salle, inchangé sinon. */
export function withClients(
  content: Content,
  world: ReadonlyWorld,
  place: DeepReadonly<PlaceState>,
  local: PlayerIndex,
): DeepReadonly<PlaceState> {
  const look = { content, world };
  if (postOf(look, local) !== 'salle') return place;
  const found = serviceOf(look);
  const map = content.places[world.common.place]?.map;
  if (found === null || map === undefined) return place;
  const { state, def } = found;
  const guests: Record<string, VillagerState> = {};
  const interior = content.places[world.common.place]?.interiors.find((i) => i.id === def.interior);
  const clients = content.places[world.common.place]?.clients;
  let waiting = 0;
  for (const client of state.clients) {
    if (client.state === 'expected' || client.state === 'gone') continue;
    const id = clientId(client.type, client.id);
    const pair = clients?.[client.type]?.companion !== undefined;
    if (client.table === null) {
      if (interior === undefined) continue;
      // Où l'on attend et vers où la file s'allonge: la fiche du service le dit.
      const { queue } = def.room;
      const [dx, dy] = TOWARD[queue.toward];
      const x = interior.at.x + queue.x + dx * waiting * QUEUE.step;
      const y = interior.at.y + queue.y + dy * waiting * QUEUE.step;
      guests[id] = figure(x, y, 0, null);
      if (pair)
        guests[clientId(client.type, client.id, true)] = figure(
          x + Math.abs(dy) * QUEUE.beside,
          y + Math.abs(dx) * QUEUE.beside,
          0,
          null,
        );
      waiting += 1;
      continue;
    }
    const { seat, across } = def.room.tables[client.table - 1] ?? {};
    const sit = (who: string, on: string | undefined): void => {
      const chair = map.objects.find((o) => o.id === on);
      if (chair === undefined) return;
      // Façade de la chaise: 0 au sud, puis est, nord, ouest.
      const facing = Math.PI / 2 - (chair.rotation * Math.PI) / 2;
      guests[who] = figure(chair.x, chair.y, facing, chair.id);
    };
    sit(id, seat);
    if (pair) sit(clientId(client.type, client.id, true), across);
  }
  return { ...place, villagers: { ...place.villagers, ...guests } };
}
