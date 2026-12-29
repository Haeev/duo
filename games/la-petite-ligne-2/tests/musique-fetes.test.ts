// Musique des fêtes après une reprise, et chez l'invité qui rejoint (audit d'Aubrune, C72).
import { describe, expect, it } from 'vitest';
import { loadMusicTable } from '../src/audio/musique/table';
import type { WorldState } from '../src/etat/monde';
import { calendarOf, eventDayKey } from '../src/simulation/monde/calendrier';
import { gameContent, newSim } from './aides';
import { machine } from './aides-regie';

const content = gameContent();
const FEAST = 'fete-des-barrieres-fleuries';
const hold = loadMusicTable().timing.arrivalHoldSeconds + 2;

/** Aubrune à 15 h le jour de la fête des barrières (le 13 du printemps), histoire finie. */
function feastDay(): WorldState {
  const { world } = newSim(content);
  world.common.place = 'aubrune';
  world.common.phase = 'day';
  world.common.weather = 'clear';
  world.common.day = 13;
  world.minutes = 15 * 60;
  world.progress.memory['aubrune.acte3.fini'] = { v: true, by: 'duo', day: 9 };
  expect(calendarOf(content, 13)).toMatchObject({ season: 'spring', dayOfSeason: 13 });
  return world;
}

describe('musique des fêtes', () => {
  it("se joue après une reprise, l'annonce passée avant la première image", async () => {
    const { director, send, wait } = machine(content, feastDay());
    await director.ready();
    send({ type: 'calendar_started', place: 'aubrune', event: FEAST });
    await wait(hold);
    expect(director.state()).toMatchObject({
      rule: 'fete-barrieres-jour',
      track: 'air-marche-de-la-halte',
    });
    director.dispose();
  });

  it("se joue chez l'invité qui rejoint et n'a reçu aucune annonce", async () => {
    const { director, wait } = machine(content, feastDay(), 1);
    await director.ready();
    await wait(hold);
    expect(director.state().rule).toBe('fete-barrieres-jour');
    director.dispose();
  });

  it("s'arrête à l'heure de fin, sans annonce", async () => {
    const world = feastDay();
    const { director, wait } = machine(content, world);
    await director.ready();
    await wait(hold);
    world.minutes = 22 * 60 + 1;
    await wait(1);
    expect(director.state().rule).toBe('bourg-nuit');
    director.dispose();
  });

  it('garde la valse de la première veillée toute la soirée, la scène une fois vécue', async () => {
    const world = feastDay();
    world.common.day = 9;
    world.minutes = 19 * 60;
    const { director, wait } = machine(content, world);
    await director.ready();
    await wait(hold);
    expect(director.state().rule).toBe('veillee-du-quai');
    // L'hôte a noté son début; la scène vécue retire ensuite une de ses conditions.
    world.progress.memory[eventDayKey('aubrune', 'premiere-veillee-du-quai')] = {
      v: 9,
      by: 'duo',
      day: 9,
    };
    world.progress.memory['aubrune.veillee.premiere'] = { v: true, by: 'duo', day: 9 };
    await wait(1);
    expect(director.state().rule).toBe('veillee-du-quai');
    world.minutes = 22 * 60 + 1;
    await wait(1);
    expect(director.state().rule).toBe('bourg-nuit');
    director.dispose();
  });

  it("n'est pas jouée un jour ordinaire", async () => {
    const world = feastDay();
    world.common.day = 9;
    const { director, wait } = machine(content, world);
    await director.ready();
    await wait(hold);
    expect(director.state().rule).toBe('bourg-apres-midi');
    director.dispose();
  });
});
