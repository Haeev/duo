// Se croiser dans la rue: un meuble plein laisse 2 m à son trottoir, un passage piéton reste libre,
// et un mur que l'on touche se voit (`outils/lieu/rues.ts`, `donnees-src/pose/rues.json`).
import { describe, expect, it } from 'vitest';
import { fabriquer } from '../outils/lieu/chaine';
import type { PlanSource } from '../outils/lieu/schema';
import { chargerContexte, dossierPlan, lirePlan } from '../outils/lieu/source';

const LIEU = 'hautefonte';
const plan = lirePlan(dossierPlan(LIEU));
const ctx = chargerContexte(LIEU);

async function erreurs(src: PlanSource): Promise<string> {
  return (await fabriquer(src, ctx, undefined, { brut: true })).rapport.erreurs.join('\n');
}
function meubles(edit: (liste: PlanSource['mobilier']['meubles']) => typeof liste): PlanSource {
  return { ...plan, mobilier: { ...plan.mobilier, meubles: edit(plan.mobilier.meubles) } };
}
const avec = (type: string, x: number, y: number): PlanSource =>
  meubles((liste) => [
    ...liste,
    { id: 'essai-rue', type, x, y, rotation: 0, pourquoi: 'essai du test', acte: 1 },
  ]);

describe('rues dégagées', () => {
  it('les deux plans livrés passent', async () => {
    expect(await erreurs(plan)).toBe('');
    const aubrune = await fabriquer(
      lirePlan(dossierPlan('aubrune')),
      chargerContexte('aubrune'),
      undefined,
      { brut: true },
    );
    expect(aubrune.rapport.erreurs).toEqual([]);
  });

  it('au milieu d’un trottoir de 3 m, une caisse est refusée; contre la façade, non', async () => {
    expect(await erreurs(avec('caisse', 52.5, 386.5))).toMatch(/essai-rue.*que 1 m d'affilée/);
    expect(await erreurs(avec('caisse', 53.5, 386.5))).toBe('');
    // Ce qui ne bloque pas (un candélabre au bord de la bordure) ne compte pas.
    expect(await erreurs(avec('candelabre', 52.5, 386.5))).toBe('');
  });

  it('rien de plein sur un passage piéton, refuge compris', async () => {
    expect(await erreurs(avec('caisse', 94.5, 418))).toMatch(/essai-rue.*passage piéton/);
    expect(await erreurs(avec('brasero', 95.5, 420))).toMatch(/essai-rue.*passage piéton/);
  });

  it('un mur que l’on touche se voit: sans sa grille, le portail du tram est refusé', async () => {
    const sans = (id: string): PlanSource => meubles((liste) => liste.filter((m) => m.id !== id));
    expect(await erreurs(sans('ville-portail-grille'))).toMatch(/lisière repeintes.*\(204; 449\)/);
    expect(await erreurs(sans('ville-palissade-est-358'))).toMatch(/lisière repeintes/);
  });

  it('une exception qui ne couvre plus rien est dite', async () => {
    expect(
      await erreurs(meubles((liste) => liste.filter((m) => m.id !== 'ville-portail-avis'))),
    ).toMatch(/exception « ville-portail-avis » sans meuble/);
  });

  it('ce qui se dit devant sa vitrine ou contre une façade a un mur à moins de 1,6 m', () => {
    const walls = plan.batiments.batiments.filter((b) => b.porte !== null).map((b) => b.rect);
    const loin = plan.mobilier.meubles.filter(
      (m) =>
        /devant sa vitrine|adossée? à la façade|contre (la|sa) façade(?!, il était)/.test(
          m.pourquoi,
        ) &&
        !walls.some(([x, y, w, h]) => {
          const [dx, dy] = [Math.max(x - m.x, 0, m.x - x - w), Math.max(y - m.y, 0, m.y - y - h)];
          return Math.hypot(dx, dy) <= 1.6;
        }),
    );
    expect(loin.map((m) => m.id)).toEqual([]);
  });

  it('un réverbère semé reste à 9 m de tout candélabre', () => {
    const lampes = plan.mobilier.meubles.filter((m) => m.type === 'candelabre');
    const doubles = plan.mobilier.meubles.filter(
      (m) =>
        m.id.startsWith('reverbere-rue-') &&
        lampes.some((l) => Math.hypot(l.x - m.x, l.y - m.y) < 9),
    );
    expect(doubles.map((m) => m.id)).toEqual([]);
  });
});
