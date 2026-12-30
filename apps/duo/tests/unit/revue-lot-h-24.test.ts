// Vingt-quatrième tranche du lot H: cause d'une mise à jour ratée, arrêt pendant la relecture d'un
// paquet (IU08), « prêt » retiré par une mise à jour (VL02), ancienne version jouée en attendant (FP04).
import { createHash } from 'node:crypto';
import type * as FsBase from 'node:fs';
import { cp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { createPackage } from '@duo/paquet';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { GameRoot } from '../../src/main/games/catalog';
import { createGameLibrary, type GameLibrary } from '../../src/main/games/library';
import type { Journal } from '../../src/main/journal';
import {
  GAME_ID,
  bootMachine,
  gameEntry,
  openSalon,
  settle,
  shutdown,
  tempDir,
  together,
  until,
  type Machine,
} from './aides-plateforme';

vi.setConfig({ testTimeout: 20_000 });

/** Écritures en panne, par fin de nom: code du système. */
const faults = new Map<string, string>();
/** Appelé à l'ouverture en lecture d'un fichier, par fin de nom. */
const onRead = new Map<string, () => void>();
vi.mock('node:fs', async (original) => {
  const real = await original<typeof FsBase>();
  return {
    ...real,
    createWriteStream: (...args: Parameters<typeof real.createWriteStream>) => {
      const stream = real.createWriteStream(...args);
      for (const [name, code] of faults)
        if (String(args[0]).endsWith(name))
          stream.destroy(Object.assign(new Error(code), { code }));
      return stream;
    },
    createReadStream: (...args: Parameters<typeof real.createReadStream>) => {
      for (const [name, act] of onRead) if (String(args[0]).endsWith(name)) act();
      return real.createReadStream(...args);
    },
  };
});

const FIXTURE = path.join(import.meta.dirname, '..', 'fixtures', 'jeux', 'essai-pont');
const KEY_FILE = path.join(
  import.meta.dirname,
  '../../../../packages/paquet/cle-test/duo-test.pem',
);
const KEY = { id: 'duo-test', publicKey: 'BykDvRBr0nsJcew7Ilc4Dc4KYzGIyXYyLlJPAqBQxfs=' };
const ID = 'essai-pont';
const quiet: Journal = { write: () => undefined, flush: () => Promise.resolve() };

const packages = new Map<string, string>();
/** Dossier de jeux fournis avec Duo: la 1.0.0. */
let bundled = '';
beforeAll(async () => {
  const work = await tempDir('paquets');
  bundled = path.join(work, 'fournis');
  for (const version of ['1.0.0', '1.1.0']) {
    const site = path.join(work, `site-${version}`);
    await cp(FIXTURE, site, { recursive: true });
    const manifestFile = path.join(site, 'duo-game.json');
    const manifest = JSON.parse(await readFile(manifestFile, 'utf8')) as Record<string, unknown>;
    // Un jeu qui garde une partie: M-34 doit pouvoir la protéger.
    const saves = {
      slots: 1,
      maxBytes: 4_194_304,
      moments: ['auto', 'exit'],
      autosaveSeconds: 300,
    };
    await writeFile(manifestFile, JSON.stringify({ ...manifest, version, saves }));
    if (version === '1.0.0') await cp(site, path.join(bundled, ID), { recursive: true });
    const made = await createPackage({
      siteDir: site,
      manifestFile,
      outDir: path.join(work, 'sortie'),
      privateKeyPem: await readFile(KEY_FILE, 'utf8'),
      keyId: KEY.id,
    });
    packages.set(version, made.file);
  }
});

const libraries: GameLibrary[] = [];
const duos: { net: SimNetwork; machines: Machine[] }[] = [];
afterEach(async () => {
  faults.clear();
  onRead.clear();
  for (const library of libraries.splice(0)) library.stop();
  for (const { net, machines } of duos.splice(0))
    for (const machine of machines) await shutdown(net, machine);
});
const eventually = (check: () => void | Promise<void>): Promise<void> =>
  vi.waitFor(check, { timeout: 10_000 });

interface Bench {
  readonly a: Machine;
  readonly library: GameLibrary;
  readonly games: string;
  readonly net: { up: boolean; body: Buffer | null };
  readonly downloads: () => number;
}

/** Un vrai Duo et sa vraie bibliothèque; le catalogue propose la 1.1.0. */
async function bench(withBundled = false): Promise<Bench> {
  const games = path.join(await tempDir('jeux'), 'games');
  const online: Bench['net'] = { up: true, body: null };
  let downloads = 0;
  let library: GameLibrary | null = null;
  const net = new SimNetwork({ seed: 9 });
  const a = await bootMachine(net, 'Camille', await tempDir('A'), {
    deps: { brokenGames: () => library?.brokenDetails() ?? [] },
  });
  duos.push({ net, machines: [a] });
  const roots: GameRoot[] = [{ source: 'installed', dir: games }];
  if (withBundled) roots.push({ source: 'bundled', dir: bundled });
  library = createGameLibrary({
    roots,
    gamesDir: games,
    trustedKeys: [KEY],
    journal: quiet,
    delayMs: 5,
    patienceMs: 0,
    host: () => a.platform,
    online: {
      catalogueUrl: 'https://exemple.invalid/catalogue.json',
      allowUrl: () => true,
      retryDelaysMs: [],
      fetch: async (url) => {
        if (!online.up) throw new Error('hors ligne');
        const bytes = online.body ?? (await readFile(packages.get('1.1.0') ?? ''));
        if (!url.endsWith('.json')) {
          downloads += 1;
          return new Response(new Uint8Array(bytes));
        }
        const game = {
          id: ID,
          version: '1.1.0',
          manifeste: {
            nom: 'Essai du pont',
            description: 'Essai.',
            mode: 'coop',
            duree: [1, 10],
            sdk: '1.0',
          },
          taille: bytes.byteLength,
          url: `https://exemple.invalid/${ID}.duogame`,
          sha256: createHash('sha256').update(bytes).digest('hex'),
        };
        return new Response(JSON.stringify({ schema: 1, jeux: [game] }));
      },
    },
  });
  libraries.push(library);
  return { a, library, games, net: online, downloads: () => downloads };
}
const shown = (duo: Bench) => duo.a.state().games.find(({ id }) => id === ID);

describe('mise à jour ratée d’un jeu sain: sa vraie cause', () => {
  for (const [title, file, code, why] of [
    ['disque plein au téléchargement', '.duogame.part', 'ENOSPC', 'disk-full'],
    ['disque plein à l’installation', 'jeu.js', 'ENOSPC', 'disk-full'],
    ['fichiers tenus à l’installation', 'jeu.js', 'EBUSY', 'held'],
  ] as const)
    it(title, async () => {
      const duo = await bench();
      await duo.library.importFile(packages.get('1.0.0') ?? '');
      faults.set(file, code);
      await duo.library.updater?.check();
      expect(shown(duo)).toMatchObject({
        version: '1.0.0',
        update: { kind: 'failed', cause: 'install', why },
      });
    });

  it('paquet conforme au catalogue, et mauvais', async () => {
    const duo = await bench();
    await duo.library.importFile(packages.get('1.0.0') ?? '');
    duo.net.body = Buffer.from('pas un paquet');
    await duo.library.updater?.check();
    expect(shown(duo)?.update).toMatchObject({ kind: 'failed', why: 'refused' });
  });
});

describe('IU08: Duo se ferme pendant la relecture d’un paquet déjà reçu', () => {
  it('aucun téléchargement ne commence', async () => {
    const duo = await bench();
    faults.set('jeu.js', 'ENOSPC');
    await duo.library.updater?.check();
    expect(duo.downloads()).toBe(1);
    faults.clear();
    const [kept = ''] = await readdir(path.join(duo.games, '.incoming'));
    const file = path.join(duo.games, '.incoming', kept);
    // Même taille, contenu abîmé: sans l'arrêt, il se retéléchargerait.
    await writeFile(file, Buffer.alloc((await readFile(file)).byteLength));
    const read = vi.fn(() => duo.library.updater?.stop());
    onRead.set(kept, read);
    expect(await duo.library.updater?.check()).toEqual({ kind: 'deferred' });
    expect(read).toHaveBeenCalledOnce();
    expect(duo.downloads()).toBe(1);
  });
});

it('VL02: l’invité seul prêt se met à jour: son « prêt » se retire aussitôt', async () => {
  const net = new SimNetwork({ seed: 9 });
  const a = await bootMachine(net, 'Camille', await tempDir('A'));
  const b = await bootMachine(net, 'Sacha', await tempDir('B'));
  duos.push({ net, machines: [a, b] });
  await together(net, a, b);
  await openSalon(net, a, b);
  await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
  await b.platform.handleIntent('salon:ready', { ready: true });
  await until(net, 'invité prêt', () => a.state().salon?.peerReady === true);
  expect(a.state().salon?.selfReady).toBe(false);
  await b.platform.setGames([gameEntry('1.1.0')]);
  await settle(net, 2000);
  expect(a.state().salon).toMatchObject({ peerReady: false, versionGap: { kind: 'self-older' } });
  expect(b.state().salon?.selfReady).toBe(false);
  expect(a.state().games.map(({ id }) => id)).toEqual([GAME_ID]);
});

describe('FP04: la version récente est abîmée, celle fournie avec Duo se joue', () => {
  /** La 1.1.0 installée perd un fichier, sans copie de secours ni Internet. */
  async function spoilt(): Promise<Bench> {
    const duo = await bench(true);
    duo.net.up = false;
    await duo.library.importFile(packages.get('1.1.0') ?? '');
    expect(shown(duo)).toMatchObject({ version: '1.1.0' });
    expect(shown(duo)?.newerBroken).toBeUndefined();
    await rm(path.join(duo.games, ID, '1.1.0.duogame'));
    await writeFile(path.join(duo.games, ID, '1.1.0', 'jeu.js'), '');
    duo.library.start();
    duo.library.recheck();
    await eventually(() => {
      expect(shown(duo)).toMatchObject({ version: '1.0.0', newerBroken: 'waiting' });
    });
    return duo;
  }

  it('elle le dit, puis laisse la place à la récente dès qu’elle est remise', async () => {
    const duo = await spoilt();
    expect(duo.a.state().brokenGames).toEqual([]);
    duo.net.up = true;
    await duo.library.updater?.retry();
    await eventually(() => {
      expect(shown(duo)).toMatchObject({ version: '1.1.0' });
    });
    expect(shown(duo)?.newerBroken).toBeUndefined();
  });

  it('M-34: la partie écrite par la récente n’est ni lancée ni remplacée sans choix', async () => {
    const duo = await spoilt();
    const { a } = duo;
    const net = duos.at(-1)?.net;
    if (net === undefined) throw new Error('réseau absent');
    await a.saves.write(ID, {
      label: 'Soirée 1.1',
      progress: null,
      dataSchema: 3,
      gameVersion: '1.1.0',
      data: new TextEncoder().encode('{"count":7}'),
    });
    await a.platform.refreshSaveSummaries();
    const before = await a.saves.head(ID);
    await a.platform.handleIntent('salon:open', { gameId: ID });
    await settle(net, 500);
    expect(a.state().salon).toMatchObject({
      saveChoice: 'continue',
      saveNote: { kind: 'newer', version: '1.1.0' },
    });
    expect(await a.platform.handleIntent('salon:ready', { ready: true })).toMatchObject({
      ok: false,
    });
    await settle(net, 5000);
    expect(a.state().match).toBeNull();
    expect(await a.saves.head(ID)).toEqual(before);
  });
});
