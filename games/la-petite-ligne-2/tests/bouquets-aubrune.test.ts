// KJ04: la violette et la capucine de la planche du cantonnier s'offrent, et ne se vendent jamais.
import { describe, expect, it } from 'vitest';
import { basePrice } from '../src/simulation/commerces/prix';
import { gameContent } from './aides';
import { openHautefonte } from './aides-hautefonte';

const content = gameContent();
const aubrune = content.places.aubrune;

describe.each([
  ['violette', 'marthe-violettes', 'spring'],
  ['capucine', 'lucie-capucines', 'summer'],
] as const)('%s', (fleur, demande, saison) => {
  it('aucun marchand, d’Aubrune ni d’Hautefonte, n’en donne un prix', async () => {
    const tout = await openHautefonte();
    const marchands = Object.values(tout.places).flatMap((lieu) => Object.values(lieu.shops));
    expect(marchands.length).toBeGreaterThan(10);
    // Le vrai calcul du prix: un marchand achète un objet précis, ou toute une famille.
    const acheteurs = marchands.filter((s) => basePrice(tout, s, fleur) !== null);
    expect(acheteurs.map((s) => s.id)).toEqual([]);
  }, 30_000);

  it('une cueillette suffit à la demande, à sa saison, la grille du tunnel ouverte, sans argent', () => {
    const fiche = aubrune?.requests?.list.find((r) => r.id === demande);
    if (fiche === undefined) throw new Error(`${demande} absente`);
    expect(fiche.when).toEqual([
      { type: 'season_is', seasons: [saison] },
      { type: 'remembered', key: 'aubrune.verrou.v8', equals: true },
    ]);
    expect(fiche.reward.money).toBe(0);
    const butin = content.resources['planche-du-cantonnier']?.loot.find(
      (l) => l.item === fleur && l.seasons.includes(saison),
    );
    expect(butin?.min).toBeGreaterThanOrEqual(fiche.count);
  });
});
