// Une tuile se fabrique par étapes, et le moteur ne relit l'horloge qu'entre deux étapes (relecture
// JR04, CJ10): aucune ne doit dépasser à elle seule la limite d'une image, sur les tuiles les plus
// lourdes des deux grands lieux. Les durées sont ramenées à la vitesse de la machine par un travail
// étalon, et chaque étape garde son meilleur temps de plusieurs passages (ni compilation ni ramassage
// de la mémoire).
// Ce qu'il ne juge donc pas: en jeu, la toute première découpe d'un bâtiment se fait à froid (3,6 ms
// relevées une fois, isolée, le 2026-12-30). À regarder chez le client, touche F9, à la première
// arrivée près de la halte ou du lavoir.
import { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { drain, joinSteps, Numbers } from '../../src/rendu/lieu/etapes';
import { gameContent } from '../aides';
import { cloud, expectShortSteps } from './duree-etapes';
import { buildPlace } from './tuiles-aubrune';

/** Tuiles aux plus longues étapes d'avant (lit de voie, dallages, relief, façades). */
const HEAVY = [42, 50, 66, 67];

describe('étapes de fabrication d’une tuile', () => {
  // Hautefonte: `ville.test.ts`, qui la monte déjà.
  it('aucune ne dépasse la limite d’une image: aubrune', async () => {
    const { place } = await buildPlace(gameContent(), 'aubrune');
    expectShortSteps(place, HEAVY);
  }, 20_000);

  it('une liste par blocs rend les nombres qu’on y a mis', () => {
    const list = new Numbers();
    for (let i = 0; i < 100_000; i += 3) list.push(i, i + 1, i + 2);
    list.set(20_000, -1);
    const copy = drain(list.copyTo(new Uint32Array(list.length)));
    expect(copy.length).toBe(100_002);
    expect([copy[0], copy[8191], copy[8192], copy[100_001]]).toEqual([0, 8191, 8192, 100_001]);
    expect(list.at(20_000)).toBe(-1);
    expect(list.at(20_001)).toBe(20_001);
  });

  it('une petite liste reste petite, et garde ses nombres en grandissant', () => {
    const list = new Numbers();
    for (let i = 0; i < 300; i++) list.push(i);
    // Une case de mur: cinq listes de quelques centaines de nombres, pas 64 Ko chacune.
    expect(list.bytes).toBeLessThanOrEqual(4096);
    for (let i = 300; i < 9000; i++) {
      list.push(i);
      if (i % 7 === 0) expect(list.at(i - 299)).toBe(i - 299);
    }
    expect(list.bytes).toBe(2 * 8192 * 8);
    const copy = drain(list.copyTo(new Float32Array(list.length)));
    expect(copy.every((value, i) => value === i)).toBe(true);
    const small = new Numbers();
    small.push(...Array.from({ length: 256 }, (_, i) => i));
    expect([...drain(small.copyTo(new Uint32Array(256)))].at(-1)).toBe(255);
  });

  it('les bornes et la réunion par étapes sont celles de Three.js', () => {
    const [a, b] = [cloud(9_000), cloud(20_000)];
    const whole = new BufferGeometry();
    drain(joinSteps([a, b], whole));
    const same = whole.clone();
    same.computeBoundingBox();
    same.computeBoundingSphere();
    expect(whole.boundingBox).toEqual(same.boundingBox);
    expect(whole.boundingSphere?.center).toEqual(same.boundingSphere?.center);
    expect(whole.boundingSphere?.radius).toBeCloseTo(same.boundingSphere?.radius ?? 0, 6);
    expect(whole.getAttribute('position').count).toBe(29_000);
    expect([...(whole.index?.array ?? [])]).toEqual([0, 1, 2, 9_000, 9_001, 9_002]);
  });
});
