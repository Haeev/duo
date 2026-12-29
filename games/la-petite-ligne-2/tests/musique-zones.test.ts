// Musique de la zone où se tient le joueur de cette machine (audit d'Aubrune, C29): la vraie
// carte, la vraie table et la vraie régie, sans zone donnée à la main.
import { describe, expect, it } from 'vitest';
import { loadMusicTable, parseMusicTable } from '../src/audio/musique/table';
import { zoneIn } from '../src/audio/musique/zones';
import type { WorldState } from '../src/etat/monde';
import { zoneAt } from '../src/simulation/lieux/index';
import { gameContent, newSim } from './aides';
import { machine } from './aides-regie';

const content = gameContent();
const table = loadMusicTable();
const hold = table.timing.arrivalHoldSeconds + 2;

/** Deux endroits où l'on va: la fosse de la Baronne, au bord du bief, et la pompe de la place. */
const RIVER = interest('fosse');
const VILLAGE = interest('puits');

function interest(id: string): { x: number; y: number } {
  const found = content.places.aubrune?.map.interests?.[id];
  if (found === undefined) throw new Error(`Aubrune sans « ${id} »`);
  return { x: found.x, y: found.y };
}

function aubrune(minutes: number): WorldState {
  const { world } = newSim(content);
  world.common.place = 'aubrune';
  world.common.phase = 'day';
  world.common.weather = 'clear';
  world.common.day = 1;
  world.minutes = minutes;
  return world;
}

function stand(world: WorldState, player: 0 | 1, at: { x: number; y: number }): void {
  Object.assign(world.players[player].body, at);
}

describe('musique selon la zone', () => {
  it('joue le morceau de la rivière au bord de la rivière, celui du bourg au bourg', async () => {
    const world = aubrune(15 * 60);
    stand(world, 0, RIVER);
    const { director, wait } = machine(content, world);
    await director.ready();
    await wait(hold);
    expect(director.state()).toMatchObject({ rule: 'riviere', track: 'riviere' });
    stand(world, 0, VILLAGE);
    await wait(table.timing.zoneHoldSeconds + 1);
    expect(director.state()).toMatchObject({ rule: 'bourg-apres-midi', track: 'bourg-apres-midi' });
    director.dispose();
  });

  it('chacun entend la musique de sa zone sur sa machine', async () => {
    const world = aubrune(23 * 60);
    stand(world, 0, VILLAGE);
    stand(world, 1, RIVER);
    const machines = [machine(content, world, 0), machine(content, world, 1)];
    for (const { director, wait } of machines) {
      await director.ready();
      await wait(hold);
    }
    expect(machines.map(({ director }) => director.state().rule)).toEqual([
      'bourg-nuit',
      'riviere-la-nuit',
    ]);
    for (const { director } of machines) director.dispose();
  });

  it('ne change pas de morceau quand on longe la limite de la zone', async () => {
    const world = aubrune(15 * 60);
    stand(world, 0, VILLAGE);
    const { director, wait } = machine(content, world);
    await director.ready();
    await wait(hold);
    for (let i = 0; i < 6; i++) {
      stand(world, 0, i % 2 === 0 ? RIVER : VILLAGE);
      await wait(1);
      expect(director.state().rule).toBe('bourg-apres-midi');
    }
    director.dispose();
  });

  it('lit la même zone que les règles du jeu, partout dans Aubrune', () => {
    const world = aubrune(600);
    const place = content.places.aubrune;
    if (place === undefined) throw new Error('Aubrune absente');
    for (let y = 0.25; y < place.map.height; y += 3.5)
      for (let x = 0.25; x < place.map.width; x += 3.5)
        expect(zoneIn(place.map.zones, x, y), `${String(x)}, ${String(y)}`).toBe(
          zoneAt({ world, content }, x, y),
        );
  });

  it('ne nomme que des zones qui existent sur la carte de leur lieu', () => {
    for (const [place, names] of Object.entries(table.zones))
      for (const id of Object.keys(names))
        expect(content.places[place]?.map.zones?.[id], `${place}.${id}`).toBeDefined();
    const copy = structuredClone(table);
    copy.rules.push({ id: 'faute', when: { zones: ['nulle-part'] }, play: null, pacing: 'steady' });
    expect(() => parseMusicTable(copy)).toThrow(/\(faute\): zone inconnue « nulle-part »/);
  });
});
