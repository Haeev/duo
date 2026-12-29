// Tuiles construites d'avance (audit du 2026-12-28, C68): pendant le trajet autour du quai
// d'arrivée, dans une pièce autour de ses sorties, dans la limite de temps par image. La première
// image dehors n'a plus rien à construire, donc plus rien à figer.
import { BufferGeometry, type Object3D } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ResourceTracker } from '../../src/rendu/ressources';
import { Spaces } from '../../src/rendu/lieu/espaces';
import { outdoorExits } from '../../src/rendu/lieu/sorties';
import { gameContent } from '../aides';
import { type AubruneTiles, buildAubrune } from './tuiles-aubrune';

const QUAY = { x: 204, y: 102.5 };
const HOUSE = { x: 180.5, y: 116 };
const RADIUS = 16;
const UP = { x: 0, y: 1, z: 0 };

let aubrune: AubruneTiles;

beforeAll(async () => {
  aubrune = await buildAubrune();
}, 20_000);

afterAll(() => {
  aubrune.place.dispose();
});

function walk(x: number, y: number): void {
  aubrune.place.update(0.016, x, y, RADIUS, 0, [], UP);
}

/** Le joueur est loin (coin nord-est de la carte): rien n'est construit autour du bourg. */
function leave(): void {
  for (let i = 0; i < 400; i++) walk(370, 10);
  expect(aubrune.place.stats().pending).toBe(0);
}

function prepareAll(spots: readonly { x: number; y: number }[]): number {
  let images = 0;
  do {
    aubrune.place.prepare(spots, RADIUS);
    images += 1;
  } while (aubrune.place.stats().pending > 0 && images < 5000);
  return images;
}

const shownTiles = (): string[] =>
  (aubrune.place.root.getObjectByName('dehors')?.children ?? [])
    .filter((o: Object3D) => o.name.startsWith('tuile-') && o.visible)
    .map((o) => o.name)
    .sort();

describe('tuiles construites d’avance', () => {
  it('construit par tranches, sans rien montrer, puis n’a plus rien à faire à l’arrivée', () => {
    leave();
    const before = shownTiles();
    const images = prepareAll([QUAY]);
    // Étalé: jamais toutes les tuiles dans une image (une tuile en vue ne passe pas la limite).
    expect(images).toBeGreaterThan(5);
    expect(shownTiles()).toEqual(before);
    const ready = aubrune.place.loadedTiles();
    walk(QUAY.x, QUAY.y);
    const after = aubrune.place.loadedTiles();
    expect(aubrune.place.stats().pending).toBe(0);
    for (const tile of after) expect(ready).toContain(tile);
    expect(shownTiles()).toHaveLength(after.length);
  });

  it('met en scène de quoi compiler les programmes du dehors, le temps de la préparation', () => {
    const primer = aubrune.place.root.getObjectByName('amorces');
    leave();
    expect(primer?.visible).toBe(false);
    aubrune.place.prepare([QUAY], RADIUS);
    expect(primer?.visible).toBe(true);
    // Hors du groupe du dehors, caché dans une pièce, et sans rien couvrir à l'écran.
    expect(primer?.parent).toBe(aubrune.place.root);
    walk(QUAY.x, QUAY.y);
    expect(primer?.visible).toBe(false);
    // Partie reprise dehors: rien n'a été préparé, elles servent tant que le noir tient.
    aubrune.place.dark = true;
    walk(QUAY.x, QUAY.y);
    expect(primer?.visible).toBe(true);
    aubrune.place.dark = false;
    walk(QUAY.x, QUAY.y);
    expect(primer?.visible).toBe(false);
  });

  it('reprend une préparation inachevée, et rend les tuiles qui ne servent plus', () => {
    leave();
    aubrune.place.prepare([QUAY], RADIUS);
    expect(aubrune.place.stats().pending).toBeGreaterThan(0);
    // Le joueur ressort ailleurs: rien ne reste en route ni en mémoire autour du quai.
    leave();
    const alone = aubrune.place.loadedTiles();
    prepareAll([QUAY]);
    expect(aubrune.place.loadedTiles().length).toBeGreaterThan(alone.length);
    prepareAll([{ x: 40, y: 180 }]);
    walk(370, 10);
    expect(aubrune.place.loadedTiles()).toEqual(alone);
  });

  it('ne garde rien après des allers-retours, même d’une préparation abandonnée', () => {
    // Toute géométrie confiée au suivi d'une tuile est comptée jusqu'à son `dispose`, même celle
    // d'une tuile jamais montrée: `stats().geometries` ne voit que les tuiles encore chargées.
    const alive = new Set<BufferGeometry>();
    let made = 0;
    const track = vi.spyOn(ResourceTracker.prototype, 'track');
    const watch = (): void => {
      for (const { value } of track.mock.results) {
        if (!(value instanceof BufferGeometry)) continue;
        const geometry: BufferGeometry = value as BufferGeometry;
        if (alive.has(geometry)) continue;
        alive.add(geometry);
        made += 1;
        geometry.addEventListener('dispose', () => alive.delete(geometry));
      }
      track.mockClear();
    };
    const counts: { loaded: number; alive: number }[] = [];
    try {
      for (let i = 0; i < 5; i++) {
        prepareAll([HOUSE]);
        watch();
        walk(HOUSE.x, HOUSE.y);
        prepareAll([QUAY]);
        watch();
        walk(QUAY.x, QUAY.y);
        // Une préparation laissée en route: ses tuiles à moitié faites partent aussi.
        for (let k = 0; k < 3; k++) aubrune.place.prepare([{ x: 40, y: 180 }], RADIUS);
        watch();
        leave();
        watch();
        counts.push({ loaded: aubrune.place.stats().geometries, alive: alive.size });
      }
    } finally {
      track.mockRestore();
    }
    expect(made).toBeGreaterThan(100);
    expect(new Set(counts.map((c) => c.loaded)).size).toBe(1);
    // Le premier tour fixe ce qui reste chargé au coin de la carte; ensuite, rien ne s'ajoute.
    expect(new Set(counts.slice(1).map((c) => c.alive)).size).toBe(1);
    expect(counts.at(-1)?.alive).toBeLessThanOrEqual(aubrune.place.stats().geometries);
  });
});

describe('sorties d’une pièce vers le dehors', () => {
  const place = gameContent().places.aubrune;
  if (place === undefined) throw new Error('Aubrune absente du contenu');
  const spaces = new Spaces(place.map, place.interiors);
  const exits = (room: string): { x: number; y: number }[] => outdoorExits(place.map, spaces, room);

  it('donne la porte de la rue, directement ou par la pièce d’en dessous', () => {
    const street = place.map.doors?.['porte-maison-maison-rdc'];
    if (street === undefined) throw new Error('porte de la maison absente');
    const expected = [{ x: street.x, y: street.y }];
    expect(exits('maison-rdc')).toEqual(expected);
    expect(exits('maison-etage')).toEqual(expected);
    expect(exits('maison-cave')).toEqual(expected);
  });

  it('trouve une sortie à chaque pièce du lieu', () => {
    for (const room of place.interiors)
      for (const exit of exits(room.id)) expect(spaces.at(exit.x, exit.y)).toBeNull();
    expect(place.interiors.filter((room) => exits(room.id).length === 0)).toEqual([]);
  });

  it('ne tourne pas en rond pour une pièce sans issue', () => {
    expect(outdoorExits({ doors: {} }, spaces, 'maison-rdc')).toEqual([]);
  });
});
