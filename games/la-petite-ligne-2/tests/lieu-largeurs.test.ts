// Un passage plus large qu'une case, contrôlé des deux côtés par la chaîne du plan (KD04, KD05), et
// un « plein » qui ne voudrait rien dire (KD06). Sur la grotte du gabarit, dans le plan vide du studio.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fabriquer } from '../outils/lieu/chaine';
import { fautesLargeurs } from '../outils/lieu/largeurs';
import { ErreurPlan, type PlanSource } from '../outils/lieu/schema';
import { chargerContexte, dossierGabarit, lirePlan } from '../outils/lieu/source';

type Pt = [number, number];
interface Plan {
  lieu: { interieurs: string[] };
  zones: { zones: Record<string, { nom: string; acte: number; couleur: string; poly: Pt[] }> };
  sols: { par_zone: Record<string, string> };
  chemins: {
    noeuds: Record<string, { x: number; y: number }>;
    aretes: { a: string; b: string; verrou: string | null }[];
    verrous: Record<string, unknown>;
  };
  interieurs: Record<string, { cloisons: unknown[]; passages: { largeur?: number }[] }>;
}

/** Le versant est coupé par un mur: hors de la zone à l'ouest de x 44, sauf une bouche. */
function grotte(poly: Pt[], edit: (p: Plan) => void = () => undefined): PlanSource {
  const p = structuredClone(lirePlan(dossierGabarit())) as unknown as Plan;
  const g = JSON.parse(
    readFileSync(
      new URL('../donnees-src/_gabarits/plan/passage.jsonc', import.meta.url),
      'utf8',
    ).replace(/^\s*\/\/.*$/gm, ''),
  ) as {
    noeuds: Plan['chemins']['noeuds'];
    aretes: Plan['chemins']['aretes'];
    interieur: Plan['interieurs'][string];
  };
  Object.assign(p.chemins.noeuds, g.noeuds);
  p.chemins.aretes.push(...g.aretes);
  p.lieu.interieurs.push('grotte');
  p.interieurs.grotte = g.interieur;
  p.zones.zones = { bourg: { nom: 'Le bourg', acte: 1, couleur: '#E9D9A8', poly } };
  edit(p);
  p.sols.par_zone = { bourg: 'herbe-rase' };
  return p as unknown as PlanSource;
}
async function erreurs(plan: PlanSource): Promise<string> {
  try {
    return (await fabriquer(plan, chargerContexte('aubrune'))).rapport.erreurs.join('\n');
  } catch (e) {
    if (e instanceof ErreurPlan) return e.fautes.join('\n');
    throw e;
  }
}
/** Le bourg, avec une butte pleine de x 40 à 44 et de y `haut` à `bas`, ouverte sur l'est. */
const butte = (haut: number, bas: number): Pt[] => [
  [0, 0],
  [64, 0],
  [64, 48],
  [42, 48],
  [42, bas],
  [44, bas],
  [44, haut],
  [40, haut],
  [40, 48],
  [0, 48],
];
const large = (p: Plan): void => {
  const est = p.interieurs.grotte?.passages[1];
  if (est !== undefined) est.largeur = 4.6;
};

describe('largeur d’un passage, par la chaîne du plan', () => {
  it('KD04: dehors aussi, le passage tient dans le mur qui le porte', async () => {
    expect(await erreurs(grotte(butte(20, 30), large))).toBe('');
    // Trois mètres de butte (y 23 à 26) pour une bouche de 4,6 m.
    expect(await erreurs(grotte(butte(23, 26), large))).toMatch(
      /passage-grotte-est.*4,6 m.*plus que le mur/,
    );
  });
});

describe('les seuils, sur la grille', () => {
  /** Un mur plein de y 0 à 9 sur x 0 à 3, la porte à l'est contre lui. */
  const carte = (
    portes: Record<string, { x: number; y: number; facing: 0 | 1 | 2 | 3; width?: number }>,
    ...blocs: { x: number; y: number; w: number; h: number }[]
  ): string[] =>
    fautesLargeurs('carte', {
      width: 12,
      height: 10,
      blocked: [{ x: 0, y: 0, w: 4, h: 10 }, ...blocs],
      doors: portes,
    });
  const bouche = { x: 4.5, y: 4.5, facing: 1, width: 3 } as const;

  it('KD05: devant une bouche large, rien ne barre', () => {
    expect(carte({ bouche })).toEqual([]);
    // Un rocher sur une case entière de l'ouverture.
    expect(carte({ bouche }, { x: 4, y: 3, w: 1, h: 1 })).toEqual([
      expect.stringMatching(/bouche.*barr/),
    ]);
    // À côté de l'ouverture, un mur ne gêne pas.
    expect(carte({ bouche }, { x: 4, y: 1, w: 1, h: 2 })).toEqual([]);
  });

  it('KD05: une porte voisine ne s’ouvre pas dans l’ouverture', () => {
    const voisine = { x: 4.5, y: 5.5, facing: 1 } as const;
    expect(carte({ bouche, voisine })).toEqual([expect.stringMatching(/bouche.*voisine/)]);
    expect(carte({ bouche, voisine: { ...voisine, y: 7.5 } })).toEqual([]);
  });

  it('une porte ordinaire ou une trappe au sol ne se mesure pas', () => {
    expect(carte({ porte: { x: 4.5, y: 9.5, facing: 1 } })).toEqual([]);
    expect(carte({ trappe: { x: 8.5, y: 5.5, facing: 1, width: 3 } })).toEqual([]);
  });
});

describe('« plein » d’un pied de verrou', () => {
  it('KD06: sans modèle à lui, le pied s’efface quand même: refusé', async () => {
    const pied = (champs: object): PlanSource =>
      grotte(butte(20, 30), (p) => {
        const arete = p.chemins.aretes.find((a) => a.b === 'versant-ouest');
        if (arete !== undefined) arete.verrou = 'V';
        p.chemins.verrous.V = {
          acte: 1,
          x: 30,
          y: 24,
          obstacle: 'une barrière',
          leve: 'à l’acte 1',
          objet: 'barrière',
          modele: 'forest-barrier',
          emprise: { largeur: 3, profondeur: 1 },
          pas_encore: 'La barrière est fermée. Pas encore.',
          efface: 'on passe dessous',
          pieds: [{ arete: ['quai', 'versant-ouest'], raison: 'un pied', ...champs }],
        };
      });
    expect(await erreurs(pied({ plein: 'plus bas que les épaules' }))).toMatch(
      /pied « quai - versant-ouest ».*« plein ».*« modele »/,
    );
    expect(await erreurs(pied({}))).not.toMatch(/« plein »/);
  });
});
