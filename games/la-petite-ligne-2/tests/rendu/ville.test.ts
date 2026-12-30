// Hautefonte par le même code de rendu qu'Aubrune (relecture du lot J, JR03, JR04, JR07): le lieu
// est assemblé en mémoire depuis son plan. Budget par vue de la ville, sorties des pièces, tuiles
// préparées d'avance, et une amorce pour chaque programme que la première image dehors demande.
import { InstancedMesh, Mesh, type Object3D } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PlaceContent } from '../../src/donnees/charger';
import { Spaces } from '../../src/rendu/lieu/espaces';
import { outdoorExits } from '../../src/rendu/lieu/sorties';
import { openHautefonte } from '../aides-hautefonte';
import { expectShortSteps } from './duree-etapes';
import { DECOR_CALLS, DECOR_CEILING } from './plafonds';
import { buildPlaceView, type PlaceView } from './vue-aubrune';

/** Place, parvis, rues, consigne, et les points du plan les plus chargés (relevé du 2026-12-28). */
const SPOTS = [
  ['place', 125, 354],
  ['parvis', 141, 336],
  ['rue de la Lampisterie', 121, 398],
  ['rue des Aiguilleurs', 48, 398],
  ['brasserie', 141, 370],
  ['consigne', 104, 322],
  ['quai 9', 114, 309],
  ['dépôt des trams', 210, 386],
  ['quais, au nord de la consigne', 125, 309],
] as const;

let city: PlaceView;
let place: PlaceContent;

beforeAll(async () => {
  const content = await openHautefonte();
  const found = content.places.hautefonte;
  if (found === undefined) throw new Error('Hautefonte absente');
  place = found;
  city = await buildPlaceView(content, 'hautefonte');
}, 20_000);

/** Tuiles aux plus longues étapes d'avant (`etapes-tuiles.test.ts` mesure celles d'Aubrune). */
const HEAVY = [133, 148, 150, 178, 181, 241];

describe('Hautefonte: étapes de fabrication d’une tuile', () => {
  it('aucune ne dépasse la limite d’une image', () => {
    expectShortSteps(city.tiled, HEAVY);
  }, 20_000);
});

describe('Hautefonte: budget par vue', () => {
  it.each([
    // Une largeur par cas: en changer refait les tuiles.
    ['jour, de près', [[18, 735]]],
    [
      'jour, au plus large',
      [
        [28, 450],
        [28, 735],
      ],
    ],
    [
      'soir et nuit',
      [
        [28, 1080],
        [28, 1350],
      ],
    ],
  ] as const)(
    'tient les plafonds du décor: triangles, appels et écrans calculés (%s)',
    (_, views) => {
      const over: string[] = [];
      const screens: number[] = [];
      for (const [name, x, y] of SPOTS)
        for (const [width, minutes] of views) {
          city.look(x, y, width, minutes);
          const { triangles, calls } = city.count();
          screens.push(city.shaded().total);
          const at = `${name}, ${String(width)} m, ${String(minutes)}`;
          if (triangles > (DECOR_CEILING.hautefonte ?? 0)) over.push(`${at}: ${String(triangles)}`);
          if (calls > DECOR_CALLS) over.push(`${at}: ${String(calls)} appels`);
        }
      expect(over).toEqual([]);
      // Le même plafond que les vues d'Aubrune (`budget-vues.test.ts`), tenu par chaque cas.
      expect(screens.reduce((a, b) => a + b, 0) / screens.length).toBeLessThan(1.7);
    },
  );
});

describe('Hautefonte: ombres écartées au soleil bas', () => {
  it('aucune ne tombait dans le cadre', () => {
    let dropped = 0;
    for (const [name, x, y] of SPOTS)
      for (const minutes of [420, 450, 1080, 1170]) {
        city.look(x, y, 28, minutes);
        const found = city.droppedShadows();
        expect(found.wrong, `${name} à ${String(minutes)}`).toEqual([]);
        dropped += found.dropped;
      }
    expect(dropped).toBeGreaterThan(100);
  });
});

describe('Hautefonte: rien ne fige à l’arrivée ni aux portes', () => {
  const up = { x: 0, y: 1, z: 0 };
  const named = (name: string): Object3D | undefined => city.tiled.root.getObjectByName(name);

  it('construit d’avance autour des sorties de chaque pièce', () => {
    const spaces = new Spaces(place.map, place.interiors);
    for (const room of place.interiors) {
      const exits = outdoorExits(place.map, spaces, room.id);
      expect(exits.length, room.id).toBeGreaterThan(0);
      for (let i = 0; i < 3000 && city.tiled.prepare(exits, 12); i++);
      const ready = new Set(city.tiled.loadedTiles());
      const [exit] = exits;
      if (exit === undefined) continue;
      city.tiled.update(0.016, exit.x, exit.y, 12, 0, [], up);
      expect(city.tiled.stats().pending, room.id).toBe(0);
      for (const tile of city.tiled.loadedTiles()) expect(ready.has(tile)).toBe(true);
    }
  });

  it('amorce chaque famille de matériau des tuiles, et la foule', () => {
    city.look(141, 370, 28);
    const primers = (named('amorces')?.children ?? []) as Mesh[];
    const family = (mesh: Mesh): string => {
      const [material] = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      return `${material?.name ?? ''}:${mesh instanceof InstancedMesh ? 'i' : ''}${material?.transparent === true ? 't' : ''}`;
    };
    const ready = new Set(primers.map(family));
    const needed = new Set<string>();
    named('dehors')?.traverse((object) => {
      if (object instanceof Mesh) needed.add(family(object as Mesh));
    });
    // Le programme des volumes simples sert déjà dans une pièce et dans le train.
    needed.delete('volume:');
    expect(needed).toContain('facade:');
    needed.add('crowd:i');
    // Un immeuble effacé devant le joueur: le même matériau, transparent, un autre programme.
    needed.add('facade:t');
    // Un arbre, un meuble ou une maison livrée qui s'efface.
    needed.add('volume:t');
    expect([...needed].filter((name) => !ready.has(name))).toEqual([]);
  });
});
