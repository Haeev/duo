// Voies en hauteur d'Hautefonte (rampe et viaduc du tram, plan.md 4.6): pente, gabarit des trains,
// passage à pied sous le viaduc et sous une arche, passage autour des piles.
import { describe, expect, it } from 'vitest';
import type { PlanSource } from '../outils/lieu/schema';
import { chargerContexte, chargerVoies, dossierPlan, lirePlan } from '../outils/lieu/source';
import { validerPlan } from '../outils/lieu/valider';
import { fautesVoiesHautes, mesurerVoiesHautes } from '../outils/lieu/voies-hautes';

const plan = lirePlan(dossierPlan('hautefonte'));
const regles = chargerVoies()?.hauteurs;
if (regles === undefined) throw new Error('hauteurs absentes de voies.json');
type Hautes = NonNullable<PlanSource['eauRail']['voies_hautes']>;

function hautesDuPlan(): Hautes {
  const hautes = plan.eauRail.voies_hautes;
  if (hautes === undefined) throw new Error('voies en hauteur absentes');
  return hautes;
}

/** Les fautes du plan, ses voies en hauteur modifiées. */
function avec(change: (hautes: Hautes) => Hautes): string[] {
  const hautes = plan.eauRail.voies_hautes;
  if (hautes === undefined || regles === undefined) throw new Error('voies en hauteur absentes');
  return fautesVoiesHautes(
    { ...plan, eauRail: { ...plan.eauRail, voies_hautes: change(structuredClone(hautes)) } },
    regles,
  );
}

describe('voies en hauteur', () => {
  it('le plan livré tient toutes ses hauteurs, les trois piles comprises', () => {
    const mesures = mesurerVoiesHautes(plan, regles);
    expect(mesures.filter((m) => !m.tenu)).toEqual([]);
    const dits = mesures.map((m) => m.dit).join('\n');
    for (const quoi of ['pile-quai-9', 'pile-quai-7-8', 'pile-quai-5-6'])
      expect(dits).toContain(quoi);
    expect(dits).toContain('voie 9');
    expect(fautesVoiesHautes(plan, regles)).toEqual([]);
  });

  it('une arche trop basse, une pile trop près du bord et une rampe trop raide se disent', () => {
    // Le plan n'a pas d'arche; en ajouter une la fait contrôler.
    const arche = (cle: number, y = 317.9): string[] =>
      avec((h) => ({
        ...h,
        arches: [{ id: 'essai', rect: [200, y, 8, 2.5], cle, raison: 'essai' }],
      }));
    expect(arche(2.6)).toEqual([]);
    expect(arche(2)).toEqual([
      expect.stringMatching(/hauteur libre à pied: 2,00 \(au moins 2,20\)/),
    ]);
    expect(arche(2.6, 340)).toEqual([expect.stringMatching(/maçonnerie/)]);
    expect(
      avec((h) => ({
        ...h,
        piles: h.piles.map((p) => (p.id === 'pile-quai-5-6' ? { ...p, y: p.y + 0.8 } : p)),
      })),
    ).toEqual([expect.stringMatching(/pile-quai-5-6.*0,800 \(au moins 1,60\)/)]);
    const raide = avec((h) => ({
      ...h,
      voies: h.voies.map((v) => ({ ...v, pts: v.pts.map(([x, y, z]) => [x, y, z * 1.2]) })),
    }));
    expect(raide.filter((f) => f.includes('pente'))).toHaveLength(2);
  });

  it('une voie en hauteur part du bout de sa voie noyée', () => {
    const [faute] = avec((h) => ({
      ...h,
      voies: h.voies.map((v) => ({ ...v, suite_de: 'tram-depot' })),
    }));
    expect(faute).toMatch(/ne part pas du bout/);
  });

  it('la largeur du tablier compte: un quai sous son bord, pas sous le rail, est mesuré', () => {
    const sous = (demi: number): number =>
      mesurerVoiesHautes(
        {
          ...plan,
          batiments: {
            ...plan.batiments,
            // Un quai étroit, 1,2 m à l’est de la voie est, le long de la rampe.
            batiments: plan.batiments.batiments
              .filter((b) => b.id === 'quai-9')
              .map((b) => ({ ...b, rect: [207.2, 340, 0.9, 4] as const })),
          },
          eauRail: {
            ...plan.eauRail,
            voies_hautes: { ...hautesDuPlan(), demi_largeur: demi },
          },
        },
        regles,
      ).filter((m) => m.dit.startsWith('sous le tablier')).length;
    expect(sous(4)).toBe(1);
    expect(sous(1)).toBe(0);
  });

  it('`pnpm lieu` refuse un plan dont la rampe ne tient pas', () => {
    const ctx = chargerContexte('hautefonte');
    expect(() => {
      validerPlan(plan, ctx);
    }).not.toThrow();
    const hautes = hautesDuPlan();
    const fautif: PlanSource = {
      ...plan,
      eauRail: {
        ...plan.eauRail,
        voies_hautes: {
          ...hautes,
          voies: hautes.voies.map((v) => ({
            ...v,
            pts: v.pts.map(([x, y, z]) => [x, y, z * 0.8] as [number, number, number]),
          })),
        },
      },
    };
    expect(() => {
      validerPlan(fautif, ctx);
    }).toThrow(/rail au-dessus/);
  });
});
