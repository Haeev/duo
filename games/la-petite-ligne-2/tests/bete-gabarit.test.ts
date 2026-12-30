// Une bête est un meuble de plus: une fiche dupliquée, une robe, et elle ne s'efface jamais devant
// un joueur (`neverFades`, `coat` de `src/donnees/schemas/meuble.ts`). Aucun modèle n'est nommé ici:
// les bêtes factices empruntent un décor haut du jeu.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { PAQUET } from '../outils/lieu/source';
import { stripComments } from '../outils/nouveau';
import type { Content, PlaceContent } from '../src/donnees/charger';
import { PropSchema, type PropDef } from '../src/donnees/schemas/meuble';
import { DECOR_MANIFEST } from '../src/rendu/lieu/decors-manifeste';
import { describePlace, type SceneVolume } from '../src/rendu/lieu/description';
import { type ModelSource, PlaceScene } from '../src/rendu/lieu/lieu';
import { gameContent } from './aides';

const content = gameContent();
const HIGH = 'cemetery-gate-locked';
const FOND = '#EFE8DA';
const TACHE = '#B5602F';

/** Le gabarit des meubles, dupliqué puis rempli comme le dit la recette. */
function bete(id: string, more: Record<string, unknown> = {}): Record<string, unknown> {
  const gabarit = JSON.parse(
    stripComments(readFileSync(path.join(PAQUET, 'donnees', '_gabarits', 'meuble.jsonc'), 'utf8')),
  ) as Record<string, unknown>;
  return {
    ...gabarit,
    id,
    model: HIGH,
    placeable: false,
    bricks: [],
    placement: { family: 'exterieur' },
    ...more,
  };
}

function volumesOf(...defs: PropDef[]): readonly SceneVolume[] {
  const place = content.places.aubrune;
  if (place === undefined) throw new Error('lieu absent: aubrune');
  const objects = defs.map((def, i) => ({
    id: def.id,
    type: def.id,
    x: 4.5 + i * 4,
    y: 4.5,
    rotation: 0 as const,
  }));
  const factice: PlaceContent = { ...place, map: { ...place.map, objects }, interiors: [] };
  const props = { ...content.props, ...Object.fromEntries(defs.map((def) => [def.id, def])) };
  const avec: Content = { ...content, props };
  return describePlace(avec, factice, [], undefined, false).volumes.filter((volume) =>
    defs.some((def) => def.id === volume.id),
  );
}

/** Un cube à deux teintes, de quoi reconnaître chaque sommet repeint, et une queue du même poil. */
function cube(): BufferGeometry {
  const box = new BoxGeometry(1, 2, 1);
  const count = box.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) new Color(i % 2 === 0 ? FOND : TACHE).toArray(colors, i * 3);
  box.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return box;
}

const material = new MeshStandardMaterial();

function sceneOf(volumes: readonly SceneVolume[], shared: BufferGeometry): PlaceScene {
  const models: ModelSource = {
    instantiate(): Object3D {
      const body = new Group();
      const queue = new Mesh(shared, material);
      queue.name = 'queue';
      body.add(new Mesh(shared, material), queue);
      return body;
    },
  };
  return new PlaceScene(
    { id: 'pre', width: 32, height: 32, volumes },
    { ground: material, standIn: material },
    models,
    false,
  );
}

function geometriesOf(scene: PlaceScene, id: string): BufferGeometry[] {
  const found: BufferGeometry[] = [];
  scene.root.getObjectByName(id)?.traverse((object) => {
    if (object instanceof Mesh) found.push(object.geometry as BufferGeometry);
  });
  return found;
}

const tints = (geometry: BufferGeometry | undefined): string[] => {
  const color = geometry?.getAttribute('color');
  if (color === undefined) return [];
  return [0, 1].map((i) => `#${new Color().fromBufferAttribute(color, i).getHexString()}`);
};

/** Teintes des sommets d'un modèle livré, lues dans son GLB. */
async function modelTints(model: string): Promise<ReadonlySet<string>> {
  const file = DECOR_MANIFEST.models[model]?.file;
  if (file === undefined) return new Set();
  const bytes = readFileSync(path.join(PAQUET, 'assets', 'commun', 'decors', file));
  const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '');
  const found = new Set<string>();
  scene.getObjectByName(model)?.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const color = (object.geometry as BufferGeometry).getAttribute('color');
    for (let i = 0; i < color.count; i++)
      found.add(`#${new Color().fromBufferAttribute(color, i).getHexString()}`);
  });
  return found;
}

const missingTints = (tintsOf: ReadonlySet<string>, coat: Record<string, string>): string[] =>
  Object.keys(coat).filter((from) => !tintsOf.has(from.toLowerCase()));

describe('une bête est une fiche', () => {
  it('ne s’efface jamais devant un joueur quand sa fiche le dit; un décor aussi haut s’efface', () => {
    const [vivante, decor] = volumesOf(
      v.parse(PropSchema, bete('chevre-factice', { neverFades: true })),
      v.parse(PropSchema, bete('decor-factice')),
    );
    expect(vivante?.occludes).toBe(false);
    expect(decor?.occludes).toBe(true);
  });

  it('porte sa robe sur tout le corps, sans toucher au modèle ni à ses sœurs', () => {
    const shared = cube();
    const noire = { [FOND]: '#38332F', [TACHE]: '#222222' };
    const scene = sceneOf(
      volumesOf(
        v.parse(PropSchema, bete('noire', { coat: noire })),
        v.parse(PropSchema, bete('noire-bis', { coat: noire })),
        v.parse(PropSchema, bete('rousse', { coat: { [FOND]: TACHE } })),
        v.parse(PropSchema, bete('nature')),
      ),
      shared,
    );
    for (const geometry of geometriesOf(scene, 'noire'))
      expect(tints(geometry)).toEqual(['#38332f', '#222222']);
    expect(tints(geometriesOf(scene, 'rousse')[1])).toEqual(['#b5602f', '#b5602f']);
    // Sans robe, le modèle tel quel; deux bêtes de même robe partagent la leur.
    expect(geometriesOf(scene, 'nature')).toEqual([shared, shared]);
    expect(geometriesOf(scene, 'nature')[0]).toBe(shared);
    expect(geometriesOf(scene, 'noire-bis')[0]).toBe(geometriesOf(scene, 'noire')[0]);
    expect(tints(shared)).toEqual([FOND.toLowerCase(), TACHE.toLowerCase()]);
  });

  it('sa robe se libère avec le lieu, le modèle reste à la source', () => {
    const shared = cube();
    const scene = sceneOf(
      volumesOf(v.parse(PropSchema, bete('noire', { coat: { [FOND]: '#38332F' } }))),
      shared,
    );
    const freed: string[] = [];
    shared.addEventListener('dispose', () => freed.push('modele'));
    geometriesOf(scene, 'noire')[0]?.addEventListener('dispose', () => freed.push('robe'));
    scene.dispose();
    expect(freed).toEqual(['robe']);
  });

  it('une teinte mal écrite est refusée', () => {
    expect(v.safeParse(PropSchema, bete('fausse', { coat: { [FOND]: 'noir' } })).success).toBe(
      false,
    );
    expect(v.safeParse(PropSchema, bete('fausse', { coat: { blanc: FOND } })).success).toBe(false);
  });

  it('une bête que les joueurs pourraient poser est refusée, et la raison est dite (LB03)', () => {
    const reason = (more: Record<string, unknown>): string | undefined =>
      v.safeParse(PropSchema, bete('posable', { placeable: true, ...more })).issues?.[0].message;
    expect(reason({ neverFades: true })).toMatch(/placeable/);
    expect(reason({ coat: { [FOND]: '#38332F' } })).toMatch(/placeable/);
    // Un meuble ordinaire se pose toujours; la même bête, non posable, se charge.
    expect(reason({})).toBeUndefined();
    expect(reason({ neverFades: true, placeable: false })).toBeUndefined();
  });

  it('chaque robe livrée ne nomme que des teintes de son modèle', async () => {
    const dressed = Object.values(content.props).filter((prop) => prop.coat !== undefined);
    // Une faute de frappe ne se verrait pas: la bête garderait sans bruit la teinte du modèle.
    for (const { id, model, coat } of dressed)
      expect(missingTints(await modelTints(model), coat ?? {}), id).toEqual([]);
    expect((await modelTints(HIGH)).size).toBeGreaterThan(0);
    expect(missingTints(await modelTints(HIGH), { '#123456': FOND })).toEqual(['#123456']);
  });
});
