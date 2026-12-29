// Relief en étages (ADR 0028): la grille d'altitude tirée de `dehors/etages.json`, ses contrôles de
// pente et de marches, et ce que le terrain cache à la caméra. Zone: Terminus et Grand-Rue.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { calculerEtages, EtagesSchema, fautesLiaisons, type Etages } from '../outils/lieu/etages';
import { dossierPlan } from '../outils/lieu/source';
import { casesCachees } from '../outils/lieu/vue-etages';
import {
  AltitudeField,
  altitudeOf,
  altitudeProblem,
  decodeAltitudes,
  encodeAltitudes,
  stairHeight,
  treadsOf,
} from '../src/donnees/schemas/altitude';
import { AltitudeSchema } from '../src/donnees/schemas/etages';

const W = 160;
const H = 224;
const lire = (): Etages =>
  v.parse(
    EtagesSchema,
    JSON.parse(
      readFileSync(path.join(dossierPlan('combe-veilleuse'), 'dehors', 'etages.json'), 'utf8'),
    ),
  );
const combe = lire();
const relief = calculerEtages(combe, W, H);
const field = new AltitudeField(relief.altitude, { width: W, height: H });
const nature = (x: number, y: number): string | undefined => relief.natures[y * W + x];

/** Altitude de la Grand-Rue au plan papier (`alt_gr` de `dessiner_plan.py`). */
const altGr = (x: number): number => 8 + ((x - 52) / 94) * 6.4;

describe('altitudes de Combe-Veilleuse', () => {
  it('le Terminus est à 0, la Grand-Rue suit le plan, la rampe et l’escalier les relient', () => {
    expect(relief.fautes).toEqual([]);
    for (const [x, y] of [
      [10, 200],
      [73, 209],
      [150, 190],
    ] as const)
      expect(field.standAt(x, y)).toBe(0);
    for (let x = 52; x <= 146; x += 2)
      expect(Math.abs(field.standAt(x, 153) - altGr(x)), `x ${String(x)}`).toBeLessThan(0.05);
    expect(field.standAt(42, 165.9)).toBeCloseTo(8, 2);
    expect(field.standAt(96, 176)).toBeCloseTo(3.8, 2);
    expect(field.standAt(72, 171)).toBeCloseTo(6.1, 2);
  });

  it('aucun talus ne dépasse 35 degrés; ce qui est plus raide est un mur déclaré, bloqué', () => {
    expect(relief.penteTalus).toBeLessThanOrEqual(35);
    expect([...relief.murs.keys()]).toEqual(['mur-de-la-grand-rue', 'mur-aval-de-la-rampe']);
    for (const height of relief.murs.values()) expect(height).toBeGreaterThan(0.7);
    const sans = calculerEtages({ ...combe, murs: combe.murs.slice(1) }, W, H);
    expect(sans.fautes.join('\n')).toContain('sans mur déclaré');
  });

  it('l’escalier A a 47 marches de 17 cm et deux paliers; les pieds le suivent à 8,5 cm près', () => {
    const stair = relief.altitude.stairs?.[0];
    if (stair === undefined) throw new Error('escalier absent');
    const treads = treadsOf(stair);
    expect(treads).toHaveLength(47);
    treads.forEach((tread, k) => {
      const rise = tread.height - (treads[k - 1]?.height ?? stair.low);
      expect(Math.abs(rise - 0.17)).toBeLessThan(0.005);
      for (let s = tread.from; s < tread.to; s += 0.02)
        expect(Math.abs(stairHeight(stair, s) - tread.height)).toBeLessThan(0.0852);
    });
    const long = treads.filter((t) => t.to - t.from > 1);
    expect(long.map((t) => treads.indexOf(t) + 1)).toEqual([16, 32]);
    expect(treads.at(-1)?.to).toBeCloseTo(17, 6);
    let before = field.standAt(42, 184);
    for (let y = 184; y > 165; y -= 0.05) {
      const now = field.standAt(42, y);
      expect(now - before).toBeGreaterThanOrEqual(-1e-9);
      expect(now - before).toBeLessThan(0.06);
      before = now;
    }
  });

  it('refuse des marches hors mesure, une volée sans palier, une rampe trop raide, un bout en l’air', () => {
    const [rampe, escalier] = combe.liaisons;
    if (rampe?.sorte !== 'rampe' || escalier?.sorte !== 'escalier') throw new Error('liaisons');
    const dire = (liaison: Etages['liaisons'][number]): string =>
      fautesLiaisons({ ...combe, liaisons: [rampe, liaison] }).join('\n');
    expect(dire({ ...escalier, marches: 40 })).toContain('contremarche');
    expect(dire({ ...escalier, palier: 3 })).toContain('giron');
    expect(dire({ ...escalier, paliers: [24] })).toContain('sans palier');
    expect(dire({ ...escalier, a: [42, 166, 7.8] })).toContain("l'étage à 8,00 m");
    const raide = { ...rampe, id: 'raide', pts: rampe.pts.map((p) => [...p] as typeof p) };
    raide.pts[2] = [96, 176, 6];
    expect(dire(raide)).toContain('12 % au plus');
  });

  it('le terrain ne cache jamais un personnage en entier, à aucun des 24 angles et zooms', () => {
    const taille = { largeur: W, hauteur: H };
    const marche = (x: number, y: number): boolean =>
      !['talus', 'mur'].includes(nature(x, y) ?? '');
    expect(casesCachees(relief, taille, marche, undefined, 1.6)).toEqual([]);
    // Au buste, trois cases de la rampe, au plus près et la caméra plein aval.
    expect(casesCachees(relief, taille, marche).length).toBeLessThanOrEqual(3);
  });
});

describe('grille d’altitude d’une carte', () => {
  it('se relit telle qu’écrite, et deux machines trouvent la même empreinte', () => {
    expect(v.parse(AltitudeSchema, relief.altitude)).toEqual(relief.altitude);
    expect(altitudeProblem(relief.altitude, { width: W, height: H })).toBeNull();
    expect(altitudeProblem(relief.altitude, { width: W, height: H + 1 })).toContain('attendues');
    const wire = JSON.parse(JSON.stringify(relief.altitude)) as typeof relief.altitude;
    expect(decodeAltitudes(wire, { width: W, height: H })).toEqual(relief.valeurs);
    expect(new AltitudeField(wire, { width: W, height: H }).fingerprint()).toBe(
      field.fingerprint(),
    );
    const small = [5, 5, 6, 7, 7, 7];
    const runs = encodeAltitudes(small, 3);
    expect([...decodeAltitudes({ runs }, { width: 3, height: 2 })]).toEqual(small);
  });

  it('une carte sans étage n’a pas d’altitude', () => {
    expect(altitudeOf({ width: 8, height: 8 })).toBeNull();
  });
});
