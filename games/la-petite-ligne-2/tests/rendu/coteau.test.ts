// Le coteau de la tête du tunnel (KE03, KH06): il se dresse là où l'on ne va pas, et nulle part
// ailleurs. Où l'on marche, le sol affiché reste le même au millimètre près.
import { expect, it } from 'vitest';
import { createRelief } from '../../src/rendu/lieu/relief';
import { groundField, kindAt } from '../../src/rendu/lieu/terrain-rendu';
import { wallTest } from '../../src/donnees/seuils';
import { gameContent } from '../aides';

const place = gameContent().places.aubrune;
if (place === undefined) throw new Error('Aubrune absente');
const { map } = place;
const flatMap = { ...map, landmarks: {} };
const field = groundField(map);
const hill = createRelief(field, map);
const flat = createRelief(field, flatMap);

it('ne change la hauteur d’aucun sol praticable', () => {
  const wall = wallTest(map);
  let walked = 0;
  for (let y = 5; y < 100; y++)
    for (let x = 310; x < 390; x++) {
      if (wall(x, y)) continue;
      walked += 1;
      for (const [dx, dy] of [
        [0.02, 0.02],
        [0.5, 0.5],
        [0.98, 0.98],
        [0.02, 0.98],
        [0.98, 0.02],
      ] as const)
        expect(
          Math.abs(hill.heightAt(x + dx, y + dy) - flat.heightAt(x + dx, y + dy)),
          `${String(x + dx)}; ${String(y + dy)}`,
        ).toBeLessThan(0.001);
    }
  expect(walked).toBeGreaterThan(1500);
});

it('monte en talus depuis le gravier, haut contre l’aile, plus bas en s’éloignant', () => {
  const rise = (x: number, y: number): number => hill.heightAt(x, y) - flat.heightAt(x, y);
  // En remontant vers le nord-ouest depuis le bord du gravier, à l'ouest de la voie.
  const crest = (x0: number, y0: number): number =>
    Math.max(...Array.from({ length: 10 }, (_v, i) => rise(x0 - i * 0.7, y0 - i * 0.7)));
  const near = crest(349, 58);
  const far = crest(333, 66);
  expect(near).toBeGreaterThan(2);
  expect(far).toBeGreaterThan(0.4);
  expect(far).toBeLessThan(near);
  // Derrière l'ouvrage, l'escalier et sa place gardent leur sol.
  for (const [x, y] of [
    [360.5, 30.5],
    [357.5, 30.5],
    [345, 25],
  ] as const)
    expect(rise(x, y)).toBe(0);
  // Une pente de terre qui tient: jamais une falaise.
  // (Sous la butte, le sol redescend à la voie du tunnel: personne ne le voit.)
  for (let y = 52; y < 75; y += 0.5)
    for (let x = 325; x < 385; x += 0.5)
      if (kindAt(field, x, y) === 'hors-jeu' && kindAt(field, x + 0.5, y) === 'hors-jeu')
        expect(Math.abs(rise(x + 0.5, y) - rise(x, y)), `${String(x)}; ${String(y)}`).toBeLessThan(
          0.75,
        );
});
