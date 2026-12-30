// Les grandes baies des édifices et des gares se jugent aussi (relecture LB06): le rendu dit où
// sont leurs travées, `regles.json` les cotes que `facades-peintes.ts` peint.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { facadesDuLieu, type CarteArbres } from '../outils/coherence';
import { chargerDonneesPose } from '../outils/lieu/source-pose';

const { devanture } = chargerDonneesPose().regles.abords_dehors;

const immeuble = (ground: 'edifice' | 'gare'): CarteArbres => ({
  width: 60,
  height: 60,
  buildings: {
    siege: {
      rect: { x: 10, y: 10, w: 20, h: 12 },
      door: { x: 20, y: 22 },
      form: { levels: 3, cornice: 14, roof: 'zinc', facades: ['pierre-grise'], ground },
    },
  },
  objects: [],
});

it.each(['edifice', 'gare'] as const)(
  '%s: ses baies et sa porte sont lues, sur chaque face',
  async (rez) => {
    const { vitrages, portes, sansTravees } = await facadesDuLieu(immeuble(rez), devanture);
    expect(sansTravees).toEqual([]);
    expect(new Set(vitrages.map((v) => `${String(v.nx)};${String(v.ny)}`)).size).toBe(4);
    for (const v of vitrages) {
      expect(v.appui).toBe(devanture.baies[rez].appui);
      expect(v.enseigne).toBeUndefined();
      expect(v.largeur).toBeLessThanOrEqual(devanture.baies[rez].largeur);
    }
    // Une seule porte, au droit de celle du plan; aucune baie devant elle.
    expect(portes).toHaveLength(1);
    expect(portes[0]).toMatchObject({ batiment: 'siege', y: 22 });
    expect(portes[0]?.x).toBeCloseTo(20, 6);
    expect(vitrages.filter((v) => v.ny === 1 && Math.abs(v.x - 20) < 1)).toEqual([]);
  },
);

it('les cotes réglées sont celles que le rendu peint', () => {
  const peinture = readFileSync(
    new URL('../src/rendu/lieu/facades-peintes.ts', import.meta.url),
    'utf8',
  );
  const { edifice, gare } = devanture.baies;
  const corps = (nom: string): string =>
    peinture.slice(peinture.indexOf(`function ${nom}(`)).split('\n}\n')[0] ?? '';
  const cote = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));
  expect(corps('hallCell')).toContain(`const base = ${String(edifice.appui)};`);
  expect(corps('hallCell')).toContain(
    `Math.min(width - ${String(edifice.piedroits)}, ${cote(edifice.largeur)})`,
  );
  expect(corps('portalCell')).toContain(`const pier = 0.34;`);
  expect(corps('portalCell')).toContain(
    `Math.min(width - pier * 2 - 0.3, ${String(edifice.porte.largeur)})`,
  );
  expect(edifice.porte.piedroits).toBeCloseTo(0.34 * 2 + 0.3, 6);
  expect(corps('stationArch')).toContain(`: ${String(gare.appui)};`);
  expect(corps('stationArch')).toContain(
    `width - (doors ? ${String(gare.porte.piedroits)} : ${String(gare.piedroits)}), doors ? ${String(gare.porte.largeur)} : ${String(gare.largeur)}`,
  );
});
