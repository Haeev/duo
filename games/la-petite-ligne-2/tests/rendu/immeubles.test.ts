// Immeubles de ville (ADR 0027): un immeuble se déclare dans le plan (gabarit commenté
// `donnees-src/_gabarits/immeuble.jsonc`), se fabrique sans toucher au moteur, et se dessine en
// lots de façade peints, corniche à la hauteur dite, toit de ville; une maison ne change pas.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadContent } from '../../src/donnees/charger';
import { CITY_SETTINGS, FACADE_LOOKS } from '../../src/rendu/lieu/reglages-immeubles';
import { cityShape } from '../../src/rendu/lieu/immeubles-ville';
import { buildingShape, buildingsByTile } from '../../src/rendu/lieu/terrain-rendu';
import { fabriquerLieu } from '../../outils/lieu/chaine';
import { fautesImmeuble, formeVille } from '../../outils/lieu/immeubles';
import { creerPlan, dossierGabarit, dossierPlan } from '../../outils/lieu/source';
import { plan, stripComments } from '../../outils/nouveau';
import { dataFiles } from '../aides';

const PAQUET = fileURLToPath(new URL('../../', import.meta.url));
const TEMPLATE_DIR = path.join(PAQUET, 'donnees', '_gabarits');
const ID = 'ville-factice';

describe('immeuble de ville: forme dessinée', () => {
  const rect = { x: 0, y: 0, w: 40, h: 22 };
  const form = {
    levels: 5,
    cornice: 17,
    roof: 'zinc',
    facades: ['pierre-blonde', 'brique'],
  } as const;
  const shape = cityShape('ilot', rect, { x: 20, y: 22 }, { ...form, facades: [...form.facades] });

  it('monte à la corniche, en lots peints qui couvrent chaque face', () => {
    expect(shape.wallHeight).toBe(17);
    const facades = shape.facades ?? [];
    const length = facades.reduce((sum, q) => sum + Math.hypot(q.x1 - q.x0, q.z1 - q.z0), 0);
    expect(length).toBeCloseTo((rect.w + rect.h) * 2, 6);
    for (const q of facades) {
      expect(q.top).toBe(17);
      expect(q.ground).toBe(CITY_SETTINGS.groundFloor);
      expect(q.floor).toBeCloseTo((17 - CITY_SETTINGS.groundFloor) / 4, 6);
      expect(Math.hypot(q.x1 - q.x0, q.z1 - q.z0)).toBeGreaterThanOrEqual(CITY_SETTINGS.lot.min);
      expect(q.bay).toBeGreaterThan(2.5);
      expect(q.bay).toBeLessThan(5);
    }
    // Deux variantes alternent le long d'une face de 40 m (trois lots): la rue n'est pas uniforme.
    const south = facades.filter((q) => q.nz === 1);
    expect(south.length).toBe(3);
    expect(new Set(south.map((q) => q.variant)).size).toBe(2);
    // La porte du plan tombe dans un lot de la face sud, à sa place.
    expect(south.filter((q) => q.door >= 0).length).toBe(1);
    expect(shape.lamps).toEqual([]);
    expect(shape.windows).toEqual([]);
  });

  it('toit de zinc bas, terrasse à acrotère, deux pans par défaut', () => {
    expect(shape.roof?.ridge).toBeLessThanOrEqual(CITY_SETTINGS.zinc.ridgeMax);
    expect(shape.roof?.base).toBe(17);
    const terrace = cityShape('t', rect, null, { ...form, roof: 'terrasse', facades: ['brique'] });
    expect(terrace.roof?.ridge).toBe(0);
    const parapets = terrace.walls.filter((w) => w.base === 17);
    expect(parapets.length).toBe(4);
    const gable = cityShape('g', rect, null, { ...form, roof: 'deux-pans', facades: ['brique'] });
    expect(gable.roof?.layer).toBeUndefined();
    expect(FACADE_LOOKS.brique.bay).toBeGreaterThan(0);
  });

  it('une maison sans gabarit garde son volume provisoire, sans façade peinte', () => {
    const house = buildingShape('maison', {
      rect: { x: 0, y: 0, w: 8, h: 6 },
      door: { x: 4, y: 6 },
    });
    expect(house.facades).toBeUndefined();
    expect(house.wallHeight).toBeLessThanOrEqual(7);
  });
});

describe('immeuble de ville: le gabarit du plan', () => {
  it('niveaux et corniche requis, défauts du toit et des façades, plafond à 10 niveaux dit', () => {
    expect(fautesImmeuble({ base: 'immeuble', niveaux: 5 })).not.toEqual([]);
    expect(
      fautesImmeuble({ base: 'immeuble', niveaux: 5, corniche: 17, toit: 'chaume' }),
    ).not.toEqual([]);
    expect(fautesImmeuble({ base: 'kiosque' })).toEqual([]);
    const ville = formeVille({ base: 'immeuble', niveaux: 5, corniche: 17 });
    expect(ville?.forme.roof).toBe('deux-pans');
    expect(ville?.forme.facades.length).toBe(4);
    expect(ville?.plafond).toBeNull();
    // Le siège de la Compagnie (10 niveaux, 36 m) est dessiné en entier; au-delà, le plafond.
    expect(formeVille({ base: 'immeuble', niveaux: 10, corniche: 36 })?.plafond).toBeNull();
    const haut = formeVille({ base: 'immeuble', niveaux: 12, corniche: 40 });
    expect(haut?.forme.levels).toBe(10);
    expect(haut?.plafond).toMatch(/12 niveaux déclarés, 10 dessinés/);
  });

  let paquet: string;
  beforeAll(() => {
    paquet = mkdtempSync(path.join(tmpdir(), 'duo-immeuble-'));
    cpSync(dossierGabarit(), dossierGabarit(paquet), { recursive: true });
    mkdirSync(path.join(paquet, 'donnees', 'commun', 'meubles'), { recursive: true });
  });
  afterAll(() => {
    rmSync(paquet, { recursive: true, force: true });
  });

  it('le gabarit commenté, copié dans un lieu neuf, fait un immeuble en jeu sans autre changement', async () => {
    const files = dataFiles();
    for (const file of plan(TEMPLATE_DIR, 'lieu', ID, null)) files[file.path] = file.value;
    creerPlan(ID, paquet);
    const immeuble = JSON.parse(
      stripComments(
        readFileSync(path.join(PAQUET, 'donnees-src', '_gabarits', 'immeuble.jsonc'), 'utf8'),
      ),
    ) as unknown;
    const fichier = path.join(dossierPlan(ID, paquet), 'dehors', 'batiments.json');
    writeFileSync(fichier, JSON.stringify({ schema: 1, batiments: [immeuble] }));
    const resultat = await fabriquerLieu(ID, { paquet });
    expect(resultat.fabrication.rapport.erreurs).toEqual([]);
    const carte = resultat.fabrication.fichiers.get('carte.json');
    if (carte === undefined) throw new Error('carte.json non fabriquée');
    files[`lieux/${ID}/carte.json`] = JSON.parse(carte) as unknown;
    const map = loadContent(files).places[ID]?.map;
    expect(map?.buildings?.['exemple-immeuble']?.form).toEqual({
      levels: 5,
      cornice: 17,
      roof: 'zinc',
      facades: ['pierre-blonde', 'brique'],
    });
    if (map === undefined) throw new Error('lieu non chargé');
    const shapes = [...buildingsByTile(map).values()].flat();
    expect(shapes.find((s) => s.id === 'exemple-immeuble')?.facades?.length).toBeGreaterThan(0);
  });
});
