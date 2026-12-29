// Musique d'un lieu par ses seules données: scène, lieu factice avec sa zone, son intérieur et ses
// morceaux, et noms contrôlés contre le contenu (relecture du son, IA03, IB03 à IB07).
import type { Audio } from '@duo/sdk';
import { describe, expect, it } from 'vitest';
import { checkMusicTable } from '../src/audio/musique/contenu';
import { createGameMusic, type GameMusicOptions } from '../src/audio/musique/index';
import type { MusicTable } from '../src/audio/musique/schemas';
import { loadMusicTable, parseMusicTable } from '../src/audio/musique/table';
import { loadContent, type Content } from '../src/donnees/charger';
import { lotPlaces } from '../src/donnees/lots';
import type { WorldState } from '../src/etat/monde';
import { dataFiles, gameContent, newSim } from './aides';
import { fakeAudio, fakeRandom, machine } from './aides-regie';

const content = gameContent();
const table = loadMusicTable();
const hold = table.timing.arrivalHoldSeconds + 2;

/** Le problème que la table a face au contenu livré, après cette retouche. */
function problems(change: (copy: MusicTable) => void): string {
  const copy = structuredClone(table);
  change(copy);
  return checkMusicTable(parseMusicTable(copy), content, lotPlaces).join('\n');
}

function worldIn(from: Content, place: string, minutes: number): WorldState {
  const { world } = newSim(from);
  world.common.place = place;
  world.common.phase = 'day';
  world.common.weather = 'clear';
  world.minutes = minutes;
  return world;
}

describe('musique et contenu', () => {
  it('la table livrée ne nomme que des lieux, zones, scènes et fêtes qui existent', () => {
    expect(checkMusicTable(table, content, lotPlaces)).toEqual([]);
  });

  it('un nom inconnu est refusé, avec la règle fautive', () => {
    const rule = (when: MusicTable['rules'][number]['when']) => (copy: MusicTable) => {
      copy.rules.push({ id: 'faute', when, play: null, pacing: 'steady' });
    };
    expect(problems(rule({ places: ['aubrunne'] }))).toMatch(
      /\(faute\): lieu inconnu « aubrunne »/,
    );
    expect(problems(rule({ scenes: ['la-sonnerie'] }))).toMatch(
      /\(faute\): scène inconnue « la-sonnerie »/,
    );
    expect(problems(rule({ places: ['aubrune'], scenes: ['sonnerie'] }))).toMatch(
      /\(faute\): scène inconnue « sonnerie » \(aubrune\)/,
    );
    expect(problems(rule({ events: ['fete-perdue'] }))).toMatch(/fête inconnue « fete-perdue »/);
    expect(
      problems((copy) => {
        copy.zones.aubrune = { ...copy.zones.aubrune, zz: 'riviere' };
      }),
    ).toMatch(/zones\.aubrune\.zz: ni zone ni intérieur/);
    expect(
      problems((copy) => {
        copy.arrivals.ailleurs = 'reveil';
      }),
    ).toMatch(/arrivals\.ailleurs: lieu inconnu/);
    // Un lieu à lots, pas encore lu, ne se contrôle pas: il est connu, rien de plus.
    const [later] = lotPlaces;
    if (later === undefined) throw new Error('aucun lieu à lots');
    expect(problems(rule({ places: [later], scenes: ['pas-encore-lue'] }))).toBe('');
  });

  it('chez le joueur, un contenu qui ne suit pas la table ne bloque rien: le jeu démarre', () => {
    const warned: string[] = [];
    const options = {
      audio: fakeAudio().host as unknown as Audio,
      view: { content: { ...content, places: {} }, onEvent: () => () => undefined },
      random: fakeRandom,
      warn: (message: string) => warned.push(message),
    } as unknown as GameMusicOptions;
    expect(() => {
      createGameMusic(options).dispose();
    }).not.toThrow();
    expect(warned.join('\n')).toMatch(/lieu inconnu « aubrune »/);
  });
});

describe('scène de 5 h 12', () => {
  it("joue le mystère à Aubrune, même en plein silence de l'ambiance", async () => {
    const world = worldIn(content, 'aubrune', 15 * 60);
    const copy = structuredClone(table);
    copy.pacings.normal = { playSeconds: [80, 80], quietSeconds: [500, 500] };
    const { director, wait } = machine(content, world, 0, copy, (elapsed) => 500 + elapsed);
    await director.ready();
    await wait(hold + 80);
    expect(director.state()).toMatchObject({ quiet: true, track: null });
    const scene = { id: 'la-sonnerie-de-5h12', beat: 1 };
    Object.assign(world.common, { story: { scene } });
    // Les deux coups sonnent à nu jusqu'au bout de leur fichier (7 s), même lus tout de suite (IH08).
    await wait(1);
    expect(director.state()).toMatchObject({ rule: 'coups-a-nu', track: null });
    scene.beat = 2;
    await wait(1);
    expect(director.state()).toMatchObject({ rule: 'coups-a-nu', track: null });
    await wait(6);
    expect(director.state()).toMatchObject({ rule: 'sonnerie-mystere', track: 'mystere' });
    director.dispose();
  });
});

describe('lieu factice', () => {
  const FAKE = 'lieu-factice';

  /** `essai-gare` recopiée: une zone, un intérieur, ses morceaux de jour et de nuit. */
  function fakePlace(): Content {
    const files = dataFiles();
    for (const [path, value] of Object.entries(files))
      if (path === 'lieux/essai-gare/lieu.json' || path === 'lieux/essai-gare/carte.json')
        files[path.replace('essai-gare', FAKE)] = structuredClone(value);
    const def = files[`lieux/${FAKE}/lieu.json`] as Record<string, unknown>;
    Object.assign(def, {
      id: FAKE,
      links: [],
      activities: [],
      music: { day: 'bourg-aube', night: 'train' },
    });
    delete def.fishing;
    const map = files[`lieux/${FAKE}/carte.json`] as Record<string, unknown>;
    Object.assign(map, {
      objects: [],
      zones: {
        e: {
          name: 'Étang',
          act: 1,
          polygon: [
            [0, 0],
            [10, 0],
            [10, 10],
            [0, 10],
          ],
        },
      },
    });
    const loaded = loadContent(files);
    const place = loaded.places[FAKE];
    if (place === undefined) throw new Error('lieu factice absent');
    const room = { id: 'cave', at: { x: 20, y: 20 }, width: 4, height: 4 };
    return {
      ...loaded,
      places: { ...loaded.places, [FAKE]: { ...place, interiors: [room as never] } },
    };
  }

  it('a sa musique, celle de sa zone et celle de son intérieur, par les données seules', async () => {
    const from = fakePlace();
    const copy = structuredClone(table);
    copy.zones[FAKE] = { e: 'etang', cave: 'cave' };
    copy.rules.unshift(
      {
        id: 'etang',
        when: { places: [FAKE], zones: ['etang'] },
        play: 'riviere',
        pacing: 'steady',
      },
      { id: 'cave', when: { places: [FAKE], zones: ['cave'] }, play: 'mystere', pacing: 'steady' },
    );
    const mine = parseMusicTable(copy);
    expect(checkMusicTable(mine, from, lotPlaces)).toEqual([]);
    const world = worldIn(from, FAKE, 15 * 60);
    const body = world.players[0].body;
    Object.assign(body, { x: 15, y: 15 });
    const { director, wait } = machine(from, world, 0, mine);
    await director.ready();
    await wait(hold);
    // Aucune règle ne le nomme hors de sa zone: `music` de lieu.json joue, de jour puis de nuit.
    expect(director.state().track).toBe('bourg-aube');
    world.minutes = 23 * 60;
    await wait(1);
    expect(director.state().track).toBe('train');
    Object.assign(body, { x: 5, y: 5 });
    await wait(table.timing.zoneHoldSeconds + 1);
    expect(director.state().track).toBe('riviere');
    // Une porte passée change la musique bien plus vite qu'une limite longée.
    Object.assign(body, { x: 22, y: 22 });
    await wait(table.timing.doorHoldSeconds + 1);
    expect(director.state().track).toBe('mystere');
    director.dispose();
  });

  it('un morceau inconnu dans son lieu.json est refusé', () => {
    const from = fakePlace();
    const place = from.places[FAKE];
    if (place === undefined) throw new Error('lieu factice absent');
    const wrong = { ...place, def: { ...place.def, music: { day: 'perdu', night: 'train' } } };
    const places = { ...from.places, [FAKE]: wrong };
    expect(checkMusicTable(table, { ...from, places }, lotPlaces).join()).toMatch(
      /lieux\/lieu-factice\/lieu\.json: music: morceau inconnu « perdu »/,
    );
  });
});
