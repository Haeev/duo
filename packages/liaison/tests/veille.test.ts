// Heure de session après une mise en veille (relecture du son d'Aubrune, IE02). L'horloge du
// processus s'arrête pendant que l'ordinateur dort; l'écart mesuré avec l'autre machine doit le
// rattraper, sinon les deux ordinateurs côte à côte joueraient le même air décalé.
import { describe, expect, it } from 'vitest';
import { ManualClock, type Clock } from '../src/clock.ts';
import { createConfig } from '../src/config.ts';
import { Link, type LinkCallbacks, type PeerInfo } from '../src/link.ts';
import type { Connection, ConnectionHandlers, Frame } from '../src/transport.ts';

const ID = '0123456789abcdef0123456789abcdef';
const PEER: PeerInfo = {
  machine: 'bbbbbbbb-0000-4000-8000-000000000002',
  instance: 'bbbbbbbb-0000-4000-8000-0000000000ff',
  appVersion: '0.1.0',
  protocol: 1,
  pseudo: 'Sacha',
  color: 'carre',
  computer: 'PC',
  games: [],
};
const config = createConfig();
/** Écart au-delà duquel la musique se recale (`musique.json`, `resyncSeconds`), en ms. */
const HEARD_MS = 80;

/** Deux bouts de connexion; `latency`: aller simple (ms), relu à chaque trame. */
function connectionPair(clock: ManualClock, latency: () => number): [Connection, Connection] {
  const handlers: (ConnectionHandlers | null)[] = [null, null];
  const make = (side: 0 | 1): Connection => ({
    remote: { host: `192.168.1.${side === 0 ? '20' : '10'}`, port: 39420 },
    direction: side === 0 ? 'outgoing' : 'incoming',
    bufferedAmount: 0,
    setHandlers: (next) => {
      handlers[side] = next;
    },
    send: (frame: Frame) => {
      clock.setTimeout(() => handlers[1 - side]?.onFrame(frame), latency());
    },
    close: () => undefined,
  });
  return [make(0), make(1)];
}

function createLink(clock: Clock): Link {
  const callbacks: LinkCallbacks = {
    onMessage: () => undefined,
    onGame: () => undefined,
    onHealth: () => undefined,
    onConnectionTrouble: () => undefined,
    onBye: () => undefined,
    onOverflow: () => undefined,
    onActivityChange: () => undefined,
    log: () => undefined,
  };
  return new Link({ id: ID, peer: PEER, config, clock, callbacks });
}

/**
 * L'invité dort `sleepMs`, la liaison reprend. Rend l'erreur de son heure de session (ms) à chaque
 * dixième de seconde après le retour. `before` et `after`: latence avant et après la veille.
 */
function afterSleep(sleepMs: number, before: number, after: number): number[] {
  const time = new ManualClock(1_000_000);
  let asleep = 0;
  // L'horloge de l'invité a sa propre origine, et n'avance pas pendant qu'il dort.
  const guestClock: Clock = {
    now: () => time.now() - 5_000 - asleep,
    setTimeout: (callback, delay) => time.setTimeout(callback, delay),
  };
  let latency = before;
  const host = createLink(time);
  const guest = createLink(guestClock);
  const connect = (): void => {
    const [first, second] = connectionPair(time, () => latency);
    host.attach(first, 'caller', guest.received, null);
    guest.attach(second, 'callee', host.received, null);
    host.setLocalActive(true);
    guest.setLocalActive(true);
  };
  const error = (): number => guestClock.now() + guest.clockOffset() - time.now();
  connect();
  time.advance(20_000);
  expect(Math.abs(error())).toBeLessThan(HEARD_MS);

  host.dropConnection();
  guest.dropConnection();
  time.advance(sleepMs);
  asleep += sleepMs;
  latency = after;
  connect();
  const errors: number[] = [];
  for (let t = 0; t < 30_000; t += 100) {
    errors.push(error());
    time.advance(100);
  }
  host.close('quit', false);
  guest.close('quit', false);
  return errors;
}

/** Secondes écoulées avant que l'erreur passe, pour de bon, sous ce que la musique tolère. */
const settledAfter = (errors: readonly number[]): number =>
  (errors.findLastIndex((e) => Math.abs(e) >= HEARD_MS) + 1) / 10;

describe('heure de session après une veille', () => {
  it.each([
    ['latence inchangée', 2, 2],
    ['réseau plus lent au réveil', 2, 12],
  ])('%s: elle se corrige seule', (_name, before, after) => {
    const errors = afterSleep(120_000, before, after);
    const settled = settledAfter(errors);
    process.stdout.write(`veille, ${_name}: juste après ${String(settled)} s\n`);
    // Jusque-là, l'invité garde l'heure d'avant la veille: en retard de toute sa durée.
    expect(errors[0]).toBeCloseTo(-120_000, -2);
    // Au pire, le temps que les mesures d'avant sortent toutes de la fenêtre.
    const window = (config.clockSamples * config.heartbeatActiveMs) / 1000;
    expect(settled).toBeLessThanOrEqual(window + 1);
    expect(Math.abs(errors.at(-1) ?? Number.NaN)).toBeLessThan(HEARD_MS);
  });
});
