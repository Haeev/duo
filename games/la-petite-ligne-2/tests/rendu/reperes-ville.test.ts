// Repères et toits de ville (ADR 0027): une tour, un kiosque, un quai se déclarent dans le plan
// (gabarit commenté `donnees-src/_gabarits/repere.jsonc`) et prennent leur forme sans toucher au
// moteur; le zinc a son faîtage, ses souches et ses mitrons, la terrasse son édicule; un édifice
// a son rez-de-chaussée à lui.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadContent } from '../../src/donnees/charger';
import { CITY_SETTINGS, LANDMARK_SETTINGS } from '../../src/rendu/lieu/reglages-immeubles';
import { GeometryBuilder } from '../../src/rendu/lieu/geometrie';
import { cityShape, landmarkShape } from '../../src/rendu/lieu/immeubles-ville';
import { buildingsByTile } from '../../src/rendu/lieu/terrain-rendu';
import { fabriquerLieu } from '../../outils/lieu/chaine';
import { fautesImmeuble, formeRepere, formeVille } from '../../outils/lieu/immeubles';
import { creerPlan, dossierGabarit, dossierPlan } from '../../outils/lieu/source';
import { plan, stripComments } from '../../outils/nouveau';
import { dataFiles } from '../aides';

const PAQUET = fileURLToPath(new URL('../../', import.meta.url));
const TEMPLATE_DIR = path.join(PAQUET, 'donnees', '_gabarits');
const ID = 'repere-factice';

describe('repères de ville: formes dessinées', () => {
  it('tour: fût carré à la hauteur dite, quatre faces à cadran, socle si l’emprise déborde', () => {
    const tower = landmarkShape(
      'tour',
      { x: 0, y: 0, w: 10, h: 18 },
      { x: 5, y: 18 },
      { kind: 'tour', height: 50 },
    );
    const faces = tower.facades ?? [];
    expect(faces.length).toBe(4);
    for (const f of faces) {
      expect(f.dial?.radius).toBeGreaterThan(1);
      expect(f.dial?.y).toBeLessThan(f.top);
    }
    const top = Math.max(...tower.walls.map((w) => w.base + w.h));
    expect(top).toBeCloseTo(50, 6);
    expect(tower.roof?.form).toBe('hip');
    // Le socle: une boîte de l'emprise entière, à hauteur d'un niveau.
    expect(tower.walls.some((w) => w.w === 10 && w.d === 18)).toBe(true);
  });

  it('kiosque: 4 m au sommet de l’épi, toit en pavillon; quai: plate-forme sans toit', () => {
    const kiosk = landmarkShape(
      'k',
      { x: 0, y: 0, w: 4, h: 4 },
      { x: 0, y: 2 },
      { kind: 'kiosque', height: 4 },
    );
    expect(kiosk.roof?.form).toBe('hip');
    expect(Math.max(...kiosk.walls.map((w) => w.base + w.h))).toBeCloseTo(4, 6);
    const quai = landmarkShape('q', { x: 0, y: 0, w: 40, h: 6 }, null, {
      kind: 'quai',
      height: 0.55,
    });
    expect(quai.roof).toBeNull();
    expect(quai.landmark).toBe('quai');
    expect(Math.max(...quai.walls.map((w) => w.base + w.h))).toBeCloseTo(
      0.55 + LANDMARK_SETTINGS.platform.coping.proud,
      6,
    );
  });
});

describe('toits de ville et rez-de-chaussée d’édifice', () => {
  const rect = { x: 0, y: 0, w: 42, h: 14 };
  const form = {
    levels: 5,
    cornice: 17,
    roof: 'zinc',
    facades: ['brique', 'pierre-grise'],
  } as const;

  it('zinc: croupe, faîtage, une souche par mur mitoyen avec ses mitrons, sur le faîtage', () => {
    const shape = cityShape('z', rect, { x: 21, y: 14 }, { ...form, facades: [...form.facades] });
    expect(shape.roof?.form).toBe('hip');
    expect(shape.roof?.paint).toBe('zinc');
    const boxes = shape.roofBoxes ?? [];
    const c = CITY_SETTINGS.chimney;
    const stacks = boxes.filter((b) => b.color === c.color);
    // 42 m: trois lots, deux murs mitoyens.
    expect(stacks.length).toBe(2);
    const ridgeTop = 17 + (shape.roof?.ridge ?? 0);
    for (const s of stacks) {
      expect(s.base + s.h).toBeCloseTo(ridgeTop + c.above, 6);
      expect(s.base).toBeLessThan(ridgeTop);
    }
    expect(boxes.filter((b) => b.color === c.pot.color).length).toBeGreaterThanOrEqual(4);
    // Rien du toit ne reste dans les murs: il s'efface avec le toit.
    expect(shape.walls.some((w) => w.color === c.color)).toBe(false);
  });

  it('terrasse: dalle de gravillon, édicule posé sur la dalle, lanterneau vitré', () => {
    const shape = cityShape('t', rect, null, { ...form, roof: 'terrasse', facades: ['brique'] });
    expect(shape.roof?.paint).toBe('gravel');
    expect((shape.roofBoxes ?? []).some((b) => b.color === CITY_SETTINGS.terrace.kiosk.color)).toBe(
      true,
    );
    expect(shape.glass.length).toBe(1);
  });

  it('édifice: une seule variante, lots marqués; le pan de zinc porte ses attributs peints', () => {
    const shape = cityShape(
      'e',
      rect,
      { x: 21, y: 14 },
      {
        ...form,
        ground: 'edifice',
        facades: [...form.facades],
      },
    );
    const facades = shape.facades ?? [];
    expect(new Set(facades.map((q) => q.variant)).size).toBe(1);
    expect(facades.every((q) => q.edifice === true)).toBe(true);
    const builder = new GeometryBuilder(true);
    if (shape.roof === null) throw new Error('toit attendu');
    builder.hip(shape.roof);
    const geometry = builder.build();
    const facade = geometry?.getAttribute('aFacade');
    expect(facade?.count).toBe(16);
    expect(facade?.getX(0)).toBe(-1);
  });
});

describe('repères de ville: le gabarit du plan', () => {
  it('base, hauteur bornée et défauts; la tour lit aussi sa corniche', () => {
    expect(fautesImmeuble({ base: 'kiosque', hauteur: 12 })).not.toEqual([]);
    // Un quai sans hauteur reste la plate-forme basse d'un quai de village (Aubrune).
    expect(formeRepere({ base: 'quai' })).toBeNull();
    expect(formeRepere({ base: 'quai', hauteur: 0.55 })).toEqual({ kind: 'quai', height: 0.55 });
    expect(formeRepere({ base: 'tour', corniche: 50 })).toEqual({ kind: 'tour', height: 50 });
    expect(formeRepere({ base: 'immeuble', niveaux: 5, corniche: 17 })).toBeNull();
    expect(formeVille({ base: 'tour' })).toBeNull();
  });

  let paquet: string;
  beforeAll(() => {
    paquet = mkdtempSync(path.join(tmpdir(), 'duo-repere-'));
    cpSync(dossierGabarit(), dossierGabarit(paquet), { recursive: true });
    mkdirSync(path.join(paquet, 'donnees', 'commun', 'meubles'), { recursive: true });
  });
  afterAll(() => {
    rmSync(paquet, { recursive: true, force: true });
  });

  it('le gabarit commenté, copié dans un lieu neuf, fait une tour en jeu sans autre changement', async () => {
    const files = dataFiles();
    for (const file of plan(TEMPLATE_DIR, 'lieu', ID, null)) files[file.path] = file.value;
    creerPlan(ID, paquet);
    const repere = JSON.parse(
      stripComments(
        readFileSync(path.join(PAQUET, 'donnees-src', '_gabarits', 'repere.jsonc'), 'utf8'),
      ),
    ) as unknown;
    const fichier = path.join(dossierPlan(ID, paquet), 'dehors', 'batiments.json');
    writeFileSync(fichier, JSON.stringify({ schema: 1, batiments: [repere] }));
    const resultat = await fabriquerLieu(ID, { paquet });
    expect(resultat.fabrication.rapport.erreurs).toEqual([]);
    const carte = resultat.fabrication.fichiers.get('carte.json');
    if (carte === undefined) throw new Error('carte.json non fabriquée');
    files[`lieux/${ID}/carte.json`] = JSON.parse(carte) as unknown;
    const map = loadContent(files).places[ID]?.map;
    expect(map?.buildings?.['exemple-tour']?.form).toEqual({ kind: 'tour', height: 50 });
    if (map === undefined) throw new Error('lieu non chargé');
    const shapes = [...buildingsByTile(map).values()].flat();
    const tower = shapes.find((s) => s.id === 'exemple-tour');
    expect(tower?.landmark).toBe('tour');
    expect(tower?.facades?.every((f) => f.dial !== undefined)).toBe(true);
  });
});
