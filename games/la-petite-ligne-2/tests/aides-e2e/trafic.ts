/**
 * Ce que l'invité envoie et reçoit pendant un parcours, lu sur sa WebSocket: ses appuis, les refus
 * de l'hôte, et la place où l'hôte le voit à chaque pas. Les messages se reconnaissent à leur forme
 * (`src/reseau/canaux.ts`); un message d'une autre forme est ignoré.
 */
import type { Page } from '@playwright/test';

export interface SentPress {
  /** Heure du navigateur d'essai (ms) et numéro de la commande avec laquelle l'appui part. */
  readonly at: number;
  readonly seq: number;
  readonly target: string | null;
  readonly verb: string;
}
export interface Refusal {
  readonly at: number;
  /** Pas de l'hôte. */
  readonly tick: number;
  readonly reason: string;
  readonly target: string | null;
}
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly facing: number;
}
export interface Traffic {
  readonly presses: SentPress[];
  readonly refusals: Refusal[];
  /** Clients levés sans manger: le pas de l'hôte où chacun est parti. */
  readonly left: Map<number, number>;
  /** Pas où un service s'est fermé. */
  readonly closed: number[];
  /** Place de l'invité chez l'hôte à chaque pas, et la dernière commande que l'hôte avait jouée. */
  readonly seen: Map<number, Spot & { readonly ack: number }>;
}

type Fields = Readonly<Record<string, unknown>>;
const fieldsOf = (value: unknown): Fields | null =>
  typeof value === 'object' && value !== null ? (value as Fields) : null;
const textOf = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

function dataOf(payload: string | Buffer): Fields | null {
  try {
    // Le relais porte le message du jeu en texte: du JSON dans du JSON.
    const data = fieldsOf(JSON.parse(payload.toString()))?.data;
    return typeof data === 'string' ? fieldsOf(JSON.parse(data)) : null;
  } catch {
    return null;
  }
}

/** À brancher avant l'ouverture de la page (`onGuestPage`). `player`: le rang de l'invité. */
export function listenGuest(page: Page, player: 0 | 1): Traffic {
  const traffic: Traffic = {
    presses: [],
    refusals: [],
    left: new Map(),
    closed: [],
    seen: new Map(),
  };
  page.on('websocket', (socket) => {
    socket.on('framesent', ({ payload }) => {
      const data = dataOf(payload);
      const seq = fieldsOf(listOf(data?.inputs).at(-1))?.seq;
      for (const intent of listOf(data?.intents).map(fieldsOf))
        if (intent?.type === 'act')
          traffic.presses.push({
            at: Date.now(),
            seq: typeof seq === 'number' ? seq : -1,
            target: textOf(intent.target),
            verb: textOf(intent.verb) ?? '',
          });
    });
    socket.on('framereceived', ({ payload }) => {
      const data = dataOf(payload);
      if (typeof data?.tick !== 'number') return;
      for (const event of listOf(data.events).map(fieldsOf)) {
        if (event?.type === 'service_client' && event.what === 'lost')
          if (typeof event.client === 'number') traffic.left.set(event.client, data.tick);
        if (event?.type === 'service_ended') traffic.closed.push(data.tick);
        if (event?.type === 'refused' && event.player === player)
          traffic.refusals.push({
            at: Date.now(),
            tick: data.tick,
            reason: textOf(event.reason) ?? '',
            target: textOf(event.target),
          });
      }
      const [x, y, facing] = listOf(listOf(data.players)[player]);
      if (
        typeof data.ack === 'number' &&
        typeof x === 'number' &&
        typeof y === 'number' &&
        typeof facing === 'number'
      )
        traffic.seen.set(data.tick, { x, y, facing, ack: data.ack });
    });
  });
  return traffic;
}
