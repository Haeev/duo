// Voies en hauteur d'Hautefonte (rampe et viaduc du tram, plan.md 4.6): pente, gabarit des trains,
// passage à pied sous l'arche et sous le viaduc, passage autour des piles.
import { describe, expect, it } from 'vitest';
import type { PlanSource } from '../outils/lieu/schema';
import { chargerVoies, dossierPlan, lirePlan } from '../outils/lieu/source';
import { fautesVoiesHautes, mesurerVoiesHautes } from '../outils/lieu/voies-hautes';

const plan = lirePlan(dossierPlan('hautefonte'));
const regles = chargerVoies()?.hauteurs;
if (regles === undefined) throw new Error('hauteurs absentes de voies.json');
type Hautes = NonNullable<PlanSource['eauRail']['voies_hautes']>;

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
  it('le plan livré tient toutes ses hauteurs, l’arche et les trois piles comprises', () => {
    const mesures = mesurerVoiesHautes(plan, regles);
    expect(mesures.filter((m) => !m.tenu)).toEqual([]);
    const dits = mesures.map((m) => m.dit).join('\n');
    for (const quoi of ['arche-de-la-rampe', 'pile-quai-9', 'pile-quai-7-8', 'pile-quai-5-6'])
      expect(dits).toContain(quoi);
    expect(dits).toContain('voie 9');
    expect(fautesVoiesHautes(plan, regles)).toEqual([]);
  });

  it('une arche trop basse, une pile trop près du bord et une rampe trop raide se disent', () => {
    expect(avec((h) => ({ ...h, arches: h.arches.map((a) => ({ ...a, cle: 2 })) }))).toEqual([
      expect.stringMatching(/hauteur libre à pied: 2,00 \(au moins 2,20\)/),
    ]);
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
});
