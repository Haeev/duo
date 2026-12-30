// Le simulateur de circulation, deux heures de pointe, avec chaque façon de gêner les voitures.
import { describe, expect, it } from 'vitest';
import type { Sorte } from '../../outils/circulation-sim/joueurs';
import { simuler } from '../../outils/circulation-sim/simuler';

describe('simulateur de circulation, deux joueurs sur les files', () => {
  it.each(['plantes', 'relais', 'marchent', 'parlent'] as const)(
    '%s: la route se libère toujours, sans toucher personne',
    async (joueurs) => {
      const r = await simuler({ jours: 1, heures: [8], de: 440, duree: 120, joueurs });
      expect([r.contacts, r.contactsJoueur, r.boucles, r.traverses]).toEqual([0, 0, 0, 0]);
      expect(r.depasse.duree).toBeLessThan(60);
      expect(r.minuteSonnettes).toBeLessThanOrEqual(3);
    },
    300_000,
  );

  it.each([7, 23, 101])(
    'marchent, 24 heures, foule %i: aucune attente de plus de 45 s',
    async (graine) => {
      const r = await simuler({ jours: 1, heures: [8], joueurs: 'marchent', graine });
      expect(r.attentes).toEqual([]);
      expect([r.contacts, r.contactsJoueur, r.boucles, r.traverses]).toEqual([0, 0, 0, 0]);
      expect(r.depasse.duree).toBeLessThan(60);
    },
    300_000,
  );

  it('occupés et restés sur la file, 24 heures: jamais touchés', async () => {
    const r = await simuler({ jours: 1, heures: [8], joueurs: 'occupes' });
    expect(r.attentes).toEqual([]);
    expect([r.contacts, r.contactsJoueur, r.pousse, r.traverses]).toEqual([0, 0, 0, 0]);
  }, 300_000);

  // La foule 14: une voiture y perdait son rang à chaque passage du joueur, et attendait 122 s.
  it('marchent, 24 heures, foule 14: aucune attente de plus d’une minute', async () => {
    const r = await simuler({ jours: 1, heures: [8], joueurs: 'marchent', graine: 14 });
    expect(r.attentePire).toBeLessThan(60);
    expect([r.contacts, r.contactsJoueur, r.boucles, r.traverses]).toEqual([0, 0, 0, 0]);
    expect(r.depasse.duree).toBeLessThan(60);
  }, 300_000);

  const deuxJours = async (joueurs: Sorte, graine: number): Promise<void> => {
    const r = await simuler({ jours: 2, heures: [8], joueurs, graine });
    expect([r.contacts, r.contactsJoueur, r.boucles, r.traverses]).toEqual([0, 0, 0, 0]);
    expect(r.attentes).toEqual([]);
    expect(r.depasse.duree).toBeLessThan(60);
  };
  it.each([
    ...(['plantes', 'relais'] as const).flatMap((s) => [7, 101, 202].map((g) => [s, g] as const)),
    ...(['marchent', 'occupes'] as const).flatMap((s) => [7, 101].map((g) => [s, g] as const)),
  ])('%s, deux jours, foule %i: 45 s au plus, route libre en moins de 60 s', deuxJours, 600_000);

  // Pas encore tenu (README du simulateur): ceux-ci rougiront le jour où ils tiendront.
  it.fails.each([
    ['marchent', 202],
    ['occupes', 202],
  ] as const)('%s, deux jours, foule %i', deuxJours, 600_000);

  it('foule 202, deux jours: ce qui dépasse n’est jamais un contact', async () => {
    for (const joueurs of ['marchent', 'occupes'] as const) {
      const r = await simuler({ jours: 2, heures: [8], joueurs, graine: 202 });
      expect([r.contacts, r.contactsJoueur, r.boucles, r.traverses], joueurs).toEqual([0, 0, 0, 0]);
      expect(r.attentePire, joueurs).toBeLessThan(60);
    }
  }, 900_000);
});
