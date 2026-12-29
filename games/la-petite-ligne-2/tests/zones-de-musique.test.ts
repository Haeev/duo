// Zones de musique d'un plan (`musique` de `dehors/zones.json`): recopiées dans la carte, sans rien
// changer aux zones de jeu.
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { fabriquer } from '../outils/lieu/chaine';
import { ZonesSchema, type PlanSource } from '../outils/lieu/schema';
import { chargerContexte, dossierGabarit, lirePlan } from '../outils/lieu/source';
import { MapSchema, type MapDef } from '../src/donnees/schemas/lieu';

const berge = {
  nom: 'riviere',
  poly: [
    [4, 4],
    [20, 4],
    [20, 9],
  ] as [number, number][],
  pourquoi: 'la berge entend la rivière',
};
async function carte(musique?: (typeof berge)[]): Promise<MapDef> {
  const plan = structuredClone<PlanSource>(lirePlan(dossierGabarit()));
  const zones = { ...plan.zones, ...(musique === undefined ? {} : { musique }) };
  const { fichiers } = await fabriquer({ ...plan, zones }, chargerContexte('aubrune'));
  return v.parse(MapSchema, JSON.parse(fichiers.get('carte.json') ?? '{}'));
}

describe('zones de musique', () => {
  it('vont du plan à la carte, nom et contour seuls; les zones de jeu ne bougent pas', async () => {
    const [sans, avec] = [await carte(), await carte([berge])];
    expect(avec.musicZones).toEqual([{ name: 'riviere', polygon: berge.poly }]);
    expect(sans).not.toHaveProperty('musicZones');
    expect({ ...avec, musicZones: undefined }).toEqual({ ...sans, musicZones: undefined });
  });

  it('se refusent sans raison, ou à moins de trois sommets', () => {
    const { zones } = lirePlan(dossierGabarit());
    const lu = (z: object): boolean =>
      v.safeParse(ZonesSchema, { ...zones, musique: [{ ...berge, ...z }] }).success;
    expect([lu({}), lu({ pourquoi: '' }), lu({ poly: berge.poly.slice(1) })]).toEqual([
      true,
      false,
      false,
    ]);
  });
});
