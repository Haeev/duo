// Musique des scènes de 5 h 12 (relecture du temps 4: IG03, IG04, IH02, IH03, IH08): chaque scène de
// la fenêtre a sa règle, ses coups sonnent à nu quelle que soit la lecture, et l'air ne s'éteint pas
// avec elle. Vraies données, vraie régie.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import soundEvents from '../src/audio/donnees/evenements.json';
import { choose, type MusicChoice, type MusicContext } from '../src/audio/musique/choix';
import { checkMusicTable } from '../src/audio/musique/contenu';
import { loadMusicTable, parseMusicTable } from '../src/audio/musique/table';
import { lotPlaces } from '../src/donnees/lots';
import type { WorldState } from '../src/etat/monde';
import { sceneKey } from '../src/simulation/quetes/faits';
import { gameContent, newSim } from './aides';
import { machine, type FakeAudio } from './aides-regie';

const content = gameContent();
const table = loadMusicTable();
const hold = table.timing.arrivalHoldSeconds + 2;
const SESSION = 1_798_000_000;
const FROM = (table.bands['cinq-douze']?.[0] ?? 0) * 60;
const TO = (table.bands['apres-douze']?.[1] ?? 0) * 60;

/** Scène de la fenêtre laissée sous la musique du moment, et pourquoi. Aucune aujourd'hui. */
const EXCEPTIONS: Readonly<Record<string, string>> = {};

/** Scènes que l'heure peut lancer entre 5 h et 5 h 45. */
const inWindow = Object.entries(content.places).flatMap(([place, { scenes }]) =>
  Object.values(scenes)
    .filter(({ trigger }) => {
      if (trigger === null) return false;
      if (trigger.at !== null) return trigger.at >= FROM && trigger.at < TO;
      return trigger.when.some((c) => {
        if (c.type !== 'time_is') return false;
        const holds = (m: number): boolean =>
          c.from < c.to ? m >= c.from && m < c.to : m >= c.from || m < c.to;
        for (let m = FROM; m < TO; m += 1) if (holds(m)) return true;
        return false;
      });
    })
    .map((scene) => ({ place, id: scene.id, beats: scene.beats.length })),
);

const context = (patch: Partial<MusicContext>): MusicContext => ({
  place: 'aubrune',
  zone: null,
  hour: 5.2,
  weather: 'clear',
  season: 'spring',
  phase: 'day',
  scene: null,
  events: [],
  ...patch,
});

/** Durée (s) d'un effet, mesurée sur le fichier livré. */
function soundSeconds(id: string): number {
  const [head = '', ...rows] = readFileSync(
    new URL('../assets-src/son/mesures.csv', import.meta.url),
    'utf8',
  )
    .trim()
    .split('\n');
  const cells = rows.map((row) => row.split(';')).find((row) => row[0] === `effets/${id}.ogg`);
  const seconds = Number(cells?.[head.split(';').indexOf('duree_s')]);
  if (!Number.isFinite(seconds)) throw new Error(`durée de « ${id} » inconnue`);
  return seconds;
}

/** Les coups de chaque scène de la fenêtre: à quel temps, combien de secondes. */
const bells = soundEvents.rules.flatMap((rule) => {
  const { scene, beat } = (rule.where ?? {}) as { scene?: string; beat?: number };
  const found = inWindow.find(({ id }) => id === scene);
  return rule.on === 'scene_beat' && found !== undefined && beat !== undefined
    ? [{ ...found, beat, seconds: soundSeconds(rule.sound) }]
    : [];
});

function aubrune(minutes: number): WorldState {
  const { world } = newSim(content);
  Object.assign(world.common, { place: 'aubrune', phase: 'day', weather: 'clear', day: 3 });
  world.minutes = minutes;
  return world;
}
const play = (world: WorldState, id: string, beat: number): void => {
  Object.assign(world.common, { story: { tracked: [null, null], queue: [], scene: { id, beat } } });
};
/** Un arrêt demandé, et la source qu'il vise: le dernier demandé l'emporte. */
type Stop = FakeAudio['stops'][number] & { readonly source: object };
const session = (elapsed: number): number => SESSION + elapsed;

describe('scènes lancées entre 5 h et 5 h 45', () => {
  it('ce sont les quatre scènes de 5 h 12', () => {
    expect(inWindow.map(({ id }) => id).sort()).toEqual([
      'en-voiture',
      'l-autorail-creme',
      'la-pose-longue',
      'la-sonnerie-de-5h12',
    ]);
    expect(bells).toHaveLength(inWindow.length);
  });

  it.each(inWindow)('$id est nommée par sa règle, du premier temps au dernier', (scene) => {
    if (scene.id in EXCEPTIONS) return;
    for (let beat = 0; beat < scene.beats; beat++)
      for (const age of [0, 60]) {
        const beatAges = Array.from({ length: beat + 1 }, () => age);
        const { rule } = choose(
          table,
          context({ place: scene.place, scene: scene.id, beat, beatAges }),
        );
        const when = table.rules.find((r) => r.id === rule)?.when;
        expect(when?.scenes, `${scene.id}, temps ${String(beat)}`).toContain(scene.id);
      }
  });

  it.each(bells)('$id: ses coups à nu, puis son air, que l’on lise vite ou non', (bell) => {
    const heard = (beat: number, since: number): string | null => {
      const beatAges = Array.from({ length: beat + 1 }, (_, b) => (b <= bell.beat ? since : 0));
      return choose(table, context({ scene: bell.id, beat, beatAges })).track;
    };
    for (let beat = 0; beat < bell.beat; beat++) {
      const beatAges = Array.from({ length: beat + 1 }, () => 60);
      expect(choose(table, context({ scene: bell.id, beat, beatAges })).track).toBeNull();
    }
    for (const beat of [bell.beat, bell.beat + 1, bell.beats - 1]) {
      expect(heard(beat, bell.seconds - 0.1), `temps ${String(beat)}`).toBeNull();
      expect(heard(beat, bell.seconds + 1), `temps ${String(beat)}`).not.toBeNull();
    }
  });
});

describe('coups de cloche des scènes', () => {
  const tolls = soundEvents.rules.flatMap((rule) => {
    const { scene, beat } = (rule.where ?? {}) as { scene?: string; beat?: number };
    return rule.on === 'scene_beat' && scene !== undefined && beat !== undefined
      ? [{ scene, beat, seconds: soundSeconds(rule.sound) }]
      : [];
  });

  it.each(tolls)('$scene: rien ne couvre les coups, à toute heure', ({ scene, beat, seconds }) => {
    const heard = (hour: number, since: number): MusicChoice =>
      choose(
        table,
        context({ hour, scene, beat, beatAges: Array.from({ length: beat + 1 }, () => since) }),
      );
    for (const hour of [5.2, 5.5, 22.5, 23.75, 0.5]) {
      expect(heard(hour, 0).track).toBeNull();
      expect(heard(hour, 0).clearSeconds).toBeLessThanOrEqual(0.3);
      expect(heard(hour, seconds - 0.1).track).toBeNull();
      expect(heard(hour, seconds + 0.1).track).not.toBeNull();
    }
  });

  it('« La Fêlée sonne »: l’air de nuit revient après les trois coups fêlés', async () => {
    const world = aubrune(23 * 60 + 45);
    const { director, audio, wait } = machine(content, world, 0, table, session);
    await director.ready();
    await wait(hold);
    expect(director.state().track).toBe('bourg-nuit');
    const stops = audio.stops.length;
    play(world, 'la-felee-sonne', 0);
    await wait(1);
    expect(audio.stops.length).toBeGreaterThan(stops);
    for (const { until } of audio.stops.slice(stops))
      expect(until).toBeLessThanOrEqual(audio.now());
    await wait(3);
    expect(director.state().track).toBeNull();
    await wait(2);
    expect(director.state().track).toBe('bourg-nuit');
    director.dispose();
  });

  it('l’air se tait dès l’annonce des coups, sans attendre le tic suivant (II03)', async () => {
    const world = aubrune(320);
    const { director, audio, send, wait } = machine(content, world, 0, table, session);
    await director.ready();
    await wait(hold);
    expect(director.state().track).toBe('mystere');
    const stops = audio.stops.length;
    play(world, 'en-voiture', 1);
    // Une image de 10 ms, loin du prochain tic.
    director.frame(0.01);
    expect(audio.stops.length).toBe(stops);
    send({ type: 'scene_beat', scene: 'en-voiture', beat: 1 });
    director.frame(0.01);
    expect(audio.stops.length).toBeGreaterThan(stops);
    director.dispose();
  });

  it('« Écouter » au carnet ne couvre pas les coups (IK04)', async () => {
    const world = aubrune(312);
    const { director, audio, wait } = machine(content, world, 0, table, session);
    await director.ready();
    await wait(hold);
    expect(director.listen('air-marche-de-la-halte')).toBe(true);
    await wait(1);
    const stops = audio.stops.length;
    play(world, 'la-sonnerie-de-5h12', 0);
    await wait(1);
    // La scène arrête l'écoute; le bouton n'attend que les coups eux-mêmes (IQ05).
    expect(director.listening()).toBeNull();
    expect(director.waits()).toBe(false);
    expect(audio.stops.length).toBeGreaterThan(stops);
    for (const { until } of audio.stops.slice(stops))
      expect(until).toBeLessThanOrEqual(audio.now());
    play(world, 'la-sonnerie-de-5h12', 1);
    await wait(0.5);
    expect(director.waits()).toBe(true);
    expect(director.listen('air-marche-de-la-halte')).toBe(false);
    await wait(6.5);
    expect(director.waits()).toBe(true);
    await wait(0.5);
    expect(director.waits()).toBe(false);
    await wait(0.5);
    expect(director.state().track).toBe('mystere');
    expect(director.listen('air-marche-de-la-halte')).toBe(true);
    director.dispose();
  });

  it('partie rouverte en pleine scène: pas de vide pour des coups qui ne sonnent pas (IK03)', async () => {
    const world = aubrune(312);
    play(world, 'la-sonnerie-de-5h12', 3);
    const { director, wait } = machine(content, world, 0, table, session);
    await director.ready();
    await wait(hold);
    expect(director.state().track).toBe('mystere');
    director.dispose();
  });

  it('scène lue d’une traite: le mystère attend la fin de la sonnerie (II03)', async () => {
    const world = aubrune(312);
    const { director, wait } = machine(content, world, 0, table, session);
    await director.ready();
    await wait(hold);
    play(world, 'la-sonnerie-de-5h12', 1);
    await wait(2);
    world.common.story = { tracked: [null, null], queue: [], scene: null };
    world.progress.memory[sceneKey('aubrune', 'la-sonnerie-de-5h12')] = {
      v: 3,
      by: 'duo',
      day: 3,
    };
    await wait(4);
    expect(director.state().track).toBeNull();
    await wait(2);
    expect(director.state().track).toBe('mystere');
    director.dispose();
  });
});

describe('noms des scènes vécues', () => {
  it('un nom mal écrit dans `seen` est refusé', () => {
    const copy = structuredClone(table);
    copy.rules.push({
      id: 'faute',
      when: { places: ['aubrune'], seen: ['la-sonerie'] },
      play: 'mystere',
      pacing: 'steady',
    });
    expect(checkMusicTable(parseMusicTable(copy), content, lotPlaces).join()).toMatch(
      /\(faute\): scène inconnue « la-sonerie »/,
    );
  });
});

describe('matin du mystère, par la vraie régie', () => {
  it('« En voiture » a sa musique, l’horloge arrêtée à 5 h 12', async () => {
    const world = aubrune(312);
    const { director, wait } = machine(content, world, 0, table, session);
    await director.ready();
    await wait(hold);
    play(world, 'en-voiture', 1);
    await wait(2);
    expect(director.state().track).toBeNull();
    play(world, 'en-voiture', 5);
    await wait(9);
    expect(director.state().track).toBe('air-sonnerie-de-5h12');
    await wait(60);
    expect(director.state().track).toBe('air-sonnerie-de-5h12');
    director.dispose();
  });

  it('une scène tardive éteint le mystère avant ses coups', async () => {
    const world = aubrune(321);
    const { director, audio, wait } = machine(content, world, 0, table, session);
    await director.ready();
    await wait(hold);
    expect(director.state().track).toBe('mystere');
    const stops = audio.stops.length;
    // Le premier temps est un fondu d'une seconde; les coups partent au suivant.
    play(world, 'en-voiture', 0);
    await wait(1);
    expect(audio.stops.length).toBeGreaterThan(stops);
    for (const { until } of audio.stops.slice(stops))
      expect(until).toBeLessThanOrEqual(audio.now());
    director.dispose();
  });

  it('un air déjà en train de s’éteindre se tait aussi avant les coups', async () => {
    const world = aubrune(344);
    const { director, audio, wait } = machine(content, world, 0, table, session);
    await director.ready();
    await wait(hold);
    world.minutes = 346; // le mystère laisse la place à l'aube, en 6 s
    await wait(1);
    play(world, 'en-voiture', 0);
    await wait(1);
    const last = new Map((audio.stops as Stop[]).map(({ source, until }) => [source, until]));
    expect(last.size).toBeGreaterThanOrEqual(4);
    for (const until of last.values()) expect(until).toBeLessThanOrEqual(audio.now());
    director.dispose();
  });

  it.each([
    ['la-sonnerie-de-5h12', 'mystere'],
    ['la-pose-longue', 'mystere'],
    ['l-autorail-creme', 'mystere'],
    // Son écran de fin de chapitre s'ouvre ensuite: il se ferme sur l'air de l'adieu.
    ['en-voiture', 'air-sonnerie-de-5h12'],
  ])('%s finie à 5 h 12, %s continue sans trou jusqu’à 5 h 45', async (id, air) => {
    const world = aubrune(311);
    const { director, audio, wait } = machine(content, world, 0, table, session);
    await director.ready();
    await wait(hold);
    expect(director.state().track).toBeNull();
    world.minutes = 312;
    play(world, id, 2);
    await wait(10);
    expect(director.state().track).toBe(air);
    const stops = audio.stops.length;
    world.common.story = {
      tracked: [null, null],
      queue: [],
      scene: null,
      ...(id === 'en-voiture'
        ? { ending: { place: 'aubrune', id: 'a-suivre-hautefonte', closed: [false, false] } }
        : {}),
    };
    world.progress.memory[sceneKey('aubrune', id)] = { v: 3, by: 'duo', day: 3 };
    for (; world.minutes < 344; world.minutes += 1) await wait(1);
    expect(director.state().track).toBe(air);
    expect(audio.stops.length).toBe(stops);
    director.dispose();
  });

  it('départ pris après 5 h 45: l’air de l’adieu tient sous l’écran de fin (IK01)', async () => {
    const world = aubrune(352);
    const { director, audio, wait } = machine(content, world, 0, table, session);
    await director.ready();
    await wait(hold);
    play(world, 'en-voiture', 1);
    await wait(10);
    expect(director.state().track).toBe('air-sonnerie-de-5h12');
    const stops = audio.stops.length;
    const story = { tracked: [null, null] as [null, null], queue: [], scene: null };
    // Le départ se prend une seconde après la scène, puis l'écran s'ouvre.
    world.common.story = { ...story, departure: { to: 'hautefonte', since: 1, ending: null } };
    await wait(1);
    const ending = { place: 'aubrune', id: 'a-suivre-hautefonte' };
    world.common.story = { ...story, ending: { ...ending, closed: [true, false] } };
    for (; world.minutes < 368; world.minutes += 1) await wait(1);
    expect(director.state().track).toBe('air-sonnerie-de-5h12');
    expect(audio.stops.length).toBe(stops);
    // L'écran fermé par les deux, le matin reprend.
    world.common.story = story;
    await wait(1);
    expect(director.state().track).toBe('bourg-aube');
    director.dispose();
  });

  it('un matin sans scène, l’ambiance reste seule jusqu’à 5 h 15', async () => {
    const world = aubrune(313);
    world.progress.memory[sceneKey('aubrune', 'la-sonnerie-de-5h12')] = { v: 2, by: 'duo', day: 2 };
    const { director, wait } = machine(content, world, 0, table, session);
    await director.ready();
    await wait(hold);
    expect(director.state().track).toBeNull();
    director.dispose();
  });
});
