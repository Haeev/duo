// Lieu à lots (ADR 0029): `pnpm lieu` ne livre de son plan et de sa carte que ce que le jeu lit, et
// laisse les textes entiers au studio, à côté. Un lieu sans lot garde tout, comme Aubrune.
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { getFileInfo } from 'prettier';
import * as v from 'valibot';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { main as pourquoi, missingReasons, studioData } from '../outils/controle-pourquoi';
import { enregistrer, fabriquer, fabriquerLieu, livrer } from '../outils/lieu/chaine';
import { main } from '../outils/lieu';
import {
  avecEmpreinte,
  empreinteDesSources,
  entiersDuPaquet,
  etatDuPaquet,
  lireEntiers,
  toucheLesEntiers,
} from '../outils/lieu/entiers';
import {
  chargerContexte,
  creerPlan,
  dossierGabarit,
  dossierPlan,
  lirePlan,
  PAQUET,
} from '../outils/lieu/source';
import { readLots } from '../outils/lots-lieux';
import { piecesOf } from '../src/atelier/donnees';
import { MapSchema } from '../src/donnees/schemas/lieu';
import { parsePlan } from '../src/interface/carnet/plan';

const BANC = {
  ...{ id: 'banc-essai', type: 'banc-factice', x: 10.5, y: 10.5, rotation: 0 },
  pourquoi: 'banc factice du test, dans le pré, face au sud',
  acte: 1,
};

describe('lieu à lots: le jeu ne reçoit que ce qu’il lit', () => {
  let paquet: string;
  const lire = (chemin: string): string => readFileSync(path.join(paquet, chemin), 'utf8');
  const json = (chemin: string): Record<string, unknown> =>
    JSON.parse(lire(chemin)) as Record<string, unknown>;
  const LIVRE = 'donnees/lieux/essai';
  const ENTIER = '.atelier/lieux/essai';

  beforeEach(() => {
    paquet = mkdtempSync(path.join(tmpdir(), 'duo-allege-'));
    cpSync(dossierGabarit(), dossierGabarit(paquet), { recursive: true });
    const meubles = path.join(paquet, 'donnees', 'commun', 'meubles');
    mkdirSync(meubles, { recursive: true });
    writeFileSync(
      path.join(meubles, 'banc-factice.json'),
      JSON.stringify({ id: 'banc-factice', model: 'bench', size: { w: 2, h: 1 }, solid: true }),
    );
    creerPlan('essai', paquet);
  });

  afterEach(() => {
    rmSync(paquet, { recursive: true, force: true });
  });

  /** Récrit des textes de la copie entière avec leur empreinte, comme si la chaîne les avait rendus. */
  const reposer = (changes: ReadonlyMap<string, string>): void => {
    const textes = new Map([...lireEntiers('essai', paquet).textes, ...changes]);
    for (const [nom, texte] of avecEmpreinte(empreinteDesSources('essai', paquet), textes))
      writeFileSync(path.join(paquet, ENTIER, nom), texte);
  };

  const poser = (): ReturnType<typeof enregistrer> =>
    enregistrer('essai', [{ op: 'poser', dans: 'dehors', meuble: BANC }], { paquet });

  it('sans lot, les fichiers fabriqués sont livrés tels quels', async () => {
    const { fabrication } = await poser();
    for (const nom of ['plan.json', 'carte.json'])
      expect(lire(`${LIVRE}/${nom}`)).toBe(fabrication.fichiers.get(nom));
    expect(existsSync(path.join(paquet, '.atelier'))).toBe(false);
  });

  it('avec un lot: plus léger, même lecture par le jeu, et le texte entier au studio', async () => {
    writeFileSync(path.join(paquet, 'donnees-src/lieux/essai/lot.json'), '{}');
    const essai = await fabriquerLieu('essai', { paquet, verifier: true });
    expect(essai.changements.map((c) => c.etat)).toEqual(['créé', 'créé']);
    expect(existsSync(path.join(paquet, '.atelier')), '--verifier n’écrit rien').toBe(false);

    const { fabrication } = await poser();
    for (const nom of ['plan.json', 'carte.json']) {
      const entier = fabrication.fichiers.get(nom) ?? '';
      expect(lire(`${ENTIER}/${nom}`)).toBe(entier);
      expect(lire(`${LIVRE}/${nom}`).length, nom).toBeLessThan(entier.length);
      expect(lire(`${LIVRE}/${nom}`)).not.toContain('pourquoi');
    }
    const plan = parsePlan(json(`${LIVRE}/plan.json`));
    expect(plan).not.toBeNull();
    expect(plan).toEqual(parsePlan(json(`${ENTIER}/plan.json`)));
    // La carte: la même, objet par objet, les notes en moins.
    const sansNotes = JSON.parse(lire(`${ENTIER}/carte.json`), function (cle, valeur: unknown) {
      return cle === 'pourquoi' ? undefined : valeur;
    }) as unknown;
    expect(json(`${LIVRE}/carte.json`)).toEqual(sansNotes);
    expect(v.safeParse(MapSchema, json(`${LIVRE}/carte.json`)).success).toBe(true);

    const encore = await fabriquerLieu('essai', { paquet });
    expect(encore.changements.map((c) => c.etat)).toEqual(['inchangé', 'inchangé']);
  });

  it('le contrôle des « pourquoi » lit la carte entière, et voit une note qui manque vraiment', async () => {
    writeFileSync(path.join(paquet, 'donnees-src/lieux/essai/lot.json'), '{}');
    await poser();
    writeFileSync(path.join(paquet, LIVRE, 'lieu.json'), '{"id":"essai","pourquoi":"essai"}');
    expect(missingReasons(studioData(paquet))).toEqual([]);
    const carte = json(`${ENTIER}/carte.json`) as { objects: Record<string, unknown>[] };
    for (const objet of carte.objects) delete objet.pourquoi;
    reposer(new Map([['carte.json', JSON.stringify(carte)]]));
    expect(entiersDuPaquet(paquet).manques, 'copie crue: c’est elle qu’on lit').toEqual({});
    expect(missingReasons(studioData(paquet))).toEqual(['lieu essai, meuble banc-essai']);
    // Lieu démonté: un reste du studio ne le fait pas revenir.
    rmSync(path.join(paquet, LIVRE), { recursive: true });
    expect(studioData(paquet)['lieux/essai/carte.json']).toBeUndefined();
  });

  const lot = (): void => {
    writeFileSync(path.join(paquet, 'donnees-src/lieux/essai/lot.json'), '{}');
  };
  const MOBILIER = 'donnees-src/lieux/essai/plan/dehors/mobilier.json';
  const reecrire = (): void => {
    writeFileSync(
      path.join(paquet, MOBILIER),
      lire(MOBILIER).replace(BANC.pourquoi, 'banc du test, raison réécrite'),
    );
  };

  it('EV02: --verifier voit une raison réécrite, que le fichier livré ne montre pas', async () => {
    lot();
    await poser();
    reecrire();
    const { changements, entiers, avis } = await fabriquerLieu('essai', { paquet, verifier: true });
    expect(changements.every((c) => c.etat === 'inchangé')).toBe(true);
    expect(entiers.filter((c) => c.etat === 'modifié').map((c) => c.chemin)).toEqual([
      'plan.json',
      'carte.json',
      'empreinte.json',
    ]);
    expect(avis).toBeNull();
    // Copie tronquée: vue aussi.
    await fabriquerLieu('essai', { paquet });
    writeFileSync(path.join(paquet, ENTIER, 'carte.json'), '{');
    const tronquee = await fabriquerLieu('essai', { paquet, verifier: true });
    expect(tronquee.entiers.find((c) => c.chemin === 'carte.json')?.etat).toBe('modifié');
    // Copie absente (clone neuf): un avis qui dit quoi lancer, pas une faute.
    rmSync(path.join(paquet, '.atelier'), { recursive: true });
    const neuf = await fabriquerLieu('essai', { paquet, verifier: true });
    expect(neuf.entiers).toEqual([]);
    expect(neuf.avis).toContain('absente; lance « pnpm lieu essai »');
  });

  it('EV01, EV03: une copie périmée, tronquée ou absente n’est pas crue, et dit quoi lancer', async () => {
    lot();
    await poser();
    const CARTE = 'lieux/essai/carte.json';
    const frais = entiersDuPaquet(paquet);
    expect(frais.manques).toEqual({});
    expect(JSON.stringify(frais.fichiers[CARTE])).toContain(BANC.pourquoi);

    const plan = lire(MOBILIER);
    reecrire();
    expect(entiersDuPaquet(paquet).fichiers).toEqual({});
    expect(entiersDuPaquet(paquet).manques.essai).toMatch(/périmée; lance « pnpm lieu essai »/);
    writeFileSync(path.join(paquet, MOBILIER), plan);
    expect(entiersDuPaquet(paquet).manques).toEqual({});

    writeFileSync(path.join(paquet, ENTIER, 'plan.json'), '{');
    expect(entiersDuPaquet(paquet).manques.essai).toMatch(/périmée/);
    rmSync(path.join(paquet, '.atelier'), { recursive: true });
    expect(entiersDuPaquet(paquet).manques.essai).toMatch(/absente/);
  });

  it('EV01: lot.json retiré, la copie d’avant ne masque plus rien', async () => {
    lot();
    await poser();
    rmSync(path.join(paquet, 'donnees-src/lieux/essai/lot.json'));
    expect(entiersDuPaquet(paquet)).toEqual({ fichiers: {}, manques: {} });
    const { fabrication } = await fabriquerLieu('essai', { paquet });
    expect(lire(`${LIVRE}/carte.json`)).toBe(fabrication.fichiers.get('carte.json'));
    expect(existsSync(path.join(paquet, ENTIER))).toBe(false);
  });

  it('EV05: rien ne reste à moitié écrit, et un plan écrit sans sa fabrication se voit', async () => {
    lot();
    await poser();
    const restes = readdirSync(paquet, { recursive: true }).filter((f) =>
      String(f).endsWith('.essai'),
    );
    expect(restes).toEqual([]);
    // Coupure entre la source et la fabrication: la copie ne va plus avec le plan.
    reecrire();
    expect(entiersDuPaquet(paquet).manques.essai).toMatch(/périmée/);
  });

  it('EW03: une fiche de meuble, un ensemble, un décor ou la chaîne changent, la copie est périmée', async () => {
    lot();
    await poser();
    const fiche = 'donnees/commun/meubles/banc-factice.json';
    const perime = (): boolean => entiersDuPaquet(paquet).manques.essai !== undefined;
    const avant = lire(fiche);
    writeFileSync(path.join(paquet, fiche), avant.replace('{', '{"name":"Banc",'));
    expect(perime(), 'un nom que la chaîne ne lit pas').toBe(false);
    for (const [de, vers] of [
      ['"bench"', '"bench-park"'],
      ['"w":2', '"w":3'],
      ['"solid":true', '"solid":false'],
    ] as const) {
      writeFileSync(path.join(paquet, fiche), avant.replace(de, vers));
      expect(perime(), vers).toBe(true);
    }
    writeFileSync(path.join(paquet, fiche), avant);
    expect(perime()).toBe(false);
    for (const [chemin, texte] of [
      ['donnees-src/ensembles/table.json', '{}'],
      ['assets/commun/decors/decors.json', '{"models":{"bench":{}}}'],
      ['outils/lieu/composer.ts', 'export {};'],
    ] as const) {
      mkdirSync(path.dirname(path.join(paquet, chemin)), { recursive: true });
      writeFileSync(path.join(paquet, chemin), texte);
      expect(perime(), chemin).toBe(true);
      rmSync(path.join(paquet, chemin));
      expect(perime(), `${chemin} retiré`).toBe(false);
    }
  });

  it('EY06, EY07: les constantes du jeu écrites dans la carte comptent; un commentaire, un meuble ou un décor d’ailleurs, non', async () => {
    const put = (chemin: string, texte: string): void => {
      mkdirSync(path.dirname(path.join(paquet, chemin)), { recursive: true });
      writeFileSync(path.join(paquet, chemin), texte);
    };
    const CHAINE = 'outils/lieu/immeubles.ts';
    const CONSTANTES = 'src/donnees/schemas/immeubles.ts';
    put(CHAINE, "import { HAUTEURS } from '../../src/donnees/schemas/immeubles.ts';\nexport {};\n");
    put(CONSTANTES, 'export const HAUTEURS = { quai: 0.55 };\n');
    put('assets/commun/decors/decors.json', '{"models":{"bench":{}}}');
    lot();
    await poser();
    const perime = (): boolean => entiersDuPaquet(paquet).manques.essai !== undefined;
    expect(perime()).toBe(false);

    put('donnees/commun/meubles/ailleurs.json', '{"model":"x","size":{"w":1,"h":1},"solid":true}');
    expect(perime(), 'un meuble que le plan ne cite pas').toBe(false);
    put('assets/commun/decors/decors.json', '{"models":{"bench":{},"autre":{}}}');
    expect(perime(), 'un décor que le plan ne cite pas').toBe(false);
    put('donnees-src/pose/rues.json', '{"exceptions":{"trottoir":{"aubrune":[]}}}');
    expect(perime(), 'une exception d’un autre lieu').toBe(false);
    const chaine = lire(CHAINE);
    put(CHAINE, `/**\n * Un mot de plus.\n */\n// et ici\n${chaine}`);
    expect(perime(), 'un commentaire').toBe(false);
    put(CHAINE, `${chaine}export const x = 1;\n`);
    expect(perime(), 'du code').toBe(true);
    put(CHAINE, chaine);
    put(CONSTANTES, 'export const HAUTEURS = { quai: 0.6 };\n');
    expect(perime(), 'une constante écrite dans la carte').toBe(true);
  });

  it('FB05: les noms que la chaîne écrit d’elle-même comptent: restes d’un verrou, fiche de ses obstacles', async () => {
    const put = (chemin: string, texte: string): void => {
      mkdirSync(path.dirname(path.join(paquet, chemin)), { recursive: true });
      writeFileSync(path.join(paquet, chemin), texte);
    };
    const OBSTACLE = 'donnees/commun/meubles/obstacle-de-verrou.json';
    const fiche = (solid: boolean): string =>
      JSON.stringify({ model: 'caisse', size: { w: 2, h: 1 }, solid });
    put(OBSTACLE, fiche(false));
    put('assets/commun/decors/decors.json', '{"models":{"bench":{}}}');
    lot();
    await poser();
    const perime = (): boolean => entiersDuPaquet(paquet).manques.essai !== undefined;
    expect(perime()).toBe(false);
    put(OBSTACLE, fiche(true));
    expect(perime(), 'la fiche des obstacles').toBe(true);
    put(OBSTACLE, fiche(false));
    expect(perime()).toBe(false);
    put('assets/commun/decors/decors.json', '{"models":{"bench":{},"bench-open":{}}}');
    expect(perime(), 'les restes d’un modèle cité').toBe(true);
  });

  it('EY01: un processus ne signe que du code qu’il a chargé', async () => {
    const CHAINE = path.join(paquet, 'outils/lieu/composer.ts');
    mkdirSync(path.dirname(CHAINE), { recursive: true });
    writeFileSync(CHAINE, 'export const version = 1;\n');
    lot();
    await poser();
    expect(entiersDuPaquet(paquet).manques).toEqual({});
    // Le code change sur le disque; ce processus, lui, fabrique encore avec l'ancien.
    writeFileSync(CHAINE, 'export const version = 2;\n');
    await fabriquerLieu('essai', { paquet });
    expect(entiersDuPaquet(paquet).manques.essai).toMatch(/périmée/);
  });

  it('FB02: le code qui allège la carte livrée compte dans l’empreinte', async () => {
    const NOTES = 'outils/notes-de-production.ts';
    mkdirSync(path.dirname(path.join(paquet, NOTES)), { recursive: true });
    writeFileSync(path.join(paquet, NOTES), 'export const version = 1;\n');
    lot();
    await poser();
    expect(entiersDuPaquet(paquet).manques).toEqual({});
    writeFileSync(path.join(paquet, NOTES), 'export const version = 2;\n');
    expect(entiersDuPaquet(paquet).manques.essai).toMatch(/périmée/);
    expect(toucheLesEntiers(path.normalize(NOTES))).toBe(true);
  });

  it('FB04: un lieu demandé dont la copie est périmée n’est pas contrôlé: sortie 1', async () => {
    lot();
    await poser();
    writeFileSync(path.join(paquet, LIVRE, 'lieu.json'), '{"pourquoi":"essai"}');
    reecrire();
    const dits = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    try {
      expect(pourquoi(['essai'], paquet)).toBe(1);
      expect(pourquoi([], paquet), 'sans lieu demandé, il informe').toBe(0);
    } finally {
      dits.mockRestore();
    }
  });

  it('EY02: une copie périmée mais intacte se rend à part, pour corriger; tronquée ou absente, non', async () => {
    lot();
    await poser();
    expect(entiersDuPaquet(paquet).anciens).toBeUndefined();
    reecrire();
    const { fichiers, anciens, manques } = entiersDuPaquet(paquet);
    expect(fichiers).toEqual({});
    expect(manques.essai).toMatch(/périmée/);
    expect(Object.keys(anciens ?? {})).toEqual(['essai']);
    expect(JSON.stringify(anciens?.essai?.['lieux/essai/carte.json'])).toContain(BANC.pourquoi);
    writeFileSync(path.join(paquet, ENTIER, 'carte.json'), '{');
    expect(entiersDuPaquet(paquet).anciens).toBeUndefined();
  });

  it('EW01: un plan retouché pendant la fabrication ne donne pas une vieille copie crue fraîche', async () => {
    lot();
    await poser();
    const fabrication = fabriquerLieu('essai', { paquet });
    // `fabriquerLieu` a déjà lu le plan: le reste (mise en forme) est asynchrone.
    reecrire();
    await fabrication;
    expect(lire(`${ENTIER}/carte.json`)).not.toContain('raison réécrite');
    expect(entiersDuPaquet(paquet).manques.essai).toMatch(/périmée/);
  });

  it('EW02: l’état du paquet change avec la copie, sans attendre un signal du disque', async () => {
    lot();
    await poser();
    const vus = [etatDuPaquet(paquet)];
    reecrire();
    vus.push(etatDuPaquet(paquet));
    await fabriquerLieu('essai', { paquet });
    vus.push(etatDuPaquet(paquet));
    rmSync(path.join(paquet, '.atelier'), { recursive: true });
    vus.push(etatDuPaquet(paquet));
    expect(new Set(vus).size).toBe(4);
  });

  it('la commande: code 1 si la copie entière n’est plus à jour, 0 sinon ou si elle manque', async () => {
    lot();
    await poser();
    const dits = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    try {
      const verifier = (): Promise<number> => main(['essai', '--verifier'], paquet);
      expect(await verifier()).toBe(0);
      reecrire();
      expect(await verifier(), 'raison réécrite').toBe(1);
      expect(await main(['essai'], paquet)).toBe(0);
      expect(await verifier(), 'refabriqué').toBe(0);
      rmSync(path.join(paquet, '.atelier'), { recursive: true });
      dits.mockClear();
      expect(await verifier(), 'clone neuf').toBe(0);
      expect(dits.mock.calls.join('')).toContain('absente; lance « pnpm lieu essai »');
    } finally {
      dits.mockRestore();
    }
  });

  it('FB04: « pnpm pourquoi » d’un lieu absent, non monté ou mal nommé le dit et sort en 1', async () => {
    const lancer = (...args: string[]): { code: number; texte: string } => {
      const dits = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
      try {
        const code = pourquoi(args, paquet);
        return { code, texte: dits.mock.calls.map(([dit]) => String(dit)).join('') };
      } finally {
        dits.mockRestore();
      }
    };
    lot();
    const absent = lancer('essai');
    expect(absent.code).toBe(1);
    expect(absent.texte).toContain('lieu essai: pas monté; lance « pnpm lieu essai »');
    const faux = lancer('esai');
    expect(faux.code).toBe(1);
    expect(faux.texte).toMatch(/lieu inconnu: « esai »/);
    expect(absent.texte + faux.texte).not.toMatch(/ont leur/);
    await poser();
    writeFileSync(path.join(paquet, LIVRE, 'lieu.json'), '{"pourquoi":"essai"}');
    expect(lancer('essai').code, 'monté: une note manquante informe, sans bloquer').toBe(0);
    expect(lancer().code).toBe(0);
  });

  it('EV08: les pièces livrées n’ont pas leurs « pourquoi », la copie les garde', () => {
    lot();
    const piece = {
      ...{ id: 'salle', name: 'Salle', pourquoi: 'un abri' },
      objects: [{ id: 'poele', pourquoi: 'au milieu, il chauffe tout' }],
    };
    const texte = `${JSON.stringify(piece, null, 1)}\n`;
    livrer('essai', paquet, new Map([['interieurs/salle.json', texte]]), true);
    expect(lire(`${LIVRE}/interieurs/salle.json`)).toBe(
      '{"id":"salle","name":"Salle","objects":[{"id":"poele"}]}\n',
    );
    expect(lire(`${ENTIER}/interieurs/salle.json`)).toBe(texte);
  });
});

describe('lieux à lots du paquet', () => {
  it('EV06: « pnpm format » laisse les fichiers allégés tels que « pnpm lieu » les écrit', async () => {
    const racine = path.join(PAQUET, '..', '..');
    const ignorePath = path.join(racine, '.prettierignore');
    const lots = readLots(PAQUET);
    expect(lots.length).toBeGreaterThan(0);
    for (const { place } of lots)
      for (const nom of ['plan.json', 'carte.json', 'interieurs/salle.json']) {
        const file = path.join(PAQUET, 'donnees', 'lieux', place, nom);
        const { ignored } = await getFileInfo(file, { ignorePath });
        expect(ignored, `${place}/${nom}: à ajouter à .prettierignore (ADR 0029, recette)`).toBe(
          true,
        );
      }
    // Et pas plus large: les fiches écrites à la main restent contrôlées.
    for (const file of [
      ...lots.flatMap(({ place }) =>
        ['lieu.json', 'foule.json', 'dialogues/bonjour.json', 'quetes/une.json'].map(
          (nom) => `lieux/${place}/${nom}`,
        ),
      ),
      ...['plan.json', 'carte.json', 'interieurs/halte.json'].map((nom) => `lieux/aubrune/${nom}`),
      'commun/meubles/banc.json',
    ]) {
      const { ignored } = await getFileInfo(path.join(PAQUET, 'donnees', file), { ignorePath });
      expect(ignored, `${file}: doit rester contrôlé`).toBe(false);
    }
  });

  it('EV07: l’Atelier lit les pièces nommées et les raisons dans la copie entière', async () => {
    // Le chemin de l'Atelier (`fichiers-outils.ts`): le livré, recouvert par ce que rend la copie.
    const ctx = chargerContexte('hautefonte');
    const { fichiers } = await fabriquer(lirePlan(dossierPlan('hautefonte')), ctx);
    const paquet = mkdtempSync(path.join(tmpdir(), 'duo-allege-ville-'));
    try {
      const source = path.join('donnees-src', 'lieux', 'hautefonte');
      cpSync(path.join(PAQUET, source), path.join(paquet, source), { recursive: true });
      livrer('hautefonte', paquet, fichiers, true);
      const livre = readJsonFiles(path.join(paquet, 'donnees'));
      const { fichiers: entiers, manques } = entiersDuPaquet(paquet);
      expect(manques).toEqual({});
      const space = {
        ...{ place: 'hautefonte', interior: 'siege', origin: { x: 0, y: 0 } },
        rect: { x: 0, y: 0, w: 1, h: 1 },
      };
      expect(piecesOf(livre, space), 'le livré seul ne les a pas').toEqual([]);
      const vus = { ...livre, ...entiers };
      expect(piecesOf(vus, space).map((p) => p.nom).length).toBeGreaterThan(2);
      const carte = vus['lieux/hautefonte/carte.json'] as { objects: { pourquoi?: string }[] };
      expect(carte.objects.length).toBeGreaterThan(100);
      expect(carte.objects.every((o) => (o.pourquoi ?? '') !== '')).toBe(true);
    } finally {
      rmSync(paquet, { recursive: true, force: true });
    }
  });
});

/** Les JSON d'un dossier, par chemin relatif, comme les tables de données du jeu. */
function readJsonFiles(dossier: string): Record<string, unknown> {
  return Object.fromEntries(
    readdirSync(dossier, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.json'))
      .map((f) => [
        f.split(path.sep).join('/'),
        JSON.parse(readFileSync(path.join(dossier, f), 'utf8')) as unknown,
      ]),
  );
}
