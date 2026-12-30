// Relief en étages (ADR 0028): la grille d'altitude tirée de `dehors/etages.json`, ses contrôles de
// pente et de marches, et ce que le terrain cache à la caméra. Zone: Terminus et Grand-Rue.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import {
  type Assise,
  assisesDe,
  calculerEtages,
  direEtages,
  type Etages,
  EtagesSchema,
  fautesLiaisons,
  type ReliefEtages,
} from '../outils/lieu/etages';
import { ErreurPlan, type PlanSource } from '../outils/lieu/schema';
import { chargerContexte, dossierGabarit, dossierPlan, lirePlan } from '../outils/lieu/source';
import { erreursHorsJson } from '../outils/coherence';
import { composer } from '../outils/lieu/composer';
import { validerPlan } from '../outils/lieu/valider';
import { planToMap } from '../outils/plan-vers-lieu';
import { casesCachees } from '../outils/lieu/vue-etages';
import {
  AltitudeField,
  altitudeOf,
  decodeAltitudes,
  encodeAltitudes,
  stairHeight,
  treadsOf,
} from '../src/donnees/schemas/altitude-champ';
import { altitudeProblem } from '../src/donnees/schemas/altitude';
import { AltitudeSchema } from '../src/donnees/schemas/etages';

const W = 160;
const H = 224;
const plan = lirePlan(dossierPlan('combe-veilleuse'));
if (plan.etages === undefined) throw new Error('Combe sans étages');
const combe: Etages = plan.etages;
const batiments = assisesDe(plan.batiments.batiments);
const calculer = (source: Etages, assises: readonly Assise[] = batiments): ReliefEtages =>
  calculerEtages(source, W, H, H, assises);
const relief = calculer(combe);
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
    expect([...relief.murs.keys()]).toEqual(combe.murs.map((m) => m.id));
    for (const height of relief.murs.values()) expect(height).toBeGreaterThan(0.7);
    const sans = calculer({ ...combe, murs: combe.murs.slice(1) });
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
      !['talus', 'mur', 'assise'].includes(nature(x, y) ?? '');
    expect(casesCachees(relief, taille, marche, undefined, 1.6)).toEqual([]);
    // Au buste, trois cases de la rampe, au plus près et la caméra plein aval.
    expect(casesCachees(relief, taille, marche).length).toBeLessThanOrEqual(3);
  });
});

describe('un plan en pente refusé en clair', () => {
  const ctx = chargerContexte('combe-veilleuse');
  /** Les fautes dites pour ce plan retouché, vide s'il passe. */
  function fautes(edit: (p: PlanSource) => PlanSource): string {
    try {
      validerPlan(edit(plan), ctx);
    } catch (error) {
      if (error instanceof ErreurPlan) return error.fautes.join('\n');
      throw error;
    }
    return '';
  }

  it('un bâtiment garde son sol à plat: la remise n’est plus percée par le talus', () => {
    expect(fautes((p) => p)).toBe('');
    for (const [id, { depasse }] of relief.planchers) expect(depasse, id).toBeLessThan(0.05);
    expect(relief.planchers.size).toBe(batiments.length);
    // Un étage voisin plus haut mord sur l'emprise: refusé, avec la hauteur.
    const mordu = calculer(combe, [
      ...batiments,
      { id: 'cabane', rect: [38, 163, 6, 8], porte: [38, 165] },
    ]);
    expect(mordu.fautes.join('\n')).toMatch(/plus raides|cabane/);
    const perdue = calculer(combe, [
      ...batiments,
      { id: 'grange', rect: [60, 178, 4, 3], porte: [62, 178] },
    ]);
    expect(perdue.fautes.join('\n')).toContain('« grange »: sa porte ne donne sur aucun étage');
  });

  const sansEtages = (p: PlanSource): PlanSource => {
    const plat: { etages?: Etages } & PlanSource = { ...p };
    delete plat.etages;
    return plat;
  };

  it('un escalier sans arête, une arête sans escalier, une largeur qui diffère', () => {
    const aretes = (edit: (e: PlanSource['chemins']['aretes'][number]) => object | null) =>
      fautes((p) => ({
        ...p,
        chemins: {
          ...p.chemins,
          aretes: p.chemins.aretes.flatMap((e) => {
            const kept = e.classe === 'escalier' ? edit(e) : e;
            return kept === null ? [] : [kept as typeof e];
          }),
        },
      }));
    expect(aretes(() => null)).toContain('aucune arête de classe « escalier »');
    expect(aretes((e) => ({ ...e, largeur: 3 }))).toContain('largeur 3');
    expect(fautes(sansEtages)).toContain('sans escalier à ses bouts');
  });

  it('un arbre ou un meuble plein dans les marches', () => {
    const arbre = { id: 'intrus', type: 'tilleul', x: 42, y: 175, pourquoi: 'essai' };
    const dit = fautes((p) => ({
      ...p,
      nature: { ...p.nature, arbres: [...p.nature.arbres, arbre] },
    }));
    expect(dit).toContain('« intrus » est posé dans les marches de « escalier-a »');
  });

  it('une limite d’acte ne plante aucune haie dans la pente ni dans les murs', () => {
    const [bas, haut] = [plan.zones.zones.terminus, plan.zones.zones['grand-rue']];
    if (bas === undefined || haut === undefined) throw new Error('zones');
    const zones = { ...plan.zones, zones: { terminus: bas, 'grand-rue': { ...haut, acte: 2 } } };
    const { map } = planToMap(composer({ ...plan, zones }, ctx), { place: 'essai', annex: 16 });
    const { legend, runs } = map.terrain as { legend: string[]; runs: number[] };
    const cells = runs.flatMap((code, k) =>
      k % 2 === 0 ? new Array<string>(runs[k + 1] ?? 0).fill(legend[code] ?? '') : [],
    );
    const haies = cells.flatMap((name, i) => (name === 'lisiere' ? [relief.natures[i]] : []));
    expect(haies.length).toBeGreaterThan(0);
    expect(haies.filter((n) => n === 'talus' || n === 'mur')).toEqual([]);
  });

  it('un nom de fichier mal écrit dans dehors/, une valeur hors bornes', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'duo-etages-'));
    try {
      cpSync(dossierGabarit(), dir, { recursive: true });
      expect(lirePlan(dir).etages).toBeUndefined();
      // Les incohérences voulues, que seul `pnpm coherence` lit, ont leur place dans le dossier.
      writeFileSync(path.join(dir, 'dehors', 'exceptions.json'), '{}');
      expect(lirePlan(dir).etages).toBeUndefined();
      writeFileSync(path.join(dir, 'dehors', 'etage.json'), '{}');
      expect(() => lirePlan(dir)).toThrow(/dehors\/etage\.json: fichier inconnu/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    const dit = (edit: object): string =>
      v
        .safeParse(EtagesSchema, { ...combe, ...edit })
        .issues?.map((i) => i.message)
        .join() ?? '';
    expect(dit({ talus: { ...combe.talus, pente: 2 } })).toBe('2: entre 0.2 et 0.7 attendu');
    expect(dit({ murs: [{ ...combe.murs[0], pts: [[0, 0]] }] })).toBe('deux points au moins');
  });

  it('la cohérence juge le plan avec ses bâtiments, et dit ses erreurs même en JSON', () => {
    expect(erreursHorsJson([], direEtages(combe, W, H, batiments))).toEqual([]);
    const sansMurs = direEtages({ ...combe, murs: [] }, W, H, batiments);
    const haute = { dit: 'pente', valeur: 9, sens: 'max', seuil: 6, tenu: false } as const;
    const [voie, mur] = erreursHorsJson([haute], sansMurs);
    expect(voie).toMatch(/^ERREUR {2}voies en hauteur: /);
    expect(mur).toMatch(/^ERREUR {2}relief en étages: .*sans mur déclaré/);
  });

  it('le gabarit commenté passe tel quel', () => {
    const file = path.join(dossierGabarit(), 'etages.jsonc');
    const text = readFileSync(file, 'utf8').replace(/^\s*\/\/.*$/gm, '');
    const gabarit = v.parse(EtagesSchema, JSON.parse(text));
    expect(calculerEtages(gabarit, 64, 40).fautes).toEqual([]);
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
