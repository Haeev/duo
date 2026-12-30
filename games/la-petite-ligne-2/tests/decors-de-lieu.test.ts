// FJ01: les modèles d'un lieu à lots se lisent avec lui (`decors` de son `lot.json`, ADR 0029). Ce que
// le navigateur lit vraiment au lancement: `tests/e2e/decors-de-lieu.spec.ts`.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Group } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PAQUET } from '../outils/lieu/source';
import { readLots } from '../outils/lots-lieux';
import { decorsOfPlace, placeDecors } from '../src/donnees/lots';
import { DecorModels } from '../src/rendu/lieu/decors';
import { DECOR_MANIFEST, decorFiles } from '../src/rendu/lieu/decors-manifeste';

describe('les décors d’un lieu à lots', () => {
  it('le lancement ne demande pas ceux des lots; l’arrivée les demande tous, une fois', async () => {
    const lus: string[] = [];
    const late = new Set(['ville-mobilier.glb', 'ville-places.glb']);
    const models = new DecorModels(
      DECOR_MANIFEST,
      (file) => {
        lus.push(file);
        return Promise.resolve({ scene: new Group() } as unknown as GLTF);
      },
      undefined,
      late,
    );
    await models.ready;
    expect(lus.sort()).toEqual(decorFiles().filter((file) => !late.has(file)));
    lus.length = 0;
    await Promise.all([models.need(late), models.need(late)]);
    expect(lus.sort()).toEqual([...late].sort());
  });

  it('le jeu reçoit ce que déclarent les lots, et rien d’autre', () => {
    const lots = readLots(PAQUET);
    expect([...placeDecors].sort()).toEqual(lots.flatMap(({ decors }) => decors).sort());
    for (const { place, decors } of lots) expect(decorsOfPlace(place)).toEqual(decors);
    expect(decorsOfPlace('aubrune')).toEqual([]);
    const main = readFileSync(path.join(PAQUET, 'src/main.ts'), 'utf8');
    expect(main).toMatch(/gameDecorModels\(placeDecors\)/);
    expect(main).toMatch(/decorModels\(\)\.need\(decorsOfPlace\(place\)\)/);
    expect(main.match(/gameDecorModels\(/g), 'le premier appel décide: un seul').toHaveLength(1);
  });
});

describe('ce que la fabrication refuse', () => {
  let paquet = '';
  const ecrire = (fichier: string, json: unknown): void => {
    const complet = path.join(paquet, fichier);
    mkdirSync(path.dirname(complet), { recursive: true });
    writeFileSync(complet, typeof json === 'string' ? json : JSON.stringify(json));
  };
  beforeEach(() => {
    paquet = mkdtempSync(path.join(tmpdir(), 'duo-decors-'));
    const lot = { schema: 1, series: ['port'], portraits: [], pourquoi: 'essai' };
    ecrire('donnees-src/lieux/port/lot.json', { ...lot, decors: ['port-quai.glb'] });
    ecrire('donnees/commun/meubles/bitte.json', { series: 'port', model: 'bollard' });
    ecrire('donnees/commun/meubles/caisse.json', { series: 'bourg', model: 'crate' });
    ecrire('assets/commun/decors/port-quai.glb', '');
    ecrire('assets/commun/decors/decors.json', {
      models: { bollard: { file: 'port-quai.glb' }, crate: { file: 'commun.glb' } },
    });
  });
  afterEach(() => {
    rmSync(paquet, { recursive: true, force: true });
  });

  it('juste: le lot porte ses fichiers', () => {
    expect(readLots(paquet).map(({ decors }) => decors)).toEqual([['port-quai.glb']]);
  });

  it.each([
    ['un meuble commun', 'donnees/commun/meubles/plot.json', { series: 'bourg', model: 'bollard' }],
    ['un état de meuble', 'donnees/commun/meubles/plot.json', { states: { vieux: 'bollard' } }],
    ['un autre lieu', 'donnees/lieux/bourg/carte.json', { vegetation: [{ modeles: ['bollard'] }] }],
  ])(
    '%s montre un modèle réservé: refusé, avec le fichier, le modèle et le lieu',
    (_, fichier, json) => {
      ecrire(fichier, json);
      expect(() => readLots(paquet)).toThrow(
        `modèle « bollard » lu à l'arrivée à port seulement, mais cité par ${fichier}`,
      );
    },
  );

  it('chez lui, ou par un `id` du même nom, il se cite', () => {
    ecrire('donnees/lieux/port/carte.json', { objects: [{ model: 'bollard' }] });
    ecrire('donnees/commun/objets/bollard.json', { id: 'bollard' });
    expect(readLots(paquet)).toHaveLength(1);
  });

  it('un fichier absent, mal nommé ou pris par deux lieux est refusé', () => {
    const lot = { schema: 1, series: [], portraits: [], pourquoi: 'essai' };
    ecrire('donnees-src/lieux/quai/lot.json', { ...lot, decors: ['port-quai.glb'] });
    expect(() => readLots(paquet)).toThrow(/décor « port-quai\.glb » déjà dans le lot de port/);
    ecrire('donnees-src/lieux/quai/lot.json', { ...lot, decors: ['absent.glb'] });
    expect(() => readLots(paquet)).toThrow(/décor « absent\.glb » absent de assets/);
    ecrire('donnees-src/lieux/quai/lot.json', { ...lot, decors: ['../autre.glb'] });
    expect(() => readLots(paquet)).toThrow(/« decors/);
  });
});
