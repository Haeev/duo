// Le simulateur de circulation (`outils/circulation-sim/`), sur une pointe du matin raccourcie: les
// règles de l'amendement de l'ADR 0026 tiennent avec la vraie foule. Les journées: `pnpm circulation`.
import { describe, expect, it } from 'vitest';
import { CADRES } from '../outils/circulation-sim/cadres';
import { obstacles } from '../outils/circulation-sim/gabarit';
import { lirePlanDesTours, preparer } from '../outils/circulation-sim/plan';
import { charger, simuler } from '../outils/circulation-sim/simuler';

// 7 h 40 à 8 h 30: les voitures partent de leur place de repos, comme après un chargement.
const pointe = { jours: 1, heures: [8], de: 460, duree: 50 } as const;

describe('simulateur de circulation', () => {
  it('rien de posé dans le gabarit d’une voiture, le long de chaque file', async () => {
    const plan = lirePlanDesTours();
    // Les véhicules immobiles que le plan retire au branchement ne comptent pas.
    const genants = obstacles(await charger(), preparer(plan)).filter(
      (o) => !plan.aLever.includes(o.id),
    );
    expect(genants.map((o) => `${o.id}, tour ${o.tour}: ${o.libre.toFixed(2)} m`)).toEqual([]);
  }, 30_000);

  it('à la pointe, personne ne se bloque ni ne se touche, et la foule n’attend pas longtemps', async () => {
    const r = await simuler({ ...pointe, joueurs: 'aucun' });
    const [huit] = r.fenetres;
    if (huit === undefined) throw new Error('fenêtre absente');
    expect(r.attentes).toEqual([]);
    expect([r.contacts, r.boucles, r.traversesArret]).toEqual([0, 0, 0]);
    expect(r.traverses).toBeLessThan(1);
    expect(r.attentePassant).toBeLessThan(18);
    expect(r.minuteSonnettes).toBeLessThanOrEqual(3);
    // La mesure voit bien quelque chose: des gens au bord, des voitures et des trams dans le cadre.
    expect(huit.amas.coin).toBeGreaterThan(3);
    const boulevard = huit.vues[CADRES.findIndex((c) => c.nom === 'boulevard')];
    expect(boulevard?.voiture).toBeGreaterThan(0);
    expect(boulevard?.roule).toBeGreaterThan(boulevard?.voiture ?? Infinity);
  }, 90_000);

  // Les autres façons de gêner (`marchent`, `parlent`) et les journées: `pnpm circulation`.
  it.each(['plantes', 'relais'] as const)(
    'deux joueurs sur les files (%s): la route se libère toujours, sans toucher personne',
    async (joueurs) => {
      const r = await simuler({ ...pointe, duree: 25, joueurs });
      expect([r.contacts, r.boucles]).toEqual([0, 0]);
      expect(r.depasse.duree).toBeLessThan(120);
      expect(r.minuteSonnettes).toBeLessThanOrEqual(3);
    },
    90_000,
  );
});
