// Un meuble réservé au lot d'un autre lieu est refusé par le contrôle du lieu et par l'Atelier: le jeu
// livré, où ce lieu est fermé, ne chargerait pas celui qui le cite.
import { describe, expect, it } from 'vitest';
import { appliquerOperations } from '../outils/lieu/operations';
import { ErreurPlan, type PlanSource } from '../outils/lieu/schema';
import { chargerContexte, dossierPlan, lirePlan } from '../outils/lieu/source';
import { validerPlan } from '../outils/lieu/valider';

const plan = lirePlan(dossierPlan('aubrune'));
const ctx = chargerContexte('aubrune');
function fautes(run: () => unknown): readonly string[] {
  try {
    run();
  } catch (error) {
    if (error instanceof ErreurPlan) return error.fautes;
    throw error;
  }
  return [];
}
function avec(type: string, ou: string): PlanSource {
  const src = structuredClone(plan);
  const liste = ou === 'dehors' ? src.mobilier.meubles : src.interieurs[ou]?.meubles;
  const [meuble] = liste ?? [];
  if (meuble === undefined) throw new Error(`${ou}: aucun meuble`);
  Object.assign(meuble, { type });
  return src;
}

describe('meubles réservés à un autre lieu', () => {
  it('le plan livré n’en cite aucun', () => {
    expect(
      fautes(() => {
        validerPlan(plan, ctx);
      }),
    ).toEqual([]);
  });

  it.each(['dehors', 'cafe'])('%s: refusé, meuble, fichier et lot nommés', (ou) => {
    const dites = fautes(() => {
      validerPlan(avec('bidon-d-huile', ou), ctx);
    });
    expect(dites).toContainEqual(
      expect.stringMatching(/« bidon-d-huile » est réservé au lot de hautefonte/),
    );
    expect(dites.join()).toContain(ou === 'dehors' ? 'mobilier.json' : `${ou}.json`);
  });

  it('chez lui, il se pose', () => {
    const src = avec('bidon-d-huile', 'dehors');
    Object.assign(src.lieu, { id: 'hautefonte' });
    expect(
      fautes(() => {
        validerPlan(src, ctx);
      }).filter((f) => f.includes('réservé')),
    ).toEqual([]);
  });

  it('l’Atelier le refuse au moment de poser', () => {
    const pose = {
      op: 'poser',
      dans: 'dehors',
      meuble: {
        id: 'essai-bidon',
        type: 'bidon-d-huile',
        x: 352.5,
        y: 82.5,
        rotation: 0,
        pourquoi: 'essai',
        acte: 3,
      },
    } as const;
    expect(fautes(() => appliquerOperations(plan, [pose], ctx)).join()).toContain('réservé au lot');
  });
});
