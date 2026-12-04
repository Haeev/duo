/**
 * L'Atelier, outil A2: le serveur de session. Lancé par `pilote.ts` (jamais à la main), il garde
 * ouverts Vite et un Chromium sans écran sur la page `atelier.html`, et répond aux commandes du
 * pilote par un petit service HTTP local (127.0.0.1, port libre). Une commande devient un ou
 * plusieurs appels de `window.atelier`; l'image rendue est écrite ici, à l'adresse demandée.
 *
 *   node outils/atelier/serveur.ts --dossier <.atelier> --empreinte <empreinte du pilote>
 *
 * Il ne sait rien des commandes: c'est un pont. Ce qu'il garde en mémoire: les opérations
 * appliquées, l'espace ouvert et les témoins posés, pour les rejouer quand une source change sur
 * le disque (la page est alors rechargée avant la commande suivante).
 *
 * Lancé par Node tel quel (types effacés): aucun import d'un autre fichier TypeScript.
 */
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import {
  createServer as createHttpServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import path from 'node:path';
import { type Browser, chromium, type Page } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import type { SourceOperation, StateReport, WitnessOptions } from '../../src/atelier/types';

const PACKAGE = path.resolve(import.meta.dirname, '..', '..');

/** Réglages du serveur. */
const SERVER = {
  /** Sans commande pendant ce temps, la session se ferme d'elle-même (`ATELIER_VEILLE_MIN`). */
  idleMinutes: Number(process.env.ATELIER_VEILLE_MIN ?? 30),
  /** Fenêtre du navigateur: plus grande que la planche, pour que rien ne soit rogné. */
  viewport: { width: 1600, height: 1100 },
  pageTimeoutMs: 120_000,
  callTimeoutMs: 180_000,
  /** Dossiers du paquet dont un changement périme la page. */
  watched: ['src', 'donnees', 'assets', 'atelier.html'],
  preinstalled: '/opt/pw-browsers/chromium',
} as const;

/** Méthodes de `window.atelier` que le pilote peut appeler. */
const METHODS = [
  'ouvrir',
  'moment',
  'camera',
  'calques',
  'temoin',
  'selection',
  'objets',
  'appliquer',
  'operations',
  'reinitialiser',
  'taille',
  'pret',
  'voir',
  'planche',
  'etat',
] as const;
type Method = (typeof METHODS)[number];

interface Call {
  readonly methode: Method;
  readonly args: readonly unknown[];
}

interface Request {
  readonly appels: readonly Call[];
  /** Chemin absolu de l'image à écrire, si le dernier appel en rend une. */
  readonly sortie: string | null;
}

function option(name: string): string {
  const at = process.argv.indexOf(`--${name}`);
  const value = at < 0 ? undefined : process.argv[at + 1];
  if (value === undefined) throw new Error(`option --${name} attendue`);
  return value;
}

const stateDir = option('dossier');
const stamp = option('empreinte');
const sessionFile = path.join(stateDir, 'session.json');

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseRequest(raw: string): Request {
  const data: unknown = JSON.parse(raw);
  if (!isRecord(data) || !Array.isArray(data.appels)) throw new Error('demande illisible');
  const calls = data.appels.map((item: unknown): Call => {
    const method = isRecord(item) ? METHODS.find((m) => m === item.methode) : undefined;
    if (!isRecord(item) || method === undefined || !Array.isArray(item.args))
      throw new Error('appel illisible ou méthode inconnue');
    return { methode: method, args: item.args as unknown[] };
  });
  const out = data.sortie;
  if (out !== null && out !== undefined && (typeof out !== 'string' || !path.isAbsolute(out)))
    throw new Error('sortie: chemin absolu attendu');
  return { appels: calls, sortie: typeof out === 'string' ? out : null };
}

function body(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    request.on('error', reject);
  });
}

function reply(response: ServerResponse, status: number, data: unknown): void {
  const text = JSON.stringify(data);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(text),
  });
  response.end(text);
}

function timeout<T>(work: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${what}: pas de réponse après ${String(Math.round(ms / 1000))} s`));
    }, ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

/** Message d'une erreur de la page, sans l'habillage de Playwright. */
function pageMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  const first = text.split('\n    at ')[0] ?? text;
  return first.replace(/^page\.evaluate: /, '').replace(/^(AtelierError|Error): /, '');
}

class Session {
  private vite: ViteDevServer | null = null;
  private browser: Browser | null = null;
  private page: Page | null = null;
  private url = '';
  /** Une source a changé sur le disque: la page est à recharger avant la prochaine commande. */
  private stale = false;
  private operations: readonly SourceOperation[] = [];
  private space: string | null = null;
  private witnesses = new Map<number, WitnessOptions>();
  private readonly errors: string[] = [];
  calls = 0;
  reloads = 0;
  /** Adresse de la page pour un humain (panneau et souris), servie par le même Vite. */
  human = '';

  async start(): Promise<void> {
    this.vite = await createServer({
      root: PACKAGE,
      configFile: path.join(PACKAGE, 'vite.config.ts'),
      logLevel: 'silent',
      // Pas de rechargement à chaud: la page ne change jamais sous une commande en cours. C'est
      // ce serveur qui la recharge, entre deux commandes, et qui rejoue alors sa mémoire.
      server: {
        host: '127.0.0.1',
        port: 0,
        hmr: false,
        watch: { ignored: ['**/.atelier/**', '**/dist/**', '**/docs/**'] },
      },
    });
    await this.vite.listen();
    const address = this.vite.httpServer?.address();
    if (address === null || address === undefined || typeof address === 'string')
      throw new Error('serveur Vite sans adresse');
    this.human = `http://127.0.0.1:${String(address.port)}/atelier.html`;
    const quality = process.env.ATELIER_QUALITE;
    this.url = `http://127.0.0.1:${String(address.port)}/atelier.html?pilote=1${
      quality === undefined ? '' : `&qualite=${encodeURIComponent(quality)}`
    }`;
    this.vite.watcher.on('all', (_event, file) => {
      const relative = path.relative(PACKAGE, file);
      if (SERVER.watched.some((dir) => relative === dir || relative.startsWith(dir + path.sep)))
        this.stale = true;
    });
    const custom = process.env.DUO_CHROMIUM;
    this.browser = await chromium.launch(
      custom !== undefined || existsSync(SERVER.preinstalled)
        ? { executablePath: custom ?? SERVER.preinstalled }
        : {},
    );
    await this.load();
  }

  /** Ouvre (ou rouvre) la page et lui rend sa mémoire: opérations, espace ouvert, témoins. */
  private async load(): Promise<void> {
    if (this.browser === null) throw new Error('navigateur fermé');
    await this.page?.close();
    const page = await this.browser.newPage({
      viewport: SERVER.viewport,
      deviceScaleFactor: 1,
    });
    this.errors.length = 0;
    page.on('pageerror', (error) => this.errors.push(error.message));
    await page.goto(this.url, { timeout: SERVER.pageTimeoutMs });
    await page
      .waitForFunction(() => window.atelier !== undefined, null, {
        timeout: SERVER.pageTimeoutMs,
      })
      .catch(() => {
        throw new Error(
          `la page de l'Atelier ne démarre pas: ${this.errors[0] ?? 'aucune erreur relevée'}`,
        );
      });
    this.page = page;
    this.stale = false;
    const kept = { operations: this.operations, space: this.space, witnesses: this.witnesses };
    this.operations = [];
    this.space = null;
    this.witnesses = new Map();
    if (kept.operations.length > 0) {
      await page.evaluate((list) => window.atelierPilote?.rejouer(list), kept.operations);
      this.operations = kept.operations;
    }
    if (kept.space !== null) {
      await page.evaluate((id) => window.atelier?.ouvrir(id), kept.space);
      this.space = kept.space;
      for (const witness of kept.witnesses.values()) {
        await page.evaluate((options) => window.atelier?.temoin(options), witness);
        this.witnesses.set(witness.temoin ?? 0, witness);
      }
    }
  }

  private async call(page: Page, call: Call): Promise<unknown> {
    const result: unknown = await timeout(
      page.evaluate(
        async ({ methode, args }) => {
          const api = window.atelier as unknown as
            Record<string, (...list: unknown[]) => unknown> | undefined;
          const method = api?.[methode];
          if (api === undefined || method === undefined)
            throw new Error(`méthode absente de window.atelier: ${methode}`);
          return await method.apply(api, args);
        },
        { methode: call.methode, args: [...call.args] },
      ),
      SERVER.callTimeoutMs,
      call.methode,
    );
    // Mémoire de la session, relue après chaque appel qui peut la changer.
    if (call.methode === 'appliquer' || call.methode === 'reinitialiser')
      this.operations = await page.evaluate(() => [...(window.atelier?.operations() ?? [])]);
    const state: StateReport | undefined = await page.evaluate(() => window.atelier?.etat());
    const space =
      state === undefined || state.lieu === null
        ? null
        : state.interieur === null
          ? state.lieu
          : `${state.lieu}/${state.interieur}`;
    if (space !== this.space) this.witnesses.clear();
    this.space = space;
    if (call.methode === 'temoin') {
      const witness = call.args[0] as WitnessOptions;
      this.witnesses.set(witness.temoin ?? 0, witness);
    }
    return result;
  }

  async run(
    request: Request,
  ): Promise<{ resultat: unknown; image: string | null; rechargee: boolean }> {
    this.calls += 1;
    const reloaded = this.stale || this.page === null || this.page.isClosed();
    if (reloaded) {
      await this.load();
      this.reloads += 1;
    }
    const page = this.page;
    if (page === null) throw new Error('page fermée');
    let result: unknown = null;
    for (const call of request.appels) result = await this.call(page, call);
    let image: string | null = null;
    if (isRecord(result) && typeof result.image === 'string') {
      const data = result.image;
      const rest: Record<string, unknown> = { ...result };
      delete rest.image;
      result = rest;
      if (request.sortie !== null) {
        const comma = data.indexOf(',');
        mkdirSync(path.dirname(request.sortie), { recursive: true });
        writeFileSync(request.sortie, Buffer.from(data.slice(comma + 1), 'base64'));
        image = request.sortie;
      }
    }
    return { resultat: result, image, rechargee: reloaded };
  }

  async stop(): Promise<void> {
    await this.browser?.close().catch(() => undefined);
    await this.vite?.close().catch(() => undefined);
  }
}

async function main(): Promise<void> {
  mkdirSync(stateDir, { recursive: true });
  const session = new Session();
  const started = new Date().toISOString();
  // Une commande à la fois: la page n'a qu'un état.
  let queue: Promise<unknown> = Promise.resolve();
  let idle: NodeJS.Timeout | null = null;
  let closing = false;

  const http = createHttpServer((request, response) => {
    void handle(request, response);
  });

  const shutdown = async (): Promise<void> => {
    if (closing) return;
    closing = true;
    if (idle !== null) clearTimeout(idle);
    rmSync(sessionFile, { force: true });
    http.close();
    await session.stop();
    process.exit(0);
  };

  const rest = (): void => {
    if (idle !== null) clearTimeout(idle);
    idle = setTimeout(() => void shutdown(), SERVER.idleMinutes * 60_000);
  };

  const handle = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    try {
      if (request.url === '/ping') {
        reply(response, 200, {
          ok: true,
          empreinte: stamp,
          pid: process.pid,
          depuis: started,
          appels: session.calls,
          rechargements: session.reloads,
          page: session.human,
        });
        return;
      }
      if (request.method === 'POST' && request.url === '/arreter') {
        reply(response, 200, { ok: true });
        void queue.finally(() => shutdown());
        return;
      }
      if (request.method === 'POST' && request.url === '/appel') {
        rest();
        const parsed = parseRequest(await body(request));
        const before = Date.now();
        const work = queue.then(() => session.run(parsed));
        queue = work.catch(() => undefined);
        const done = await work;
        reply(response, 200, { ok: true, ...done, ms: Date.now() - before });
        return;
      }
      reply(response, 404, { ok: false, erreur: 'adresse inconnue' });
    } catch (error) {
      reply(response, 200, { ok: false, erreur: pageMessage(error) });
    }
  };

  await session.start();
  await new Promise<void>((resolve) => {
    http.listen(0, '127.0.0.1', resolve);
  });
  const address = http.address();
  if (address === null || typeof address === 'string') throw new Error('service sans adresse');
  writeFileSync(
    sessionFile,
    `${JSON.stringify({ port: address.port, pid: process.pid, empreinte: stamp, depuis: started })}\n`,
  );
  rest();
  process.on('SIGTERM', () => void shutdown());
  process.on('SIGINT', () => void shutdown());
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
  );
  rmSync(sessionFile, { force: true });
  process.exit(1);
});
