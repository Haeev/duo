// Trames scellées (ADR 0007, amendement du 2026-12-29).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ManualClock } from '../src/clock.ts';
import { DEFAULT_CONFIG } from '../src/config.ts';
import { runCalleeHandshake, runCallerHandshake } from '../src/handshake.ts';
import type { CalleeDecision, HandshakeFailure, SelfIdentity } from '../src/handshake.ts';
import { Link } from '../src/link.ts';
import type { GamePayload } from '../src/link.ts';
import type { RandomSource } from '../src/random.ts';
import { canSeal, markedNonce, sealConnection, sealKeys } from '../src/seal.ts';
import type { Connection, ConnectionHandlers, Frame } from '../src/transport.ts';

const DUO = '0123456789abcdef0123456789abcdef';
const LINK = '9'.repeat(32);
const KEY = new Uint8Array(32).fill(7);
const CAMILLE = 'aaaaaaaa-0000-4000-8000-000000000001';
const SACHA = 'bbbbbbbb-0000-4000-8000-000000000002';

type Way = 'aller' | 'retour';
/** Ce que fait la machine du milieu d'une trame: la passer, la changer, la perdre ou en ajouter. */
type Relay = (frame: Frame, way: Way, index: number) => readonly Frame[];

/** Tuyau entre l'appelant et l'appelé, avec une machine au milieu. */
class Wire {
  readonly seen: { way: Way; frame: Frame }[] = [];
  readonly closed: number[] = [];
  private readonly queue: (() => void)[] = [];
  private readonly ends: (ConnectionHandlers | null)[] = [null, null];
  private readonly counts = [0, 0];
  private readonly relay: Relay;

  constructor(relay: Relay = (frame) => [frame]) {
    this.relay = relay;
  }

  end(side: 0 | 1): Connection {
    const way: Way = side === 0 ? 'aller' : 'retour';
    const other = 1 - side;
    return {
      remote: { host: '192.168.1.66', port: 39420 },
      direction: side === 0 ? 'outgoing' : 'incoming',
      bufferedAmount: 0,
      setHandlers: (handlers) => {
        this.ends[side] = handlers;
      },
      send: (frame) => {
        const index = this.counts[side] ?? 0;
        this.counts[side] = index + 1;
        this.seen.push({ way, frame });
        for (const passed of this.relay(frame, way, index))
          this.queue.push(() => this.ends[other]?.onFrame(passed));
      },
      close: (code, reason) => {
        this.closed.push(code);
        this.queue.push(() => this.ends[other]?.onClose({ code, reason }));
      },
    };
  }

  run(): void {
    for (let next = this.queue.shift(); next !== undefined; next = this.queue.shift()) next();
  }
}

const fixed = (byte: number): RandomSource => ({
  next: () => 0.5,
  bytes: (length) => new Uint8Array(length).fill(byte),
});

const self = (machine: string, pseudo: string): SelfIdentity => ({
  machine,
  appVersion: '0.5.0',
  instance: 'a'.repeat(32),
  pseudo,
  color: 'carre',
  computer: 'ORDI',
  games: [],
  duos: [],
});

interface End {
  link: Link | null;
  failure: HandshakeFailure | null;
  readonly messages: string[];
  readonly games: GamePayload[];
  troubles: number;
}

function ending(): End {
  return { link: null, failure: null, messages: [], games: [], troubles: 0 };
}

function attach(end: End, clock: ManualClock, connection: Connection, role: 'caller' | 'callee') {
  const link = new Link({
    id: LINK,
    peer: {
      machine: '',
      instance: '',
      pseudo: '',
      color: '',
      computer: '',
      appVersion: '0.5.0',
      games: [],
    } as unknown as Link['peer'],
    config: DEFAULT_CONFIG,
    clock,
    callbacks: {
      onMessage: (message) => end.messages.push(JSON.stringify(message)),
      onGame: (_channel, payload) => end.games.push(payload),
      onHealth: () => undefined,
      onConnectionTrouble: () => {
        end.troubles += 1;
      },
      onBye: () => undefined,
      onOverflow: () => undefined,
      onActivityChange: () => undefined,
      log: () => undefined,
    },
  });
  end.link = link;
  link.attach(connection, role, 0, null);
}

function call(wire: Wire, clock: ManualClock, random = fixed(0x11), formed = false): End {
  const end = ending();
  runCallerHandshake({
    connection: wire.end(0),
    clock,
    config: DEFAULT_CONFIG,
    random,
    self: self(CAMILLE, 'Camille'),
    resume: { link: LINK, received: 0 },
    decideKey: () =>
      formed ? { kind: 'new-duo-allowed' } : { kind: 'existing', key: KEY, duo: DUO },
    onDone: (result) => {
      if (result.ok) attach(end, clock, result.value.connection, 'caller');
      else end.failure = result.failure;
    },
  });
  return end;
}

function answer(wire: Wire, clock: ManualClock, random = fixed(0x11), formed = false): End {
  const end = ending();
  const key: Extract<CalleeDecision, { kind: 'accept' }>['key'] = formed
    ? { kind: 'new-duo', duo: DUO }
    : { kind: 'existing', key: KEY, duo: DUO };
  runCalleeHandshake({
    connection: wire.end(1),
    clock,
    config: DEFAULT_CONFIG,
    random,
    self: self(formed ? SACHA : CAMILLE, 'Sacha'),
    decide: () => ({ kind: 'accept', link: LINK, resumed: false, received: 0, key }),
    onIncompatible: () => undefined,
    onDone: (result) => {
      if (result.ok) attach(end, clock, result.value.connection, 'callee');
      else end.failure = result.failure;
    },
  });
  return end;
}

/** Deux Duo d'aujourd'hui, et quelqu'un au milieu. */
function both(relay?: Relay, formed = true) {
  const wire = new Wire(relay);
  const clock = new ManualClock();
  const callee = answer(wire, clock, fixed(0x33), formed);
  const caller = call(wire, clock, fixed(0x11), formed);
  wire.run();
  return { wire, clock, caller, callee };
}

const flip = (frame: Frame, at: number): Frame => {
  if (typeof frame === 'string') return frame;
  const copy = frame.slice();
  copy[at] = (copy[at] ?? 0) ^ 1;
  return copy;
};

describe('relais entre deux Duo d’aujourd’hui', () => {
  it('ne lit plus rien après l’ouverture, et tout arrive', () => {
    const { wire, caller, callee } = both();
    caller.link?.sendReliable('app.save', { k: 'head', label: 'Aubrune, jour 41' });
    caller.link?.sendGame(1, new Uint8Array([1, 2, 3]), 'reliable');
    callee.link?.sendGame(0, { tick: 12 }, 'latest');
    wire.run();
    expect(callee.messages.join()).toContain('Aubrune, jour 41');
    expect(callee.games).toEqual([new Uint8Array([1, 2, 3])]);
    expect(caller.games).toEqual([{ tick: 12 }]);
    const clear = wire.seen.filter(({ frame }) => typeof frame === 'string');
    expect(clear.map(({ frame }) => (JSON.parse(String(frame)) as { type: string }).type)).toEqual([
      'hello',
      'welcome',
    ]);
    const sealed = wire.seen.flatMap(({ frame }) => (typeof frame === 'string' ? [] : [frame]));
    expect(sealed.length).toBeGreaterThan(4);
    for (const frame of sealed)
      expect(Buffer.from(frame).toString('latin1')).not.toMatch(/Aubrune|app\.|ping|auth|ready/);
  });

  it('ce qu’il change, rejoue, retire, déplace ou ajoute ferme la connexion sans rien livrer', () => {
    // Trames de l'appelant: 0 `hello`, 1 `auth`, 2 battement, 3 réponse au battement, 4 et 5 messages.
    const TRICKS: Record<string, () => Relay> = {
      'premier octet': () => (frame, way, index) =>
        way === 'aller' && index === 4 ? [flip(frame, 0)] : [frame],
      contrôle: () => (frame, way, index) =>
        way === 'aller' && index === 4 ? [flip(frame, frame.length - 1)] : [frame],
      retirée: () => (frame, way, index) => (way === 'aller' && index === 4 ? [] : [frame]),
      'en clair': () => (frame, way, index) =>
        way === 'aller' && index === 4
          ? [JSON.stringify({ type: 'app.save', seq: 1, k: 'faux' })]
          : [frame],
      'renvoyée à l’expéditeur': () => {
        let mine: Frame | null = null;
        return (frame, way, index) => {
          if (way === 'retour' && index === 2) mine = frame;
          return way === 'aller' && index === 4 && mine !== null ? [mine] : [frame];
        };
      },
      déplacée: () => {
        let held: Frame | null = null;
        return (frame, way, index) => {
          if (way === 'aller' && index === 4) {
            held = frame;
            return [];
          }
          return held !== null && way === 'aller' && index === 5 ? [frame, held] : [frame];
        };
      },
    };
    for (const [name, relay] of Object.entries(TRICKS)) {
      const { wire, caller, callee } = both(relay());
      expect(callee.link, name).not.toBeNull();
      caller.link?.sendReliable('app.save', { k: 'une' });
      caller.link?.sendReliable('app.save', { k: 'deux' });
      wire.run();
      expect(callee.messages, name).toEqual([]);
      expect(callee.troubles, name).toBe(1);
      expect(wire.closed, name).toContain(4005);
    }
    const replayed = both((frame, way, index) =>
      way === 'aller' && index === 4 ? [frame, frame] : [frame],
    );
    replayed.caller.link?.sendReliable('app.save', { k: 'une' });
    replayed.wire.run();
    expect(replayed.callee.messages).toHaveLength(1);
    expect(replayed.callee.troubles).toBe(1);
  });

  it('une ouverture retouchée échoue avant toute liaison: marque, reprise, versions, joueur', () => {
    const rewrite =
      (change: (fields: Record<string, unknown>) => void, on: Way | 'deux'): Relay =>
      (frame, way, index) => {
        if (index !== 0 || typeof frame !== 'string' || (on !== 'deux' && way !== on))
          return [frame];
        const fields = JSON.parse(frame) as Record<string, unknown>;
        change(fields);
        return [JSON.stringify(fields)];
      };
    const unmark = (fields: Record<string, unknown>): void => {
      fields.nonce = Buffer.from(new Uint8Array(16).fill(0x44)).toString('base64url');
    };
    const attempts: Relay[] = [
      rewrite(unmark, 'aller'),
      rewrite(unmark, 'retour'),
      rewrite(unmark, 'deux'),
      rewrite((fields) => {
        fields.resume = { link: LINK, received: 99 };
      }, 'aller'),
      rewrite((fields) => {
        fields.received = 99;
      }, 'retour'),
      rewrite((fields) => {
        fields.profile = { pseudo: 'Intrus', color: 'carre' };
      }, 'retour'),
      rewrite((fields) => {
        fields.appVersion = '0.4.0';
      }, 'deux'),
    ];
    for (const formed of [true, false])
      for (const [index, relay] of attempts.entries()) {
        const wire = new Wire(relay);
        const clock = new ManualClock();
        const callee = ending();
        runCalleeHandshake({
          connection: wire.end(1),
          clock,
          config: DEFAULT_CONFIG,
          random: fixed(0x33),
          self: self(SACHA, 'Sacha'),
          decide: () => ({
            kind: 'accept',
            link: LINK,
            resumed: false,
            received: 0,
            key: formed ? { kind: 'new-duo', duo: DUO } : { kind: 'existing', key: KEY, duo: DUO },
          }),
          onIncompatible: () => undefined,
          onDone: (result) => {
            if (result.ok) attach(callee, clock, result.value.connection, 'callee');
            else callee.failure = result.failure;
          },
        });
        const caller = call(wire, clock, fixed(0x11), formed);
        wire.run();
        const name = `${String(formed)} ${String(index)}`;
        expect([caller.link, callee.link], name).toEqual([null, null]);
      }
  });
});

describe('sceau', () => {
  it('deux connexions du même duo n’ont jamais les mêmes clés, ni les deux sens entre eux', () => {
    const one = sealKeys(KEY, 'hello 1', 'welcome 1', 'appelant');
    const two = sealKeys(KEY, 'hello 2', 'welcome 1', 'appelant');
    const three = sealKeys(KEY, 'hello 1', 'welcome 2', 'appelant');
    const all = [one, two, three].flatMap((keys) => [keys.send, keys.receive]);
    expect(new Set(all.map((key) => Buffer.from(key).toString('hex'))).size).toBe(6);
    const other = sealKeys(KEY, 'hello 1', 'welcome 1', 'appele');
    expect([other.send, other.receive]).toEqual([one.receive, one.send]);
  });

  it('le tirage garde 12 octets au hasard et porte la marque', () => {
    expect(canSeal(markedNonce(fixed(0x11)))).toBe(true);
    expect(canSeal(Buffer.alloc(16, 0x11).toString('base64url'))).toBe(false);
  });

  it('les plus grandes trames passent, vides et accents compris', () => {
    const wire = new Wire();
    const caller = sealConnection(wire.end(0), sealKeys(KEY, 'a', 'b', 'appelant'));
    const callee = sealConnection(wire.end(1), sealKeys(KEY, 'a', 'b', 'appele'));
    const got: Frame[] = [];
    callee.setHandlers({ onFrame: (frame) => got.push(frame), onClose: () => undefined });
    const sent: Frame[] = ['', 'été à Aubrune', new Uint8Array(0), new Uint8Array(128 * 1024)];
    for (const frame of sent) caller.send(frame);
    wire.run();
    expect(got).toEqual(sent);
  });
});

/** Trames émises par le vrai code de Duo 0.4.0: `donnees/duo-0-4-0.json`. */
interface Recorded {
  readonly ordinaire: { readonly appelant: string[]; readonly appele: string[] };
  readonly hasard: { readonly appelant: string[]; readonly appele: string[] };
}
const OLD = JSON.parse(
  readFileSync(new URL('./donnees/duo-0-4-0.json', import.meta.url), 'utf8'),
) as Recorded;
const thaw = (text: string): Frame =>
  text.startsWith('base64url:')
    ? new Uint8Array(Buffer.from(text.slice('base64url:'.length), 'base64url'))
    : text;

/** Rejoue Duo 0.4: `hello` d'abord s'il appelle, puis le reste à mesure que l'autre répond. */
function replay(wire: Wire, side: 0 | 1, frames: readonly string[]): { closed: boolean } {
  const connection = wire.end(side);
  const state = { closed: false };
  let next = 0;
  const say = (count: number): void => {
    for (const text of frames.slice(next, next + count)) connection.send(thaw(text));
    next += count;
  };
  let heard = 0;
  connection.setHandlers({
    onFrame: (frame) => {
      heard += 1;
      // Duo 0.4 ferme sur une trame binaire pendant l'ouverture (`malformed`).
      if (heard <= 2 && typeof frame !== 'string') {
        connection.close(4003, 'malformed');
        return;
      }
      if (heard === 1) say(1);
      else if (heard === 2) say(frames.length);
    },
    onClose: () => {
      state.closed = true;
    },
  });
  if (side === 0) say(1);
  return state;
}

describe('Duo 0.4 en face', () => {
  it('appelle ou répond comme avant, en clair, et ses messages arrivent', () => {
    for (const side of [0, 1] as const) {
      const wire = new Wire();
      const clock = new ManualClock();
      let end: End;
      if (side === 0) {
        end = answer(wire, clock);
        replay(wire, 0, OLD.ordinaire.appelant);
      } else {
        replay(wire, 1, OLD.ordinaire.appele);
        end = call(wire, clock);
      }
      wire.run();
      expect(end.failure).toBeNull();
      expect(end.messages).toEqual([
        JSON.stringify({ type: 'app.save', body: { type: 'app.save', seq: 1, k: 'busy' } }),
      ]);
      expect(end.games).toEqual([new Uint8Array([1, 2, 3])]);
      expect(end.troubles).toBe(0);
      expect(
        wire.seen.every(({ frame }) => typeof frame === 'string' || frame.byteLength === 11),
      ).toBe(true);
    }
  });

  it('dont le tirage finit par hasard comme la marque: l’ouverture échoue, l’appel suivant passe', () => {
    for (const side of [0, 1] as const) {
      const clock = new ManualClock();
      const first = new Wire();
      const failed =
        side === 0
          ? (() => {
              const end = answer(first, clock);
              replay(first, 0, OLD.hasard.appelant);
              return end;
            })()
          : (() => {
              replay(first, 1, OLD.hasard.appele);
              return call(first, clock);
            })();
      first.run();
      expect(failed.link).toBeNull();
      // Ni « preuve fausse » ni refus: l'adresse n'est pas mise de côté, il suffit de rappeler.
      expect(failed.failure).toBe('closed');
      const second = new Wire();
      const passed =
        side === 0
          ? (() => {
              const end = answer(second, clock);
              replay(second, 0, OLD.ordinaire.appelant);
              return end;
            })()
          : (() => {
              replay(second, 1, OLD.ordinaire.appele);
              return call(second, clock);
            })();
      second.run();
      expect(passed.link).not.toBeNull();
      expect(passed.messages).toHaveLength(1);
    }
  });
});
