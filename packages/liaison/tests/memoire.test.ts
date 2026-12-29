// Mémoire de la liaison (reseau.json): coupure de courant, et fichier qui ne se lira plus jamais.
import type * as Fs from 'node:fs/promises';
import { mkdir, mkdtemp, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createLiaison } from '../src/liaison.ts';
import { SimNetwork } from '../src/sim/network.ts';
import { createFileStore } from '../src/store.ts';
import type { LinkMemory } from '../src/store.ts';

/** Ordre réel des opérations qui comptent quand le courant coupe. */
const steps: string[] = [];
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof Fs>();
  return {
    ...real,
    open: async (...args: Parameters<typeof real.open>) => {
      const handle = await real.open(...args);
      const name = path.basename(String(args[0]));
      const sync = handle.sync.bind(handle);
      handle.sync = async () => {
        await sync();
        steps.push(`forcé ${name}`);
      };
      return handle;
    },
    rename: async (from: string, to: string) => {
      await real.rename(from, to);
      steps.push(`remplace ${path.basename(to)}`);
    },
  };
});
beforeEach(() => {
  steps.length = 0;
});

const memory: LinkMemory = {
  pairings: [
    {
      duo: '1'.repeat(32),
      partner: 'bbbbbbbb-0000-4000-8000-000000000002',
      key: 'A'.repeat(43),
      createdAt: '2026-12-29T00:00:00.000Z',
    },
  ],
  addresses: [],
};
const EMPTY: LinkMemory = { pairings: [], addresses: [] };
const folder = async (): Promise<string> =>
  path.join(await mkdtemp(path.join(os.tmpdir(), 'duo-memoire-')), 'reseau.json');

describe('SA01: coupure de courant', () => {
  it('le fichier et sa copie sont forcés sur le disque avant de prendre leur place', async () => {
    const file = await folder();
    const store = createFileStore(file);
    await store.save(EMPTY);
    await store.save(memory);
    expect(steps).toEqual([
      'forcé reseau.json.tmp',
      'remplace reseau.json',
      'forcé reseau.json.bak.tmp',
      'remplace reseau.json.bak',
      'forcé reseau.json.tmp',
      'remplace reseau.json',
    ]);
  });
});

describe('fichier illisible pour de bon', () => {
  it('trois lancements: tenu, puis gardé à part et refait, puis plus rien à dire', async () => {
    const file = await folder();
    // Un dossier à sa place: toute lecture échoue, à chaque lancement.
    await mkdir(file);
    await writeFile(path.join(file, 'reste.txt'), 'gardé');

    const first = createFileStore(file, { heldMs: 60 });
    expect(await first.load()).toEqual(EMPTY);
    expect(first.damaged?.()).toBe(true);
    await expect(first.save(memory)).rejects.toThrow();
    expect((await stat(file)).isDirectory()).toBe(true);

    const second = createFileStore(file, { heldMs: 60 });
    await second.load();
    expect(second.damaged?.()).toBe(true);
    await second.save(memory);
    expect([second.remade?.(), second.remade?.()]).toEqual([true, false]);
    expect(await readFile(path.join(`${file}.abime`, 'reste.txt'), 'utf8')).toBe('gardé');

    const third = createFileStore(file, { heldMs: 60 });
    expect(await third.load()).toEqual(memory);
    expect([third.damaged?.(), third.remade?.()]).toEqual([false, false]);
    expect((await readdir(path.dirname(file))).sort()).toEqual([
      'reseau.json',
      'reseau.json.abime',
    ]);
  });

  it('tenu un soir, relu le même soir: le lancement suivant ne le condamne pas', async () => {
    const file = await folder();
    await createFileStore(file).save(memory);
    let holding = true;
    const read = (name: string): Promise<string> =>
      holding && name === file
        ? Promise.reject(Object.assign(new Error('EIO'), { code: 'EIO' }))
        : readFile(name, 'utf8');
    const evening = createFileStore(file, { heldMs: 60, read });
    await evening.load();
    holding = false;
    expect((await evening.recover?.())?.pairings).toEqual(memory.pairings);
    holding = true;
    const next = createFileStore(file, { heldMs: 60, read });
    await next.load();
    await expect(next.save(EMPTY)).rejects.toThrow();
    expect(await createFileStore(file).load()).toEqual(memory);
  });

  it('tenu à deux lancements rapprochés, puis lâché: il se relit, et rien n’est refait', async () => {
    const file = await folder();
    await createFileStore(file).save(memory);
    let holding = true;
    const read = (name: string): Promise<string> =>
      holding && name === file
        ? Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' }))
        : readFile(name, 'utf8');
    await createFileStore(file, { heldMs: 60, read }).load();
    for (const how of ['relu', 'écrit'] as const) {
      holding = true;
      const second = createFileStore(file, { heldMs: 60, read });
      await second.load();
      expect(second.damaged?.()).toBe(true);
      holding = false;
      if (how === 'relu') expect((await second.recover?.())?.pairings).toEqual(memory.pairings);
      else await second.save(EMPTY);
      expect(second.remade?.()).toBe(false);
      expect(await createFileStore(file).load(), how).toEqual(memory);
      await writeFile(`${file}.illisible`, '');
    }
    expect((await readdir(path.dirname(file))).some((name) => name.includes('abime'))).toBe(false);
  });

  it('un fichier déjà gardé à part n’est jamais recouvert', async () => {
    const file = await folder();
    for (const text of ['premier', 'second']) {
      await writeFile(file, text);
      const store = createFileStore(file);
      await store.load();
      await store.save(EMPTY);
    }
    expect(await readFile(`${file}.abime`, 'utf8')).toBe('premier');
    expect(await readFile(`${file}.abime-2`, 'utf8')).toBe('second');
  });
});

describe('fichier muet: aucune réponse du disque', () => {
  it('le lancement continue, une seule lecture reste ouverte, et c’est dit', async () => {
    const file = await folder();
    let calls = 0;
    let answer: (text: string) => void = () => undefined;
    const store = createFileStore(file, {
      heldMs: 60,
      read: (name) => {
        if (name !== file) return readFile(name, 'utf8');
        calls += 1;
        return new Promise((resolve) => {
          answer = resolve;
        });
      },
    });
    expect(await store.load()).toEqual(EMPTY);
    expect([store.held?.(), store.damaged?.()]).toEqual([true, true]);
    for (let turn = 0; turn < 3; turn += 1) await store.recover?.();
    expect(calls).toBe(1);
    await writeFile(file, JSON.stringify({ format: 1, ...memory }));
    answer(JSON.stringify({ format: 1, ...memory }));
    await new Promise((resolve) => setTimeout(resolve, 5));
    // La réponse arrivée entre deux relectures n'est pas perdue.
    expect((await store.recover?.())?.pairings).toEqual(memory.pairings);
    expect([store.held?.(), calls]).toEqual([false, 1]);
  });

  it('dix secondes sans pouvoir lire: l’avis part une fois, puis se retire', async () => {
    const net = new SimNetwork();
    const told: boolean[] = [];
    let held = true;
    const liaison = createLiaison({
      identity: {
        machine: 'aaaaaaaa-0000-4000-8000-000000000001',
        appVersion: '0.1.0',
        computer: 'MAC',
      },
      profile: { pseudo: 'Camille', color: 'rond' },
      driver: net.addHost('192.168.1.10'),
      store: {
        load: () => Promise.resolve(EMPTY),
        save: () => Promise.resolve(),
        recover: () => Promise.resolve(EMPTY),
        held: () => held,
      },
      onMemoryHeld: (now) => {
        told.push(now);
      },
    });
    await liaison.start();
    const seconds = async (count: number): Promise<void> => {
      for (let turn = 0; turn < count; turn += 1) {
        net.clock.advance(1000);
        await new Promise((resolve) => setTimeout(resolve, 1));
      }
    };
    await seconds(8);
    expect(told).toEqual([]);
    await seconds(8);
    expect(told).toEqual([true]);
    held = false;
    await seconds(3);
    expect(told).toEqual([true, false]);
    const stopping = liaison.stop();
    await seconds(3);
    await stopping;
  });
});

describe('fermé pendant la première lecture', () => {
  it('rien ne s’ouvre après coup', async () => {
    const net = new SimNetwork();
    let answer: () => void = () => undefined;
    const liaison = createLiaison({
      identity: {
        machine: 'aaaaaaaa-0000-4000-8000-000000000001',
        appVersion: '0.1.0',
        computer: 'MAC',
      },
      profile: { pseudo: 'Camille', color: 'rond' },
      driver: net.addHost('192.168.1.10'),
      store: {
        load: () =>
          new Promise((resolve) => {
            answer = () => {
              resolve(EMPTY);
            };
          }),
        save: () => Promise.resolve(),
      },
    });
    const starting = liaison.start();
    await liaison.stop();
    answer();
    expect(await starting).toEqual({ tcpPort: null, udpPort: null, problems: [] });
  });
});

describe('SF07: copies gardées à part', () => {
  it('écriture impossible, retentée: une seule copie de ce soir, les autres soirs restent', async () => {
    const file = await folder();
    for (const text of ['lundi', 'mardi']) {
      await writeFile(file, text);
      const store = createFileStore(file);
      await store.load();
      await store.save(EMPTY);
    }
    await writeFile(file, 'mercredi');
    await mkdir(`${file}.tmp`);
    const store = createFileStore(file, { heldMs: 60 });
    await store.load();
    for (let turn = 0; turn < 3; turn += 1) await expect(store.save(memory)).rejects.toThrow();
    const texts = await Promise.all(
      ['', '-2', '-3'].map((rank) => readFile(`${file}.abime${rank}`, 'utf8')),
    );
    expect(texts).toEqual(['lundi', 'mardi', 'mercredi']);
  });

  it('trois au plus, les plus récentes', async () => {
    const file = await folder();
    for (const text of ['un', 'deux', 'trois', 'quatre', 'cinq']) {
      await writeFile(file, text);
      const store = createFileStore(file);
      await store.load();
      await store.save(EMPTY);
    }
    const kept = (await readdir(path.dirname(file)))
      .filter((name) => name.includes('abime'))
      .sort();
    expect(kept).toEqual(['reseau.json.abime', 'reseau.json.abime-2', 'reseau.json.abime-3']);
    const texts = await Promise.all(
      kept.map((name) => readFile(path.join(path.dirname(file), name), 'utf8')),
    );
    expect(texts).toEqual(['trois', 'quatre', 'cinq']);
  });
});
