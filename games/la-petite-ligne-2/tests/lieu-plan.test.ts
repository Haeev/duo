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
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { enregistrer, fabriquer, fabriquerLieu, type Fabrication } from '../outils/lieu/chaine';
import { appliquerOperations } from '../outils/lieu/operations';
import { ErreurPlan, type PlanSource } from '../outils/lieu/schema';
import {
  chargerContexte,
  creerPlan,
  dossierGabarit,
  dossierLieu,
  dossierPlan,
  lirePlan,
  textesDuPlan,
  type Contexte,
} from '../outils/lieu/source';

// Le plan d'un lieu est une source en données (ADR 0024): `pnpm lieu <id>` en fabrique les fichiers
// que le jeu lit. Tests courts: la chaîne rejouée ne change rien, un meuble factice posé par une
// opération de l'éditeur paraît dans la pièce fabriquée, un plan fautif est refusé en clair.

/** Chemins des fichiers dont le texte diffère entre deux fabrications (ou entre deux plans). */
function differents(a: ReadonlyMap<string, string>, b: ReadonlyMap<string, string>): string[] {
  return [...new Set([...a.keys(), ...b.keys()])].filter(
    (chemin) => a.get(chemin) !== b.get(chemin),
  );
}

function sansPourquoi(meuble: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(meuble).filter(([key]) => key !== 'pourquoi'));
}

function fautes(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    if (error instanceof ErreurPlan) return error.fautes.join('\n');
    throw error;
  }
  return '';
}

const FACTICE = {
  id: 'halte-meuble-factice',
  type: 'caisse',
  x: 3.5,
  y: 2.5,
  rotation: 1,
  pourquoi: 'meuble factice du test: au milieu de la salle des pas perdus, hors du passage',
};

describe('plan d’Aubrune en données', () => {
  let plan: PlanSource;
  let ctx: Contexte;
  let fabrication: Fabrication;

  beforeAll(async () => {
    plan = lirePlan(dossierPlan('aubrune'));
    ctx = chargerContexte('aubrune');
    fabrication = await fabriquer(plan, ctx);
  });

  it('relancer la chaîne ne change rien: les fichiers du jeu sont ceux que le plan fabrique', () => {
    const dossier = dossierLieu('aubrune');
    const surDisque = new Map(
      [...fabrication.fichiers.keys()].map((chemin) => [
        chemin,
        readFileSync(path.join(dossier, chemin), 'utf8'),
      ]),
    );
    expect(differents(surDisque, fabrication.fichiers)).toEqual([]);
    expect(fabrication.rapport.erreurs).toEqual([]);
    const pieces = readdirSync(path.join(dossier, 'interieurs')).map(
      (name) => `interieurs/${name}`,
    );
    expect(pieces.filter((chemin) => !fabrication.fichiers.has(chemin))).toEqual([]);
    expect(pieces).toHaveLength(plan.lieu.interieurs.length);
  });

  it('le dossier du plan est dans sa mise en forme stable (le relire puis le réécrire ne change rien)', () => {
    const dossier = dossierPlan('aubrune');
    for (const [chemin, texte] of textesDuPlan(plan))
      expect(readFileSync(path.join(dossier, chemin), 'utf8') === texte, chemin).toBe(true);
  });

  it('un meuble factice posé par une opération paraît dans la pièce fabriquée, puis disparaît', async () => {
    const avec = appliquerOperations(plan, [{ op: 'poser', dans: 'halte', meuble: FACTICE }], ctx);
    // Une ligne de plus dans un seul fichier du plan: le diff ne montre que le meuble posé.
    const avant = textesDuPlan(plan);
    const apres = textesDuPlan(avec);
    expect(differents(avant, apres)).toEqual(['interieurs/halte.json']);
    const lignes = (apres.get('interieurs/halte.json') ?? '').split('\n');
    const anciennes = new Set((avant.get('interieurs/halte.json') ?? '').split('\n'));
    // La ligne du meuble posé, et la virgule gagnée par celle d'avant.
    expect(lignes.filter((ligne) => !anciennes.has(ligne))).toHaveLength(2);

    const fabriquee = await fabriquer(avec, ctx);
    expect(differents(fabrication.fichiers, fabriquee.fichiers).sort()).toEqual([
      'interieurs/halte.json',
      'plan.json',
    ]);
    const piece = JSON.parse(fabriquee.fichiers.get('interieurs/halte.json') ?? '{}') as {
      objects: unknown[];
    };
    // L'objet du jeu: les champs du meuble posé, sa note de placement comprise.
    expect(piece.objects).toContainEqual(FACTICE);

    const sans = appliquerOperations(avec, [{ op: 'retirer', dans: 'halte', id: FACTICE.id }], ctx);
    expect(differents(avant, textesDuPlan(sans))).toEqual([]);
    const refaite = await fabriquer(sans, ctx);
    expect(differents(fabrication.fichiers, refaite.fichiers)).toEqual([]);
  });

  it('déplacer ou tourner un porteur emmène ce qu’il porte; on ne retire pas un porteur chargé', () => {
    const meubles = (p: PlanSource): Map<string, { x: number; y: number; rotation: number }> =>
      new Map((p.interieurs['maison-rdc']?.meubles ?? []).map((m) => [m.id, m]));
    const table = meubles(plan).get('maison-table');
    const lampe = meubles(plan).get('maison-rdc-lampe');
    if (table === undefined || lampe === undefined) throw new Error('la table ou sa lampe manque');

    const glisse = appliquerOperations(
      plan,
      [{ op: 'deplacer', dans: 'maison-rdc', id: 'maison-table', x: table.x + 1, y: table.y }],
      ctx,
    );
    expect(meubles(glisse).get('maison-rdc-lampe')).toMatchObject({
      x: Math.round((lampe.x + 1) * 1000) / 1000,
      y: lampe.y,
    });

    const quart = (
      rotation: number,
    ): { op: 'tourner'; dans: string; id: string; rotation: number } => ({
      op: 'tourner',
      dans: 'maison-rdc',
      id: 'maison-table',
      rotation,
    });
    // Contre le mur, la table ne tourne pas: elle sortirait de la pièce, et rien n'est appliqué.
    expect(fautes(() => appliquerOperations(plan, [quart((table.rotation + 1) % 4)], ctx))).toMatch(
      /« maison-table » est hors des murs/,
    );
    // Au milieu de la pièce, d'un quart de tour: la lampe tourne avec le plateau, à la même distance du centre.
    const centre = { x: 5, y: 3 };
    const milieu = appliquerOperations(
      plan,
      [{ op: 'deplacer', dans: 'maison-rdc', id: 'maison-table', ...centre }],
      ctx,
    );
    const tournee = appliquerOperations(milieu, [quart((table.rotation + 1) % 4)], ctx);
    const tourneeLampe = meubles(tournee).get('maison-rdc-lampe');
    expect(tourneeLampe?.rotation).toBe((lampe.rotation + 1) % 4);
    expect(
      Math.hypot((tourneeLampe?.x ?? 0) - centre.x, (tourneeLampe?.y ?? 0) - centre.y),
    ).toBeCloseTo(Math.hypot(lampe.x - table.x, lampe.y - table.y), 2);
    // Quatre quarts de tour: tout revient à sa place.
    const tour = appliquerOperations(
      milieu,
      [1, 2, 3, 4].map((n) => quart((table.rotation + n) % 4)),
      ctx,
    );
    expect(differents(textesDuPlan(milieu), textesDuPlan(tour))).toEqual([]);

    expect(
      fautes(() =>
        appliquerOperations(plan, [{ op: 'retirer', dans: 'maison-rdc', id: 'maison-table' }], ctx),
      ),
    ).toMatch(/porte encore « maison-rdc-lampe »/);
  });

  it('un plan fautif est refusé, avec un message qui dit quoi et où', () => {
    const poser = (meuble: Record<string, unknown>, dans = 'halte'): string =>
      fautes(() => appliquerOperations(plan, [{ op: 'poser', dans, meuble }], ctx));

    expect(poser(sansPourquoi(FACTICE))).toMatch(
      /opération 1 \(poser dans « halte »\).*pourquoi.*obligatoire/,
    );
    expect(poser({ ...FACTICE, pourquoi: ' ' })).toMatch(/pourquoi.*obligatoire/);
    expect(poser({ ...FACTICE, type: 'meuble-qui-n-existe-pas' })).toMatch(
      /interieurs\/halte\.json: « halte-meuble-factice »: type inconnu « meuble-qui-n-existe-pas »/,
    );
    expect(poser({ ...FACTICE, x: 9.5 })).toMatch(
      /interieurs\/halte\.json: « halte-meuble-factice » est hors des murs.*pièce de 9 x 5 m/,
    );
    expect(poser({ ...FACTICE, id: 'halte-banc' })).toMatch(/« halte-banc » existe déjà/);
    expect(poser({ ...FACTICE, couleur: 'rouge' })).toMatch(/couleur: champ inconnu/);
    expect(poser(FACTICE, 'grenier-inconnu')).toMatch(/intérieur inconnu « grenier-inconnu »/);
    expect(
      fautes(() =>
        appliquerOperations(
          plan,
          [{ op: 'deplacer', dans: 'halte', id: 'personne', x: 1, y: 1 }],
          ctx,
        ),
      ),
    ).toMatch(/aucun meuble « personne » dans « halte »/);
    expect(fautes(() => appliquerOperations(plan, [{ op: 'peindre' }], ctx))).not.toBe('');
  });
});

describe('lieu neuf depuis le gabarit de plan', () => {
  let paquet: string;
  const BANC = {
    id: 'banc-essai',
    type: 'banc-factice',
    x: 10.5,
    y: 10.5,
    rotation: 0,
    pourquoi: 'banc factice du test, dans le pré, face au sud',
    acte: 1,
  };

  beforeAll(() => {
    // Un paquet de jeu réduit à ce que la chaîne lit: le gabarit de plan et une fiche de meuble factice.
    paquet = mkdtempSync(path.join(tmpdir(), 'duo-lieu-'));
    cpSync(dossierGabarit(), dossierGabarit(paquet), { recursive: true });
    const meubles = path.join(paquet, 'donnees', 'commun', 'meubles');
    mkdirSync(meubles, { recursive: true });
    writeFileSync(
      path.join(meubles, 'banc-factice.json'),
      JSON.stringify({ id: 'banc-factice', model: 'bench', size: { w: 2, h: 1 }, solid: true }),
    );
  });

  afterAll(() => {
    rmSync(paquet, { recursive: true, force: true });
  });

  it('le plan vide du gabarit se fabrique tel quel, et rejouer la chaîne ne réécrit rien', async () => {
    expect(creerPlan('essai', paquet)).toHaveLength(11);
    expect(lirePlan(dossierPlan('essai', paquet)).lieu.id).toBe('essai');
    expect(fautes(() => creerPlan('essai', paquet))).toMatch(/existe déjà/);

    const verifie = await fabriquerLieu('essai', { paquet, verifier: true });
    expect(verifie.changements.map((c) => c.etat)).toEqual(['créé', 'créé']);
    expect(existsSync(dossierLieu('essai', paquet))).toBe(false);

    const premiere = await fabriquerLieu('essai', { paquet });
    expect(premiere.fabrication.rapport.erreurs).toEqual([]);
    expect(premiere.changements.map((c) => c.chemin)).toEqual(['plan.json', 'carte.json']);
    const seconde = await fabriquerLieu('essai', { paquet });
    expect(seconde.changements.map((c) => c.etat)).toEqual(['inchangé', 'inchangé']);
  });

  it('enregistrer une opération réécrit le plan et refabrique le lieu; une opération refusée ne touche à rien', async () => {
    const resultat = await enregistrer('essai', [{ op: 'poser', dans: 'dehors', meuble: BANC }], {
      paquet,
    });
    expect(resultat.source).toEqual(['dehors/mobilier.json']);
    expect(resultat.changements.filter((c) => c.etat === 'modifié').map((c) => c.chemin)).toEqual([
      'plan.json',
      'carte.json',
    ]);
    const lire = (chemin: string): string => readFileSync(path.join(paquet, chemin), 'utf8');
    const carte = JSON.parse(lire('donnees/lieux/essai/carte.json')) as {
      objects: { id: string }[];
    };
    expect(carte.objects.map((o) => o.id)).toContain('banc-essai');

    const mobilier = lire('donnees-src/lieux/essai/plan/dehors/mobilier.json');
    const hors = [{ op: 'deplacer', dans: 'dehors', id: 'banc-essai', x: 500, y: 10.5 }];
    await expect(enregistrer('essai', hors, { paquet })).rejects.toThrow(
      /« banc-essai » est hors de la carte/,
    );
    expect(lire('donnees-src/lieux/essai/plan/dehors/mobilier.json')).toBe(mobilier);
    expect(JSON.parse(lire('donnees/lieux/essai/carte.json'))).toEqual(carte);
  });

  it('un fichier du plan où un meuble n’a pas son « pourquoi » est refusé à la lecture', () => {
    const file = path.join(dossierPlan('essai', paquet), 'dehors', 'mobilier.json');
    const texte = readFileSync(file, 'utf8');
    writeFileSync(file, JSON.stringify({ schema: 1, meubles: [sansPourquoi(BANC)] }));
    expect(fautes(() => lirePlan(dossierPlan('essai', paquet)))).toMatch(
      /dehors\/mobilier\.json: meubles\.0\.pourquoi: le « pourquoi » est obligatoire/,
    );
    writeFileSync(file, texte);
  });
});
