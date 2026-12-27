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
/** À l'entrée, faute de table: une file le long du mur, à partir de la porte (m). */
const QUEUE = { first: 1.6, step: 0.9 } as const;

function clientId(kind: string, order: number): string {
  return `${PREFIX}.${kind}.${String(order)}`;
}

/** L'apparence d'un client d'après son identifiant de personnage, `null`: ce n'en est pas un. */
export function clientLook(
  content: Content,
  place: string,
  id: string,
): { readonly look: Look | null; readonly kind: string } | null {
  const [head, kind] = id.split('.');
  if (head !== PREFIX || kind === undefined) return null;
  return { kind, look: content.places[place]?.clients[kind]?.look ?? null };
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
  let waiting = 0;
  for (const client of state.clients) {
    if (client.state === 'expected' || client.state === 'gone') continue;
    const id = clientId(client.type, client.id);
    if (client.table === null) {
      if (interior === undefined) continue;
      // La porte est au milieu du mur ouest: la file s'allonge vers le sud, dos au mur.
      const y = interior.at.y + interior.height / 2 + QUEUE.first + waiting * QUEUE.step;
      guests[id] = figure(interior.at.x + 0.9, y, 0, null);
      waiting += 1;
      continue;
    }
    const seat = def.room.tables[client.table - 1]?.seat;
    const chair = map.objects.find((o) => o.id === seat);
    if (chair === undefined) continue;
    // Façade de la chaise: 0 au sud, puis est, nord, ouest.
    const facing = Math.PI / 2 - (chair.rotation * Math.PI) / 2;
    guests[id] = figure(chair.x, chair.y, facing, chair.id);
  }
  return { ...place, villagers: { ...place.villagers, ...guests } };
}
