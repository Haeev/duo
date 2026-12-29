// Lieu à lots (ADR 0029): `pnpm lieu` ne livre de son plan et de sa carte que ce que le jeu lit, et
// laisse les textes entiers au studio, à côté. Un lieu sans lot garde tout, comme Aubrune.
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import * as v from 'valibot';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { missingReasons, studioData } from '../outils/controle-pourquoi';
import { enregistrer, fabriquerLieu } from '../outils/lieu/chaine';
import { creerPlan, dossierGabarit } from '../outils/lieu/source';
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
    writeFileSync(path.join(paquet, ENTIER, 'carte.json'), JSON.stringify(carte));
    expect(missingReasons(studioData(paquet))).toEqual(['lieu essai, meuble banc-essai']);
    // Lieu démonté: un reste du studio ne le fait pas revenir.
    rmSync(path.join(paquet, LIVRE), { recursive: true });
    expect(studioData(paquet)['lieux/essai/carte.json']).toBeUndefined();
  });
});
