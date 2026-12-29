// Rattachement (reseau.md, 6.3): aucun duo d'office quand un partenaire est déjà connu.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MAC,
  MAC_ID,
  PC,
  PC_ID,
  advanceUntil,
  createMachine,
  createPair,
  isPresent,
  linkStates,
  startPair,
  stopMachine,
} from './helpers.ts';
import type { Machine, Pair } from './helpers.ts';
import { DEFAULT_CONFIG } from '../src/config.ts';
import { runCalleeHandshake, runCallerHandshake } from '../src/handshake.ts';
import type { CallerSuccess, SelfIdentity } from '../src/handshake.ts';
import { Link } from '../src/link.ts';
import { PROFILE_R1, SimNetwork } from '../src/sim/network.ts';
import type { LinkProfile } from '../src/sim/network.ts';

const THIRD_ID = 'cccccccc-0000-4000-8000-000000000003';
const code = (machine: Machine): string | null => machine.liaison.pairing.view()?.code ?? null;
const yes = (machine: Machine): void => {
  machine.liaison.pairing.accept(code(machine) ?? '');
};
const asked = (pair: Pair): boolean => code(pair.mac) !== null && code(pair.pc) !== null;

/** Au nom du partenaire, sans sa clé. */
const impostor: SelfIdentity = {
  machine: PC_ID,
  appVersion: '0.1.0',
  instance: 'instance-du-faux',
  pseudo: 'Sacha',
  color: 'carre',
  computer: 'FAUX',
  games: [],
  duos: [],
};
const resumedBy = (value: CallerSuccess): boolean => value.welcome.resumed;
/** Celle du partenaire, que ses balises donnent en clair. */
function instanceOf(machine: Machine): string {
  const state = machine.liaison.partner();
  return state.kind === 'present' ? state.partner.instance : '';
}

/** Le PC revient sans sa mémoire de liaison: même machine, clé perdue. */
async function reinstalled(seed = 5, profile?: LinkProfile): Promise<Pair & { before: string }> {
  const pair = createPair(profile, seed);
  await startPair(pair, 1000);
  expect(isPresent(pair.mac)).toBe(true);
  const before = pair.mac.store.current().pairings[0]?.key ?? '';
  await stopMachine(pair.net, pair.pc);
  const pc = createMachine(pair.net, PC, PC_ID, 'Sacha');
  await pc.liaison.start();
  return { net: pair.net, mac: pair.mac, pc, before };
}

describe('partenaire réinstallé', () => {
  it('rien ne passe avant l’accord, et le même code s’affiche des deux côtés', async () => {
    for (const seed of [1, 2, 3, 4]) {
      const pair = await reinstalled(seed);
      advanceUntil(pair.net, () => asked(pair), 8000);
      expect(code(pair.mac)).toMatch(/^\d{6}$/);
      expect(code(pair.pc)).toBe(code(pair.mac));
      expect(pair.mac.liaison.pairing.view()).toMatchObject({ kind: 'known', machine: PC_ID });
      expect([isPresent(pair.mac), isPresent(pair.pc)]).toEqual([false, false]);
      const got = pair.mac.events.app.length;
      expect(pair.mac.liaison.sendApp('save', { k: 'x' })).toBe(false);
      expect(pair.pc.liaison.sendApp('save', { k: 'x' })).toBe(false);
      pair.net.clock.advance(20_000);
      expect(pair.mac.events.app.length).toBe(got);
      expect(pair.mac.store.current().pairings.map((entry) => entry.key)).toEqual([pair.before]);
    }
  });

  it('un seul oui ne suffit pas; les deux relient, et la nouvelle clé remplace l’ancienne', async () => {
    const pair = await reinstalled();
    advanceUntil(pair.net, () => asked(pair), 8000);
    yes(pair.mac);
    pair.net.clock.advance(1000);
    expect(isPresent(pair.mac) || isPresent(pair.pc)).toBe(false);
    expect(pair.pc.liaison.pairing.view()).toMatchObject({ accepted: false, peerAccepted: true });
    yes(pair.pc);
    advanceUntil(pair.net, () => isPresent(pair.mac) && isPresent(pair.pc), 1000);
    expect(pair.mac.liaison.pairing.view()).toBeNull();
    const [mac, pc] = [pair.mac.store.current().pairings, pair.pc.store.current().pairings];
    expect(mac).toHaveLength(1);
    expect(mac[0]?.key).not.toBe(pair.before);
    expect(pc[0]?.key).toBe(mac[0]?.key);
    expect(pair.mac.liaison.sendApp('save', { k: 'x' })).toBe(true);
    pair.net.clock.advance(500);
    expect(pair.pc.events.app.at(-1)?.type).toBe('save');
    // La clé sert ensuite toute seule.
    await stopMachine(pair.net, pair.pc);
    const again = createMachine(pair.net, PC, PC_ID, 'Sacha', {}, pair.pc.store.current());
    await again.liaison.start();
    advanceUntil(pair.net, () => isPresent(again) && isPresent(pair.mac), 5000);
  });

  it('codes différents: liaison fermée, clé d’origine gardée, plus de demande de cette machine', async () => {
    const pair = await reinstalled();
    advanceUntil(pair.net, () => asked(pair), 8000);
    pair.mac.liaison.pairing.refuse();
    pair.net.clock.advance(30_000);
    expect(pair.mac.liaison.pairing.view()).toBeNull();
    expect(isPresent(pair.mac) || isPresent(pair.pc)).toBe(false);
    expect(pair.mac.store.current().pairings.map((entry) => entry.key)).toEqual([pair.before]);
  });
});

type Send = (this: Link, type: string, body?: Readonly<Record<string, unknown>>) => void;
// eslint-disable-next-line @typescript-eslint/unbound-method -- toujours rappelée par `call`, avec sa liaison
const send: Send = Link.prototype.sendReliable;

describe('un programme qui triche', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('ce qu’il envoie avant l’accord n’arrive à personne', async () => {
    const pair = await reinstalled();
    vi.spyOn(Link.prototype, 'sendReliable').mockImplementation(function (this: Link, type, body) {
      send.call(this, type, body);
      if (type === 'pair.open') send.call(this, 'app.save', { k: 'tete' });
    });
    const got = [pair.mac.events.app.length, pair.pc.events.app.length];
    advanceUntil(pair.net, () => asked(pair), 8000);
    pair.net.clock.advance(2000);
    expect([pair.mac.events.app.length, pair.pc.events.app.length]).toEqual(got);
  });

  it('un tirage changé après coup ne donne jamais de code', async () => {
    const pair = await reinstalled();
    vi.spyOn(Link.prototype, 'sendReliable').mockImplementation(function (this: Link, type, body) {
      const mine = this.peer.machine === MAC_ID && type === 'pair.open';
      send.call(this, type, mine ? { nonce: 'A'.repeat(43) } : body);
    });
    const codes = new Set<string | null>();
    pair.mac.liaison.pairing.subscribe(() => codes.add(code(pair.mac)));
    pair.net.clock.advance(8000);
    expect([...codes]).toEqual([null]);
    expect(isPresent(pair.mac)).toBe(false);
  });

  it('une liaison perdue ne se reprend pas sans la clé, ni en appelant ni en répondant', async () => {
    for (const side of ['appelant', 'appelé'] as const) {
      const pair = createPair();
      await startPair(pair, 1000);
      const { net, mac } = pair;
      const instance = instanceOf(mac);
      expect(instance).not.toBe('');
      net.removeHost(PC);
      const driver = net.addHost(PC);
      const common = { clock: net.clock, config: DEFAULT_CONFIG, random: driver.random };
      let tried = 0;
      let reached = 0;
      await driver.listen({
        port: DEFAULT_CONFIG.basePort,
        onConnection: (connection) => {
          runCalleeHandshake({
            ...common,
            connection,
            self: impostor,
            decide: (hello) => {
              const resume = hello.resume;
              if (resume === undefined) return { kind: 'reject', reason: 'busy' };
              tried += 1;
              if (side === 'appelé') {
                const key = { kind: 'new-duo', duo: 'd'.repeat(32) } as const;
                return { kind: 'accept', link: resume.link, resumed: true, received: 0, key };
              }
              driver.dialer.dial({ host: MAC, port: DEFAULT_CONFIG.basePort }, 1000, {
                onFail: () => undefined,
                onOpen: (call) => {
                  runCallerHandshake({
                    ...common,
                    connection: call,
                    self: { ...impostor, instance },
                    resume: { link: resume.link, received: 0 },
                    decideKey: () => ({ kind: 'new-duo-allowed' }),
                    onDone: (result) => {
                      if (result.ok && resumedBy(result.value)) reached += 1;
                    },
                  });
                },
              });
              return { kind: 'reject', reason: 'busy' };
            },
            onIncompatible: () => undefined,
            onDone: () => undefined,
          });
        },
      });
      const before = linkStates(mac).length;
      net.clock.advance(20_000);
      expect(tried).toBeGreaterThan(0);
      expect(reached).toBe(0);
      // Perdue, ou en attente de l'accord: jamais de nouveau « reliée ».
      expect(linkStates(mac).slice(before)).not.toContain('connected');
      expect(mac.store.current().pairings).toHaveLength(1);
    }
  });
});

describe('ce qui interrompt', () => {
  it('Duo relancé juste après la première rencontre: la clé ne reste pas provisoire', async () => {
    for (const who of [PC, MAC])
      for (let cut = 100; cut <= 900; cut += 10) {
        const net = new SimNetwork({ profile: PROFILE_R1, seed: 7 });
        let mac = createMachine(net, MAC, MAC_ID, 'Camille');
        let pc = createMachine(net, PC, PC_ID, 'Sacha');
        await Promise.all([mac.liaison.start(), pc.liaison.start()]);
        net.clock.advance(cut);
        net.crashHost(who);
        // Le banc laisse tourner l'horloge du Duo tué: sans cet arrêt, il rappellerait.
        await stopMachine(net, who === PC ? pc : mac);
        if (who === PC) pc = createMachine(net, PC, PC_ID, 'Sacha', {}, pc.store.current());
        else mac = createMachine(net, MAC, MAC_ID, 'Camille', {}, mac.store.current());
        net.clock.advance(1500);
        await (who === PC ? pc : mac).liaison.start();
        advanceUntil(net, () => isPresent(mac) && isPresent(pc), 30_000);
        net.clock.advance(5000);
        for (const machine of [mac, pc])
          expect(machine.store.current().pairings.map((entry) => entry.pending)).toEqual([
            undefined,
          ]);
      }
  });

  it('coupure pile entre les deux accords, salon ouvert ou non: les deux se retrouvent', async () => {
    for (const active of [true, false])
      for (let cut = 0; cut < 200; cut += 10) {
        const pair = await reinstalled(3, PROFILE_R1);
        const { net, mac, pc } = pair;
        mac.liaison.on('partner', () => {
          mac.liaison.setActive(active);
        });
        advanceUntil(net, () => asked(pair), 8000);
        yes(pc);
        net.clock.advance(40);
        yes(mac);
        net.clock.advance(cut);
        net.cut(MAC, PC);
        net.breakConnections(MAC, PC);
        net.clock.advance(2000);
        net.restore(MAC, PC);
        advanceUntil(net, () => isPresent(mac) && isPresent(pc), 30_000);
        net.clock.advance(5000);
        expect([mac.liaison.pairing.view(), pc.liaison.pairing.view()]).toEqual([null, null]);
        const [one, two] = [mac, pc].map((machine) => machine.store.current().pairings);
        expect(one).toHaveLength(1);
        expect(two?.[0]?.key).toBe(one?.[0]?.key);
        expect(one?.[0]?.key).not.toBe(pair.before);
      }
  });

  it('un oui ne vaut que pour le code lu, et un second prétendant ne le change pas', async () => {
    const pair = await reinstalled();
    advanceUntil(pair.net, () => asked(pair), 8000);
    const read = code(pair.mac);
    const fake = createMachine(pair.net, '192.168.1.66', PC_ID, 'Sacha');
    await fake.liaison.start();
    for (let turn = 0; turn < 200; turn += 1) {
      pair.net.clock.advance(100);
      expect(code(pair.mac)).toBe(read);
    }
    pair.mac.liaison.pairing.accept('000000');
    expect(pair.mac.liaison.pairing.view()?.accepted).toBe(false);
  });

  it('refusé par un imposteur, le vrai ordinateur réinstallé se présente encore', async () => {
    const pair = createPair();
    await startPair(pair, 1000);
    await stopMachine(pair.net, pair.pc);
    const fake = createMachine(pair.net, '192.168.1.66', PC_ID, 'Sacha');
    await fake.liaison.start();
    advanceUntil(pair.net, () => code(pair.mac) !== null && code(fake) !== null, 8000);
    fake.liaison.pairing.refuse();
    pair.net.clock.advance(1000);
    await stopMachine(pair.net, fake);
    const pc = createMachine(pair.net, PC, PC_ID, 'Sacha');
    await pc.liaison.start();
    advanceUntil(pair.net, () => asked({ ...pair, pc }), 10_000);
    // Refusé ici par erreur: il revient aussi, une minute plus tard.
    pair.mac.liaison.pairing.refuse();
    pair.net.clock.advance(50_000);
    expect(pair.mac.liaison.pairing.view()).toBeNull();
    advanceUntil(pair.net, () => asked({ ...pair, pc }), 30_000);
  });

  it('adresse saisie pendant la demande: jamais « déjà relié »', async () => {
    const pair = await reinstalled();
    advanceUntil(pair.net, () => asked(pair), 8000);
    expect(await pair.mac.liaison.connectTo(PC)).toMatchObject({ ok: false });
  });

  it('un inconnu lent à répondre ne prend pas la place du partenaire revenu entre-temps', async () => {
    const pair = createPair();
    await startPair(pair, 1000);
    const { net, mac } = pair;
    const memory = pair.pc.store.current();
    await stopMachine(net, pair.pc);
    net.clock.advance(3000);
    const driver = net.addHost('192.168.1.66');
    let release = (): void => undefined;
    driver.dialer.dial({ host: MAC, port: DEFAULT_CONFIG.basePort }, 1000, {
      onFail: () => undefined,
      onOpen: (connection) => {
        let frames = 0;
        const slow = Object.create(connection) as typeof connection;
        slow.setHandlers = (handlers) => {
          connection.setHandlers(handlers);
        };
        slow.close = (status, reason) => {
          connection.close(status, reason);
        };
        slow.send = (frame) => {
          frames += 1;
          if (frames === 1) connection.send(frame);
          else
            release = () => {
              connection.send(frame);
            };
        };
        runCallerHandshake({
          clock: net.clock,
          config: DEFAULT_CONFIG,
          random: driver.random,
          connection: slow,
          self: impostor,
          decideKey: () => ({ kind: 'new-duo-allowed' }),
          onDone: () => undefined,
        });
      },
    });
    net.clock.advance(50);
    const real = createMachine(net, PC, PC_ID, 'Sacha', {}, memory);
    await real.liaison.start();
    advanceUntil(net, () => isPresent(mac) && isPresent(real), 4000);
    const seen = linkStates(mac).length;
    release();
    net.clock.advance(2000);
    expect(linkStates(mac).slice(seen)).not.toContain('absent');
    expect(mac.liaison.pairing.view()).toBeNull();
  });
});

describe('usurpation', () => {
  it('un appareil au nom du partenaire n’obtient rien, et le vrai passe devant lui', async () => {
    const pair = createPair();
    await startPair(pair, 1000);
    const memory = pair.pc.store.current();
    await stopMachine(pair.net, pair.pc);
    const fake = createMachine(pair.net, '192.168.1.66', PC_ID, 'Sacha');
    await fake.liaison.start();
    pair.net.clock.advance(10_000);
    expect(isPresent(pair.mac)).toBe(false);
    expect(pair.mac.liaison.pairing.view()).not.toBeNull();
    const real = createMachine(pair.net, PC, PC_ID, 'Sacha', {}, memory);
    await real.liaison.start();
    advanceUntil(pair.net, () => isPresent(pair.mac) && isPresent(real), 10_000);
    expect(pair.mac.liaison.pairing.view()).toBeNull();
    expect(isPresent(fake)).toBe(false);
  });

  it('liaison en cours: un appel sans preuve ne la prend pas', async () => {
    const pair = createPair();
    await startPair(pair, 1000);
    const fake = createMachine(pair.net, '192.168.1.66', PC_ID, 'Sacha');
    await fake.liaison.start();
    pair.net.clock.advance(20_000);
    expect(isPresent(pair.mac) && isPresent(pair.pc)).toBe(true);
    expect(pair.mac.liaison.pairing.view()).toBeNull();
    expect(pair.mac.store.current().pairings).toHaveLength(1);
  });

  it('un ordinateur inconnu, quand un partenaire est connu: même demande', async () => {
    const pair = createPair();
    await startPair(pair, 1000);
    await stopMachine(pair.net, pair.pc);
    const third = createMachine(pair.net, '192.168.1.30', THIRD_ID, 'Sacha');
    await third.liaison.start();
    const both = { ...pair, pc: third };
    advanceUntil(pair.net, () => asked(both), 8000);
    expect(pair.mac.liaison.pairing.view()).toMatchObject({ kind: 'unknown', machine: THIRD_ID });
    yes(pair.mac);
    yes(third);
    advanceUntil(pair.net, () => isPresent(pair.mac) && isPresent(third), 1000);
    // Le partenaire d'avant garde sa clé.
    expect(
      pair.mac.store
        .current()
        .pairings.map((entry) => entry.partner)
        .sort(),
    ).toEqual([PC_ID, THIRD_ID]);
  });
});

describe('première rencontre', () => {
  it('coupée avant d’avoir servi: la clé provisoire ne compte pas, et ne le reste pas', async () => {
    const pair = createPair();
    await startPair(pair, 1000);
    const formed = pair.mac.store.current();
    expect(formed.pairings.map((entry) => entry.pending)).toEqual([undefined]);
    for (const machine of [pair.mac, pair.pc]) await stopMachine(pair.net, machine);
    // Le Mac l'avait retenue, le PC s'est arrêté avant.
    const pairings = formed.pairings.map((entry) => ({ ...entry, pending: true }));
    const mac = createMachine(pair.net, MAC, MAC_ID, 'Camille', {}, { ...formed, pairings });
    const pc = createMachine(pair.net, PC, PC_ID, 'Sacha');
    await startPair({ net: pair.net, mac, pc }, 8000);
    expect([isPresent(mac), isPresent(pc)]).toEqual([true, true]);
    expect(mac.store.current().pairings).toHaveLength(1);
  });

  it('sans fenêtre, même quand la formation est coupée au milieu', async () => {
    for (let cut = 1; cut <= 60; cut += 3) {
      const net = new SimNetwork({ profile: PROFILE_R1, seed: 7 });
      const mac = createMachine(net, MAC, MAC_ID, 'Camille');
      const pc = createMachine(net, PC, PC_ID, 'Sacha');
      await Promise.all([mac.liaison.start(), pc.liaison.start()]);
      net.clock.advance(cut);
      net.cut(MAC, PC);
      net.clock.advance(15_000);
      net.restore(MAC, PC);
      advanceUntil(net, () => isPresent(mac) && isPresent(pc), 30_000);
      expect([mac.liaison.pairing.view(), pc.liaison.pairing.view()]).toEqual([null, null]);
    }
  });
});
