// Ce que l'outil du plan exporte pour le rendu des grands lieux (plan version 3): la nature des
// parcelles dans le terrain, les tracés des voies ferrées, la nature des repères.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { decodeTerrain } from '../src/donnees/carte';
import { MapSchema } from '../src/donnees/schemas/lieu';
import { CheminsSchema } from '../outils/lieu/schema';
import { planToMap } from '../outils/plan-vers-lieu';

const PLAN = fileURLToPath(new URL('../donnees/lieux/aubrune/plan.json', import.meta.url));
const plan = JSON.parse(readFileSync(PLAN, 'utf8')) as Record<string, unknown>;
const map = v.parse(
  MapSchema,
  JSON.parse(JSON.stringify(planToMap(plan, { place: 'aubrune', annex: 48 }).map)),
);

/** Nature du terrain sous (x, y). */
function groundAt(x: number, y: number): string | undefined {
  const cells = decodeTerrain(map);
  return map.terrain?.legend[cells?.[Math.floor(y) * map.width + Math.floor(x)] ?? 0];
}

describe('plan vers lieu: ce que le rendu lit', () => {
  it('les parcelles portent leur nature, ajoutée au bout de la légende', () => {
    const legend = map.terrain?.legend ?? [];
    expect(legend.slice(0, 3)).toEqual(['hors-jeu', 'herbe', 'champ']);
    for (const name of ['place', 'cimetiere', 'pre', 'labour', 'cour', 'potager'])
      expect(legend.indexOf(name), name).toBeGreaterThanOrEqual(14);
    // Le cimetière, les champs des Delmas, la pâture: plus aucune parcelle en `champ`.
    expect(groundAt(286, 72)).toBe('cimetiere');
    expect(groundAt(240, 176)).toBe('labour');
    expect(groundAt(160, 168)).toBe('pre');
    expect(decodeTerrain(map)?.includes(legend.indexOf('champ'))).toBe(false);
  });

  it('les voies ferrées sont tracées, voies de garage et ligne de l’ouest comprises', () => {
    const rails = map.rails ?? [];
    expect(rails.map((r) => r.id)).toEqual(['ligne', 'ligne-tunnel', 'garage', 'remise']);
    const ligne = rails.find((r) => r.id === 'ligne');
    expect(ligne?.points[0]).toEqual([0, 97.5]);
    expect(rails.find((r) => r.id === 'ligne-tunnel')?.tunnel).toBe(true);
    expect(rails.find((r) => r.id === 'garage')?.points.length).toBeGreaterThanOrEqual(2);
  });

  it('chaque repère dit ce qu’il est: le Vieux Chêne est un arbre, le clocher un clocher', () => {
    const marks = map.landmarks ?? {};
    expect(marks['vieux-chene']?.kind).toBe('arbre');
    expect(marks['gros-noyer']?.kind).toBe('arbre');
    expect(marks.clocher?.kind).toBe('clocher');
    expect(Object.values(marks).every((m) => m.kind !== undefined)).toBe(true);
  });

  it('un plan sans nature ni rail garde l’ancien export', () => {
    const bare = structuredClone(plan) as {
      parcelles: { nature?: string }[];
      reperes: { nature?: string }[];
      rails: unknown[];
    };
    for (const p of bare.parcelles) delete p.nature;
    for (const r of bare.reperes) delete r.nature;
    bare.rails = [];
    const old = planToMap(bare, { place: 'aubrune', annex: 48 }).map as {
      terrain: { legend: string[] };
      rails: unknown[];
    };
    expect(old.terrain.legend).toHaveLength(14);
    expect(old.rails).toEqual([]);
  });
});

describe('plan vers lieu: largeur des rues et habillage des lisières', () => {
  interface Edge {
    a: string;
    b: string;
    largeur?: number;
    trottoir?: number;
    peint?: boolean;
  }
  interface Dressed {
    aretes: Edge[];
    rails: { pts: [number, number][]; noyee?: boolean }[];
    habillages_rendus?: string[];
  }
  const untouched = (): void => undefined;

  function converted(edit: (copy: Dressed) => void): ReturnType<typeof legendAndCells> {
    const copy = structuredClone(plan) as unknown as Dressed;
    edit(copy);
    return legendAndCells(planToMap(copy, { place: 'aubrune', annex: 48 }).map);
  }
  function legendAndCells(raw: unknown): {
    legend: string[];
    at: (x: number, y: number) => string | undefined;
  } {
    const parsed = v.parse(MapSchema, JSON.parse(JSON.stringify(raw)));
    const cells = decodeTerrain(parsed);
    const legend = parsed.terrain?.legend ?? [];
    return {
      legend,
      at: (x, y) => legend[cells?.[Math.floor(y) * parsed.width + Math.floor(x)] ?? 0],
    };
  }
  const widen = (edit: Partial<Edge>) => (copy: Dressed) => {
    const edge = copy.aretes.find((e) => e.a === 'gr7' && e.b === 'gr8');
    if (edge === undefined) throw new Error('arête de la route absente');
    Object.assign(edge, edit);
  };

  it('une arête sans largeur garde celle de sa classe (5 m pour une route)', () => {
    const { at } = converted(untouched);
    expect(at(283.5, 108)).toBe('route');
    expect(at(283.5, 113.5)).not.toBe('route');
  });

  it('une arête peut déclarer sa largeur, avec trottoir de chaque côté', () => {
    const { at } = converted(widen({ largeur: 14, trottoir: 2 }));
    expect(at(283.5, 113.5)).toBe('route');
    expect(at(283.5, 114.5)).toBe('route');
    expect(at(283.5, 115.5)).toBe('trottoir');
    expect(at(283.5, 118.5)).not.toBe('trottoir');
  });

  it('une arête « peint: false » se marche sans changer le sol: ni chaussée ni trottoir', () => {
    const plain = converted(widen({ largeur: 14, trottoir: 2 }));
    const { at } = converted(widen({ largeur: 14, trottoir: 2, peint: false }));
    expect(plain.at(283.5, 113.5)).toBe('route');
    expect(at(283.5, 113.5)).not.toBe('route');
    expect(at(283.5, 115.5)).not.toBe('trottoir');
    const copy = structuredClone(plan) as unknown as Dressed;
    widen({ peint: false })(copy);
    const edges = v.parse(
      MapSchema,
      JSON.parse(JSON.stringify(planToMap(copy, { place: 'aubrune', annex: 48 }).map)),
    ).graph?.edges;
    expect(edges?.some((e) => e.a === 'gr7' && e.b === 'gr8')).toBe(true);
  });

  it('gabarit: la ligne à copier se relit au schéma du plan, une valeur inconnue est refusée', () => {
    const url = new URL('../donnees-src/_gabarits/plan/arete.jsonc', import.meta.url);
    const text = readFileSync(fileURLToPath(url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    const edge = JSON.parse(text) as Record<string, unknown>;
    const file = (e: unknown): unknown => ({ schema: 1, noeuds: {}, aretes: [e], verrous: {} });
    expect(v.safeParse(CheminsSchema, file(edge)).success).toBe(true);
    expect(v.safeParse(CheminsSchema, file({ ...edge, peint: 'non' })).success).toBe(false);
    // Copiée telle quelle entre deux nœuds, elle est au graphe et son chemin se voit au sol.
    const { map: raw } = planToMap(
      ((): unknown => {
        const copy = structuredClone(plan) as {
          aretes: unknown[];
          noeuds: Record<string, unknown>;
        };
        copy.noeuds['porte-exemple'] = { x: 236, y: 176, zone: 'B' };
        copy.noeuds['rue-exemple'] = { x: 244, y: 176, zone: 'B' };
        copy.aretes.push(edge);
        return copy;
      })(),
      { place: 'aubrune', annex: 48 },
    );
    const parsed = v.parse(MapSchema, JSON.parse(JSON.stringify(raw)));
    expect(parsed.graph?.edges.some((e) => e.a === 'porte-exemple')).toBe(true);
    expect(groundAt(240, 176)).toBe('labour');
    expect(legendAndCells(raw).at(240, 176)).toBe('rue');
  });

  it('une arête non peinte refuse une largeur ou un trottoir: les parcelles dessinent la rue', () => {
    const file = (e: object): unknown => ({
      schema: 1,
      noeuds: {},
      aretes: [{ a: 'a', b: 'b', classe: 'rue', nom: null, verrou: null, ...e }],
      verrous: {},
    });
    const accepted = (e: object): boolean => v.safeParse(CheminsSchema, file(e)).success;
    expect(accepted({ peint: false })).toBe(true);
    expect(accepted({ largeur: 6, trottoir: 2 })).toBe(true);
    expect(accepted({ peint: false, largeur: 6 })).toBe(false);
    expect(accepted({ peint: false, trottoir: 2 })).toBe(false);
  });

  it('une passerelle non peinte garde son tablier: on la franchit encore', () => {
    const deck = (edit: (copy: Dressed) => void): (string | undefined)[] => {
      const { at } = converted(edit);
      return Array.from({ length: 6 }, (_, k) => at(225.5 + k, 126));
    };
    const painted = deck(untouched);
    expect(painted).toContain('ouvrage');
    const bare = deck((copy) => {
      const edge = copy.aretes.find((e) => e.a === 'br_o' && e.b === 'br_e');
      if (edge === undefined) throw new Error('passerelle absente');
      edge.peint = false;
    });
    expect(bare.filter((n) => n === 'ouvrage')).toEqual(painted.filter((n) => n === 'ouvrage'));
  });

  it('une arête qui traverse un immeuble est nommée, avec les mètres dans le mur', () => {
    const ecole = (plan.batiments as { id: string; rect: number[] }[]).find(
      (b) => b.id === 'ecole',
    );
    const [x = NaN, y = NaN, w = NaN, h = NaN] = ecole?.rect ?? [];
    const report = (peint: boolean): readonly string[] => {
      const copy = structuredClone(plan) as { aretes: unknown[]; noeuds: Record<string, unknown> };
      const middle = y + h / 2;
      copy.noeuds['mur-ouest'] = { x: x - 1, y: middle, zone: 'B' };
      copy.noeuds['mur-est'] = { x: x + w + 1, y: middle, zone: 'B' };
      copy.aretes.push({
        a: 'mur-ouest',
        b: 'mur-est',
        classe: 'rue',
        nom: null,
        verrou: null,
        peint,
      });
      return planToMap(copy, { place: 'aubrune', annex: 48 }).report.blockedEdges;
    };
    expect(planToMap(plan, { place: 'aubrune', annex: 48 }).report.blockedEdges).toEqual([]);
    for (const peint of [true, false])
      expect(report(peint).join()).toMatch(/^mur-ouest - mur-est \([78]/);
  });

  it('une voie noyée court dans le sol qu’elle traverse, sans ballast', () => {
    const rail = (noyee: boolean) => (copy: Dressed) => {
      for (const r of copy.rails) r.noyee = noyee;
    };
    const { width } = v.parse(MapSchema, JSON.parse(JSON.stringify(map)));
    const ballast = (edit: (copy: Dressed) => void): number => {
      const { at } = converted(edit);
      let n = 0;
      for (let y = 0; y < 208; y++) for (let x = 0; x < width; x++) if (at(x, y) === 'voie') n++;
      return n;
    };
    // Les sols « voie » qui restent sont ceux du tunnel et des arêtes, pas du ballast.
    expect(ballast(rail(false)) - ballast(rail(true))).toBeGreaterThan(150);
  });

  it('sans trottoir demandé, la légende n’en ajoute pas', () => {
    expect(converted(widen({ largeur: 14 })).legend).not.toContain('trottoir');
    expect(converted(untouched).legend).not.toContain('trottoir');
  });

  it('un habillage déclaré rendu devient une nature de lisière; sinon la haie reste', () => {
    const base = converted(untouched);
    expect(base.legend.some((n) => n.startsWith('lisiere-'))).toBe(false);
    const dressed = converted((copy) => {
      copy.habillages_rendus = ['cloture'];
    });
    expect(dressed.legend).toContain('lisiere-cloture');
    expect(dressed.legend.slice(0, 14)).toEqual(base.legend.slice(0, 14));
  });

  it('un habillage inconnu du rendu est refusé', () => {
    expect(() =>
      converted((copy) => {
        copy.habillages_rendus = ['bois'];
      }),
    ).toThrow(/inconnu/);
  });
});
