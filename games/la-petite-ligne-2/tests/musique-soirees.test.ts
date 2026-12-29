// Musique des soirées et de la berge (relecture du temps 2: IC01, IC04 à IC06), vraie régie.
import { describe, expect, it } from 'vitest';
import { choose, type MusicContext } from '../src/audio/musique/choix';
import type { MusicTable } from '../src/audio/musique/schemas';
import { loadMusicTable, parseMusicTable } from '../src/audio/musique/table';
import type { WorldState } from '../src/etat/monde';
import { gameContent, newSim } from './aides';
import { machine } from './aides-regie';

const content = gameContent();
const table = loadMusicTable();
const hold = table.timing.arrivalHoldSeconds + 2;

function interest(id: string): { x: number; y: number } {
  const found = content.places.aubrune?.map.interests?.[id];
  if (found === undefined) throw new Error(`Aubrune sans « ${id} »`);
  return { x: found.x, y: found.y };
}

function aubrune(day: number, minutes: number): WorldState {
  const { world } = newSim(content);
  Object.assign(world.common, { place: 'aubrune', phase: 'day', weather: 'clear', day });
  world.minutes = minutes;
  world.progress.memory['aubrune.acte3.fini'] = { v: true, by: 'duo', day: 1 };
  Object.assign(world.players[0].body, interest('puits'), { speed: 1.5 });
  return world;
}

/**
 * Le bourg se tait longtemps, `SILENT_AFTER` s après l'arrivée: de quoi commencer une soirée en plein
 * silence. Avec `IN_PLAY`, on arrive juste après un silence de 500 s.
 */
const SILENT_AFTER = 80;
const IN_PLAY = (elapsed: number): number => 500 + elapsed;
function silent(): MusicTable {
  const copy = structuredClone(table);
  const rhythm = {
    playSeconds: [80, 80],
    quietSeconds: [500, 500],
  } satisfies MusicTable['pacings'][string];
  copy.pacings.normal = rhythm;
  copy.pacings.rare = rhythm;
  return parseMusicTable(copy);
}

const evening = (patch: Partial<MusicContext>): MusicContext => ({
  place: 'aubrune',
  zone: null,
  hour: 21.5,
  weather: 'clear',
  season: 'spring',
  phase: 'day',
  scene: null,
  events: [],
  ...patch,
});

describe('entrée des soirées', () => {
  it.each([
    ['la veillée', 9, 18 * 60 + 29, 18 * 60 + 30, 'air-valse-de-la-minute'],
    ['une fête', 13, 9 * 60 + 59, 10 * 60, 'air-marche-de-la-halte'],
    ['le mystère après 5 h 12', 9, 5 * 60 + 14, 5 * 60 + 16, 'mystere'],
  ])('%s coupe le silence en cours', async (_name, day, before, after, track) => {
    const world = aubrune(day, before);
    const { director, wait } = machine(content, world, 0, silent(), IN_PLAY);
    await director.ready();
    await wait(hold + SILENT_AFTER);
    expect(director.state().track).toBeNull();
    if (before > 6 * 60) expect(director.state().quiet).toBe(true);
    world.minutes = after;
    await wait(1.5);
    expect(director.state()).toMatchObject({ quiet: false, track });
    director.dispose();
  });

  it("une règle ordinaire n'interrompt pas un silence", async () => {
    const world = aubrune(9, 12 * 60 + 29);
    const { director, wait } = machine(content, world, 0, silent(), IN_PLAY);
    await director.ready();
    await wait(hold + SILENT_AFTER);
    world.minutes = 12 * 60 + 31;
    await wait(1.5);
    expect(director.state()).toMatchObject({ rule: 'bourg-apres-midi', quiet: true });
    director.dispose();
  });
});

describe('couches des soirées', () => {
  it('la veillée et les bals gardent toute leur musique après 21 h', () => {
    for (const events of [
      ['premiere-veillee-du-quai'],
      ['veillee-du-quai-ete'],
      ['fete-des-barrieres-fleuries'],
      ['concours-de-la-soupe'],
    ])
      expect(choose(table, evening({ events })).modifiers, events[0]).not.toContain(
        'nuit-depouillee',
      );
    // La pluie, elle, les feutre toujours.
    expect(
      choose(table, evening({ events: ['veillee-du-quai-ete'], weather: 'rain' })).modifiers,
    ).toContain('temps-couvert');
  });

  it('la Nuit des lumignons et le bourg gardent la couche de nuit', () => {
    expect(choose(table, evening({ events: ['nuit-des-lumignons'] })).modifiers).toContain(
      'nuit-depouillee',
    );
    expect(choose(table, evening({})).modifiers).toContain('nuit-depouillee');
  });

  it('une couche refusée mal écrite est refusée au contrôle', () => {
    const copy = structuredClone(table);
    copy.rules.push({
      id: 'faute',
      when: {},
      play: null,
      pacing: 'steady',
      without: ['nuit-depouile'],
    });
    expect(() => parseMusicTable(copy)).toThrow(/\(faute\): couche inconnue « nuit-depouile »/);
  });
});

describe('la valse reste au quai', () => {
  it("joue au bourg et dans ses maisons, pas au moulin, à la ferme ni au bord de l'eau", async () => {
    const world = aubrune(9, 19 * 60);
    const { director, wait } = machine(content, world);
    await director.ready();
    await wait(hold);
    expect(director.state().rule).toBe('veillee-du-quai');
    const room = (id: string): { x: number; y: number } => {
      const found = content.places.aubrune?.interiors.find((r) => r.id === id);
      if (found === undefined) throw new Error(`Aubrune sans intérieur « ${id} »`);
      return { x: found.at.x + 1.5, y: found.at.y + 1.5 };
    };
    for (const [spot, waltz] of [
      [interest('cour-moulin'), false],
      [interest('puits'), true],
      [interest('fosse'), false],
      [room('halte'), true],
      [interest('cour-ferme'), false],
      [room('moulin'), false],
      [interest('parvis'), true],
      [interest('coupe'), false],
    ] as const) {
      Object.assign(world.players[0].body, spot);
      await wait(table.timing.zoneHoldSeconds + 1);
      expect(director.state().rule === 'veillee-du-quai', JSON.stringify(spot)).toBe(waltz);
    }
    director.dispose();
  });
});

describe("s'arrêter au bord de l'eau", () => {
  it("le pêcheur entend l'air de la rivière en quelques secondes, le promeneur non", async () => {
    const { stillHoldSeconds, zoneHoldSeconds } = table.timing;
    expect(stillHoldSeconds).toBeLessThanOrEqual(6);
    const world = aubrune(1, 15 * 60);
    const { director, wait } = machine(content, world);
    await director.ready();
    await wait(hold);
    Object.assign(world.players[0].body, interest('fosse'));
    await wait(stillHoldSeconds + 2);
    expect(director.state().rule).toBe('bourg-apres-midi');
    // Il pose sa ligne: arrêté, il est là pour de bon.
    world.players[0].body.speed = 0;
    await wait(stillHoldSeconds + 1);
    expect(director.state().rule).toBe('riviere');
    expect(2 * stillHoldSeconds + 3).toBeLessThan(zoneHoldSeconds);
    director.dispose();
  });
});
