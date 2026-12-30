// Rattachement (reseau.md, 6.3): aucun duo d'office quand un partenaire est déjà connu.
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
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
import { createFileStore } from '../src/store.ts';
import type { LinkMemory } from '../src/store.ts';
import type { Connection, NetworkDriver } from '../src/transport.ts';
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

/** Répond aux appels à cette adresse, au nom du PC et sans sa clé, avec cet identifiant de duo. */
async function fakeCallee(
  net: SimNetwork,
  host: string,
  duo: string,
  then: (connection: Connection) => void,
): Promise<NetworkDriver> {
  const driver = net.addHost(host);
  await driver.listen({
    port: DEFAULT_CONFIG.basePort,
    onConnection: (connection) => {
      runCalleeHandshake({
        clock: net.clock,
        config: DEFAULT_CONFIG,
        random: driver.random,
        connection,
        self: impostor,
        decide: () => ({
          kind: 'accept',
          link: 'f'.repeat(32),
          resumed: false,
          received: 0,
          key: { kind: 'new-duo', duo },
        }),
        onIncompatible: () => undefined,
        onDone: (result) => {
          if (result.ok) then(result.value.connection);
        },
      });
    },
  });
  return driver;
}

describe('HP: un faux partenaire ne gagne rien à insister', () => {
  it('HP01: l’identifiant du vrai duo réutilisé, puis un refus: la vraie clé reste', async () => {
    const pair = createPair();
    await startPair(pair, 1000);
    const { net, mac } = pair;
    const real = mac.store.current().pairings;
    const duo = real[0]?.duo ?? '';
    await stopMachine(net, pair.pc);
    net.removeHost(PC);
    let reached = 0;
    await fakeCallee(net, PC, duo, (connection) => {
      reached += 1;
      connection.send(JSON.stringify({ type: 'pair.refuse', seq: 1 }));
    });
    net.clock.advance(20_000);
    expect(mac.store.current().pairings).toEqual(real);
    expect(reached).toBe(0);
    expect(isPresent(mac)).toBe(false);
    net.removeHost(PC);
    const fake = createMachine(net, PC, PC_ID, 'Sacha');
    await fake.liaison.start();
    advanceUntil(net, () => code(mac) !== null, 20_000);
    expect(isPresent(mac)).toBe(false);
  });

  it('HP03: des demandes interrompues avant le code se font attendre de plus en plus', async () => {
    const pair = createPair();
    await startPair(pair, 1000);
    const { net, mac } = pair;
    await stopMachine(net, pair.pc);
    net.removeHost(PC);
    let asks = 0;
    let turn = 0;
    // Une adresse et un identifiant de machine neufs à chaque essai: rien d'autre ne les relie.
    const attempt = (): void => {
      turn += 1;
      const driver = net.addHost(`192.168.1.${String(30 + (turn % 200))}`);
      const machine = `cccccccc-0000-4000-8000-${String(turn).padStart(12, '0')}`;
      driver.dialer.dial({ host: MAC, port: DEFAULT_CONFIG.basePort }, 1000, {
        onFail: () => undefined,
        onOpen: (connection) => {
          runCallerHandshake({
            clock: net.clock,
            config: DEFAULT_CONFIG,
            random: driver.random,
            connection,
            self: { ...impostor, machine },
            decideKey: () => ({ kind: 'new-duo-allowed' }),
            onDone: (result) => {
              if (!result.ok) return;
              const sealed = result.value.connection;
              // Il a le tirage de l'autre, calcule son code, et s'en va s'il ne convient pas.
              sealed.setHandlers({
                onClose: () => undefined,
                onFrame: (frame) => {
                  if (typeof frame !== 'string' || !frame.includes('pair.open')) return;
                  asks += 1;
                  sealed.close(1000, 'interrompu');
                },
              });
              sealed.send(JSON.stringify({ type: 'pair.ask', seq: 1, commit: 'A'.repeat(43) }));
            },
          });
        },
      });
    };
    for (let second = 0; second < 600; second += 1) {
      attempt();
      net.clock.advance(1000);
      net.removeHost(`192.168.1.${String(30 + (turn % 200))}`);
    }
    // Dix minutes: quelques essais, pas six cents. À une demande par minute, un million prend deux ans.
    expect(asks).toBeGreaterThan(0);
    expect(asks).toBeLessThan(20);
    expect(mac.liaison.pairing.view()).toBeNull();
  });

  it('HP05: la bonne clé prouvée retire les autres du même partenaire', async () => {
    const pair = createPair();
    await startPair(pair, 1000);
    const { net } = pair;
    const good = pair.mac.store.current();
    const memory = pair.pc.store.current();
    for (const machine of [pair.mac, pair.pc]) await stopMachine(net, machine);
    const stolen = { duo: 'e'.repeat(32), partner: PC_ID, key: 'B'.repeat(43), createdAt: 'x' };
    const mac = createMachine(
      net,
      MAC,
      MAC_ID,
      'Camille',
      {},
      { ...good, pairings: [stolen, ...good.pairings] },
    );
    const pc = createMachine(net, PC, PC_ID, 'Sacha', {}, memory);
    await startPair({ net, mac, pc }, 3000);
    expect(isPresent(mac)).toBe(true);
    expect(mac.store.current().pairings).toEqual(good.pairings);
  });

  it('HP06: seul le Mac peut appeler, et un faux répond avant le vrai: le vrai passe', async () => {
    const pair = createPair();
    await startPair(pair, 1000);
    const { net, mac } = pair;
    const memory = pair.pc.store.current();
    await stopMachine(net, pair.pc);
    const fake = createMachine(net, '192.168.1.66', PC_ID, 'Sacha');
    await fake.liaison.start();
    advanceUntil(net, () => mac.liaison.pairing.view() !== null, 10_000);
    // Le pare-feu du PC, ou du Mac: aucun appel n'entre chez le Mac.
    const real = createMachine(net, PC, PC_ID, 'Sacha', { peers: [] }, memory);
    net.blockIncoming(MAC, PC);
    await real.liaison.start();
    advanceUntil(net, () => isPresent(mac) && isPresent(real), 60_000);
    expect(mac.liaison.pairing.view()).toBeNull();
  });

  it('HP07: douze clés retenues, et Duo se relie encore', async () => {
    const pair = createPair();
    await startPair(pair, 1000);
    const { net } = pair;
    const good = pair.mac.store.current();
    const memory = pair.pc.store.current();
    for (const machine of [pair.mac, pair.pc]) await stopMachine(net, machine);
    const others = Array.from({ length: 12 }, (_, index) => ({
      duo: String(index).padStart(32, '0'),
      partner: `dddddddd-0000-4000-8000-${String(index).padStart(12, '0')}`,
      key: 'B'.repeat(43),
      createdAt: 'x',
    }));
    const mac = createMachine(
      net,
      MAC,
      MAC_ID,
      'Camille',
      {},
      { ...good, pairings: [...others, ...good.pairings] },
    );
    const pc = createMachine(net, PC, PC_ID, 'Sacha', {}, memory);
    await startPair({ net, mac, pc }, 5000);
    expect([isPresent(mac), isPresent(pc)]).toEqual([true, true]);
    expect(mac.liaison.pairing.view()).toBeNull();
  });

  it('HP08: refuser un faux n’écarte pas le vrai, qui se présente d’une autre adresse', async () => {
    const pair = createPair();
    await startPair(pair, 1000);
    const { net, mac } = pair;
    await stopMachine(net, pair.pc);
    const fake = createMachine(net, '192.168.1.66', PC_ID, 'Sacha');
    await fake.liaison.start();
    advanceUntil(net, () => code(mac) !== null, 10_000);
    mac.liaison.pairing.refuse();
    const pc = createMachine(net, PC, PC_ID, 'Sacha');
    await pc.liaison.start();
    advanceUntil(net, () => asked({ net, mac, pc }), 15_000);
    expect(code(pc)).toBe(code(mac));
  });
});

describe('partenaire revenu sans sa clé, salon ouvert', () => {
  it('l’hôte le perd de vue, puis la demande passe', async () => {
    const pair = createPair();
    await startPair(pair, 1000);
    const { net, mac } = pair;
    mac.liaison.setActive(true);
    net.clock.advance(1000);
    net.removeHost(PC);
    await stopMachine(net, pair.pc);
    const pc = createMachine(net, PC, PC_ID, 'Sacha');
    await pc.liaison.start();
    net.clock.advance(20_000);
    expect(mac.liaison.pairing.view()).toBeNull();
    advanceUntil(net, () => asked({ net, mac, pc }), 30_000);
  });
});

describe('HP04, HQ03: la mémoire de la liaison ne se perd pas en silence', () => {
  async function folder(): Promise<string> {
    return path.join(await mkdtemp(path.join(os.tmpdir(), 'duo-liaison-')), 'reseau.json');
  }
  const paired = async (): Promise<LinkMemory> => {
    const pair = createPair();
    await startPair(pair, 1000);
    return pair.mac.store.current();
  };

  it('abîmé, reseau.json reprend sa copie, et le fichier abîmé est gardé à part', async () => {
    const file = await folder();
    const memory = await paired();
    const store = createFileStore(file);
    await store.save(memory);
    await store.save(memory);
    await writeFile(file, '{ "format": 1, "pair');
    const again = createFileStore(file);
    expect(await again.load()).toEqual(memory);
    // La copie a une écriture de retard: le premier venu ne passe pas pour autant.
    expect(again.damaged?.()).toBe(true);
    await again.save(memory);
    expect(await readFile(`${file}.abime`, 'utf8')).toBe('{ "format": 1, "pair');
    expect(JSON.parse(await readFile(`${file}.bak`, 'utf8'))).toMatchObject({ format: 1 });
  });

  it('venu de Duo 0.4, sans copie: le lancement en fait une', async () => {
    const file = await folder();
    const memory = await paired();
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify({ format: 1, ...memory }));
    const mac = createMachine(new SimNetwork(), MAC, MAC_ID, 'Camille', {
      store: createFileStore(file),
    });
    await mac.liaison.start();
    await writeFile(file, 'illisible');
    expect(await createFileStore(file).load()).toEqual(memory);
  });

  it('tenu au lancement par un autre programme: ses clés ne sont ni perdues ni rangées', async () => {
    const file = await folder();
    const memory = await paired();
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify({ format: 1, ...memory }));
    let holding = true;
    const read = (name: string): Promise<string> =>
      holding && name === file
        ? Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' }))
        : readFile(name, 'utf8');
    const store = createFileStore(file, { heldMs: 100, read });
    expect(await store.load()).toEqual({ pairings: [], addresses: [] });
    expect(store.damaged?.()).toBe(true);
    await expect(store.save({ pairings: [], addresses: [] })).rejects.toThrow();
    holding = false;
    await store.save({ pairings: [], addresses: [] });
    expect((await createFileStore(file).load()).pairings).toEqual(memory.pairings);
  });

  it('une clé refusée ou oubliée ne survit pas dans la copie de secours', async () => {
    const file = await folder();
    const memory = await paired();
    const store = createFileStore(file);
    await store.save(memory);
    await store.save(memory);
    await store.save({ ...memory, pairings: [] });
    await writeFile(file, 'illisible');
    expect((await createFileStore(file).load()).pairings).toEqual([]);
  });

  it('l’arrêt attend que la mémoire soit écrite', async () => {
    const pair = createPair();
    const writes: number[] = [];
    const mac = createMachine(pair.net, MAC, MAC_ID, 'Camille', {
      store: {
        load: () => Promise.resolve({ pairings: [], addresses: [] }),
        save: async (memory) => {
          await new Promise((resolve) => setTimeout(resolve, 30));
          writes.push(memory.pairings.length);
        },
      },
    });
    await startPair({ net: pair.net, mac, pc: pair.pc }, 1000);
    expect(isPresent(mac)).toBe(true);
    await stopMachine(pair.net, mac);
    expect(writes.at(-1)).toBe(1);
    const count = writes.length;
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(writes).toHaveLength(count);
  });

  it('celui à qui l’on demande un code n’a jamais tenu la clé pour sûre', async () => {
    const pair = await reinstalled();
    const seen: (boolean | undefined)[] = [];
    const save = pair.pc.store.save.bind(pair.pc.store);
    pair.pc.store.save = (memory) => {
      seen.push(...memory.pairings.map((entry) => entry.pending));
      return save(memory);
    };
    advanceUntil(pair.net, () => asked(pair), 8000);
    expect(seen).not.toContain(undefined);
  });

  it('abîmé sans copie, ou des sauvegardes sans clé: le premier venu passe par le code', async () => {
    const file = await folder();
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, 'illisible');
    for (const overrides of [{ store: createFileStore(file) }, { partnerExpected: () => true }]) {
      const net = new SimNetwork();
      const mac = createMachine(net, MAC, MAC_ID, 'Camille', overrides);
      const pc = createMachine(net, PC, PC_ID, 'Sacha');
      await startPair({ net, mac, pc }, 0);
      for (let turn = 0; turn < 200 && code(mac) === null; turn += 1) {
        net.clock.advance(50);
        await Promise.resolve();
      }
      expect(code(pc)).toBe(code(mac));
      expect(code(mac)).toMatch(/^\d{6}$/);
      expect([isPresent(mac), isPresent(pc)]).toEqual([false, false]);
      yes(mac);
      yes(pc);
      advanceUntil(net, () => isPresent(mac) && isPresent(pc), 2000);
    }
  });

  const HELD = Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
  const real = async (): Promise<void> => {
    for (let turn = 0; turn < 20; turn += 1) await new Promise((resolve) => setTimeout(resolve, 2));
  };

  it('SA02: tenu au premier lancement, puis lâché: la clé sert le soir même, sans code', async () => {
    const pair = createPair();
    await startPair(pair, 1000);
    const { net } = pair;
    const file = await folder();
    await writeFile(file, JSON.stringify({ format: 1, ...pair.mac.store.current() }));
    await stopMachine(net, pair.mac);
    let holding = true;
    const mac = createMachine(net, MAC, MAC_ID, 'Camille', {
      store: createFileStore(file, {
        heldMs: 50,
        read: (name) => (holding && name === file ? Promise.reject(HELD) : readFile(name, 'utf8')),
      }),
    });
    await mac.liaison.start();
    advanceUntil(net, () => mac.liaison.pairing.view() !== null, 20_000);
    holding = false;
    for (let turn = 0; turn < 40 && !isPresent(mac); turn += 1) {
      net.clock.advance(500);
      await real();
    }
    expect([isPresent(mac), isPresent(pair.pc)]).toEqual([true, true]);
    expect([mac.liaison.pairing.view(), pair.pc.liaison.pairing.view()]).toEqual([null, null]);
  });

  it('SA05, SB02: une écriture qui échoue se refait, pendant la soirée et à l’arrêt', async () => {
    for (const moment of ['soirée', 'arrêt'] as const) {
      const pair = createPair();
      let failing = true;
      let kept = 0;
      const mac = createMachine(pair.net, MAC, MAC_ID, 'Camille', {
        store: {
          load: () => Promise.resolve({ pairings: [], addresses: [] }),
          save: (memory) => {
            if (failing) return Promise.reject(HELD);
            kept = memory.pairings.length;
            return Promise.resolve();
          },
        },
      });
      await startPair({ net: pair.net, mac, pc: pair.pc }, 1000);
      expect(isPresent(mac)).toBe(true);
      await real();
      failing = false;
      if (moment === 'soirée') {
        pair.net.clock.advance(3000);
        await real();
        expect(kept).toBe(1);
      }
      await stopMachine(pair.net, mac);
      expect(kept, moment).toBe(1);
    }
  });

  it('SA05: copie de secours impossible: la vraie clé s’écrit quand même', async () => {
    const file = await folder();
    const memory = await paired();
    const store = createFileStore(file);
    await store.save({ pairings: [], addresses: [] });
    await mkdir(`${file}.bak`);
    await expect(store.save(memory)).rejects.toThrow();
    expect(await createFileStore(file).load()).toEqual(memory);
  });

  it('SA01: rien ne se réécrit quand rien n’a changé, et la copie n’est jamais à moitié faite', async () => {
    const file = await folder();
    const memory = await paired();
    const store = createFileStore(file);
    await store.save(memory);
    await store.save(memory);
    const before = [await stat(file), await stat(`${file}.bak`)].map(({ ino }) => ino);
    const again = createFileStore(file);
    await again.save(await again.load());
    const after = [await stat(file), await stat(`${file}.bak`)].map(({ ino }) => ino);
    expect(after).toEqual(before);
    expect(JSON.parse(await readFile(`${file}.bak`, 'utf8'))).toMatchObject({ format: 1 });
  });

  it('SA07: une erreur de disque passagère ne fait pas passer le fichier pour abîmé', async () => {
    const file = await folder();
    const memory = await paired();
    await writeFile(file, JSON.stringify({ format: 1, ...memory }));
    let failures = 3;
    const store = createFileStore(file, {
      read: (name) => {
        failures -= 1;
        return failures >= 0
          ? Promise.reject(Object.assign(new Error('EIO'), { code: 'EIO' }))
          : readFile(name, 'utf8');
      },
    });
    expect(await store.load()).toEqual(memory);
    expect(store.damaged?.()).toBe(false);
  });

  it('SB03: abîmé sans copie: le code reste demandé aux lancements suivants', async () => {
    const file = await folder();
    await writeFile(file, 'illisible');
    for (const turn of [1, 2, 3]) {
      const store = createFileStore(file);
      const net = new SimNetwork();
      const mac = createMachine(net, MAC, MAC_ID, 'Camille', { store });
      const pc = createMachine(net, PC, PC_ID, 'Sacha');
      await startPair({ net, mac, pc }, 0);
      for (let step = 0; step < 100 && code(mac) === null; step += 1) {
        net.clock.advance(50);
        await Promise.resolve();
      }
      expect(code(mac), String(turn)).toMatch(/^\d{6}$/);
      // L'adresse d'en face s'écrit, et avec elle tout le fichier.
      await stopMachine(net, mac);
      await store.save({ pairings: [], addresses: [] });
    }
    const store = createFileStore(file);
    await store.load();
    await store.save(await paired());
    expect(store.damaged?.()).toBe(false);
  });
});

describe('mémoire de la liaison: relecture contradictoire', () => {
  const folder = async (): Promise<string> =>
    path.join(await mkdtemp(path.join(os.tmpdir(), 'duo-liaison-')), 'reseau.json');
  const memoryOf = (duo: string, key: string, host: string): LinkMemory => ({
    pairings: [
      {
        duo: duo.repeat(32),
        partner: PC_ID,
        key: key.repeat(43),
        createdAt: '2026-12-29T00:00:00.000Z',
      },
    ],
    addresses: [{ host, port: 47_800, partner: PC_ID, lastSuccessAt: '2026-12-29T00:00:00.000Z' }],
  });
  const [old, fresh] = [memoryOf('0', 'A', '192.168.1.20'), memoryOf('1', 'Q', '192.168.1.21')];
  const text = (memory: LinkMemory): string => JSON.stringify({ format: 1, ...memory }, null, 2);
  const keys = async (file: string): Promise<readonly string[]> =>
    (JSON.parse(await readFile(file, 'utf8')) as LinkMemory).pairings.map(({ key }) => key);
  const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
  const held = (blocked: Set<string>) => (name: string) =>
    blocked.has(name)
      ? Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' }))
      : readFile(name, 'utf8');

  it('une copie en retard se refait dès le lancement', async () => {
    const file = await folder();
    await writeFile(file, text(fresh));
    await writeFile(`${file}.bak`, text(old));
    const store = createFileStore(file);
    await store.save(await store.load());
    expect(await keys(`${file}.bak`)).toEqual(await keys(file));
  });

  it('une clé venue d’une copie en retard n’écarte pas celle du fichier tenu', async () => {
    const file = await folder();
    await writeFile(file, text(fresh));
    await writeFile(`${file}.bak`, text(old));
    const blocked = new Set([file]);
    const net = new SimNetwork();
    const mac = createMachine(net, MAC, MAC_ID, 'Camille', {
      store: createFileStore(file, { heldMs: 50, read: held(blocked) }),
    });
    await mac.liaison.start();
    const pc = createMachine(
      net,
      PC,
      PC_ID,
      'Sacha',
      {},
      {
        pairings: fresh.pairings.map((entry) => ({ ...entry, partner: MAC_ID })),
        addresses: [],
      },
    );
    await pc.liaison.start();
    blocked.clear();
    for (let turn = 0; turn < 60 && !isPresent(mac); turn += 1) {
      net.clock.advance(500);
      await pause(10);
    }
    expect([isPresent(mac), isPresent(pc)]).toEqual([true, true]);
    await stopMachine(net, mac);
    expect(await keys(file)).toEqual(fresh.pairings.map(({ key }) => key));
  });

  it('fichier abîmé et copie tenue: la copie se relit, et ne s’écrase pas avant', async () => {
    const file = await folder();
    await writeFile(file, 'illisible');
    await writeFile(`${file}.bak`, text(old));
    const blocked = new Set([`${file}.bak`]);
    const store = createFileStore(file, { heldMs: 50, read: held(blocked) });
    const empty = await store.load();
    expect(empty.pairings).toEqual([]);
    await store.save(empty).catch(() => undefined);
    await store.save(empty).catch(() => undefined);
    expect(await readFile(`${file}.bak`, 'utf8')).toBe(text(old));
    blocked.clear();
    expect((await store.recover?.())?.pairings).toEqual(old.pairings);
    await store.save(empty);
    expect(await keys(file)).toEqual(old.pairings.map(({ key }) => key));
  });

  it('les adresses d’un fichier tenu ne s’effacent pas', async () => {
    const file = await folder();
    await writeFile(file, text(fresh));
    const blocked = new Set([file]);
    const store = createFileStore(file, { heldMs: 50, read: held(blocked) });
    const empty = await store.load();
    blocked.clear();
    await store.save(empty);
    expect(await createFileStore(file).load()).toEqual(fresh);
  });

  it('fichier abîmé, puis écriture impossible: le lancement suivant s’en souvient', async () => {
    const file = await folder();
    await writeFile(file, 'illisible');
    await mkdir(`${file}.tmp`);
    const store = createFileStore(file, { heldMs: 50 });
    await store.load();
    await expect(store.save({ pairings: [], addresses: [] })).rejects.toThrow();
    await rm(`${file}.tmp`, { recursive: true });
    const again = createFileStore(file, { heldMs: 50 });
    await again.load();
    expect(again.damaged?.()).toBe(true);
  });

  it('un disque lent ne laisse jamais deux écritures s’empiler, et garde la dernière mémoire', async () => {
    const pair = createPair();
    const waiting: ((ok: boolean) => void)[] = [];
    let kept = 0;
    const mac = createMachine(pair.net, MAC, MAC_ID, 'Camille', {
      store: {
        load: () => Promise.resolve({ pairings: [], addresses: [] }),
        save: (memory) =>
          new Promise((resolve, reject) => {
            waiting.push((ok) => {
              if (!ok) {
                reject(new Error('disque lent'));
                return;
              }
              kept = memory.pairings.length;
              resolve();
            });
          }),
      },
    });
    await startPair({ net: pair.net, mac, pc: pair.pc }, 1000);
    for (const end of waiting.splice(0)) end(false);
    await pause(5);
    for (let turn = 0; turn < 20; turn += 1) {
      pair.net.clock.advance(1000);
      await pause(1);
    }
    expect(waiting).toHaveLength(1);
    waiting.shift()?.(true);
    await pause(5);
    expect(kept).toBe(1);
    await stopMachine(pair.net, mac);
  });
});

describe('retrait d’une clé refusée', () => {
  it('ne porte que sur elle, même sous l’identifiant de duo de la vraie', async () => {
    const pair = createPair();
    await startPair(pair, 1000);
    const memory = pair.mac.store.current();
    // Mêmes graines, donc même identifiant tiré par le Mac: le premier passage le révèle.
    const meet = async (duo: string): Promise<{ net: SimNetwork; mac: Machine }> => {
      const net = new SimNetwork({ seed: 5 });
      const pairings = memory.pairings.map((entry) => ({ ...entry, duo }));
      const mac = createMachine(net, MAC, MAC_ID, 'Camille', {}, { ...memory, pairings });
      const fake = createMachine(net, '192.168.1.66', PC_ID, 'Sacha');
      // Le Mac répond et n'appelle pas: c'est lui qui tire l'identifiant.
      net.blockIncoming('192.168.1.66', MAC);
      await startPair({ net, mac, pc: fake }, 0);
      advanceUntil(net, () => code(mac) !== null, 20_000);
      return { net, mac };
    };
    const first = await meet('d'.repeat(32));
    yes(first.mac);
    const drawn = first.mac.store.current().pairings.find((entry) => entry.pending)?.duo ?? '';
    expect(drawn).toMatch(/^[0-9a-f]{32}$/);
    const second = await meet(drawn);
    second.mac.liaison.pairing.refuse();
    expect(second.mac.store.current().pairings).toEqual(
      memory.pairings.map((entry) => ({ ...entry, duo: drawn })),
    );
  });
});

describe('partenaire perdu de vue', () => {
  it('SB01: en pleine partie, un appel sans clé ne prend pas sa place; la partie finie, si', async () => {
    const pair = createPair();
    await startPair(pair, 1000);
    const { net, mac } = pair;
    mac.liaison.setActive(true, true);
    net.clock.advance(1000);
    net.cut(MAC, PC);
    const fake = createMachine(net, '192.168.1.66', PC_ID, 'Sacha');
    await fake.liaison.start();
    const absent = (): boolean => mac.events.partner.some((state) => state.kind !== 'present');
    net.clock.advance(120_000);
    expect(mac.liaison.pairing.view()).toBeNull();
    expect(absent()).toBe(false);
    mac.liaison.setActive(true, false);
    advanceUntil(net, () => code(mac) !== null, 40_000);
  });

  it('en pleine partie, un adieu sans preuve ne la finit pas; au salon, il retire la présence', async () => {
    for (const playing of [true, false]) {
      const pair = createPair();
      await startPair(pair, 1000);
      const { net, mac } = pair;
      mac.liaison.setActive(true, playing);
      net.clock.advance(1000);
      net.cut(MAC, PC);
      net.clock.advance(4000);
      const fake = createMachine(net, '192.168.1.66', PC_ID, 'Sacha');
      await fake.liaison.start();
      net.clock.advance(1000);
      await stopMachine(net, fake);
      net.clock.advance(500);
      expect(isPresent(mac), String(playing)).toBe(playing);
    }
  });

  it('plusieurs appels ouverts ensemble ne passent pas sous l’attente', async () => {
    const pair = createPair();
    await startPair(pair, 1000);
    const { net } = pair;
    await stopMachine(net, pair.pc);
    net.removeHost(PC);
    let asks = 0;
    let turn = 0;
    const attempt = (holdMs: number): void => {
      turn += 1;
      const host = `192.168.1.${String(30 + (turn % 200))}`;
      net.removeHost(host);
      const driver = net.addHost(host);
      const machine = `cccccccc-0000-4000-8000-${String(turn).padStart(12, '0')}`;
      driver.dialer.dial({ host: MAC, port: DEFAULT_CONFIG.basePort }, 1000, {
        onFail: () => undefined,
        onOpen: (raw) => {
          let sent = 0;
          // Le `hello` part tout de suite, la suite attend son tour.
          const connection: Connection = {
            remote: raw.remote,
            direction: raw.direction,
            bufferedAmount: raw.bufferedAmount,
            setHandlers: (handlers) => {
              raw.setHandlers(handlers);
            },
            close: (reason, text) => {
              raw.close(reason, text);
            },
            send: (frame) => {
              sent += 1;
              if (sent === 2)
                net.clock.setTimeout(() => {
                  raw.send(frame);
                }, holdMs);
              else raw.send(frame);
            },
          };
          runCallerHandshake({
            clock: net.clock,
            config: DEFAULT_CONFIG,
            random: driver.random,
            connection,
            self: { ...impostor, machine },
            decideKey: () => ({ kind: 'new-duo-allowed' }),
            onDone: (result) => {
              if (!result.ok) return;
              const sealed = result.value.connection;
              sealed.setHandlers({
                onClose: () => undefined,
                onFrame: (frame) => {
                  if (typeof frame !== 'string' || !frame.includes('pair.open')) return;
                  asks += 1;
                  sealed.close(1000, 'interrompu');
                },
              });
              sealed.send(JSON.stringify({ type: 'pair.ask', seq: 1, commit: 'A'.repeat(43) }));
            },
          });
        },
      });
    };
    for (let second = 0; second < 1200; second += 1) {
      if (second % 5 === 0) for (let lane = 0; lane < 4; lane += 1) attempt(100 + lane * 800);
      net.clock.advance(1000);
    }
    expect(asks).toBeGreaterThan(3);
    expect(asks).toBeLessThan(30);
  });

  it('refus envoyé une fois le code montré: il se fait attendre aussi', async () => {
    const pair = createPair();
    await startPair(pair, 1000);
    const { net, mac } = pair;
    await stopMachine(net, pair.pc);
    let codes = 0;
    let last: string | null = null;
    mac.liaison.pairing.subscribe((view) => {
      const now = view?.code ?? null;
      if (now !== null && now !== last) codes += 1;
      last = now;
    });
    for (let turn = 0; turn < 300; turn += 1) {
      const host = `192.168.1.${String(30 + (turn % 200))}`;
      const machine = `cccccccc-0000-4000-8000-${String(turn).padStart(12, '0')}`;
      const fake = createMachine(net, host, machine, 'Sacha');
      await fake.liaison.start();
      net.clock.advance(1500);
      fake.liaison.pairing.refuse();
      net.clock.advance(200);
      await stopMachine(net, fake);
      net.removeHost(host);
    }
    // Dix minutes: trois essais libres, puis une attente qui double jusqu'à une minute.
    expect(codes).toBeGreaterThan(3);
    expect(codes).toBeLessThan(20);
  });
});

describe('DX01: ce qui change pendant la comparaison du code', () => {
  it('le profil et les jeux neufs se disent aussitôt l’accord donné', async () => {
    const pair = await reinstalled();
    advanceUntil(pair.net, () => asked(pair), 8000);
    const games = [{ id: 'jeu', version: '1.1.0' }];
    pair.mac.liaison.updateGames(games);
    pair.mac.liaison.updateProfile({ pseudo: 'Camille B.', color: 'rond' });
    pair.pc.liaison.updateGames(games);
    yes(pair.mac);
    yes(pair.pc);
    advanceUntil(pair.net, () => isPresent(pair.mac) && isPresent(pair.pc), 8000);
    pair.net.clock.advance(500);
    for (const machine of [pair.mac, pair.pc]) {
      const seen = machine.liaison.partner();
      expect(seen.kind === 'present' && seen.partner.games).toEqual(games);
    }
    const seen = pair.pc.liaison.partner();
    expect(seen.kind === 'present' && seen.partner.pseudo).toBe('Camille B.');
  });
});
