// Écrire un lieu d'un bloc (`outils/lieu/ecriture.ts`): un renommage refusé, comme sous Windows quand
// un autre programme tient le fichier, ne laisse ni fichier d'essai ni plan sans sa fabrication.
import type * as Fs from 'node:fs';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enregistrerOperations } from '../outils/atelier/enregistrement';
import { main } from '../outils/lieu';
import { enregistrer, fabriquerLieu } from '../outils/lieu/chaine';
import { ecrireTout } from '../outils/lieu/ecriture';
import { entiersDuPaquet } from '../outils/lieu/entiers';
import { creerPlan, dossierGabarit } from '../outils/lieu/source';
import type { SourceOperation } from '../src/atelier/types';

/** Refus à venir: `file` finit ainsi, `fois` renommages refusés (Infinity: toujours). */
const refus = vi.hoisted(() => ({
  fin: '',
  fois: 0,
  vus: [] as string[],
  /** Retraits refusés de la même façon. */
  retrait: '',
  retraits: 0,
}));
vi.mock('node:fs', async (original) => {
  const fs = await original<typeof Fs>();
  const renameSync: typeof fs.renameSync = (de, vers) => {
    refus.vus.push(String(vers));
    if (refus.fois > 0 && refus.fin !== '' && String(vers).endsWith(refus.fin)) {
      refus.fois -= 1;
      throw Object.assign(new Error('EPERM: operation not permitted'), { code: 'EPERM' });
    }
    fs.renameSync(de, vers);
  };
  const rmSync: typeof fs.rmSync = (file, options) => {
    if (refus.retraits > 0 && refus.retrait !== '' && String(file).endsWith(refus.retrait)) {
      refus.retraits -= 1;
      throw Object.assign(new Error('EPERM: operation not permitted'), { code: 'EPERM' });
    }
    fs.rmSync(file, options);
  };
  return { ...fs, default: { ...fs, renameSync, rmSync }, renameSync, rmSync };
});

const BANC = {
  ...{ id: 'banc-essai', type: 'banc-factice', x: 10.5, y: 10.5, rotation: 0 },
  ...{ pourquoi: 'banc factice du test, dans le pré, face au sud', acte: 1 },
};

let paquet: string;
beforeEach(async () => {
  Object.assign(refus, { fin: '', fois: 0, vus: [], retrait: '', retraits: 0 });
  paquet = mkdtempSync(path.join(tmpdir(), 'duo-ecriture-'));
  cpSync(dossierGabarit(), dossierGabarit(paquet), { recursive: true });
  const meubles = path.join(paquet, 'donnees', 'commun', 'meubles');
  mkdirSync(meubles, { recursive: true });
  writeFileSync(
    path.join(meubles, 'banc-factice.json'),
    JSON.stringify({ id: 'banc-factice', model: 'bench', size: { w: 2, h: 1 }, solid: true }),
  );
  creerPlan('essai', paquet);
  writeFileSync(path.join(paquet, 'donnees-src/lieux/essai/lot.json'), '{}');
  await fabriquerLieu('essai', { paquet });
});
afterEach(() => {
  rmSync(paquet, { recursive: true, force: true });
});

/** Tous les fichiers du paquet et leur texte. */
function etat(): Record<string, string> {
  return Object.fromEntries(
    readdirSync(paquet, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => path.join(e.parentPath, e.name))
      .sort()
      .map((file) => [path.relative(paquet, file), readFileSync(file, 'utf8')]),
  );
}

describe('écrire un lieu d’un bloc', () => {
  const poser = (): ReturnType<typeof enregistrer> =>
    enregistrer('essai', [{ op: 'poser', dans: 'dehors', meuble: BANC }], { paquet });

  it('EW05: renommage refusé, où que ce soit: rien n’a changé, et la même pose s’enregistre ensuite', async () => {
    const avant = etat();
    for (const fin of ['dehors/mobilier.json', 'essai/carte.json', 'empreinte.json']) {
      Object.assign(refus, { fin: path.normalize(fin), fois: Infinity });
      await expect(poser(), fin).rejects.toThrow(/écriture refusée \(EPERM\); rien n’a changé/);
      expect(etat(), fin).toEqual(avant);
    }
    refus.fois = 0;
    expect((await poser()).source).toEqual(['dehors/mobilier.json']);
    expect(entiersDuPaquet(paquet).manques).toEqual({});
  });

  it('un fichier tenu un instant: on réessaie, tout s’écrit', async () => {
    Object.assign(refus, { fin: 'carte.json', fois: 3 });
    await poser();
    expect(entiersDuPaquet(paquet).manques).toEqual({});
    expect(Object.keys(etat()).filter((f) => f.endsWith('.essai'))).toEqual([]);
  });

  it('EV05: tout passe par un fichier à côté, le plan d’abord et l’empreinte en dernier', async () => {
    refus.vus = [];
    await poser();
    const noms = refus.vus.map((file) => path.relative(paquet, file).split(path.sep).join('/'));
    expect(noms[0]).toBe('donnees-src/lieux/essai/plan/dehors/mobilier.json');
    expect(noms).toContain('donnees/lieux/essai/carte.json');
    expect(noms.at(-1)).toBe('.atelier/lieux/essai/empreinte.json');
  });

  it('un fichier neuf d’une écriture refusée ne reste pas', () => {
    const [a, b] = [path.join(paquet, 'neuf-a.json'), path.join(paquet, 'neuf-b.json')];
    Object.assign(refus, { fin: 'neuf-b.json', fois: Infinity });
    const avant = etat();
    expect(() => {
      ecrireTout(
        new Map([
          [a, '1'],
          [b, '2'],
        ]),
      );
    }).toThrow(/neuf-b\.json: écriture refusée/);
    expect(etat()).toEqual(avant);
  });

  it('EY03: pose et meuble de départ enregistrés ensemble: tout, ou rien', async () => {
    const LOGEMENT = 'donnees/lieux/essai/logements/chez-soi.json';
    mkdirSync(path.dirname(path.join(paquet, LOGEMENT)), { recursive: true });
    const furnished = [{ prop: 'banc-factice', x: 1.5, y: 1.5, rotation: 0 }];
    writeFileSync(path.join(paquet, LOGEMENT), JSON.stringify({ furnished }));
    const { id, type, x, y, pourquoi } = BANC;
    const operations: SourceOperation[] = [
      {
        ...{ op: 'poser', fichier: 'lieux/essai/carte.json', liste: 'objects' },
        objet: { id, type, x, y, rotation: 0, pourquoi },
      },
      {
        ...{ op: 'deplacer', fichier: 'lieux/essai/logements/chez-soi.json', liste: 'furnished' },
        ...{ id: 'banc-factice', index: 0, x: 3.5, y: 2.5, rotation: 0 },
      },
    ];
    const avant = etat();
    Object.assign(refus, { fin: 'chez-soi.json', fois: Infinity });
    await expect(enregistrerOperations(operations, { paquet })).rejects.toThrow(
      /chez-soi\.json: écriture refusée \(EPERM\); rien n’a changé/,
    );
    expect(etat()).toEqual(avant);
    refus.fois = 0;
    expect(await enregistrerOperations(operations, { paquet })).toMatchObject({
      ...{ enregistre: true, source: ['donnees-src/lieux/essai/plan/dehors/mobilier.json'] },
      logements: [LOGEMENT],
    });
    expect(etat()[path.normalize(LOGEMENT)]).toContain('3.5');
  });

  it('EY04: un fichier d’essai ou un retrait tenu: réessayé, puis dit avec ce qui reste', () => {
    const [a, b] = [path.join(paquet, 'a.json'), path.join(paquet, 'b.json')];
    writeFileSync(b, 'à retirer');
    Object.assign(refus, { retrait: 'b.json', retraits: 3 });
    ecrireTout(new Map([[a, '1']]), [b]);
    expect(etat()['b.json']).toBeUndefined();
    // Un retrait qui tient bon: rien n'a changé, le texte neuf compris.
    writeFileSync(b, 'à retirer');
    const avant = etat();
    Object.assign(refus, { retrait: 'b.json', retraits: Infinity });
    expect(() => {
      ecrireTout(new Map([[a, '2']]), [b]);
    }).toThrow(/b\.json: écriture refusée \(EPERM\); rien n’a changé/);
    expect(etat()).toEqual(avant);
    // L'essai lui-même ne se retire pas: le message le nomme, au lieu d'une erreur brute.
    Object.assign(refus, { fin: 'a.json', fois: Infinity, retrait: 'a.json.essai' });
    expect(() => {
      ecrireTout(new Map([[a, '3']]));
    }).toThrow(/a\.json: écriture refusée .*à effacer à la main: .*a\.json\.essai/s);
    refus.retraits = 0;
    expect(readFileSync(a, 'utf8')).toBe('1');
  });

  const MOBILIER = 'donnees-src/lieux/essai/plan/dehors/mobilier.json';
  const ecrire = (chemin: string, texte: string): void => {
    writeFileSync(path.join(paquet, chemin), texte);
  };
  const lire = (chemin: string): string => readFileSync(path.join(paquet, chemin), 'utf8');
  const banc = (): { x: number; y: number; rotation: number } | undefined =>
    (
      JSON.parse(lire(MOBILIER)) as {
        meubles: { id: string; x: number; y: number; rotation: number }[];
      }
    ).meubles.find((m) => m.id === BANC.id);
  const poseDeLaPage = (id = BANC.id): SourceOperation => ({
    ...{ op: 'poser', fichier: 'lieux/essai/carte.json', liste: 'objects' },
    objet: {
      ...{ id, type: BANC.type, x: BANC.x, y: BANC.y, rotation: 0, pourquoi: BANC.pourquoi },
    },
  });

  it('EY05: un fichier du plan retouché pendant l’enregistrement n’est pas écrasé', async () => {
    await poser();
    const retouche = lire(MOBILIER).replace('10.5', '12.5');
    for (const enregistrement of [
      () => enregistrerOperations([poseDeLaPage('banc-deux')], { paquet }),
      () =>
        enregistrer(
          'essai',
          [{ op: 'poser', dans: 'dehors', meuble: { ...BANC, id: 'banc-deux' } }],
          { paquet },
        ),
    ]) {
      const avant = lire(MOBILIER);
      const fait = enregistrement().then(
        (r) => ('enregistre' in r && !r.enregistre ? r.fautes.join() : 'écrit'),
        (error: unknown) => String(error),
      );
      // Le plan est lu; la mise en forme, asynchrone, court encore.
      ecrire(MOBILIER, retouche);
      const lieu = lire('donnees/lieux/essai/carte.json');
      expect(await fait).toMatch(/dehors\/mobilier\.json.*retouché pendant l’enregistrement/);
      expect(lire(MOBILIER)).toBe(retouche);
      expect(lire('donnees/lieux/essai/carte.json')).toBe(lieu);
      ecrire(MOBILIER, avant);
    }
    const suite = await enregistrerOperations([poseDeLaPage('banc-deux')], { paquet });
    expect(suite.enregistre, 'sans retouche, la même pose passe').toBe(true);
  });

  it('EY05: un logement retouché pendant l’enregistrement non plus', async () => {
    const LOGEMENT = 'donnees/lieux/essai/logements/chez-soi.json';
    mkdirSync(path.dirname(path.join(paquet, LOGEMENT)), { recursive: true });
    const meuble = (x: number): string =>
      JSON.stringify({ furnished: [{ prop: 'banc-factice', x, y: 1.5, rotation: 0 }] });
    ecrire(LOGEMENT, meuble(1.5));
    const fait = enregistrerOperations(
      [
        {
          ...{ op: 'deplacer', fichier: 'lieux/essai/logements/chez-soi.json' },
          ...{ liste: 'furnished', id: 'pose-0', index: 0, x: 3.5, y: 2.5, rotation: 0 },
        },
      ],
      { paquet },
    );
    ecrire(LOGEMENT, meuble(7.5));
    expect(await fait).toMatchObject({ enregistre: false, raison: 'source' });
    expect(lire(LOGEMENT)).toBe(meuble(7.5));
  });

  it('FB01: sur un lieu périmé, ce que l’on n’a pas changé garde ce que dit le plan', async () => {
    await poser();
    const plan = lire(MOBILIER);
    // Le plan bouge et tourne le banc; la copie que montre la page a l'ancienne place.
    ecrire(
      MOBILIER,
      plan.replace('"x": 10.5', '"x": 14.5').replace('"rotation": 0', '"rotation": 1'),
    );
    expect(banc()).toMatchObject({ x: 14.5, y: 10.5, rotation: 1 });
    const perime = lire(MOBILIER);
    const vu = { x: 10.5, y: 10.5, rotation: 0 } as const;
    const deplacer = (
      vers: Partial<{ x: number; y: number; rotation: 0 | 2 }>,
    ): SourceOperation => ({
      ...{ op: 'deplacer', fichier: 'lieux/essai/carte.json', liste: 'objects' },
      ...{ id: BANC.id, index: 0, ...vu, ...vers, avant: vu },
    });
    const tourne = await enregistrerOperations([deplacer({ rotation: 2 })], { paquet });
    expect(tourne.enregistre).toBe(true);
    expect(banc(), 'tourné, mais là où le plan l’a mis').toMatchObject({ x: 14.5, rotation: 2 });
    expect(tourne.avis?.join(), 'la rotation du plan est remplacée, et c’est dit').toMatch(
      /banc-essai/,
    );

    ecrire(MOBILIER, perime);
    const bouge = await enregistrerOperations([deplacer({ y: 12.5 })], { paquet });
    expect(banc(), 'la place choisie à l’écran, la rotation du plan').toMatchObject({
      ...{ x: 10.5, y: 12.5, rotation: 1 },
    });
    expect(bouge.avis?.join()).toMatch(/« banc-essai »: le plan l’avait mis en \(14\.5, 10\.5\)/);

    // À jour: rien à signaler.
    const frais = { x: 10.5, y: 12.5, rotation: 1 } as const;
    const suite = await enregistrerOperations(
      [{ ...deplacer({}), ...frais, y: 11.5, avant: frais } as SourceOperation],
      { paquet },
    );
    expect(suite.enregistre).toBe(true);
    expect(suite.avis).toBeUndefined();
  });

  it('FD01: sans copie du studio (Aubrune), une place plus récente remplacée se dit aussi', async () => {
    rmSync(path.join(paquet, 'donnees-src/lieux/essai/lot.json'));
    await poser();
    ecrire(MOBILIER, lire(MOBILIER).replace('"x": 10.5', '"x": 14.5'));
    const vu = { x: 10.5, y: 10.5, rotation: 0 } as const;
    const op: SourceOperation = {
      ...{ op: 'deplacer', fichier: 'lieux/essai/carte.json', liste: 'objects' },
      ...{ id: BANC.id, index: 0, ...vu, y: 12.5, avant: vu },
    };
    const juge = await enregistrerOperations([op], { paquet, ecrire: false });
    expect(juge.avis?.join(), 'dès la comparaison').toMatch(/le plan l’avait mis en \(14\.5/);
    const fait = await enregistrerOperations([op], { paquet });
    expect(fait.avis?.join()).toMatch(/« banc-essai »: le plan l’avait mis en \(14\.5, 10\.5\)/);
  });

  it('FE: refusé par le contrôle de cohérence, l’avis d’une place remplacée se lit quand même', async () => {
    await poser();
    ecrire(MOBILIER, lire(MOBILIER).replace('"x": 10.5', '"x": 14.5'));
    const vu = { x: 10.5, y: 10.5, rotation: 0 } as const;
    const op: SourceOperation = {
      ...{ op: 'deplacer', fichier: 'lieux/essai/carte.json', liste: 'objects' },
      ...{ id: BANC.id, index: 0, ...vu, y: 12.5, avant: vu },
    };
    let appels = 0;
    const refuse = await enregistrerOperations([op], {
      paquet,
      controle: () => ((appels += 1) === 1 ? [] : [{ niveau: 'erreur', message: 'sur le seuil' }]),
    });
    expect(refuse).toMatchObject({ enregistre: false, raison: 'controle' });
    expect(refuse.avis?.join()).toMatch(/le plan l’avait mis en \(14\.5/);
  });

  it('FD03: tourner un meuble puis redresser ce qu’il porte: les deux s’écrivent', async () => {
    await poser();
    const pose = await enregistrer(
      'essai',
      [
        {
          ...{ op: 'poser', dans: 'dehors' },
          meuble: { ...BANC, id: 'pot-essai', x: 11, on: BANC.id },
        },
      ],
      { paquet },
    );
    expect(pose.source).toHaveLength(1);
    const commun = { op: 'deplacer', fichier: 'lieux/essai/carte.json', liste: 'objects' } as const;
    // La page: le banc tourne et emmène le pot (sa place et son sens suivent), puis on le redresse.
    const suivi = { x: 10.5, y: 10, rotation: 1 } as const;
    const fait = await enregistrerOperations(
      [
        {
          ...{ ...commun, id: BANC.id, index: 0, x: 10.5, y: 10.5, rotation: 1 },
          avant: { x: 10.5, y: 10.5, rotation: 0 },
        },
        { ...commun, id: 'pot-essai', index: 1, ...suivi, rotation: 0, avant: suivi },
      ],
      { paquet },
    );
    expect(fait.enregistre).toBe(true);
    expect(fait.avis, 'rien de plus récent n’est remplacé').toBeUndefined();
    const { meubles } = JSON.parse(lire(MOBILIER)) as { meubles: Record<string, unknown>[] };
    expect(meubles.find((m) => m.id === BANC.id)).toMatchObject({ rotation: 1 });
    expect(meubles.find((m) => m.id === 'pot-essai')).toMatchObject({ ...suivi, rotation: 0 });
  });

  it('FD06: un meuble de départ se reconnaît, garde ce qu’on n’a pas changé, ou l’enregistrement refuse', async () => {
    const LOGEMENT = 'donnees/lieux/essai/logements/chez-soi.json';
    mkdirSync(path.dirname(path.join(paquet, LOGEMENT)), { recursive: true });
    interface Depart {
      prop: string;
      x: number;
      y: number;
      rotation: number;
    }
    const ranger = (...furnished: Depart[]): void => {
      ecrire(LOGEMENT, JSON.stringify({ furnished }));
    };
    const range = (): Depart[] => (JSON.parse(lire(LOGEMENT)) as { furnished: Depart[] }).furnished;
    const lit: Depart = { prop: 'lit', x: 1.5, y: 1.5, rotation: 0 };
    const table: Depart = { prop: 'table', x: 5.5, y: 1.5, rotation: 0 };
    const vu = { x: 1.5, y: 1.5, rotation: 0 } as const;
    const commun = {
      fichier: 'lieux/essai/logements/chez-soi.json',
      liste: 'furnished',
      ...{ id: 'pose-0', index: 0, prop: 'lit', avant: vu },
    } as const;
    const enregistre = (op: SourceOperation): ReturnType<typeof enregistrerOperations> =>
      enregistrerOperations([op], { paquet });

    // Déplacé ailleurs depuis: tourné ici, il reste là où le fichier l'a mis.
    ranger({ ...lit, x: 3.5 }, table);
    expect((await enregistre({ op: 'deplacer', ...commun, ...vu, rotation: 1 })).enregistre).toBe(
      true,
    );
    expect(range()[0]).toMatchObject({ prop: 'lit', x: 3.5, rotation: 1 });

    // Une table glissée devant lui: son rang a changé, c'est bien lui qu'on déplace.
    ranger(table, lit);
    expect((await enregistre({ op: 'deplacer', ...commun, ...vu, x: 2.5 })).enregistre).toBe(true);
    expect(range()).toEqual([table, { ...lit, x: 2.5 }]);

    // Plus là du tout: rien ne s'écrit, ni ne se retire à sa place.
    ranger(table);
    for (const op of [
      { op: 'retirer', ...commun },
      { op: 'deplacer', ...commun, ...vu, x: 2.5 },
    ] as SourceOperation[]) {
      const refuse = await enregistre(op);
      expect(refuse.enregistre ? '' : refuse.fautes.join()).toMatch(/« lit ».*n’est plus/);
      expect(range()).toEqual([table]);
    }
  });

  it('FB02: une session dont le code de fabrication a changé sur le disque n’écrit plus rien', async () => {
    const CHAINE = 'outils/lieu/composer.ts';
    mkdirSync(path.dirname(path.join(paquet, CHAINE)), { recursive: true });
    ecrire(CHAINE, 'export const version = 1;\n');
    // Le premier usage charge le code; `beforeEach` a déjà fabriqué ce paquet sans lui.
    const refusee = await enregistrerOperations([poseDeLaPage()], { paquet });
    expect(refusee).toMatchObject({ enregistre: false, raison: 'source' });
    expect(refusee.enregistre ? '' : refusee.fautes.join()).toMatch(
      /code de la fabrication a changé.*pnpm atelier arreter/s,
    );
    const avant = etat();
    expect(banc()).toBeUndefined();
    // Juger sans écrire reste permis.
    expect(await enregistrerOperations([poseDeLaPage()], { paquet, ecrire: false })).toMatchObject({
      raison: 'essai',
    });
    expect(etat()).toEqual(avant);
    rmSync(path.join(paquet, CHAINE));
    expect((await enregistrerOperations([poseDeLaPage()], { paquet })).enregistre).toBe(true);
  });

  it('EW06: plan fautif, rien n’est écrit et la commande ne dit pas le contraire', async () => {
    // Le plan change, et la foule du lieu est fautive: la fabrication a une erreur.
    const chemin = path.join(paquet, 'donnees-src/lieux/essai/plan/dehors/mobilier.json');
    writeFileSync(chemin, JSON.stringify({ schema: 1, meubles: [BANC] }));
    writeFileSync(path.join(paquet, 'donnees-src/lieux/essai/foule.json'), '{}');
    const avant = etat();
    const dits = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    let texte: string;
    try {
      expect(await main(['essai'], paquet)).toBe(1);
      texte = dits.mock.calls.map(([dit]) => String(dit)).join('');
    } finally {
      dits.mockRestore();
    }
    expect(texte).toContain('ERREUR');
    expect(texte).not.toMatch(/écrit \(/);
    expect(texte).toContain('changerait (');
    expect(etat()).toEqual(avant);
  });
});
