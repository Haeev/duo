// Mémoire de la liaison (reseau.json), suite: constats SH01 à SH03 de la relecture du 29 décembre
// 2026, 22 h 55.
import type * as Fs from 'node:fs/promises';
import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLiaison, type LiaisonOptions } from '../src/liaison.ts';
import { SimNetwork } from '../src/sim/network.ts';
import { createFileStore, type LinkMemory } from '../src/store.ts';

/** Fichiers tenus par un antivirus: ni lus, ni copiés, ni déplacés. */
const held = new Set<string>();
/** Ni lus, ni copiés, mais encore déplaçables. */
const unreadable = new Set<string>();
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof Fs>();
  const guard = (file: unknown, reading = false): void => {
    const name = path.basename(String(file));
    if (held.has(name) || (reading && unreadable.has(name)))
      throw Object.assign(new Error('EBUSY: tenu'), { code: 'EBUSY' });
  };
  return {
    ...real,
    readFile: async (...args: Parameters<typeof real.readFile>) => {
      guard(args[0], true);
      return real.readFile(...args);
    },
    copyFile: async (from: string, to: string) => {
      guard(from, true);
      await real.copyFile(from, to);
    },
    rename: async (from: string, to: string) => {
      guard(from);
      guard(to);
      await real.rename(from, to);
    },
  };
});
afterEach(() => {
  held.clear();
  unreadable.clear();
});

const pairing = (rank: string): LinkMemory['pairings'][number] => ({
  duo: rank.repeat(32),
  partner: `bbbbbbbb-0000-4000-8000-00000000000${rank}`,
  key: String.fromCharCode(64 + Number(rank)).repeat(43),
  createdAt: '2026-12-29T00:00:00.000Z',
});
const memoryOf = (...ranks: string[]): LinkMemory => ({
  pairings: ranks.map(pairing),
  addresses: [],
});
const folder = async (): Promise<string> =>
  path.join(await mkdtemp(path.join(os.tmpdir(), 'duo-memoire-')), 'reseau.json');

const options = (
  net: SimNetwork,
  store: LiaisonOptions['store'],
  more: Partial<LiaisonOptions> = {},
): LiaisonOptions => ({
  identity: {
    machine: 'aaaaaaaa-0000-4000-8000-000000000001',
    appVersion: '0.1.0',
    computer: 'MAC',
  },
  profile: { pseudo: 'Camille', color: 'rond' },
  driver: net.addHost('192.168.1.10'),
  ...(store === undefined ? {} : { store }),
  ...more,
});

describe('SH01: mise de côté ratée', () => {
  it('rendu par l’antivirus ensuite, le fichier se relit, et sa clé est gardée', async () => {
    const file = await folder();
    await writeFile(file, JSON.stringify({ format: 1, ...memoryOf('1') }));
    held.add('reseau.json');
    // Deux lancements de suite sans pouvoir le lire: il est tenu pour perdu.
    await createFileStore(file, { heldMs: 20 }).load();
    const store = createFileStore(file, { heldMs: 20 });
    await store.load();
    await expect(store.save(memoryOf('2'))).rejects.toThrow();
    held.clear();
    await store.save(memoryOf('2'));
    const written = JSON.parse(await readFile(file, 'utf8')) as LinkMemory;
    expect(written.pairings.map(({ duo }) => duo[0]).sort()).toEqual(['1', '2']);
    // Sain, il n'avait pas à être mis de côté.
    expect((await readdir(path.dirname(file))).filter((name) => name.includes('abime'))).toEqual(
      [],
    );
  });
});

describe('IU07: mis de côté, puis écriture ratée', () => {
  it('l’avis ne se retire pas: il dit « refait » une fois le neuf écrit', async () => {
    const file = await folder();
    await writeFile(file, '{ abîmé');
    // Illisible, mais déplaçable: il part de côté, puis le neuf ne peut pas s'écrire.
    unreadable.add('reseau.json');
    await createFileStore(file, { heldMs: 20 }).load();
    const store = createFileStore(file, { heldMs: 20 });
    await store.load();
    held.add('reseau.json.tmp');
    await expect(store.save(memoryOf('2'))).rejects.toThrow();
    expect(
      (await readdir(path.dirname(file))).filter((name) => !name.endsWith('.tmp')).sort(),
    ).toEqual(['reseau.json.abime', 'reseau.json.illisible']);
    unreadable.clear();
    await store.recover?.();
    expect([store.held?.(), store.spoilt?.()]).toEqual([false, true]);
    held.clear();
    await store.save(memoryOf('2'));
    expect(store.remade?.()).toBe(true);
  });

  it('tenu, relu abîmé, écriture ratée: « refait » attend toujours le neuf', async () => {
    const file = await folder();
    await writeFile(file, '{ abîmé');
    // Ni lu ni déplacé, deux lancements de suite.
    held.add('reseau.json');
    await createFileStore(file, { heldMs: 20 }).load();
    const store = createFileStore(file, { heldMs: 20 });
    await store.load();
    expect(store.held?.()).toBe(true);
    held.clear();
    await store.recover?.();
    expect([store.held?.(), store.spoilt?.()]).toEqual([false, true]);
    held.add('reseau.json.tmp');
    await expect(store.save(memoryOf('2'))).rejects.toThrow();
    expect(store.remade?.()).not.toBe(true);
    await store.recover?.();
    expect(store.spoilt?.()).toBe(true);
    held.clear();
    await store.save(memoryOf('2'));
    expect(store.remade?.()).toBe(true);
    expect(await readFile(`${file}.abime`, 'utf8')).toBe('{ abîmé');
  });
});

describe('SH02: tenu, puis relu abîmé', () => {
  it('l’avis ne se retire pas comme si tout allait bien: il devient « refait »', async () => {
    const file = await folder();
    await writeFile(file, '{ abîmé');
    held.add('reseau.json');
    const net = new SimNetwork();
    const told: string[] = [];
    const liaison = createLiaison(
      options(net, createFileStore(file, { heldMs: 20 }), {
        onMemoryHeld: (now) => {
          told.push(now ? 'tenu' : 'retiré');
        },
        onMemoryRemade: () => {
          told.push('refait');
        },
      }),
    );
    const elapse = async (until: () => boolean): Promise<void> => {
      for (let turn = 0; turn < 60 && !until(); turn += 1) {
        net.clock.advance(1000);
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
    };
    await liaison.start();
    await elapse(() => told.length === 1);
    expect(told).toEqual(['tenu']);
    held.clear();
    await elapse(() => told.length === 2);
    expect(told).toEqual(['tenu', 'refait']);
    expect(JSON.parse(await readFile(file, 'utf8'))).toMatchObject({ format: 1, lost: true });
    expect(await readFile(`${file}.abime`, 'utf8')).toBe('{ abîmé');
    const stopping = liaison.stop();
    await elapse(() => false);
    await stopping;
  });
});

describe('SH03: Duo fermé pendant que le réseau s’ouvre', () => {
  for (const [name, pick] of [
    ['écriture de la mémoire', 'save'],
    ['écoute TCP', 'listen'],
    ['ouverture UDP', 'bindDatagram'],
  ] as const)
    it(`${name}: rien ne reste ouvert`, async () => {
      const net = new SimNetwork();
      const base = options(net, undefined);
      const { driver } = base;
      if (driver === undefined) throw new Error('pilote absent');
      let open = 0;
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      let reached: () => void = () => undefined;
      const waiting = new Promise<void>((resolve) => {
        reached = resolve;
      });
      const wait = async (step: string): Promise<void> => {
        if (step !== pick) return;
        reached();
        await gate;
      };
      const counted = <T extends { close(): unknown }>(opened: T): T => {
        open += 1;
        const close = opened.close.bind(opened);
        opened.close = () => {
          open -= 1;
          return close();
        };
        return opened;
      };
      const liaison = createLiaison({
        ...base,
        driver: {
          ...driver,
          clock: driver.clock,
          random: driver.random,
          dialer: driver.dialer,
          interfaces: driver.interfaces.bind(driver),
          listen: async (listen) => {
            await wait('listen');
            return counted(await driver.listen(listen));
          },
          bindDatagram: async (bind) => {
            await wait('bindDatagram');
            return counted(await driver.bindDatagram(bind));
          },
        },
        store: {
          load: () => Promise.resolve(memoryOf('1')),
          save: () => wait('save'),
        },
      });
      const starting = liaison.start();
      await waiting;
      const stopping = liaison.stop();
      release();
      for (let turn = 0; turn < 10; turn += 1) {
        net.clock.advance(500);
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      expect(await starting).toMatchObject({ tcpPort: null, udpPort: null });
      await stopping;
      expect(open).toBe(0);
    });
});
