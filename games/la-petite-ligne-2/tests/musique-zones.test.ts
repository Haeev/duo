// Musique de la zone où se tient le joueur de cette machine (audit d'Aubrune, C29): la vraie
// carte, la vraie table et la vraie régie, sans zone donnée à la main.
import { describe, expect, it } from 'vitest';
import { choose, type MusicContext } from '../src/audio/musique/choix';
import { checkMusicTable } from '../src/audio/musique/contenu';
import type { MusicTable } from '../src/audio/musique/schemas';
import { loadMusicTable, parseMusicTable } from '../src/audio/musique/table';
import { ZoneFollower, zoneIn } from '../src/audio/musique/zones';
import { lotPlaces } from '../src/donnees/lots';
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

const DAY: MusicContext = {
  place: 'aubrune',
  zone: null,
  hour: 15,
  weather: 'clear',
  season: 'spring',
  phase: 'day',
  scene: null,
  events: [],
};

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

  it('ne change rien pour une simple traversée, même à bout de forces', () => {
    // Passages de la zone de la rivière relevés sur le graphe de la carte: la passerelle (9 m, à
    // demi-vitesse quand un besoin est à zéro) et la berge vers le moulin (25,4 m, à la marche).
    const { walkSpeed } = content.settings.movement;
    for (const seconds of [9 / (walkSpeed / 2), 25.4 / walkSpeed]) {
      const follower = new ZoneFollower(table.timing);
      follower.update(0.5, 'aubrune', { zone: null, indoor: false }, walkSpeed);
      for (let t = 0.5; t < seconds; t += 0.5)
        expect(
          follower.update(0.5, 'aubrune', { zone: 'riviere', indoor: false }, walkSpeed / 2),
        ).toBeNull();
    }
  });

  it("deux machines dans la même zone jouent ensemble, à la position de l'heure de session", async () => {
    const world = aubrune(15 * 60);
    stand(world, 0, VILLAGE);
    stand(world, 1, VILLAGE);
    let now = 1000;
    const pair = [
      machine(content, world, 0, table, () => now),
      machine(content, world, 1, table, () => now),
    ] as const;
    /** Les deux machines vivent le même temps, un demi-pas chacune. */
    const live = async (seconds: number): Promise<void> => {
      for (let t = 0; t < seconds; t += 0.5) {
        now += 0.5;
        for (const { wait } of pair) await wait(0.5);
      }
    };
    /** Où en est l'air de cette machine (s dans la boucle). */
    const position = ({ audio, director }: (typeof pair)[number]): number => {
      const last = audio.starts.at(-1);
      const seconds = table.tracks[director.state().track ?? '']?.seconds;
      if (last === undefined || seconds === undefined) throw new Error('aucun air');
      return (last.offset - table.timing.preroll + audio.now() - last.at) % seconds;
    };
    for (const { director } of pair) await director.ready();
    await live(hold);
    // L'un va à la rivière et revient; l'autre n'a pas bougé.
    stand(world, 0, RIVER);
    await live(table.timing.zoneHoldSeconds + 20);
    expect(pair[0].director.state().track).toBe('riviere');
    stand(world, 0, VILLAGE);
    await live(table.timing.zoneHoldSeconds + 2);
    expect(pair.map(({ director }) => director.state().track)).toEqual([
      'bourg-apres-midi',
      'bourg-apres-midi',
    ]);
    expect(Math.abs(position(pair[0]) - position(pair[1]))).toBeLessThan(0.05);
    const seconds = table.tracks['bourg-apres-midi']?.seconds ?? 0;
    expect(Math.abs(position(pair[0]) - (now % seconds))).toBeLessThan(0.05);
    for (const { director } of pair) director.dispose();
  });

  it("se recale sur l'heure de session après une pause de la machine", async () => {
    const world = aubrune(15 * 60);
    stand(world, 0, VILLAGE);
    let now = 1000;
    const { director, audio, wait } = machine(content, world, 0, table, () => now);
    const live = async (seconds: number): Promise<void> => {
      for (let t = 0; t < seconds; t += 0.5) {
        now += 0.5;
        await wait(0.5);
      }
    };
    await director.ready();
    await live(hold);
    const started = audio.starts.length;
    await live(20);
    expect(audio.starts.length).toBe(started);
    now += 7; // le son de la machine s'est arrêté, pas la session
    await live(4);
    const last = audio.starts.at(-1);
    expect(audio.starts.length).toBe(started + 2);
    expect(director.state().track).toBe('bourg-apres-midi');
    const seconds = table.tracks['bourg-apres-midi']?.seconds ?? 0;
    const position = (last?.offset ?? 0) - table.timing.preroll + audio.now() - (last?.at ?? 0);
    expect(Math.abs((position % seconds) - (now % seconds))).toBeLessThan(0.05);
    director.dispose();
  });

  it("après un silence voulu, l'air repart de son début, pas au milieu d'une phrase", async () => {
    const world = aubrune(15 * 60);
    stand(world, 0, VILLAGE);
    const copy = structuredClone(table);
    // Une plage plus large que la boucle (64 s): le début de l'air y tombe toujours.
    copy.pacings.normal = { playSeconds: [80, 160], quietSeconds: [10, 74] };
    let now = 1000;
    const { director, audio, wait } = machine(content, world, 0, copy, () => now);
    const live = async (seconds: number): Promise<void> => {
      for (let t = 0; t < seconds; t += 0.5) {
        now += 0.5;
        await wait(0.5);
      }
    };
    await director.ready();
    await live(hold + copy.timing.arrivalPlaySeconds);
    for (let i = 0; i < 700 && !director.state().quiet; i++) await live(0.5);
    expect(director.state()).toMatchObject({ quiet: true, track: null });
    let quiet = 0;
    while (director.state().quiet) {
      await live(0.5);
      quiet += 0.5;
      expect(quiet).toBeLessThanOrEqual(74);
    }
    expect(quiet).toBeGreaterThanOrEqual(9);
    expect((audio.starts.at(-1)?.offset ?? 0) - table.timing.preroll).toBeLessThan(1);
    director.dispose();
  });

  it("joue l'air de la rivière à chaque lieu que la carte met dans sa zone, et nulle part ailleurs", () => {
    const { map } = content.places.aubrune ?? {};
    const byWater = ['fosse', 'ile-insectes', 'saule-ile', 'vanne', 'greve-ile'];
    const inRiver: string[] = [];
    for (const [id, { x, y }] of Object.entries(map?.interests ?? {})) {
      const zone = zoneIn(map?.zones, x, y);
      const named = zone === null ? null : (table.zones.aubrune?.[zone] ?? null);
      const { track } = choose(table, { ...DAY, zone: named });
      if (track === 'riviere') inRiver.push(id);
      expect(track === 'riviere', id).toBe(zone === 'r');
    }
    expect(inRiver).toEqual(expect.arrayContaining(byWater));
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
        expect(
          content.places[place]?.map.zones?.[id] ??
            content.places[place]?.interiors.find((room) => room.id === id),
          `${place}.${id}`,
        ).toBeDefined();
    // Un intérieur inventé est refusé comme une zone inventée.
    const attic = structuredClone(table);
    attic.zones.aubrune = { ...attic.zones.aubrune, 'moulin-grenier': 'hors-du-bourg' };
    expect(checkMusicTable(parseMusicTable(attic), content, lotPlaces).join('\n')).toMatch(
      /zones\.aubrune\.moulin-grenier: ni zone ni intérieur de ce lieu/,
    );
    const problems = (rule: MusicTable['rules'][number]): string => {
      const copy = structuredClone(table);
      copy.rules.push(rule);
      return checkMusicTable(parseMusicTable(copy), content, lotPlaces).join('\n');
    };
    expect(
      problems({ id: 'faute', when: { zones: ['nulle-part'] }, play: null, pacing: 'steady' }),
    ).toMatch(/\(faute\): zone inconnue « nulle-part »/);
    expect(
      problems({
        id: 'ailleurs',
        when: { places: ['aubrune', 'essai-gare'], zones: ['riviere'] },
        play: null,
        pacing: 'steady',
      }),
    ).toMatch(/\(ailleurs\): « essai-gare » n'a aucune zone de la règle/);
  });
});
