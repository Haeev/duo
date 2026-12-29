// Mémoire de la liaison (reseau.json): coupure de courant, et fichier qui ne se lira plus jamais.
import type * as Fs from 'node:fs/promises';
import { mkdir, mkdtemp, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
