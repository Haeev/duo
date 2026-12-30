// Le simulateur de circulation, deux heures de pointe, avec chaque façon de gêner les voitures.
import { describe, expect, it } from 'vitest';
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
});
