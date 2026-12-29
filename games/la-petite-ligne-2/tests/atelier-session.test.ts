// La session de l'Atelier (`outils/atelier/serveur.ts`) devant une copie entière qui change: la vraie
// classe, avec un Vite et un navigateur factices (le vrai: `pnpm atelier:essai`).
import type * as Playwright from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type * as Vite from 'vite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Entiers from '../outils/lieu/entiers';
import { Session } from '../outils/atelier/serveur';

const disque = vi.hoisted(() => ({
  etat: 'frais',
  refus: null as string | null,
  /** Pourquoi la page ne peut plus rejouer les opérations en attente. */
  rejeu: null as string | null,
  /** Meubles disparus: leurs opérations tombent, les autres restent. */
  partis: [] as string[],
}));
/** Ce que la page factice a reçu: un tableau par page ouverte. */
const pages = vi.hoisted(() => [] as unknown[][]);

vi.mock('../outils/lieu/entiers.ts', async (original) => ({
  ...(await original<typeof Entiers>()),
  etatDuPaquet: () => disque.etat,
}));
vi.mock('vite', async (original) => ({
  ...(await original<typeof Vite>()),
  createServer: () =>
    Promise.resolve({
      listen: () => Promise.resolve(),
      close: () => Promise.resolve(),
      httpServer: { address: () => ({ port: 1 }) },
      watcher: { on: () => undefined },
      environments: {
        client: { moduleGraph: { getModuleById: () => undefined } },
      },
    }),
}));

/** Une page: son `window.atelier` refuse hautefonte tant que `disque.refus` le dit. */
function page(): object {
  const recu: unknown[] = [];
  pages.push(recu);
  let lieu: string | null = null;
  let ops: unknown[] = [];
  const atelierPilote = {
    rejouer: (list: unknown[]) => {
      if (disque.rejeu !== null) throw new Error(disque.rejeu);
      ops = list.filter((op) => !disque.partis.includes((op as { id: string }).id));
      return { oubliees: disque.partis.map((id) => `retirer ${id} (introuvable)`) };
    },
  };
  const atelier = {
    ouvrir: (id: string) => {
      if (id === 'hautefonte' && disque.refus !== null) throw new Error(disque.refus);
      lieu = id;
      recu.push(`ouvrir ${id}`);
    },
    temoin: (options: { temoin?: number }) => {
      recu.push(`témoin ${String(options.temoin ?? 0)}`);
    },
    objets: () => {
      if (lieu === null) throw new Error('rien n’est ouvert');
      return [lieu];
    },
    operations: () => ops,
    appliquer: (list: unknown[]) => {
      ops = [...ops, ...list];
    },
    reinitialiser: () => {
      ops = [];
    },
    etat: () => ({ lieu, interieur: null, avis: lieu === 'hautefonte' ? 'copie périmée' : null }),
  };
  return {
    on: () => undefined,
    goto: () => Promise.resolve(),
    waitForFunction: () => Promise.resolve(),
    close: () => Promise.resolve(),
    isClosed: () => false,
    evaluate: async (run: (arg: unknown) => unknown, arg: unknown) => {
      vi.stubGlobal('window', { atelier, atelierPilote });
      return await run(arg);
    },
  };
}
vi.mock('@playwright/test', async (original) => ({
  ...(await original<typeof Playwright>()),
  chromium: {
    launch: () =>
      Promise.resolve({ newPage: () => Promise.resolve(page()), close: () => Promise.resolve() }),
  },
}));

const appel = (
  methode: 'ouvrir' | 'temoin' | 'objets' | 'operations' | 'appliquer' | 'reinitialiser',
  ...args: unknown[]
) => ({
  appels: [{ methode, args }],
  sortie: null,
});

describe('session de l’Atelier', () => {
  let session: Session;
  beforeEach(async () => {
    Object.assign(disque, { etat: 'frais', refus: null, rejeu: null, partis: [] });
    pages.length = 0;
    session = new Session();
    await session.start();
  });
  afterEach(async () => {
    await session.stop();
    vi.unstubAllGlobals();
  });

  it('EW02: la copie change sur le disque, la page est relue avant la commande suivante', async () => {
    await session.run(appel('ouvrir', 'aubrune'));
    expect((await session.run(appel('objets'))).rechargee).toBe(false);
    disque.etat = 'autre';
    const suite = await session.run(appel('objets'));
    expect(suite.rechargee).toBe(true);
    expect(suite.resultat, 'le lieu est rouvert').toEqual(['aubrune']);
    expect((await session.run(appel('objets'))).rechargee, 'une fois').toBe(false);
  });

  it('EW04: lieu refusé, l’autre s’ouvre; sans autre commande, lieu et témoin reviennent ensuite', async () => {
    await session.run(appel('ouvrir', 'hautefonte'));
    await session.run(appel('temoin', { temoin: 1, pose: 'debout' }));
    Object.assign(disque, { etat: 'perime', refus: 'lance pnpm lieu hautefonte' });
    await expect(session.run(appel('objets'))).rejects.toThrow('lance pnpm lieu hautefonte');
    Object.assign(disque, { etat: 'refait', refus: null });
    expect((await session.run(appel('objets'))).resultat).toEqual(['hautefonte']);
    expect(pages.at(-1)).toEqual(['ouvrir hautefonte', 'témoin 1']);

    Object.assign(disque, { etat: 'encore', refus: 'lance pnpm lieu hautefonte' });
    expect((await session.run(appel('ouvrir', 'aubrune'))).rechargee).toBe(true);
    expect((await session.run(appel('objets'))).resultat).toEqual(['aubrune']);
  });

  const OP = { op: 'retirer', fichier: 'f', liste: 'objects', id: 'chaise-1', index: 0 };

  it('FD02: des opérations qui ne tiennent plus se disent, une fois, avec leur nom et la raison', async () => {
    await session.run(appel('appliquer', [OP]));
    expect((await session.run(appel('operations'))).resultat).toHaveLength(1);
    Object.assign(disque, { etat: 'autre', rejeu: 'chaise-1: introuvable' });
    const suite = await session.run(appel('operations'));
    expect(suite.resultat).toEqual([]);
    expect(suite.avis).toMatch(/1 opération.*oubliée.*retirer chaise-1.*introuvable/s);
    expect((await session.run(appel('operations'))).avis).toBeNull();
  });

  it('FD02: une session relancée reprend les opérations en attente et le dit; abandonnées, non', async () => {
    const dossier = mkdtempSync(path.join(tmpdir(), 'duo-session-'));
    const memoire = path.join(dossier, 'en-attente.json');
    const ouvrir = async (): Promise<Session> => {
      const une = new Session(memoire);
      await une.start();
      return une;
    };
    try {
      const premiere = await ouvrir();
      await premiere.run(appel('appliquer', [OP]));
      await premiere.stop();
      const seconde = await ouvrir();
      const reprise = await seconde.run(appel('operations'));
      expect(reprise.resultat).toEqual([OP]);
      expect(reprise.avis).toMatch(
        /1 opération.*reprise.*retirer chaise-1.*pnpm atelier abandonner/s,
      );
      await seconde.run(appel('reinitialiser'));
      await seconde.stop();
      const troisieme = await ouvrir();
      const vide = await troisieme.run(appel('operations'));
      expect(vide).toMatchObject({ resultat: [], avis: null });
      await troisieme.stop();
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('FE: une opération qui ne tient plus se dit, les autres restent en attente', async () => {
    const autre = { ...OP, id: 'chaise-2' };
    await session.run(appel('appliquer', [OP, autre]));
    Object.assign(disque, { etat: 'autre', partis: ['chaise-1'] });
    const suite = await session.run(appel('operations'));
    expect(suite.resultat).toEqual([autre]);
    expect(suite.avis).toMatch(
      /oubliée.*retirer chaise-1 \(introuvable\).*1 opération.*en attente/s,
    );
  });

  describe('mémoire d’une session à l’autre', () => {
    let dossier: string;
    const ouvrir = async (memoire: string, branche = 'une-branche'): Promise<Session> => {
      const une = new Session(memoire, () => branche);
      await une.start();
      return une;
    };
    beforeEach(() => {
      dossier = mkdtempSync(path.join(tmpdir(), 'duo-session-'));
    });
    afterEach(() => {
      rmSync(dossier, { recursive: true, force: true });
    });

    it('FD02: un contenu inattendu ne bloque aucune commande, et se met de côté', async () => {
      const memoire = path.join(dossier, 'en-attente.json');
      for (const texte of ['[null]', '{"schema":1}', '[{"op":"voler"}]', 'pas du json']) {
        writeFileSync(memoire, texte);
        const une = await ouvrir(memoire);
        const suite = await une.run(appel('operations'));
        expect(suite.resultat, texte).toEqual([]);
        expect(suite.avis, texte).toMatch(/illisibles.*en-attente\.illisible\.json/);
        expect(readFileSync(path.join(dossier, 'en-attente.illisible.json'), 'utf8')).toBe(texte);
        expect((await une.run(appel('reinitialiser'))).avis).toBeNull();
        await une.stop();
      }
    });

    it('FE: la reprise dit le lieu et la branche, et prévient si la branche a changé', async () => {
      const memoire = path.join(dossier, 'en-attente.json');
      const op = { ...OP, fichier: 'lieux/aubrune/interieurs/cafe.json' };
      const premiere = await ouvrir(memoire, 'lot-a');
      await premiere.run(appel('appliquer', [op]));
      await premiere.stop();
      const meme = await ouvrir(memoire, 'lot-a');
      const reprise = (await meme.run(appel('operations'))).avis;
      expect(reprise).toMatch(/retirer chaise-1 \(aubrune\/cafe\).*branche lot-a/s);
      expect(reprise).not.toMatch(/ATTENTION/);
      await meme.stop();
      const autre = await ouvrir(memoire, 'lot-b');
      expect((await autre.run(appel('operations'))).avis).toMatch(
        /ATTENTION.*faites sur la branche lot-a.*tu es sur lot-b/s,
      );
      await autre.stop();
    });

    it('FE: mémoire impossible à écrire: la commande appliquée réussit, et cela se dit', async () => {
      writeFileSync(path.join(dossier, 'fichier'), '');
      const une = await ouvrir(path.join(dossier, 'fichier', 'en-attente.json'));
      const suite = await une.run(appel('appliquer', [OP]));
      expect(suite.avis).toMatch(/pas pu être gardées.*prochaine session/s);
      expect((await une.run(appel('operations'))).resultat).toEqual([OP]);
      await une.stop();
    });
  });

  it('EY02: l’avis d’un lieu périmé accompagne chaque réponse, et cesse ailleurs', async () => {
    expect((await session.run(appel('ouvrir', 'hautefonte'))).avis).toBe('copie périmée');
    expect((await session.run(appel('objets'))).avis).toBe('copie périmée');
    expect((await session.run(appel('ouvrir', 'aubrune'))).avis).toBeNull();
  });
});
