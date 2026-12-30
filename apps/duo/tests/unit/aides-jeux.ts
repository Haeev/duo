// De vrais paquets signés, une vraie bibliothèque et un catalogue en ligne d'essai, pour une plateforme.
import { createHash } from 'node:crypto';
import { cp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createPackage } from '@duo/paquet';
import type { GameRoot } from '../../src/main/games/catalog';
import {
  createGameLibrary,
  type GameLibrary,
  type LibraryHost,
} from '../../src/main/games/library';
import type { Journal } from '../../src/main/journal';
import { tempDir } from './aides-plateforme';

const FIXTURE = path.join(import.meta.dirname, '..', 'fixtures', 'jeux', 'essai-pont');
const KEY_FILE = path.join(
  import.meta.dirname,
  '../../../../packages/paquet/cle-test/duo-test.pem',
);
const KEY = { id: 'duo-test', publicKey: 'BykDvRBr0nsJcew7Ilc4Dc4KYzGIyXYyLlJPAqBQxfs=' };
export const REAL_ID = 'essai-pont';

export interface Packages {
  readonly archive: (version: string) => string;
  /** Dossier de jeux fournis avec Duo: la première version demandée. */
  readonly bundled: string;
}

export async function makePackages(versions: readonly string[]): Promise<Packages> {
  const work = await tempDir('paquets');
  const files = new Map<string, string>();
  const bundled = path.join(work, 'fournis');
  for (const version of versions) {
    const site = path.join(work, `site-${version}`);
    await cp(FIXTURE, site, { recursive: true });
    const manifestFile = path.join(site, 'duo-game.json');
    const manifest = JSON.parse(await readFile(manifestFile, 'utf8')) as Record<string, unknown>;
    await writeFile(manifestFile, JSON.stringify({ ...manifest, version }));
    if (version === versions[0]) await cp(site, path.join(bundled, REAL_ID), { recursive: true });
    const made = await createPackage({
      siteDir: site,
      manifestFile,
      outDir: path.join(work, 'sortie'),
      privateKeyPem: await readFile(KEY_FILE, 'utf8'),
      keyId: KEY.id,
    });
    files.set(version, made.file);
  }
  return { archive: (version) => files.get(version) ?? '', bundled };
}

export interface Online {
  up: boolean;
  /** Le catalogue répond, et non le paquet: statut HTTP. */
  status: number;
  /** Statut HTTP du catalogue. */
  catalogueStatus: number;
  /** Pont que demande la version du catalogue. */
  sdk: string;
  /** Servi à la place du paquet. */
  body: (() => ReadableStream<Uint8Array>) | null;
  /** Contenu du paquet, empreinte du catalogue accordée. */
  bytes: Buffer | null;
  version: string;
  /** Réponse au paquet, à la place de l'ordinaire: `range` est l'en-tête de reprise. */
  respond: ((bytes: Buffer, range: string | null) => Response) | null;
  downloads: number;
  searches: number;
}

export interface Shelf {
  readonly library: GameLibrary;
  /** Dossier du jeu installé. */
  readonly dir: string;
  readonly online: Online;
}

export async function makeLibrary(options: {
  readonly packages: Packages;
  readonly host: () => LibraryHost;
  readonly bundled?: boolean;
  readonly online?: Partial<Online>;
  readonly onEvent?: (event: string, data?: Readonly<Record<string, unknown>>) => void;
  readonly retryDelaysMs?: readonly number[];
  readonly downloadStallMs?: number;
  readonly awaitingMs?: number;
  /** Silence toléré d'une archive ou d'un fichier installé. */
  readonly stallMs?: number;
  /** Dossier déjà rempli par un lancement précédent. */
  readonly gamesDir?: string;
}): Promise<Shelf> {
  const { packages } = options;
  const games = options.gamesDir ?? path.join(await tempDir('jeux'), 'games');
  const online: Online = {
    up: true,
    status: 200,
    catalogueStatus: 200,
    sdk: '1.0',
    body: null,
    bytes: null,
    respond: null,
    version: '1.1.0',
    downloads: 0,
    searches: 0,
    ...options.online,
  };
  const journal: Journal = {
    write: (_level, _scope, event, data) => {
      options.onEvent?.(event, data);
    },
    flush: () => Promise.resolve(),
  };
  const roots: GameRoot[] = [{ source: 'installed', dir: games }];
  if (options.bundled === true) roots.push({ source: 'bundled', dir: packages.bundled });
  const library = createGameLibrary({
    roots,
    gamesDir: games,
    trustedKeys: [KEY],
    journal,
    delayMs: 5,
    patienceMs: 0,
    ...(options.stallMs === undefined ? {} : { stallMs: options.stallMs }),
    host: options.host,
    online: {
      catalogueUrl: 'https://exemple.invalid/catalogue.json',
      allowUrl: () => true,
      retryDelaysMs: options.retryDelaysMs ?? [],
      ...(options.awaitingMs === undefined ? {} : { awaitingMs: options.awaitingMs }),
      ...(options.downloadStallMs === undefined
        ? {}
        : { downloadStallMs: options.downloadStallMs }),
      fetch: async (url, { headers }) => {
        const catalogue = url.endsWith('.json');
        if (catalogue) online.searches += 1;
        else online.downloads += 1;
        if (!online.up) throw new Error('hors ligne');
        const bytes = online.bytes ?? (await readFile(packages.archive(online.version)));
        if (!catalogue && online.respond !== null)
          return online.respond(bytes, headers?.Range ?? null);
        if (!catalogue)
          return new Response(online.body?.() ?? new Uint8Array(bytes), { status: online.status });
        const game = {
          id: REAL_ID,
          version: online.version,
          manifeste: {
            nom: 'Essai du pont',
            description: 'Essai.',
            mode: 'coop',
            duree: [1, 10],
            sdk: online.sdk,
          },
          taille: bytes.byteLength,
          url: `https://exemple.invalid/${REAL_ID}.duogame`,
          sha256: createHash('sha256').update(bytes).digest('hex'),
        };
        return new Response(JSON.stringify({ schema: 1, jeux: [game] }), {
          status: online.catalogueStatus,
        });
      },
    },
  });
  return { library, dir: path.join(games, REAL_ID), online };
}
