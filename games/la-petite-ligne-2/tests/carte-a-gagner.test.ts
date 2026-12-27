// Carte à gagner (`map` d'un lieu): sans condition, la carte est donnée; avec, l'onglet dit où la
// trouver tant que le fait manque. Sur un lieu factice qui reçoit le champ par ses données.
import { describe, expect, it } from 'vitest';
import { worldSources } from '../src/interface/carnet/lectures';
import { plansOf } from '../src/interface/carnet/plan';
import { remember } from '../src/simulation/regles/memoire';
import { gameDataFiles } from './aides';
import { contentWith, contextOf, newSim } from './aides-l3';

const PLACE = 'essai-gare';
const KEY = 'essai-gare.plan-recu';

describe('carte d’un lieu', () => {
  it('à gagner: fermée avec son indice, puis ouverte aux deux par le fait', () => {
    const plan = plansOf(gameDataFiles()).aubrune;
    if (plan === undefined) throw new Error('plan absent');
    const content = contentWith((files) => {
      Object.assign(files[`lieux/${PLACE}/lieu.json`] ?? {}, {
        map: { when: [{ type: 'remembered', key: KEY }], hint: 'Demande un plan au guichet.' },
      });
    });
    const sources = worldSources(content, { plans: { [PLACE]: plan } });
    const sim = newSim(content);
    expect(sources.map(sim.world, 0)).toBeNull();
    expect(sources.mapHint?.(sim.world)).toBe('Demande un plan au guichet.');
    remember(contextOf(sim), KEY, true, 'duo');
    expect(sources.map(sim.world, 0)).not.toBeNull();
    expect(sources.map(sim.world, 1)).not.toBeNull();
    expect(sources.mapHint?.(sim.world)).toBeNull();
  });

  it('une condition fautive est refusée au chargement', () => {
    expect(() =>
      contentWith((files) => {
        Object.assign(files[`lieux/${PLACE}/lieu.json`] ?? {}, {
          map: { when: [{ type: 'item_in_bag', item: 'plan-perdu', count: 1 }], hint: 'x' },
        });
      }),
    ).toThrow(/plan-perdu/);
  });
});
