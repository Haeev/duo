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
 * Deux appels se font ici et non dans la page (outil A3): `enregistrer` (les opérations en attente
 * écrites dans la source du plan, `enregistrement.ts`, puis la page rechargée sur l'état écrit) et
 * `comparer` (le contrôle de cohérence d'abord, `controle.ts`, puis l'image de la page). La page à
 * la main enregistre par la même voie (`POST /__atelier/enregistrer`, servi par le même Vite).
 *
 * Lancé par Node tel quel (types effacés): ses imports relatifs portent l'extension `.ts`.
 */
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import {
  createServer as createHttpServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { type Browser, chromium, type Page } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import type {
  CoherenceNote,
  ImageFormat,
  SourceOperation,
  StateReport,
  WitnessOptions,
} from '../../src/atelier/types';
import { etatDuPaquet } from '../lieu/entiers.ts';
import { STUDIO_MODULE } from '../lots-lieux.ts';
import {
  alerteDeBranche,
  brancheDe,
  brancheExiste,
  encoreLa,
  type EnAttente,
  garderAttente,
  garderTombees,
  lireAttente,
  lireOperations,
  nommer,
  suivre,
  type Tombee,
} from './attente.ts';
import { chargerControle, type ControleCoherence } from './controle.ts';
import { rouvrir } from './memoire.ts';
import { enregistrerOperations, type ResultatEnregistrement } from './enregistrement.ts';
import { lireSigne, PagesAMain } from './pages.ts';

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
  watched: [
    'src',
    'donnees',
    'assets',
    'atelier.html',
    path.join('.atelier', 'lieux'),
    // Un plan retouché périme la copie entière d'un lieu à lots: la page doit le dire.
    path.join('donnees-src', 'lieux'),
  ],
  preinstalled: '/opt/pw-browsers/chromium',
  /** Un changement sur le disque moins de (ms) après une écriture de la session est le sien. */
  ownWriteMs: 5000,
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
  'catalogue',
  'etat',
  'annuler',
  'places',
  // Appels du serveur lui-même (jamais transmis tels quels à la page).
  'enregistrer',
  'comparer',
] as const;
type Method = (typeof METHODS)[number];

/** Adresse où la page à la main envoie ses opérations à enregistrer. */
const SAVE_ROUTE = '/__atelier/enregistrer';
/** Où elle les envoie à mesure, avec son signe de vie (`pages.ts`). */
const PAGE_ROUTE = '/__atelier/page';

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

/** Ce que dit Playwright d'une page fermée ou plantée: les opérations n'y sont pour rien. */
const PAGE_LOST = /crashed|has been closed|Target closed|Execution context was destroyed/i;

const named = (list: readonly { readonly op: SourceOperation; readonly why: string }[]): string =>
  list.map(({ op, why }) => `${nommer([op])} (${why})`).join(', ');

export class Session {
  private vite: ViteDevServer | null = null;
  private browser: Browser | null = null;
  private page: Page | null = null;
  private url = '';
  /** Une source a changé sur le disque: la page est à recharger avant la prochaine commande. */
  private stale = false;
  /** Les opérations en attente, chacune avec sa branche; celles qui dorment ne sont pas à l'écran. */
  private queue: readonly EnAttente[] = [];
  /** L'alerte de branche déjà dite: `enregistrer` n'écrit pas avant qu'elle l'ait été. */
  private warned: string | null = null;
  /** Des opérations viennent de quitter l'écran et cela n'a pas encore été dit: pareil. */
  private fell: string | null = null;
  /** Pourquoi la mémoire de la session d'avant ne se lit pas: rien ne s'écrit par-dessus. */
  private unread: string | null = null;
  private space: string | null = null;
  private witnesses = new Map<number, WitnessOptions>();
  private readonly errors: string[] = [];
  /** Pourquoi l'espace gardé en mémoire ne s'est pas rouvert (`memoire.ts`), `null`: il l'est. */
  private refused: string | null = null;
  /** Le lieu ouvert vient d'une copie périmée: ce que la page en dit. */
  private avis: string | null = null;
  /** Ce que la prochaine réponse doit dire: opérations reprises ou oubliées. */
  private news: string[] = [];
  /** Copies entières des lieux à lots, telles que la page les a lues (`etatDuPaquet`). */
  private entiers = '';
  /** Fichiers que la session vient d'écrire (et quand): leur changement ne périme pas la page. */
  private readonly written = new Map<string, number>();
  private controle: ControleCoherence | null = null;
  /** Une commande à la fois: la page n'a qu'un état (pilote et page à la main passent par là). */
  private turn: Promise<unknown> = Promise.resolve();
  /** Où garder les opérations en attente d'une session à la suivante, `null`: nulle part. */
  private readonly memory: string | null;
  private readonly branch: () => string;
  constructor(memory: string | null = null, branch: () => string = () => brancheDe(PACKAGE)) {
    this.memory = memory;
    this.branch = branch;
    this.pages = new PagesAMain(memory, branch, undefined, (name) => brancheExiste(PACKAGE, name));
  }

  private readonly pages: PagesAMain;
  /** Une page à la main vit (signe, enregistrement): la session ne s'endort pas sous elle. */
  onPage: () => void = () => undefined;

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
        // De `.atelier/`, seuls comptent les plans et les cartes entiers (`outils/lieu/entiers.ts`).
        watch: { ignored: [/[\\/]\.atelier[\\/](?!lieux([\\/]|$))/, '**/dist/**', '**/docs/**'] },
      },
      plugins: [
        {
          name: 'atelier-enregistrer',
          configureServer: (server) => {
            server.middlewares.use((request, response, next) => {
              if (request.method === 'POST' && request.url === SAVE_ROUTE)
                void this.answerPage(request, response, (data) => this.saveFromPage(data));
              else if (request.method === 'POST' && request.url === PAGE_ROUTE)
                void this.answerPage(request, response, (data) =>
                  Promise.resolve(this.pages.signe(lireSigne(data))),
                );
              else next();
            });
          },
        },
      ],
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
      const at = this.written.get(path.resolve(file));
      if (at !== undefined) {
        this.written.delete(path.resolve(file));
        if (Date.now() - at < SERVER.ownWriteMs) return;
      }
      const relative = path.relative(PACKAGE, file);
      if (SERVER.watched.some((dir) => relative === dir || relative.startsWith(dir + path.sep)))
        this.stale = true;
    });
    this.controle = await chargerControle(PACKAGE);
    this.recall();
    const custom = process.env.DUO_CHROMIUM;
    this.browser = await chromium.launch(
      custom !== undefined || existsSync(SERVER.preinstalled)
        ? { executablePath: custom ?? SERVER.preinstalled }
        : {},
    );
    await this.load();
  }

  /**
   * Les opérations qu'une session d'avant avait en attente: reprises, et dites. Le fichier tenu par
   * un autre programme se relit à la commande suivante. Vrai: la page a de nouvelles opérations à jouer.
   */
  private recall(): boolean {
    if (this.memory === null) return false;
    const { lu, illisible, refus } = lireAttente(this.memory);
    this.unread = refus;
    if (refus !== null) return false;
    if (illisible !== null)
      this.news.push(`opérations en attente illisibles, mises de côté dans ${illisible}`);
    const mine = this.queue;
    if (lu === null || lu.length === 0) {
      if (mine.length > 0) this.keep(mine);
      return false;
    }
    this.queue = [...lu, ...mine];
    const branches = [...new Set(lu.map(({ branche }) => branche ?? 'non notée'))];
    this.news.push(
      `${String(lu.length)} opération(s) en attente reprise(s) de la session d'avant: ${nommer(lu.map(({ op }) => op))}; branche ${branches.join(', ')}; « pnpm atelier abandonner » pour les oublier`,
    );
    return true;
  }

  /** Ce que montre la page: les opérations qui ne dorment pas. */
  private shown(): SourceOperation[] {
    return this.queue.filter(({ dort }) => dort !== true).map(({ op }) => op);
  }

  /** L'arbre a changé de branche depuis que des opérations en attente ont été faites. */
  private branchNote(): string | null {
    return this.queue.length === 0 ? null : alerteDeBranche(this.queue, this.branch());
  }

  /** Retient les opérations en attente, ici et pour la session suivante. */
  private keep(queue: readonly EnAttente[]): void {
    this.queue = queue;
    if (this.memory === null || this.unread !== null) return;
    // La commande, elle, est faite: un fichier tenu (Windows) ne la fait pas passer pour ratée.
    const failure = garderAttente(this.memory, queue);
    if (failure !== null)
      this.news.push(
        queue.length === 0
          ? `c'est fait, mais les opérations d'avant n'ont pas pu être effacées de ${this.memory} (${failure}): la prochaine session les reprendrait, efface ce fichier`
          : `c'est fait, mais les opérations en attente n'ont pas pu être gardées pour la prochaine session (${failure})`,
      );
  }

  /** Dit les opérations qui tombent, et les garde à part avec leur place et leur « pourquoi ». */
  private drop(dropped: readonly Tombee[], left: number): void {
    const kept = this.memory === null ? null : garderTombees(this.memory, dropped);
    const where =
      kept === null
        ? ''
        : 'fichier' in kept
          ? ` (gardées entières dans ${kept.fichier})`
          : ` (pas pu être gardées à part, ${kept.echec}; les voici: ${JSON.stringify(dropped)})`;
    this.tellFallen(
      `${String(dropped.length)} opération(s) en attente oubliée(s), elles ne tiennent plus sur les données relues: ${named(dropped)}; à refaire${where}${
        left === 0 ? '' : `. ${String(left)} opération(s) restent en attente`
      }`,
    );
  }

  private tellFallen(message: string): void {
    this.news.push(message);
    this.fell = this.fell === null ? message : `${this.fell}; ${message}`;
  }

  /** Ouvre (ou rouvre) la page et lui rend sa mémoire: opérations, espace ouvert, témoins. */
  private async load(): Promise<void> {
    if (this.browser === null) throw new Error('navigateur fermé');
    await this.page?.close();
    this.entiers = etatDuPaquet(PACKAGE);
    // Module fabriqué à la lecture (`outils/lots-lieux.ts`): Vite ne sait pas qu'il a vieilli.
    const graph = this.vite?.environments.client.moduleGraph;
    const whole = graph?.getModuleById(STUDIO_MODULE);
    if (whole !== undefined) graph?.invalidateModule(whole);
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
    this.refused = null;
    if (this.queue.length > 0) await this.replay(page);
    this.refused = await rouvrir(
      {
        ouvrir: (id) => page.evaluate((space) => window.atelier?.ouvrir(space), id),
        temoin: (options) => page.evaluate((witness) => window.atelier?.temoin(witness), options),
      },
      this.space,
      this.witnesses.values(),
    ).then((message) => (message === null ? null : pageMessage(new Error(message))));
  }

  /**
   * Rejoue toute la file sur les données relues (enregistrées par la page à la main, retouchées sur
   * le disque, autre branche). Celle qui ne tient plus tombe seule; faite sur une autre branche, elle
   * dort dans la file et sera retentée. La file ne change qu'une fois la réponse reçue.
   */
  private async replay(page: Page): Promise<void> {
    const queue = this.queue.map(({ branche, op }): EnAttente => ({ branche, op }));
    const ops = queue.map(({ op }) => op);
    let reasons: readonly { readonly op: SourceOperation; readonly why: string }[];
    let left: readonly SourceOperation[];
    try {
      const done = await page.evaluate((list) => window.atelierPilote?.rejouer(list), ops);
      reasons = done?.tombees ?? [];
      left =
        reasons.length === 0
          ? ops
          : await page.evaluate(() => [...(window.atelier?.operations() ?? [])]);
    } catch (error) {
      const why = pageMessage(error);
      if (page.isClosed() || PAGE_LOST.test(why)) {
        this.stale = true;
        throw new Error(
          `la page de l'Atelier est tombée pendant la reprise (${why}): les ${String(ops.length)} opération(s) en attente sont gardées, recommence`,
          { cause: error },
        );
      }
      reasons = ops.map((op) => ({ op, why }));
      left = [];
    }
    const here = this.branch();
    const still = encoreLa(queue, left);
    const gone = queue.flatMap(({ branche, op }, i): Tombee[] =>
      still[i] === true
        ? []
        : [
            {
              branche,
              op,
              why: reasons.find((r) => isDeepStrictEqual(r.op, op))?.why ?? 'ne tient plus',
            },
          ],
    );
    const elsewhere = ({ branche }: { readonly branche: string | null }): boolean =>
      branche !== null && branche !== here;
    const asleep = gone.filter(elsewhere);
    const fallen = gone.filter((item) => !elsewhere(item));
    if (asleep.length > 0)
      this.tellFallen(
        `${String(asleep.length)} opération(s) d'une autre branche ne tiennent pas ici, gardées en attente pour ${[...new Set(asleep.map((x) => x.branche))].join(', ')}: ${named(asleep)}`,
      );
    if (fallen.length > 0) this.drop(fallen, left.length);
    this.keep(
      queue.flatMap((item, i): EnAttente[] =>
        still[i] === true ? [item] : elsewhere(item) ? [{ ...item, dort: true }] : [],
      ),
    );
  }

  /** Une tâche après l'autre, dans l'ordre d'arrivée. */
  exclusive<T>(work: () => Promise<T>): Promise<T> {
    const next = this.turn.then(work);
    this.turn = next.catch(() => undefined);
    return next;
  }

  /** Après une écriture: les modules de Vite oublient ces fichiers, la page sera relue. */
  private forget(files: readonly string[]): void {
    const graph = this.vite?.environments.client.moduleGraph;
    for (const relative of files) {
      const file = path.resolve(PACKAGE, relative);
      this.written.set(file, Date.now());
      for (const mod of graph?.getModulesByFile(file) ?? []) graph?.invalidateModule(mod);
    }
  }

  /**
   * Enregistre des opérations dans la source (celles de la page du pilote par défaut), puis
   * recharge la page sur les données écrites: l'image suivante montre l'état enregistré.
   */
  private async save(
    malgre: string | undefined,
    list?: readonly SourceOperation[],
  ): Promise<ResultatEnregistrement> {
    const ops =
      list ??
      (await this.page?.evaluate(() => [...(window.atelier?.operations() ?? [])])) ??
      this.shown();
    const result = await enregistrerOperations(ops, {
      controle: this.controle,
      ...(malgre === undefined ? {} : { malgre }),
    });
    if (result.enregistre) {
      this.forget([...result.source, ...result.fabriques, ...result.logements]);
      if (list === undefined) this.keep(this.queue.filter(({ dort }) => dort === true));
      // Écrit: rien de ce qui suit ne doit le faire passer pour un refus.
      try {
        await this.load();
        this.reloads += 1;
      } catch (error) {
        await this.page?.close().catch(() => undefined);
        this.page = null;
        this.news.push(
          `c'est enregistré sur le disque, mais la page du pilote ne s'est pas rechargée (${pageMessage(error)}): la commande suivante la rouvre`,
        );
      }
    }
    return result;
  }

  /** Le contrôle de cohérence sur les opérations en attente, sans rien écrire (pour `comparer`). */
  private async check(): Promise<CoherenceNote[]> {
    const ops = (await this.page?.evaluate(() => [...(window.atelier?.operations() ?? [])])) ?? [];
    if (ops.length === 0) return [];
    const result = await enregistrerOperations(ops, { controle: this.controle, ecrire: false });
    // Une opération que la source refuserait est une erreur qu'il faut voir avant d'enregistrer.
    const refused: CoherenceNote[] =
      result.enregistre || result.raison !== 'source'
        ? []
        : result.fautes.map((message) => ({ niveau: 'erreur', message: `source: ${message}` }));
    // Ce que les opérations viennent de casser d'abord; ce qui était déjà là ensuite, dit comme tel.
    const fresh = result.controle.filter((d) => d.ancien !== true);
    const old = result.controle
      .filter((d) => d.ancien === true)
      .map((d) => ({ ...d, message: `déjà là avant: ${d.message}` }));
    const replaced = (result.avis ?? []).map((message): CoherenceNote => ({
      niveau: 'alerte',
      message,
    }));
    return [...refused, ...replaced, ...fresh, ...old];
  }

  private async saveFromPage(data: unknown): Promise<unknown> {
    if (!isRecord(data) || !Array.isArray(data.operations))
      throw new Error('{ operations: [...] } attendu');
    const list = lireOperations(data.operations);
    const malgre = typeof data.malgre === 'string' ? data.malgre : undefined;
    const id = typeof data.page === 'string' ? data.page : null;
    if (id !== null) this.pages.avantDEnregistrer(id, list);
    const result = await this.exclusive(() => this.save(malgre, list));
    const failure = id !== null && result.enregistre ? this.pages.enregistree(id) : null;
    if (failure !== null) this.news.push(failure);
    return { resultat: result };
  }

  /** Répond à la page à la main, et prend sa demande pour un signe de vie. */
  private async answerPage(
    request: IncomingMessage,
    response: ServerResponse,
    work: (data: unknown) => Promise<unknown>,
  ): Promise<void> {
    this.onPage();
    try {
      const done = await work(JSON.parse(await body(request)));
      reply(response, 200, { ok: true, ...(isRecord(done) ? done : {}) });
    } catch (error) {
      reply(response, 200, { ok: false, erreur: pageMessage(error) });
    }
    this.onPage();
  }

  private livePage(): Page {
    if (this.page === null || this.page.isClosed()) throw new Error('page fermée');
    return this.page;
  }

  /** Un appel de `window.atelier`, dans la page vivante. */
  private async pageCall(methode: string, args: readonly unknown[]): Promise<unknown> {
    const page = this.livePage();
    return timeout(
      page.evaluate(
        async ({ name, list }) => {
          const api = window.atelier as unknown as
            Record<string, (...items: unknown[]) => unknown> | undefined;
          const method = api?.[name];
          if (api === undefined || method === undefined)
            throw new Error(`méthode absente de window.atelier: ${name}`);
          return await method.apply(api, list);
        },
        { name: methode, list: [...args] },
      ),
      SERVER.callTimeoutMs,
      methode,
    );
  }

  private async call(call: Call): Promise<unknown> {
    let result: unknown;
    if (call.methode === 'enregistrer') {
      const note = this.branchNote();
      const untold = [this.fell, note === this.warned ? null : note].filter((x) => x !== null);
      if (untold.length > 0) {
        this.warned = note;
        this.fell = null;
        throw new Error(
          `${untold.join('; ')}. Rien n'est écrit: regarde, puis « pnpm atelier enregistrer » encore une fois pour écrire ce qui reste, ou « pnpm atelier abandonner » pour tout oublier`,
        );
      }
      const options = isRecord(call.args[0]) ? call.args[0] : {};
      result = await this.save(typeof options.malgre === 'string' ? options.malgre : undefined);
      // Enregistré, page à rouvrir: il n'y a pas d'état à relire.
      if (this.page === null) return result;
    } else if (call.methode === 'comparer') {
      const notes = await this.check();
      const format: ImageFormat = call.args[0] === 'webp' ? 'webp' : 'png';
      result = await this.pageCall('comparer', [notes, format]);
    } else
      result = await this.pageCall(call.methode, call.args).catch(async (error: unknown) => {
        // Rien d'ouvert parce que l'espace a été refusé au rechargement: c'est cela qu'il faut lire.
        const open = await this.page?.evaluate(() => window.atelier?.etat().lieu ?? null);
        throw this.refused !== null && open === null ? new Error(this.refused) : error;
      });
    const page = this.livePage();
    // L'interface du jeu (`voir --interface`) est faite de HTML posé sur le canevas: l'image est
    // alors une capture de la page, cadrée sur la scène.
    const asked = call.args[0];
    if (
      call.methode === 'voir' &&
      isRecord(asked) &&
      asked.interface === true &&
      isRecord(result) &&
      typeof result.image === 'string'
    ) {
      const shot = await page.locator('#cadre').screenshot({ type: 'png' });
      result = { ...result, image: `data:image/png;base64,${shot.toString('base64')}` };
    }
    // Mémoire de la session, relue après chaque appel qui peut la changer.
    if (call.methode === 'reinitialiser') this.keep([]);
    if (call.methode === 'appliquer' || call.methode === 'annuler') {
      const now = await page.evaluate(() => [...(window.atelier?.operations() ?? [])]);
      this.keep(suivre(this.queue, now, this.branch()));
    }
    const state: StateReport | undefined = await page.evaluate(() => window.atelier?.etat());
    const space =
      state === undefined || state.lieu === null
        ? null
        : state.interieur === null
          ? state.lieu
          : `${state.lieu}/${state.interieur}`;
    // Page sans rien d'ouvert après un refus (`catalogue`, `etat`): la mémoire attend toujours.
    if (space === null && this.refused !== null) return result;
    if (space !== this.space) this.witnesses.clear();
    this.space = space;
    if (space !== null) this.refused = null;
    this.avis = state?.avis ?? null;
    if (call.methode === 'temoin') {
      const witness = call.args[0] as WitnessOptions;
      this.witnesses.set(witness.temoin ?? 0, witness);
    }
    return result;
  }

  async run(request: Request): Promise<{
    resultat: unknown;
    resultats: readonly unknown[];
    image: string | null;
    avis: string | null;
    rechargee: boolean;
  }> {
    this.calls += 1;
    const recalled = this.unread !== null && this.recall();
    // L'horloge du rendu ne revient pas en arrière: une vue figée part d'une page neuve.
    const frozen = request.appels.some(
      ({ methode, args: [view] }) => methode === 'voir' && isRecord(view) && view.fige === true,
    );
    const reloaded =
      frozen ||
      recalled ||
      this.stale ||
      this.page === null ||
      this.page.isClosed() ||
      this.entiers !== etatDuPaquet(PACKAGE);
    if (reloaded) {
      await this.load();
      this.reloads += 1;
    }
    const results: unknown[] = [];
    let image: string | null = null;
    for (const call of request.appels) {
      let result = await this.call(call);
      // L'image (adresse `data:`) s'écrit sur le disque et ne repart pas dans la réponse.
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
      results.push(result);
    }
    const news = this.news;
    this.news = [];
    this.fell = null;
    this.warned = this.branchNote();
    if (this.warned !== null) news.push(this.warned);
    if (this.unread !== null)
      news.push(
        `les opérations en attente de la session d'avant ne se lisent pas (${this.unread}): rien n'est écrit par-dessus, et celles d'ici ne seront pas gardées pour la suivante tant que ce fichier est tenu: ${this.memory ?? ''}`,
      );
    return {
      resultat: results.at(-1) ?? null,
      resultats: results,
      image,
      avis: [...news, ...(this.avis === null ? [] : [this.avis])].join('; ') || null,
      rechargee: reloaded,
    };
  }

  async stop(): Promise<void> {
    await this.browser?.close().catch(() => undefined);
    await this.vite?.close().catch(() => undefined);
  }
}

async function main(): Promise<void> {
  const stateDir = option('dossier');
  const stamp = option('empreinte');
  const sessionFile = path.join(stateDir, 'session.json');
  mkdirSync(stateDir, { recursive: true });
  const session = new Session(path.join(stateDir, 'en-attente.json'));
  const started = new Date().toISOString();
  let idle: NodeJS.Timeout | null = null;
  let closing = false;

  const http = createHttpServer((request, response) => {
    void handle(request, response);
  });

  const shutdown = async (): Promise<void> => {
    if (closing) return;
    closing = true;
    if (idle !== null) clearTimeout(idle);
    http.close();
    // La commande en cours finit d'écrire, et le fichier de session part en dernier: la suivante ne
    // démarre pas sur la mémoire de celle-ci (`fin-de-session.ts`).
    await session.exclusive(() => Promise.resolve()).catch(() => undefined);
    await session.stop();
    rmSync(sessionFile, { force: true });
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
        void shutdown();
        return;
      }
      if (request.method === 'POST' && request.url === '/appel') {
        rest();
        const parsed = parseRequest(await body(request));
        const before = Date.now();
        const done = await session.exclusive(() => session.run(parsed));
        reply(response, 200, { ok: true, ...done, ms: Date.now() - before });
        return;
      }
      reply(response, 404, { ok: false, erreur: 'adresse inconnue' });
    } catch (error) {
      reply(response, 200, { ok: false, erreur: pageMessage(error) });
    }
  };

  session.onPage = rest;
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

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1])
  main().catch((error: unknown) => {
    process.stderr.write(
      `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
    );
    rmSync(path.join(option('dossier'), 'session.json'), { force: true });
    process.exit(1);
  });
