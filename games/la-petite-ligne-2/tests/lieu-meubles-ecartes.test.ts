/**
 * Un meuble du plan ne disparaît plus en silence à la fabrication (constat C76 de l'audit du
 * 28 décembre 2026: le panneau de gare et la caisse de la commande, sans type, écartés alors que
 * leur modèle était livré).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { fabriquer, type Fabrication } from '../outils/lieu/chaine.ts';
import type { PlanSource } from '../outils/lieu/schema.ts';
import { chargerContexte, dossierPlan, lirePlan, type Contexte } from '../outils/lieu/source.ts';

interface Objet {
  readonly id: string;
  readonly type: string;
}

function objets(fabrication: Fabrication): Map<string, string> {
  const carte = JSON.parse(fabrication.fichiers.get('carte.json') ?? '{}') as { objects: Objet[] };
  return new Map(carte.objects.map((o) => [o.id, o.type]));
}

describe('meubles du plan écartés à la fabrication', () => {
  let plan: PlanSource;
  let ctx: Contexte;
  let fabrication: Fabrication;

  beforeAll(async () => {
    plan = lirePlan(dossierPlan('aubrune'));
    ctx = chargerContexte('aubrune');
    fabrication = await fabriquer(plan, ctx);
  });

  it('le panneau de gare, la caisse de la commande et la croix de Saint-André sont posés', () => {
    const poses = objets(fabrication);
    expect(poses.get('panneau-gare')).toBe('panneau-de-gare');
    expect(poses.get('caisse-commande')).toBe('caisse');
    expect(poses.get('croix-pn-eglise')).toBe('croix-de-saint-andre');
  });

  it('tout autre meuble du dehors est fabriqué: seuls manquent ceux dont le modèle reste à créer', () => {
    const poses = objets(fabrication);
    const absents = plan.mobilier.meubles.filter((m) => !poses.has(m.id)).map((m) => m.id);
    const annonces = [...fabrication.rapport.manquants.values()].flat();
    expect(absents.sort()).toEqual([...annonces].sort());
    // La liste ne fait que se vider: un meuble de plus ici est un meuble perdu.
    expect(absents.sort()).toEqual(['wagon-oublie']);
  });

  it('un meuble sans type dont le modèle est livré arrête la fabrication, en le nommant', async () => {
    const fautif: PlanSource = {
      ...plan,
      mobilier: {
        ...plan.mobilier,
        meubles: plan.mobilier.meubles.map((m) =>
          m.id === 'caisse-commande' ? { ...m, type: null, modele: 'crate' } : m,
        ),
      },
    };
    // Le message dit le fichier, l'élément, le modèle et le type à écrire.
    await expect(fabriquer(fautif, ctx)).rejects.toThrow(
      /dehors\/mobilier\.json: « caisse-commande »: sans type.*« crate ».*« caisse »/,
    );
  });

  it('un meuble d’intérieur au type inconnu dont le modèle est livré est refusé de même', async () => {
    const halte = plan.interieurs.halte;
    const premier = halte?.meubles[0];
    if (halte === undefined || premier === undefined) throw new Error('la halte est vide');
    const fautif: PlanSource = {
      ...plan,
      interieurs: {
        ...plan.interieurs,
        halte: {
          ...halte,
          meubles: [{ ...premier, type: 'caise', modele: 'crate' }, ...halte.meubles.slice(1)],
        },
      },
    };
    await expect(fabriquer(fautif, ctx)).rejects.toThrow(
      /interieurs\/halte\.json: .*type « caise » sans fiche.*« caisse »/,
    );
  });
});
