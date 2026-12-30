// Une panne du disque pendant la lecture d'un paquet ne dit rien du paquet (IT01, IU01).
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import yauzl from 'yauzl';
import { createPackage } from '../src/create.ts';
import type { TrustedKey } from '../src/keys.ts';
import { readPackageList, verifyPackage } from '../src/verify.ts';

const file = async (): Promise<string> => {
  const name = path.join(await mkdtemp(path.join(os.tmpdir(), 'duo-paquet-')), 'jeu.duogame');
  await writeFile(name, 'pas un zip');
  return name;
};
const refuse = (code: string): void => {
  vi.spyOn(yauzl, 'openPromise').mockRejectedValue(Object.assign(new Error(code), { code }));
};

describe('panne ou paquet mal formé', () => {
  for (const code of ['ENOSPC', 'EBUSY', 'EPERM', 'EIO'])
    it(`${code} à l’ouverture: c’est le système, et son code est rendu`, async () => {
      refuse(code);
      expect(await verifyPackage(await file(), { trustedKeys: [] })).toMatchObject({
        ok: false,
        problem: 'io',
        code,
      });
      expect(await readPackageList(await file(), [])).toMatchObject({ problem: 'io', code });
      vi.restoreAllMocks();
    });

  it('mal formé, absent, ou erreur interne de Node: toujours illisible', async () => {
    expect(await verifyPackage(await file(), { trustedKeys: [] })).toMatchObject({
      problem: 'unreadable',
    });
    expect(await verifyPackage('/absent.duogame', { trustedKeys: [] })).toMatchObject({
      problem: 'unreadable',
    });
    refuse('ERR_STREAM_PREMATURE_CLOSE');
    expect(await verifyPackage(await file(), { trustedKeys: [] })).toMatchObject({
      problem: 'unreadable',
    });
    vi.restoreAllMocks();
  });
});

describe('patience et silence, fichier par fichier', () => {
  /** Paquet réel, dont chaque entrée passe par `open` avant d'être lue. */
  async function real(
    open: (entry: yauzl.Entry, read: () => Promise<Readable>) => Promise<Readable>,
  ): Promise<{ file: string; keys: readonly TrustedKey[]; into: string }> {
    const work = await mkdtemp(path.join(os.tmpdir(), 'duo-paquet-'));
    const site = path.join(work, 'site');
    await mkdir(site);
    for (const name of ['index.html', 'a.js', 'b.js'])
      await writeFile(path.join(site, name), `contenu de ${name}`);
    await writeFile(path.join(site, 'vignette.png'), 'image');
    const manifestFile = path.join(work, 'duo-game.json');
    await writeFile(
      manifestFile,
      JSON.stringify({
        schema: 1,
        id: 'essai',
        name: 'Essai',
        version: '1.0.0',
        sdk: '1.0',
        entry: 'index.html',
        thumbnail: 'vignette.png',
        view: '2d',
        engine: 'none',
        mode: 'coop',
        play: 'session',
        durationMinutes: [1, 10],
        network: 'host-authority',
        description: 'Essai.',
        actions: [],
        saves: null,
      }),
    );
    const made = await createPackage({
      siteDir: site,
      manifestFile,
      outDir: path.join(work, 'sortie'),
      privateKeyPem: await readFile(
        path.join(import.meta.dirname, '../cle-test/duo-test.pem'),
        'utf8',
      ),
      keyId: 'duo-test',
    });
    const actual = yauzl.openPromise.bind(yauzl);
    vi.spyOn(yauzl, 'openPromise').mockImplementation(async (...args) => {
      const zip = await actual(...args);
      const read = zip.openReadStreamPromise.bind(zip);
      zip.openReadStreamPromise = ((entry: yauzl.Entry) =>
        open(entry, () => read(entry)));
      return zip;
    });
    return {
      file: made.file,
      keys: [{ id: 'duo-test', publicKey: 'BykDvRBr0nsJcew7Ilc4Dc4KYzGIyXYyLlJPAqBQxfs=' }],
      into: path.join(work, 'extrait'),
    };
  }

  it('deux fichiers tenus l’un après l’autre: chacun a sa patience', async () => {
    const until = new Map<string, number>();
    const {
      file: name,
      keys,
      into,
    } = await real((entry, read) => {
      if (!entry.fileName.endsWith('.js')) return read();
      const end = until.get(entry.fileName) ?? performance.now() + 250;
      until.set(entry.fileName, end);
      return performance.now() < end
        ? Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' }))
        : read();
    });
    expect(
      await verifyPackage(name, { trustedKeys: keys, extractTo: into, patienceMs: 400 }),
    ).toMatchObject({ ok: true });
    expect(await readFile(path.join(into, 'b.js'), 'utf8')).toBe('contenu de b.js');
    vi.restoreAllMocks();
  });

  it('lecture muette après l’ouverture: dite sans réponse, au lieu d’attendre sans fin', async () => {
    const { file: name, keys } = await real((entry, read) =>
      entry.fileName === 'a.js' ? Promise.resolve(new Readable({ read: () => undefined })) : read(),
    );
    expect(await verifyPackage(name, { trustedKeys: keys, stallMs: 200 })).toMatchObject({
      problem: 'io',
      code: 'ESTALL',
    });
    vi.restoreAllMocks();
  });

  it('lecture lente mais vivante: plus longue que le silence toléré, elle aboutit', async () => {
    const { file: name, keys } = await real(async (entry, read) => {
      const stream = await read();
      if (entry.fileName !== 'a.js') return stream;
      const chunks: Buffer[] = [];
      for await (const chunk of stream) chunks.push(chunk as Buffer);
      const bytes = Buffer.concat(chunks);
      return Readable.from(
        (async function* () {
          for (let at = 0; at < bytes.length; at += 1) {
            await new Promise((resolve) => setTimeout(resolve, 60));
            yield bytes.subarray(at, at + 1);
          }
        })(),
      );
    });
    const from = performance.now();
    expect(await verifyPackage(name, { trustedKeys: keys, stallMs: 400 })).toMatchObject({
      ok: true,
    });
    expect(performance.now() - from).toBeGreaterThan(600);
    vi.restoreAllMocks();
  });

  it('UNKNOWN, rendu par Node sous Windows: c’est encore le système', async () => {
    refuse('UNKNOWN');
    expect(await verifyPackage(await file(), { trustedKeys: [] })).toMatchObject({
      problem: 'io',
      code: 'UNKNOWN',
    });
    vi.restoreAllMocks();
  });
});
