// GW02: ce que l'Atelier a écrit sur le disque ne s'annonce jamais refusé, même si la page du pilote
// ne se recharge pas ensuite. La vraie session, avec un Vite, un navigateur et une écriture factices.
import type * as Playwright from '@playwright/test';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import type * as Vite from 'vite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Session } from '../outils/atelier/serveur';
import type * as Entiers from '../outils/lieu/entiers';
import type { SourceOperation } from '../src/atelier/types';

const essai = vi.hoisted(() => ({
  /** La page du pilote ne se charge plus. */
  panne: false,
  ecrites: 0,
  relais: null as ((request: unknown, response: unknown, next: () => void) => void) | null,
}));

vi.mock('../outils/lieu/entiers.ts', async (original) => ({
  ...(await original<typeof Entiers>()),
  etatDuPaquet: () => 'frais',
}));
vi.mock('../outils/atelier/enregistrement.ts', () => ({
  enregistrerOperations: () => {
    essai.ecrites += 1;
    return Promise.resolve({
      ...{ enregistre: true, source: [], fabriques: [], logements: [], controle: [] },
    });
  },
}));
vi.mock('vite', async (original) => ({
  ...(await original<typeof Vite>()),
  createServer: (config: Vite.InlineConfig) => {
    const [plugin] = config.plugins as Vite.Plugin[];
    const brancher = plugin?.configureServer as (server: unknown) => void;
    brancher({ middlewares: { use: (relais: typeof essai.relais) => (essai.relais = relais) } });
    return Promise.resolve({
      listen: () => Promise.resolve(),
      close: () => Promise.resolve(),
      httpServer: { address: () => ({ port: 1 }) },
      watcher: { on: () => undefined },
      environments: { client: { moduleGraph: { getModuleById: () => undefined } } },
    });
  },
}));
vi.mock('@playwright/test', async (original) => ({
  ...(await original<typeof Playwright>()),
  chromium: {
    launch: () =>
      Promise.resolve({
        close: () => Promise.resolve(),
        newPage: () => {
          let ops: unknown[] = [];
          const atelier = {
            operations: () => ops,
            appliquer: (list: unknown[]) => {
              ops = [...ops, ...list];
            },
            etat: () => ({ lieu: null, interieur: null, avis: null }),
          };
          return Promise.resolve({
            on: () => undefined,
            goto: () =>
              essai.panne ? Promise.reject(new Error('page muette')) : Promise.resolve(),
            waitForFunction: () => Promise.resolve(),
            close: () => Promise.resolve(),
            isClosed: () => false,
            evaluate: async (run: (arg: unknown) => unknown, arg: unknown) => {
              vi.stubGlobal('window', { atelier, atelierPilote: { rejouer: () => ({}) } });
              return await run(arg);
            },
          });
        },
      }),
  },
}));

const OP: SourceOperation = {
  ...{ op: 'retirer', fichier: 'lieux/aubrune/carte.json', liste: 'objects', id: 'a', index: 0 },
};
let dossier = '';
let session: Session;
beforeEach(async () => {
  Object.assign(essai, { panne: false, ecrites: 0 });
  dossier = mkdtempSync(path.join(tmpdir(), 'duo-ecrit-'));
  session = new Session(path.join(dossier, 'en-attente.json'), () => 'lot-a');
  await session.start();
});
afterEach(async () => {
  await session.stop();
  vi.unstubAllGlobals();
  rmSync(dossier, { recursive: true, force: true });
});

/** Ce que la session répond à la page à la main. */
function envoyer(url: string, corps: object): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    const request = Object.assign(Readable.from([Buffer.from(JSON.stringify(corps))]), {
      ...{ method: 'POST', url },
    });
    const response = {
      writeHead: () => undefined,
      end: (texte: string) => {
        resolve(JSON.parse(texte) as Record<string, unknown>);
      },
    };
    essai.relais?.(request, response, () => undefined);
  });
}

it('GW02: la page à la main lit « enregistré », et ses opérations écrites n’attendent plus', async () => {
  const page = { page: 'un', avant: null, reprises: [], laissees: [] };
  await envoyer('/__atelier/page', { ...page, operations: [OP] });
  expect(readdirSync(dossier)).toEqual(['en-attente.page.json']);
  essai.panne = true;
  const reponse = await envoyer('/__atelier/enregistrer', { page: 'un', operations: [OP] });
  expect(essai.ecrites).toBe(1);
  expect(reponse).toMatchObject({ ok: true, resultat: { enregistre: true } });
  expect(readdirSync(dossier), 'plus rien en attente').toEqual([]);
});

it('GW02: le pilote lit « enregistré » et pourquoi la page est à rouvrir, puis repart', async () => {
  const appel = (methode: 'appliquer' | 'enregistrer' | 'operations', ...args: unknown[]) =>
    session.run({ appels: [{ methode, args }], sortie: null });
  await appel('appliquer', [OP]);
  essai.panne = true;
  const { resultat, avis } = await appel('enregistrer');
  expect(resultat).toMatchObject({ enregistre: true });
  expect(avis).toMatch(/enregistré sur le disque.*page muette/s);
  expect(readdirSync(dossier)).toEqual([]);
  essai.panne = false;
  expect(await appel('operations')).toMatchObject({ resultat: [], rechargee: true });
  expect(essai.ecrites, 'écrit une seule fois').toBe(1);
});
