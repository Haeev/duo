// Ardoises de boutique (`rendu/lieu/ardoises.ts`, `ardoises-dessin.ts`; cahier 4.6, inventaire
// 3.11a): l'ardoise suit le besoin du jour de son commerce sur trois jours simulés, l'invité lit la
// même chose dans l'état reçu, la face du modèle livré garde ses coordonnées de texture, et une
// ardoise factice posée pour un commerce factice s'écrit sans une ligne de moteur. Graine fixe.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Group, type Mesh, type Object3D } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../../src/donnees/charger';
import type { WorldState } from '../../src/etat/monde';
import { dailyNeed } from '../../src/simulation/commerces/prix';
import { InkMaterial, createInkUniforms } from '../../src/rendu/encre/matiere';
import { shopSlates, slateWriting } from '../../src/rendu/lieu/ardoises';
import { ShopSlateLayer, chalkShaders } from '../../src/rendu/lieu/ardoises-dessin';
import { DecorModels } from '../../src/rendu/lieu/decors';
import { DECOR_MANIFEST } from '../../src/rendu/lieu/decors-manifeste';
import { plan } from '../../outils/nouveau';
import { contentWith } from '../aides-l3';
import { newSim } from '../aides';

type Json = Record<string, unknown>;
const TEMPLATE_DIR = fileURLToPath(new URL('../../donnees/_gabarits/', import.meta.url));
const DECORS = fileURLToPath(new URL('../../assets/commun/decors/', import.meta.url));

function fail(message: string): never {
  throw new Error(message);
}

function parse(file: string): Promise<GLTF> {
  const buffer = readFileSync(DECORS + file);
  const data = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  return new GLTFLoader().parseAsync(data, '');
}

const aubrune = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Json };
  settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
});

// Un canevas sans dessin (Node): le calque branche, relit et garde l'écriture, sans pixels.
const realDocument = (globalThis as { document?: unknown }).document;
beforeAll(() => {
  (globalThis as { document?: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => null }),
  };
});
afterAll(() => {
  (globalThis as { document?: unknown }).document = realDocument;
});

/** Le volume posé d'une ardoise: le vrai modèle livré, chargé comme en jeu. */
async function slateModel(): Promise<Object3D> {
  const sheet = DECOR_MANIFEST.models['shop-slate'] ?? fail('modèle shop-slate absent');
  const models = new DecorModels({ ...DECOR_MANIFEST, models: { 'shop-slate': sheet } }, parse);
  await models.ready;
  return models.instantiate('shop-slate') ?? fail('shop-slate non chargé');
}

describe('ardoises de boutique', () => {
  it('la face du modèle livré garde ses UV; le nuanceur encré a ses points d’accroche', async () => {
    const model = await slateModel();
    const face = model.getObjectByName('slate-face') as Mesh | undefined;
    expect(face?.geometry.hasAttribute('uv')).toBe(true);
    // Le reste du modèle les perd, comme tout décor fusionné.
    expect((model as Mesh).geometry.hasAttribute('uv')).toBe(false);
    const ink = new InkMaterial(createInkUniforms());
    expect(chalkShaders(ink.vertexShader, ink.fragmentShader)).not.toBeNull();
    ink.dispose();
  });

  it('chaque commerce d’Aubrune a son ardoise posée au plan', () => {
    const place = aubrune.places.aubrune ?? fail('Aubrune absent');
    const linked = new Set(shopSlates(place).map((slate) => slate.shop));
    // Le café n'en a pas encore: sa façade donne sur la Grand-Route (question ouverte).
    for (const shop of Object.keys(place.shops))
      if (shop !== 'cafe-de-la-halte') expect(linked.has(shop), shop).toBe(true);
  });

  it('trois jours simulés: l’ardoise suit le besoin du jour, la même chez l’invité', async () => {
    const sim = newSim(aubrune);
    const shop = aubrune.places.aubrune?.shops['epicerie-ferrand'] ?? fail('épicerie absente');
    const layer = new ShopSlateLayer(aubrune, 'aubrune', createInkUniforms());
    const volume = await slateModel();
    const host = {
      objectOf: (id: string): Object3D | null => (id === 'ardoise-epicerie' ? volume : null),
    };
    const seen: string[] = [];
    for (let day = 1; day <= 3; day++) {
      sim.world.common.day = day;
      sim.world.minutes = 600;
      layer.update(host, sim);
      const need = dailyNeed(sim, shop) ?? fail('pas de besoin du jour');
      const writing = layer.writingOf('ardoise-epicerie');
      expect(writing).toEqual({
        kind: 'need',
        item: need,
        name: aubrune.items[need]?.name,
        bonus: '×1,5',
      });
      // L'invité reçoit l'état (copie): il écrit la même chose sans rien recalculer d'autre.
      const guest = JSON.parse(JSON.stringify(sim.world)) as WorldState;
      expect(slateWriting({ content: aubrune, world: guest }, 'epicerie-ferrand')).toEqual(writing);
      seen.push(need);
    }
    expect(new Set(seen).size, `besoins: ${seen.join(', ')}`).toBeGreaterThan(1);
    // Branchée: la face d'origine est cachée sous son double écrit.
    expect(volume.getObjectByName('slate-face')?.visible).toBe(false);
    expect(volume.getObjectByName('slate-face-craie')).toBeDefined();
    // Fermé le soir (21 h), essuyée tant que le commerce n'est pas tenu (café avant l'acte 2).
    sim.world.minutes = 21 * 60 + 30;
    expect(slateWriting(sim, 'epicerie-ferrand')).toEqual({ kind: 'closed', text: 'Fermé' });
    sim.world.minutes = 600;
    expect(slateWriting(sim, 'cafe-de-la-halte')).toEqual({ kind: 'blank' });
    layer.dispose();
    expect(volume.getObjectByName('slate-face')?.visible).toBe(true);
    expect(volume.getObjectByName('slate-face-craie')).toBeUndefined();
  });

  it('une ardoise factice pour un commerce factice s’écrit sans une ligne de moteur', async () => {
    const factice: Content = contentWith((files) => {
      for (const file of plan(TEMPLATE_DIR, 'commerce', 'echoppe-factice', 'essai-gare'))
        files[file.path] = file.value;
      const objects = files['lieux/essai-gare/carte.json']?.objects as Json[];
      objects.push({
        id: 'ardoise-factice',
        type: 'ardoise-de-boutique',
        x: 22.5,
        y: 21.5,
        rotation: 0,
        shop: 'echoppe-factice',
      });
    });
    const place = factice.places['essai-gare'] ?? fail('gare d’essai absente');
    expect(shopSlates(place)).toEqual([{ id: 'ardoise-factice', shop: 'echoppe-factice' }]);
    const sim = newSim(factice);
    sim.world.minutes = 600;
    const shop = place.shops['echoppe-factice'] ?? fail('échoppe factice absente');
    const layer = new ShopSlateLayer(factice, 'essai-gare', createInkUniforms());
    const volume = new Group();
    volume.add(await slateModel());
    layer.update({ objectOf: (id) => (id === 'ardoise-factice' ? volume : null) }, sim);
    const need = dailyNeed(sim, shop);
    expect(layer.writingOf('ardoise-factice')).toMatchObject(
      need === null ? { kind: 'blank' } : { kind: 'need', item: need },
    );
    layer.dispose();
    // Un commerce inconnu est refusé au chargement.
    expect(() =>
      contentWith((files) => {
        const objects = files['lieux/essai-gare/carte.json']?.objects as Json[];
        objects.push({
          id: 'ardoise-x',
          type: 'ardoise-de-boutique',
          x: 22.5,
          y: 21.5,
          rotation: 0,
          shop: 'nulle-part',
        });
      }),
    ).toThrow(/commerce inconnu « nulle-part »/);
  });
});
