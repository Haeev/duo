// Gabarit de lieu (règle du studio du 2026-11-10): un lieu factice créé depuis les deux gabarits
// (`pnpm nouveau lieu`, puis `pnpm lieu --creer`) se fabrique et se charge sans toucher au moteur.
import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ContentError, loadContent } from '../src/donnees/charger';
import { plan } from '../outils/nouveau';
import { fabriquerLieu } from '../outils/lieu/chaine';
import { creerPlan, dossierGabarit } from '../outils/lieu/source';
import { dataFiles } from './aides';

const TEMPLATE_DIR = fileURLToPath(new URL('../donnees/_gabarits/', import.meta.url));
const ID = 'lieu-factice';

describe('lieu neuf: les deux gabarits concordent', () => {
  let paquet: string;

  beforeAll(() => {
    paquet = mkdtempSync(path.join(tmpdir(), 'duo-gabarit-lieu-'));
    cpSync(dossierGabarit(), dossierGabarit(paquet), { recursive: true });
    mkdirSync(path.join(paquet, 'donnees', 'commun', 'meubles'), { recursive: true });
  });

  afterAll(() => {
    rmSync(paquet, { recursive: true, force: true });
  });

  it('le lieu fabriqué depuis le plan du gabarit se charge, avec le point de descente', async () => {
    const files = dataFiles();
    for (const file of plan(TEMPLATE_DIR, 'lieu', ID, null)) files[file.path] = file.value;
    creerPlan(ID, paquet);
    const resultat = await fabriquerLieu(ID, { paquet });
    expect(resultat.fabrication.rapport.erreurs).toEqual([]);
    const carte = resultat.fabrication.fichiers.get('carte.json');
    if (carte === undefined) throw new Error('carte.json non fabriquée');
    files[`lieux/${ID}/carte.json`] = JSON.parse(carte) as unknown;

    const place = loadContent(files).places[ID];
    expect(place?.map.points.descente).toBeDefined();
    expect(place?.map.points.quai).toBeDefined();
  });

  it('un lieu invalide refuse le contenu en nommant le lieu et le point fautif', () => {
    const files = dataFiles();
    for (const file of plan(TEMPLATE_DIR, 'lieu', ID, null)) files[file.path] = file.value;
    const carte = files[`lieux/${ID}/carte.json`] as { points: Record<string, unknown> };
    delete carte.points.descente;
    expect(() => loadContent(files)).toThrow(ContentError);
    expect(() => loadContent(files)).toThrow(
      new RegExp(`lieu ${ID}: point de gare « descente » absent de la carte`),
    );
  });
});
