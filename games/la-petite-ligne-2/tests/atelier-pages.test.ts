// La page de l'Atelier ouverte à la main: ses opérations gardées par la session, reprises par la page
// suivante (IX03, IX05), et une seule session à la fois sur le fichier d'attente (IX08).
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { attendreFin, attendreVoisine, FIN, type Ping } from '../outils/atelier/fin-de-session';
import { lireSigne, PagesAMain, type Signe } from '../outils/atelier/pages';
import type { SourceOperation } from '../src/atelier/types';
import { creerVeille, SESSION_ETEINTE, SIGNE_MS } from '../src/atelier/veille';

const retirer = (id: string): SourceOperation => ({
  ...{ op: 'retirer', fichier: 'lieux/aubrune/carte.json', liste: 'objects', id, index: 0 },
});
const signe = (page: string, operations: Signe['operations'], extra: object = {}): Signe => ({
  ...{ page, avant: null, operations, reprises: [], laissees: [] },
  ...extra,
});

describe('pages ouvertes à la main', () => {
  let dossier = '';
  let memoire = '';
  let branche = 'lot-a';
  let ms = 0;
  const session = (): PagesAMain =>
    new PagesAMain(
      memoire,
      () => branche,
      () => ms,
    );
  beforeEach(() => {
    dossier = mkdtempSync(path.join(tmpdir(), 'duo-pages-'));
    memoire = path.join(dossier, 'en-attente.json');
    branche = 'lot-a';
    ms = 0;
  });
  afterEach(() => {
    rmSync(dossier, { recursive: true, force: true });
  });

  it('IX03: la session s’éteint sous la page: la suivante propose ses opérations, puis les tient', () => {
    session().signe(signe('un', [retirer('a'), retirer('b')]));
    const suivante = session();
    const { aReprendre } = suivante.signe(signe('deux', null));
    expect(aReprendre).toEqual([
      expect.objectContaining({ page: 'un', operations: [retirer('a'), retirer('b')] }),
    ]);
    // Reprises, dont une ne tient plus: gardée à part, entière.
    const { avis } = suivante.signe(signe('deux', [retirer('b')], { reprises: ['un'] }));
    expect(avis).toMatch(/1 opération.*en-attente\.tombees\.json/);
    expect(readFileSync(path.join(dossier, 'en-attente.tombees.json'), 'utf8')).toContain('"a"');
    expect(suivante.signe(signe('trois', null)).aReprendre, 'la page vit').toEqual([]);
    ms += 200_000;
    expect(suivante.signe(signe('trois', null)).aReprendre, 'elle s’est tue').toHaveLength(1);
    expect(session().signe(signe('quatre', null)).aReprendre).toHaveLength(1);
  });

  it('IX03: rechargée, laissée ou enregistrée: proposée, mise à part, oubliée', () => {
    const une = session();
    une.signe(signe('un', [retirer('a')]));
    const { aReprendre } = une.signe(signe('deux', null, { avant: 'un' }));
    expect(aReprendre, 'même onglet: tout de suite').toHaveLength(1);
    const ferme = session();
    ferme.signe(signe('un', [retirer('a')], { ferme: true }));
    expect(ferme.signe(signe('deux', null)).aReprendre, 'fermée en le disant').toHaveLength(1);
    une.signe(signe('deux', [], { laissees: ['un'] }));
    expect(readdirSync(dossier)).toEqual(['en-attente.tombees.json']);
    une.signe(signe('deux', [retirer('b')]));
    expect(une.enregistree('deux')).toBeNull();
    expect(readdirSync(dossier)).toEqual(['en-attente.tombees.json']);
  });

  it('IX05: l’arbre change de branche sous la page: elle le dit, et n’enregistre pas sans prévenir', () => {
    const une = session();
    une.signe(signe('un', [retirer('a')]));
    branche = 'lot-b';
    const deux = [retirer('a'), retirer('b')];
    expect(une.signe(signe('un', deux)).avis).toMatch(/ATTENTION, 1 opération.*lot-a.*lot-b/s);
    expect(() => {
      une.avantDEnregistrer('un', deux);
    }).toThrow(/lot-a.*Rien n'est écrit/s);
    une.avantDEnregistrer('un', deux);
    // Fermée, elle attend sa branche au lieu d'être rejouée ici.
    const ici = session().signe(signe('deux', null));
    expect(ici.aReprendre).toEqual([
      expect.objectContaining({ page: 'un', operations: [retirer('b')] }),
    ]);
    expect(ici.avis).toMatch(/attendent la branche lot-a/);
  });

  it('un signe ou une opération mal faits sont refusés; un fichier illisible est mis de côté', () => {
    expect(() => lireSigne({ page: 'un', operations: [{ op: 'voler' }] })).toThrow(/illisibles/);
    expect(() => lireSigne({ operations: [] })).toThrow(/illisible/);
    writeFileSync(path.join(dossier, 'en-attente.page.json'), 'coupé');
    expect(session().signe(signe('un', null)).avis).toMatch(/mises de côté/);
  });
});

describe('le côté page', () => {
  it('IX03: envoie ce qui change, fait signe chaque minute, et dit une session éteinte', async () => {
    const envois: { operations: readonly SourceOperation[] | null; reprises: string[] }[] = [];
    let operations: readonly SourceOperation[] = [];
    let ms = 0;
    let morte = false;
    const dits: (string | null)[] = [];
    const veille = creerVeille({
      page: 'deux',
      avant: 'un',
      envoyer: (corps) => {
        if (morte) return Promise.reject(new TypeError('Failed to fetch'));
        envois.push(corps as (typeof envois)[number]);
        const aReprendre =
          envois.length === 1
            ? [{ page: 'un', operations: [retirer('a')], noms: 'retirer a' }]
            : [];
        return Promise.resolve({ ok: true, aReprendre, avis: null });
      },
      operations: () => operations,
      rejouer: (list) => {
        operations = list;
      },
      demander: (question) => question.includes('retirer a'),
      dire: (avis) => dits.push(avis),
      maintenant: () => ms,
    });
    await veille.battre();
    expect(envois).toHaveLength(2);
    expect(envois[1]).toMatchObject({ operations: [retirer('a')], reprises: ['un'] });
    await veille.battre();
    expect(envois, 'rien de neuf').toHaveLength(2);
    ms += SIGNE_MS;
    await veille.battre();
    expect(envois, 'signe de vie').toHaveLength(3);
    expect(envois[2]?.reprises).toEqual([]);
    operations = [...operations, retirer('b')];
    morte = true;
    await veille.battre();
    expect(dits.at(-1)).toBe(SESSION_ETEINTE);
    morte = false;
    await veille.battre();
    expect(envois.at(-1)?.operations, 'renvoyé dès qu’elle répond').toHaveLength(2);
    expect(dits.at(-1)).toBeNull();
  });

  it('IX03: les branchements de la page et de la session', () => {
    const lire = (file: string): string => readFileSync(new URL(file, import.meta.url), 'utf8');
    const page = lire('../src/atelier/main.ts');
    expect(page).toMatch(/window\.setInterval\(\(\) => void veille\.battre\(\), 1000\);/);
    expect(page).toMatch(/'beforeunload', \(event\) => \{\s+if \(operations\.length > 0\)/);
    expect(lire('../outils/atelier/serveur.ts')).toMatch(/session\.onPage = rest;/);
  });
});

describe('une seule session par fichier d’attente (IX08)', () => {
  const voisine = (pings: readonly Ping[], fin: { processus?: number; fichier?: number } = {}) => {
    let ms = 0;
    let rang = 0;
    return {
      ping: () => Promise.resolve(pings[Math.min(rang++, pings.length - 1)] ?? 'refusee'),
      processusLa: () => ms < (fin.processus ?? Infinity),
      fichierLa: () => ms < (fin.fichier ?? Infinity),
      dormir: (pas: number) => {
        ms += pas;
        return Promise.resolve();
      },
      maintenant: () => ms,
    };
  };

  it('occupée, elle est attendue; en train de finir aussi; morte, on passe', async () => {
    expect(await attendreVoisine(voisine(['oui']))).toBe(true);
    expect(await attendreVoisine(voisine(['muette', 'muette', 'oui']))).toBe(true);
    const finit = voisine(['refusee'], { fichier: 3000 });
    expect(await attendreVoisine(finit)).toBe(false);
    expect(finit.maintenant(), 'pas avant qu’elle ait retiré son fichier').toBeGreaterThanOrEqual(
      3000,
    );
    expect(await attendreVoisine(voisine(['oui'], { processus: 0 }))).toBe(false);
    // Le numéro de processus est repris par un autre programme: personne n'écoute.
    expect(await attendreVoisine(voisine(['refusee']))).toBe(false);
    await expect(attendreVoisine(voisine(['muette']))).rejects.toThrow(/travaille encore/);
  });

  it('arrêtée, on attend qu’elle ait fini, au-delà de cinq secondes', async () => {
    const longue = voisine([], { fichier: 12_000 });
    await attendreFin(longue);
    expect(longue.maintenant()).toBeGreaterThanOrEqual(12_000);
    await expect(attendreFin(voisine([]))).rejects.toThrow(/ne se ferme pas/);
    expect(FIN.muetteMs).toBeGreaterThan(60_000);
  });
});
