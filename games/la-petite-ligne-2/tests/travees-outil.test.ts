// L'outil lit les vitrines d'Hautefonte par le même calcul que le rendu: Node et ses
// crochets d'un côté, le jeu chargé par Vite de l'autre, sur la même carte, pan par pan.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, expect, it } from 'vitest';
import { chargerDonneesPose } from '../outils/lieu/source-pose';
import type { Pan } from '../outils/lieu/travees';
import '../src/rendu/lieu/immeubles-ville';
import type { PlaceContent } from '../src/donnees/charger';
import { SHOP_KINDS } from '../src/rendu/lieu/devantures';
import { buildingsByTile } from '../src/rendu/lieu/terrain-rendu';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';

const PAQUET = path.resolve(import.meta.dirname, '..');
const LIRE = `
import { readFileSync } from 'node:fs';
import { devanturesDeLaCarte } from './outils/lieu/travees.ts';
const carte = JSON.parse(readFileSync(0, 'utf8'));
process.stdout.write(JSON.stringify((await devanturesDeLaCarte(carte)).pans));
`;

it('le pied de la vitre et la porte réglés pour l’outil sont ceux que le rendu peint', () => {
  const peinture = readFileSync(path.join(PAQUET, 'src/rendu/lieu/devantures-peintes.ts'), 'utf8');
  const { appui, porte, piedroits } = chargerDonneesPose().regles.abords_dehors.devanture;
  expect(peinture).toContain(`const sill = ${String(appui)};`);
  const facades = readFileSync(path.join(PAQUET, 'src/rendu/lieu/facades-peintes.ts'), 'utf8');
  expect(facades).toContain(`const w = Math.min(${String(porte)}, width - ${String(piedroits)});`);
});

let place: PlaceContent;
beforeAll(async () => {
  const lu = (await openHautefonte()).places[HAUTEFONTE];
  if (lu === undefined) throw new Error('lieu absent');
  place = lu;
}, 60_000);

it('mêmes pans, mêmes travées, mêmes places que le rendu', () => {
  const lus = JSON.parse(
    execFileSync(process.execPath, ['--input-type=module', '-e', LIRE], {
      cwd: PAQUET,
      input: JSON.stringify(place.map),
      encoding: 'utf8',
      maxBuffer: 1 << 26,
      // Un vrai Node, pas l'essai: les crochets lisent le code du jeu.
      env: { ...process.env, VITEST: undefined },
    }),
  ) as Pan[];
  // Les grandes baies des édifices ont leur essai (`facades-edifice.test.ts`).
  const outil = lus.filter((p) => p.sorte === 'commerce');
  // La même lecture que le rendu (`geometrie.ts`): code par code, au pas de sa suite.
  const rendu = [...buildingsByTile(place.map).values()].flat().flatMap(({ id, facades }) =>
    (facades ?? []).flatMap(({ bays, runs, bay, x0, z0, x1, z1, nx, nz, ground }) => {
      if (bays === undefined) return [];
      const pas = (runs ?? [{ bays: bays.length, bay }]).flatMap((r) =>
        Array.from({ length: r.bays }, () => r.bay),
      );
      return [
        { id, bays, pas, longueur: Math.hypot(x1 - x0, z1 - z0), x0, z0, x1, z1, nx, nz, ground },
      ];
    }),
  );
  expect(outil.map((p) => [p.batiment, p.x0, p.y0, p.x1, p.y1, p.nx, p.ny, p.rez])).toEqual(
    rendu.map((r) => [r.id, r.x0, r.z0, r.x1, r.z1, r.nx, r.nz, r.ground]),
  );
  expect(outil.map((p) => p.travees.map((t) => [t.genre, t.largeur]))).toEqual(
    rendu.map((r) => r.bays.map((c, i) => [SHOP_KINDS[c - 1]?.id ?? null, r.pas[i]])),
  );
  // Les travées remplissent leur pan d'un bout à l'autre, sans trou ni recouvrement.
  outil.forEach((p, i) => {
    const fin = p.travees.reduce((bord, t) => {
      expect(t.milieu - t.largeur / 2).toBeCloseTo(bord, 6);
      return t.milieu + t.largeur / 2;
    }, 0);
    expect(fin).toBeCloseTo(rendu[i]?.longueur ?? -1, 6);
  });
  expect(outil.length).toBeGreaterThan(100);
}, 60_000);
