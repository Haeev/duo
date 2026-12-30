// Le simulateur de circulation (`outils/circulation-sim/`), sur une pointe du matin raccourcie: les
// règles de l'amendement de l'ADR 0026 tiennent avec la vraie foule. Les journées: `pnpm circulation`.
import { describe, expect, it } from 'vitest';
import { CADRES } from '../outils/circulation-sim/cadres';
import { obstacles } from '../outils/circulation-sim/gabarit';
import { lirePlanDesTours, preparer } from '../outils/circulation-sim/plan';
import { charger, simuler } from '../outils/circulation-sim/simuler';

// 7 h 10 à 9 h: les voitures partent de leur place de repos, comme après un chargement.
const pointe = { jours: 1, heures: [8], de: 430, duree: 110 } as const;

describe('simulateur de circulation', () => {
  it('rien de posé dans le gabarit d’une voiture, le long de chaque file', async () => {
    const plan = lirePlanDesTours();
    // Les véhicules immobiles que le plan retire au branchement ne comptent pas.
    const genants = obstacles(await charger(), preparer(plan)).filter(
      (o) => !plan.aLever.includes(o.id),
    );
    expect(genants.map((o) => `${o.id}, tour ${o.tour}: ${o.libre.toFixed(2)} m`)).toEqual([]);
  });

  it('à la pointe, personne ne se bloque ni ne se touche, et la foule n’attend pas longtemps', async () => {
    const r = await simuler({ ...pointe, joueurs: 'aucun' });
    const [huit] = r.fenetres;
    if (huit === undefined) throw new Error('fenêtre absente');
    expect(huit.enService).toBeGreaterThan(huit.secondes * 6);
    expect(r.attentes).toEqual([]);
    expect([r.contacts, r.boucles, r.traverses, r.traversesArret]).toEqual([0, 0, 0, 0]);
    expect(huit.arret.duree).toBeLessThan(30);
    expect(r.attentePassant).toBeLessThan(18);
    expect(r.minuteSonnettes).toBeLessThanOrEqual(3);
    // La mesure voit bien quelque chose: des gens au bord, des voitures et des trams dans le cadre.
    expect(huit.amas.nombre).toBeGreaterThan(5);
    expect(huit.amas.coin).toBeGreaterThan(3);
    const boulevard = huit.vues[CADRES.findIndex((c) => c.nom === 'boulevard')];
    expect(boulevard?.voiture).toBeGreaterThan(0);
    expect(boulevard?.roule).toBeGreaterThan(boulevard?.voiture ?? Infinity);
  });

  // Les autres façons de gêner et les journées entières: `pnpm circulation`, `tests/longues/`.
  it.each(['plantes', 'parlent'] as const)(
    'deux joueurs sur les files (%s) n’arrêtent pas la ville et ne sont pas touchés',
    async (joueurs) => {
      const r = await simuler({ ...pointe, joueurs });
      expect(r.attentes).toEqual([]);
      expect([r.contacts, r.contactsJoueur, r.boucles]).toEqual([0, 0, 0]);
      expect(r.fenetres[0]?.arret.duree ?? Infinity).toBeLessThan(60);
      expect(r.depasse.duree).toBeLessThan(60);
      expect(r.minuteSonnettes).toBeLessThanOrEqual(3);
    },
    60_000,
  );

  it('l’heure figée par une scène, ou qui file: personne n’est traversé, et la ville repart', async () => {
    for (const cas of ['fige', 'file'] as const) {
      const r = await simuler({
        jours: 1,
        heures: [18],
        de: 1050,
        duree: 60,
        joueurs: 'aucun',
        cas,
      });
      expect(r.attentes, cas).toEqual([]);
      expect([r.contacts, r.boucles, r.traverses, r.traversesArret], cas).toEqual([0, 0, 0, 0]);
    }
  }, 60_000);
});
