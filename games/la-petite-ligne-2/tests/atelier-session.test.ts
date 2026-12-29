// La session de l'Atelier (`outils/atelier/serveur.ts`) devant une copie entière qui change: la vraie
// classe, avec un Vite et un navigateur factices (le vrai: `pnpm atelier:essai`).
import type * as Playwright from '@playwright/test';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type * as Vite from 'vite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Entiers from '../outils/lieu/entiers';
import { direUneFois } from '../outils/atelier/dire';
import { Session } from '../outils/atelier/serveur';

const disque = vi.hoisted(() => ({
  etat: 'frais',
  refus: null as string | null,
  /** Pourquoi la page ne peut plus rejouer les opérations en attente. */
  rejeu: null as string | null,
  /** La page est fermée en plein rejeu. */
  perdue: false,
  /** Meubles disparus: leurs opérations tombent, les autres restent. */
  partis: [] as string[],
}));
/** Ce que la page factice a reçu: un tableau par page ouverte. */
const pages = vi.hoisted(() => [] as unknown[][]);

vi.mock('../outils/lieu/entiers.ts', async (original) => ({
  ...(await original<typeof Entiers>()),
  etatDuPaquet: () => disque.etat,
}));
/** Les opérations que l'enregistrement a reçues; il refuse toujours: rien ne s'écrit ici. */
const ecrites = vi.hoisted(() => [] as unknown[]);
const AVIS = '« banc »: ta place la remplace';
vi.mock('../outils/atelier/enregistrement.ts', () => ({
  enregistrerOperations: (ops: unknown[]) => {
    ecrites.push(ops);
    return Promise.resolve({
      enregistre: false,
      raison: 'essai',
      fautes: [],
      controle: [],
      avis: [AVIS],
    });
  },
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
      return {
        tombees: list
          .filter((op) => disque.partis.includes((op as { id: string }).id))
          .map((op) => ({ op, why: 'introuvable' })),
      };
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
    comparer: (notes: unknown) => notes,
    etat: () => ({ lieu, interieur: null, avis: lieu === 'hautefonte' ? 'copie périmée' : null }),
  };
  return {
    on: () => undefined,
    goto: () => Promise.resolve(),
    waitForFunction: () => Promise.resolve(),
    close: () => Promise.resolve(),
    isClosed: () => disque.perdue,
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
  methode:
    | 'ouvrir'
    | 'temoin'
    | 'objets'
    | 'operations'
    | 'appliquer'
    | 'reinitialiser'
    | 'enregistrer'
    | 'comparer',
  ...args: unknown[]
) => ({
  appels: [{ methode, args }],
  sortie: null,
});

describe('session de l’Atelier', () => {
  let session: Session;
  beforeEach(async () => {
    Object.assign(disque, { etat: 'frais', refus: null, rejeu: null, partis: [], perdue: false });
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

    it('FE05, FH02: la branche d’origine reste avec les opérations: alerte à chaque session, et avant d’enregistrer', async () => {
      const memoire = path.join(dossier, 'en-attente.json');
      const alerte = /ATTENTION.*faites sur la branche lot-a.*tu es sur lot-b/s;
      const premiere = await ouvrir(memoire, 'lot-a');
      await premiere.run(appel('appliquer', [OP]));
      await premiere.stop();
      for (const fois of ['deuxième', 'troisième']) {
        const une = await ouvrir(memoire, 'lot-b');
        expect((await une.run(appel('operations'))).avis, fois).toMatch(alerte);
        await une.run(appel('appliquer', [{ ...OP, id: fois }]));
        await une.stop();
      }
      // La première commande de la session est `enregistrer`: l'alerte vient avant, rien ne s'écrit.
      ecrites.length = 0;
      const presse = await ouvrir(memoire, 'lot-b');
      await expect(presse.run(appel('enregistrer'))).rejects.toThrow(alerte);
      expect(ecrites).toEqual([]);
      await presse.run(appel('enregistrer'));
      expect(ecrites, 'redemandé: écrit').toHaveLength(1);
      expect((await presse.run(appel('reinitialiser'))).avis).toBeNull();
      await presse.stop();
    });

    it('FH02: l’arbre change de branche pendant la session: dit dès la commande suivante', async () => {
      let branche = 'lot-a';
      const une = new Session(path.join(dossier, 'en-attente.json'), () => branche);
      await une.start();
      expect((await une.run(appel('appliquer', [OP]))).avis).toBeNull();
      branche = 'lot-b';
      expect((await une.run(appel('operations'))).avis).toMatch(/ATTENTION.*lot-a.*lot-b/s);
      await une.stop();
    });

    it('FH03: une opération qui tombe se garde à part, entière, sans effacer celles d’avant', async () => {
      const memoire = path.join(dossier, 'en-attente.json');
      const une = await ouvrir(memoire);
      const pose = { ...OP, op: 'poser', id: 'a', objet: { id: 'a', x: 3.5, pourquoi: 'là' } };
      for (const op of [pose, { ...OP, id: 'b' }]) {
        await une.run(appel('appliquer', [op]));
        Object.assign(disque, { etat: `sans ${op.id}`, partis: [op.id] });
        expect((await une.run(appel('operations'))).avis).toContain('en-attente.tombees.json');
      }
      const lu = readFileSync(path.join(dossier, 'en-attente.tombees.json'), 'utf8');
      expect(JSON.parse(lu)).toMatchObject([
        { branche: 'une-branche', raison: 'introuvable', operation: pose },
        { operation: { id: 'b' } },
      ]);
      await une.stop();
    });

    it('FE03: le rejeu échoue d’un bloc: tout se garde à part', async () => {
      const une = await ouvrir(path.join(dossier, 'en-attente.json'));
      await une.run(appel('appliquer', [OP, { ...OP, id: 'chaise-2' }]));
      Object.assign(disque, { etat: 'autre', rejeu: 'x is not a function' });
      const { avis } = await une.run(appel('operations'));
      expect(avis).toMatch(/2 opération.*chaise-1.*not a function.*chaise-2.*tombees/s);
      const lu = readFileSync(path.join(dossier, 'en-attente.tombees.json'), 'utf8');
      expect(JSON.parse(lu)).toHaveLength(2);
      await une.stop();
    });

    it('FH06: les fichiers mis de côté se numérotent; la liste seule d’avant se lit', async () => {
      const memoire = path.join(dossier, 'en-attente.json');
      for (const texte of ['un', 'deux', 'trois']) {
        writeFileSync(memoire, texte);
        await (await ouvrir(memoire)).stop();
      }
      const cote = readdirSync(dossier).filter((nom) => nom.includes('illisible'));
      expect(cote.map((nom) => readFileSync(path.join(dossier, nom), 'utf8')).sort()).toEqual([
        'deux',
        'trois',
        'un',
      ]);
      writeFileSync(memoire, JSON.stringify([OP]));
      const une = await ouvrir(memoire);
      const reprise = await une.run(appel('operations'));
      expect(reprise.resultat).toEqual([OP]);
      expect(reprise.avis).toMatch(/reprise.*ATTENTION.*pas été notée.*une-branche/s);
      await une.stop();
    });

    it('FD02: une lecture refusée n’est pas un contenu illisible: rien par-dessus, et reprise ensuite', async () => {
      const memoire = path.join(dossier, 'en-attente.json');
      // Un dossier à sa place: le fichier est là, sa lecture est refusée.
      mkdirSync(memoire);
      const une = await ouvrir(memoire);
      const refus = await une.run(appel('appliquer', [{ ...OP, id: 'chaise-2' }]));
      expect(refus.avis).toMatch(/ne se lisent pas.*rien n'est écrit par-dessus/s);
      expect(refus.avis).not.toMatch(/illisible/);
      expect(readdirSync(dossier)).toEqual(['en-attente.json']);
      rmSync(memoire, { recursive: true });
      writeFileSync(
        memoire,
        JSON.stringify({ schema: 1, branche: 'une-branche', operations: [OP] }),
      );
      const suite = await une.run(appel('operations'));
      expect(suite.resultat).toEqual([OP, { ...OP, id: 'chaise-2' }]);
      expect(suite.avis).toMatch(/1 opération.*reprise.*chaise-1/s);
      expect(JSON.parse(readFileSync(memoire, 'utf8'))).toMatchObject({
        operations: [{ id: 'chaise-1' }, { id: 'chaise-2' }],
      });
      await une.stop();
    });

    it('FE08: opérations abandonnées, mais fichier impossible à effacer: dit qu’elles reviendraient', async () => {
      const memoire = path.join(dossier, 'en-attente.json');
      const une = await ouvrir(memoire);
      await une.run(appel('appliquer', [OP]));
      rmSync(memoire);
      mkdirSync(memoire);
      const { avis } = await une.run(appel('reinitialiser'));
      expect(avis).toMatch(/pas pu être effacées.*prochaine session les reprendrait/s);
      await une.stop();
    });

    it('IX01: passer sur une autre branche ne sort rien de la file: gardé, dit, et revenu ensuite', async () => {
      const memoire = path.join(dossier, 'en-attente.json');
      let branche = 'lot-a';
      const une = new Session(memoire, () => branche);
      await une.start();
      await une.run(appel('appliquer', [OP]));
      branche = 'lot-b';
      Object.assign(disque, { etat: 'lot-b', partis: ['chaise-1'] });
      const ailleurs = await une.run(appel('operations'));
      expect(ailleurs.resultat).toEqual([]);
      expect(ailleurs.avis).toMatch(/1 opération.*autre branche.*gardées.*lot-a.*chaise-1/s);
      expect(readdirSync(dossier), 'rien n’est tombé').toEqual(['en-attente.json']);
      // Une pose faite ici est d'ici: elle s'enregistre sans alerte (IX02).
      const ici = { ...OP, id: 'chaise-2' };
      expect((await une.run(appel('appliquer', [ici]))).avis).toBeNull();
      await une.stop();
      branche = 'lot-a';
      Object.assign(disque, { etat: 'lot-a', partis: ['chaise-2'] });
      const retour = new Session(memoire, () => branche);
      await retour.start();
      const { resultat, avis } = await retour.run(appel('operations'));
      expect(resultat).toEqual([OP]);
      expect(avis).toMatch(/gardées en attente pour lot-b.*chaise-2/s);
      expect(avis).not.toMatch(/ATTENTION/);
      await retour.run(appel('reinitialiser'));
      expect(readdirSync(dossier), 'abandonner oublie tout').toEqual([]);
      await retour.stop();
    });

    it('IX02: chaque opération garde sa branche, l’alerte ne compte que celles d’ailleurs', async () => {
      let branche = 'lot-a';
      const une = new Session(path.join(dossier, 'en-attente.json'), () => branche);
      await une.start();
      await une.run(appel('appliquer', [OP]));
      branche = 'lot-b';
      const { avis } = await une.run(appel('appliquer', [{ ...OP, id: 'chaise-2' }]));
      expect(avis).toMatch(/ATTENTION, 1 opération.*lot-a/s);
      branche = 'lot-a';
      const retour = await une.run(appel('operations'));
      expect(retour.avis, 'de retour, celle de lot-b est d’ailleurs').toMatch(
        /ATTENTION, 1 opération.*lot-b, tu es sur lot-a/s,
      );
      await une.stop();
    });

    it('IX04: des opérations viennent de tomber: `enregistrer` le dit avant d’écrire', async () => {
      const une = await ouvrir(path.join(dossier, 'en-attente.json'));
      await une.run(appel('appliquer', [OP, { ...OP, id: 'chaise-2' }]));
      Object.assign(disque, { etat: 'autre', partis: ['chaise-1'] });
      ecrites.length = 0;
      await expect(une.run(appel('enregistrer'))).rejects.toThrow(
        /chaise-1 \(introuvable\).*Rien n'est écrit/s,
      );
      expect(ecrites).toEqual([]);
      await une.run(appel('enregistrer'));
      expect(ecrites).toEqual([[{ ...OP, id: 'chaise-2' }]]);
      await une.stop();
    });

    it('IX06: une écriture coupée laisse la file d’avant', async () => {
      const memoire = path.join(dossier, 'en-attente.json');
      const une = await ouvrir(memoire);
      await une.run(appel('appliquer', [OP]));
      const avant = readFileSync(memoire, 'utf8');
      // L'écriture à côté échoue: un dossier tient déjà ce nom.
      mkdirSync(`${memoire}.${String(process.pid)}.essai`);
      const { avis } = await une.run(appel('appliquer', [{ ...OP, id: 'chaise-2' }]));
      expect(avis).toMatch(/pas pu être gardées/);
      expect(readFileSync(memoire, 'utf8')).toBe(avant);
      rmSync(`${memoire}.${String(process.pid)}.essai`, { recursive: true });
      await une.stop();
    });

    it('IX07: la page tombe pendant la reprise: rien ne sort de la file, et la suivante reprend tout', async () => {
      const une = await ouvrir(path.join(dossier, 'en-attente.json'));
      await une.run(appel('appliquer', [OP]));
      Object.assign(disque, { etat: 'autre', rejeu: 'Target closed', perdue: true });
      await expect(une.run(appel('operations'))).rejects.toThrow(/tombée.*1 opération.*gardées/s);
      Object.assign(disque, { rejeu: null, perdue: false });
      expect((await une.run(appel('operations'))).resultat).toEqual([OP]);
      expect(readdirSync(dossier)).toEqual(['en-attente.json']);
      await une.stop();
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

  it('FE02: `comparer` montre l’avis d’une place que l’enregistrement remplacerait', async () => {
    await session.run(appel('appliquer', [OP]));
    const { resultat } = await session.run(appel('comparer'));
    expect(resultat).toEqual([{ niveau: 'alerte', message: AVIS }]);
  });

  it('FE04: le pilote dit chaque avis une fois par commande, et jamais rien de vide', () => {
    const lignes: string[] = [];
    const dire = direUneFois((ligne) => lignes.push(ligne));
    for (const avis of ['reprise', null, 'reprise', undefined, 'périmé']) dire(avis);
    expect(lignes).toEqual(['atelier: reprise\n', 'atelier: périmé\n']);
    // Le branchement: `pilote.ts` se lance à la lecture, on lit donc ses lignes.
    const pilote = readFileSync(new URL('../outils/atelier/pilote.ts', import.meta.url), 'utf8');
    expect(pilote.match(/sayOnce\(reply\.avis\);/g), 'images et réponses').toHaveLength(2);
    expect(pilote).toMatch(
      /const sayOnce = direUneFois\(\(line\) => process\.stderr\.write\(line\)\);/,
    );
  });

  it('EY02: l’avis d’un lieu périmé accompagne chaque réponse, et cesse ailleurs', async () => {
    expect((await session.run(appel('ouvrir', 'hautefonte'))).avis).toBe('copie périmée');
    expect((await session.run(appel('objets'))).avis).toBe('copie périmée');
    expect((await session.run(appel('ouvrir', 'aubrune'))).avis).toBeNull();
  });
});
