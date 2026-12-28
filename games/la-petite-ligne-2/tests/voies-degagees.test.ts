// Rien sur les rails: un meuble ou un arbre posé sur l'emprise d'une voie (train ou tram) fait
// refuser le plan, sauf ce qui fait partie de la voie (`donnees-src/pose/voies.json`).
import { describe, expect, it } from 'vitest';
import { ErreurPlan, type PlanSource } from '../outils/lieu/schema';
import { chargerContexte, dossierPlan, lirePlan } from '../outils/lieu/source';
import { validerPlan } from '../outils/lieu/valider';

const LIEU = 'hautefonte';
const plan = lirePlan(dossierPlan(LIEU));
const ctx = chargerContexte(LIEU);

function fautes(src: PlanSource): string[] {
  try {
    validerPlan(src, ctx);
    return [];
  } catch (error) {
    if (error instanceof ErreurPlan) return [...error.fautes];
    throw error;
  }
}

/** Le plan avec un meuble d'essai de plus. */
function avec(type: string, x: number, y: number, rotation: 0 | 1 = 0): PlanSource {
  const essai = { id: 'essai-voie', type, x, y, rotation, pourquoi: 'essai du test', acte: 1 };
  return { ...plan, mobilier: { ...plan.mobilier, meubles: [...plan.mobilier.meubles, essai] } };
}

describe('voies dégagées', () => {
  it('les plans livrés n’ont rien sur leurs voies', () => {
    expect(fautes(plan)).toEqual([]);
    const aubrune = lirePlan(dossierPlan('aubrune'));
    expect(() => {
      validerPlan(aubrune, chargerContexte('aubrune'));
    }).not.toThrow();
  });

  it('une caisse sur la Ceinture est refusée, avec sa voie et la distance à tenir', () => {
    const [faute, ...reste] = fautes(avec('caisse', 206.5, 470.5));
    expect(reste).toEqual([]);
    expect(faute).toMatch(/essai-voie.*tram-ceinture-sud.*1,3/);
  });

  it('l’emprise compte la taille et le sens du meuble: un fiacre en travers mord, le long non', () => {
    expect(fautes(avec('fiacre', 203.5, 440))).toEqual([]);
    expect(fautes(avec('fiacre', 203.5, 440, 1)).join()).toMatch(/tram-ceinture/);
  });

  it('une voie de train demande plus large; ce qui fait partie de la voie y a sa place', () => {
    const voie = plan.eauRail.rails.find((r) => r.id === 'voie-9');
    const [x, y] = voie?.pts[1] ?? [0, 0];
    expect(fautes(avec('caisse', x, y + 1.9)).join()).toMatch(/essai-voie.*1,5/);
    expect(fautes(avec('butoir-de-voie', x, y))).toEqual([]);
  });
});
