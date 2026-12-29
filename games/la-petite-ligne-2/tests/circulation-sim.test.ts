// Le simulateur de circulation (`outils/circulation-sim/`), sur une pointe du matin raccourcie: les
// règles de l'amendement de l'ADR 0026 tiennent avec la vraie foule. Les journées: `pnpm circulation`.
import { describe, expect, it } from 'vitest';
import { obstacles } from '../outils/circulation-sim/gabarit';
import { lirePlanDesTours, preparer } from '../outils/circulation-sim/plan';
import { charger, simuler } from '../outils/circulation-sim/simuler';

const pointe = { jours: 1, heures: [8], de: 430, a: 540 } as const;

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
    const releve = await simuler({ ...pointe, joueurs: 'aucun' });
    const [huit] = releve.fenetres;
    if (huit === undefined) throw new Error('fenêtre absente');
    expect(huit.enService).toBeGreaterThan(huit.secondes * 6);
    expect(releve.blocages).toEqual([]);
    expect(releve.chevauchements).toBe(0);
    expect(huit.arret.duree).toBeLessThan(30);
    expect(huit.attentePassant).toBeLessThan(18);
    expect(huit.amas.nombre).toBeGreaterThan(5);
  }, 60_000);

  it('deux joueurs plantés sur les files n’arrêtent pas la ville', async () => {
    const releve = await simuler({ ...pointe, joueurs: 'plantes' });
    expect(releve.chevauchements).toBe(0);
    expect(releve.fenetres[0]?.arret.duree ?? Infinity).toBeLessThan(60);
  }, 60_000);

  it('deux joueurs en dialogue sur les files ne sont pas touchés, et eux seuls font attendre', async () => {
    const releve = await simuler({ ...pointe, joueurs: 'occupes' });
    expect(releve.chevauchements).toBe(0);
    expect(releve.blocages).toEqual([]);
  }, 60_000);
});
