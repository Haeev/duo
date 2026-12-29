// Thème d'arrivée, jingles et écoute (relecture du temps 6: IN01 à IN07): ce que les joueurs entendent
// en montant, en roulant, en posant le pied sur le quai.
import { describe, expect, it } from 'vitest';
import ambience from '../src/audio/donnees/ambiances.json';
import { aboardLayer, onlyLayer } from '../src/audio/ambiance';
import { choose, type MusicContext } from '../src/audio/musique/choix';
import { createMusicDirector, type MusicDirector } from '../src/audio/musique/regie';
import { loadMusicTable } from '../src/audio/musique/table';
import { loadTables } from '../src/audio/table';
import type { WorldState } from '../src/etat/monde';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { idleInput } from '../src/simulation/noyau/entrees';
import { step } from '../src/simulation/noyau/pas';
import { gameContent, newSim } from './aides';
import { fakeAudio, fakeRandom, type FakeAudio } from './aides-regie';

const content = gameContent();
const table = loadMusicTable();
const STEP = 1 / 30;

interface Heard {
  readonly director: MusicDirector;
  readonly audio: FakeAudio;
  /** Fichiers partis et gardés, dans l'ordre (un départ aussitôt repris ne s'entend pas). */
  played(): readonly string[];
  send(...events: GameEvent[]): void;
  frames(seconds: number, each?: () => void): Promise<void>;
}

/** La régie d'un joueur sur ce monde, image par image; chaque tampon porte le nom de son fichier. */
async function listenTo(world: WorldState, local: 0 | 1 = 0): Promise<Heard> {
  const audio = fakeAudio();
  const listeners: ((event: GameEvent) => void)[] = [];
  const sources: { file: string; at: number; stopped: number | null }[] = [];
  const context = audio.host.context as unknown as Record<string, () => Record<string, unknown>>;
  const make = context.createBufferSource;
  if (make === undefined) throw new Error('contexte factice');
  context.createBufferSource = () => {
    const node = make();
    const [start, stop] = [node.start, node.stop] as [
      (at: number, offset?: number) => void,
      (at?: number) => void,
    ];
    const entry = { file: '', at: 0, stopped: null as number | null };
    node.start = (at: number, offset?: number) => {
      Object.assign(entry, { file: (node.buffer as { file: string }).file, at });
      sources.push(entry);
      start(at, offset);
    };
    node.stop = (at: number = audio.now()) => {
      entry.stopped = at;
      stop(at);
    };
    return node;
  };
  const director = createMusicDirector({
    host: audio.host,
    view: {
      content,
      localIndex: () => local,
      world: () => world,
      onEvent: (listener: (event: GameEvent) => void) => {
        listeners.push(listener);
        return () => undefined;
      },
    } as never,
    table,
    assetUrl: (file) => file,
    random: fakeRandom,
    load: (url) => Promise.resolve({ duration: 70, file: url } as unknown as AudioBuffer),
    sessionNow: () => (1_798_000_000 + audio.now()) * 1000,
  });
  await director.ready();
  return {
    director,
    audio,
    played: () =>
      sources.filter((s) => s.stopped === null || s.stopped > s.at + 0.01).map((s) => s.file),
    send(...events) {
      for (const event of events) for (const listener of listeners) listener(event);
    },
    async frames(seconds, each) {
      for (let t = 0; t < seconds; t += STEP) {
        each?.();
        audio.advance(STEP);
        director.frame(STEP);
        if (Math.floor(t * 4) !== Math.floor((t - STEP) * 4))
          await new Promise((resolve) => setTimeout(resolve, 0));
      }
    },
  };
}

const THEME = table.jingles['arrivee-aubrune']?.file ?? '';
const fileOf = (jingle: string): string => table.jingles[jingle]?.file ?? '';
const count = (files: readonly string[], file: string): number =>
  files.filter((f) => f === file).length;
const jinglesOf = (heard: Heard): readonly string[] =>
  heard.played().filter((file) => Object.values(table.jingles).some((j) => j.file === file));

function at(place: string, patch: Partial<WorldState['common']> = {}): WorldState {
  const { world } = newSim(content);
  Object.assign(world.common, { place, phase: 'day', weather: 'clear', day: 3, ...patch });
  world.minutes = 10 * 60;
  return world;
}

describe('thème d’arrivée (IN01)', () => {
  it('le lieu change au départ du train: rien; il sonne une fois, quand on descend', async () => {
    const world = at('train-de-nuit');
    const heard = await listenTo(world);
    await heard.frames(2);
    Object.assign(world.common, { place: 'aubrune', phase: 'travel' });
    await heard.frames(8);
    expect(count(heard.played(), THEME)).toBe(0);
    expect(heard.director.state().track).toBe('train');
    world.common.phase = 'arrival';
    // Le train s'arrête d'abord (IQ02).
    await heard.frames(table.timing.trainStopSeconds - 0.6);
    expect(count(heard.played(), THEME)).toBe(0);
    world.common.phase = 'day';
    await heard.frames(1.2);
    expect(count(heard.played(), THEME)).toBe(1);
    await heard.frames(8);
    expect(count(heard.played(), THEME)).toBe(1);
    expect(heard.director.state().track).toBe('bourg-matin');
    heard.director.dispose();
  });

  it('monter puis redescendre sans partir ne le rejoue pas', async () => {
    const world = at('aubrune');
    const heard = await listenTo(world);
    await heard.frames(8);
    world.common.phase = 'boarding';
    await heard.frames(3);
    world.common.phase = 'day';
    await heard.frames(3);
    expect(count(heard.played(), THEME)).toBe(1);
    heard.director.dispose();
  });

  it('un vrai trajet: de la dernière étape au quai, jamais deux mélodies à la fois', async () => {
    const sim = newSim(content);
    const { world } = sim;
    Object.assign(world.common, { place: 'essai-gare', phase: 'day', weather: 'clear', day: 3 });
    world.minutes = 10 * 60;
    world.progress.opened = ['essai-gare', 'essai-halte'];
    for (const p of [0, 1] as const) Object.assign(world.players[p].body, { x: 12, y: 12 });
    const heard = await listenTo(world);
    let seq = 0;
    const live = (seconds: number): Promise<void> =>
      heard.frames(seconds, () => {
        seq += 1;
        step(sim, [idleInput(seq), idleInput(seq)], []);
        heard.send(...sim.events);
      });
    await live(8);
    const before = jinglesOf(heard).length;
    // L'histoire emmène le duo; la quête finit au même pas que le départ.
    world.common.story = {
      tracked: [null, null],
      scene: null,
      queue: [],
      departure: { to: 'essai-halte', since: world.tick, ending: null },
    };
    heard.send({ type: 'quest_done', quest: 'q' });
    for (let i = 0; i < 40 && world.common.phase !== 'travel'; i++) await live(0.25);
    expect(world.common).toMatchObject({ place: 'essai-halte', phase: 'travel' });
    await live(3);
    expect(jinglesOf(heard).slice(before)).toEqual([fileOf('quete-terminee')]);
    for (const player of [0, 1] as const)
      step(
        sim,
        [idleInput((seq += 1)), idleInput(seq)],
        [{ player, intent: { type: 'place_loaded', place: 'essai-halte' } }],
      );
    for (let i = 0; i < 240 && world.common.phase !== 'day'; i++) await live(0.25);
    expect(world.common.phase).toBe('day');
    await live(8);
    expect(jinglesOf(heard).slice(before)).toEqual([fileOf('quete-terminee'), THEME]);
    heard.director.dispose();
  }, 20_000);
});

describe('jingles d’une même image (IN03)', () => {
  const step1: GameEvent = { type: 'quest_step_done', quest: 'q', step: 's', by: 0 };
  const done: GameEvent = { type: 'quest_done', quest: 'q' };

  it.each([
    ['l’étape puis la fin', [step1, done]],
    ['la fin puis l’étape', [done, step1]],
  ] as const)('%s: seule la fin de quête sonne', async (_name, events) => {
    const heard = await listenTo(at('aubrune'));
    await heard.frames(8);
    const before = jinglesOf(heard).length;
    heard.send(...events);
    await heard.frames(1);
    expect(jinglesOf(heard).slice(before)).toEqual([fileOf('quete-terminee')]);
    heard.director.dispose();
  });

  it('deux images de suite: chacun sonne', async () => {
    const heard = await listenTo(at('aubrune'));
    await heard.frames(8);
    const before = jinglesOf(heard).length;
    heard.send(step1);
    await heard.frames(1);
    heard.send(done);
    await heard.frames(1);
    expect(jinglesOf(heard).slice(before)).toEqual([
      fileOf('etape-quete'),
      fileOf('quete-terminee'),
    ]);
    heard.director.dispose();
  });

  it('l’importance est l’ordre de la table: arriver, finir, compléter, se réveiller, trouver', () => {
    expect(Object.keys(table.jingles)).toEqual([
      'arrivee-aubrune',
      'quete-terminee',
      'collection-complete',
      'reveil',
      'prise-nouvelle',
      'repas-partage',
      'etape-quete',
    ]);
  });
});

describe('coups de cloche à nu', () => {
  const scene = (world: WorldState, id: string | null, beat = 0): void => {
    Object.assign(world.common, {
      story: { tracked: [null, null], queue: [], scene: id === null ? null : { id, beat } },
    });
  };

  it('un jingle attend la fin des coups, le plus important seulement (IN04)', async () => {
    const world = at('aubrune');
    world.minutes = 312;
    const heard = await listenTo(world);
    await heard.frames(8);
    const before = jinglesOf(heard).length;
    scene(world, 'la-sonnerie-de-5h12', 1);
    // Nés au même pas que les coups, avant ou après eux: ils attendent aussi.
    heard.send(
      {
        type: 'collection_found',
        player: 0,
        entry: 'x',
        category: 'poissons',
        first: true,
        mine: true,
      },
      { type: 'scene_beat', scene: 'la-sonnerie-de-5h12', beat: 1 },
      { type: 'quest_step_done', quest: 'q', step: 's', by: 0 },
    );
    await heard.frames(2);
    heard.send({ type: 'quest_done', quest: 'q' });
    await heard.frames(4.5);
    expect(jinglesOf(heard)).toHaveLength(before);
    await heard.frames(2);
    expect(jinglesOf(heard).slice(before)).toEqual([fileOf('quete-terminee')]);
    heard.director.dispose();
  });

  it('« L’autorail crème » rendue après une pause: pas de vide pour des coups passés (IN06)', async () => {
    const world = at('aubrune');
    world.minutes = 320;
    const heard = await listenTo(world);
    await heard.frames(8);
    scene(world, 'l-autorail-creme', 1);
    await heard.frames(12);
    expect(heard.director.state().track).toBe('mystere');
    // Personne au rendez-vous: elle cède la place, puis reprend à son attente.
    scene(world, null);
    await heard.frames(5);
    scene(world, 'l-autorail-creme', 2);
    await heard.frames(1);
    expect(heard.director.state()).toMatchObject({
      rule: 'autorail-creme-mystere',
      track: 'mystere',
    });
    heard.director.dispose();
  });

  it('partie rouverte AVANT les coups: eux sonnent, donc à nu (IK03)', async () => {
    const world = at('aubrune');
    world.minutes = 312;
    scene(world, 'la-sonnerie-de-5h12', 0);
    const heard = await listenTo(world);
    await heard.frames(1);
    scene(world, 'la-sonnerie-de-5h12', 1);
    heard.send({ type: 'scene_beat', scene: 'la-sonnerie-de-5h12', beat: 1 });
    await heard.frames(6);
    expect(heard.director.state().track).toBeNull();
    await heard.frames(2);
    expect(heard.director.state().track).toBe('mystere');
    heard.director.dispose();
  });
});

describe('écran de fin de chapitre, fermé pour de bon (IK01)', () => {
  it('l’adieu tient jusqu’à ce que les deux joueurs l’aient fermé', async () => {
    const sim = newSim(content);
    const { world } = sim;
    Object.assign(world.common, { place: 'aubrune', phase: 'day', weather: 'clear', day: 3 });
    world.minutes = 352;
    const ending = { place: 'aubrune', id: 'a-suivre-hautefonte' };
    world.common.story = {
      tracked: [null, null],
      scene: null,
      queue: [],
      ending: { ...ending, closed: [false, false] },
    };
    const heard = await listenTo(world);
    await heard.frames(8);
    expect(heard.director.state().track).toBe('air-sonnerie-de-5h12');
    let seq = 0;
    const close = async (player: 0 | 1): Promise<void> => {
      seq += 1;
      step(
        sim,
        [idleInput(seq), idleInput(seq)],
        [{ player, intent: { type: 'chapter_end_close' } }],
      );
      await heard.frames(1);
    };
    await close(0);
    expect(heard.director.state().track).toBe('air-sonnerie-de-5h12');
    await close(1);
    expect(heard.director.state().track).toBe('bourg-aube');
    heard.director.dispose();
  });
});

describe('« Écouter » pendant que l’autre joue (IN07)', () => {
  it('l’instrument joué en direct prime: l’écoute s’arrête et attend', async () => {
    const heard = await listenTo(at('aubrune'));
    await heard.frames(8);
    expect(heard.director.listen('air-marche-de-la-halte')).toBe(true);
    await heard.frames(1);
    heard.director.hush(true);
    expect(heard.director.listening()).toBeNull();
    expect(heard.director.waits()).toBe(true);
    expect(heard.director.listen('air-marche-de-la-halte')).toBe(false);
    heard.director.hush(false);
    expect(heard.director.waits()).toBe(false);
    expect(heard.director.listen('air-marche-de-la-halte')).toBe(true);
    heard.director.dispose();
  });
});

describe('le train de nuit du prologue (IN02)', () => {
  const ctx = (scene: string | null): MusicContext => ({
    place: 'train-de-nuit',
    zone: null,
    hour: 21.6,
    weather: 'clear',
    season: 'spring',
    phase: 'day',
    scene,
    events: [],
  });

  it('le wagon seul pour les premières répliques et l’arrêt, `train` tout bas entre les deux', () => {
    expect(choose(table, ctx('le-compartiment')).track).toBeNull();
    expect(choose(table, ctx(null)).track).toBe('train');
    expect(choose(table, ctx(null)).gainDb).toBeLessThanOrEqual(-6);
    expect(choose(table, ctx('le-tunnel')).track).toBe('train');
    expect(choose(table, ctx('l-arret')).track).toBeNull();
  });

  it('on y entend rouler le wagon, pas des grillons; à l’arrêt et après, le petit matin du dehors', () => {
    const { ambience: layers } = loadTables();
    const heard = (scene: string | null, past: string | null = null): Record<string, number> => {
      const layer = aboardLayer(layers, 'train-de-nuit', scene, (id) => id === past);
      if (layer === null) throw new Error('le train de nuit est un wagon');
      return onlyLayer(layers, layer);
    };
    expect(heard(null)).toMatchObject({ trajet: 1, nuit: 0 });
    for (const still of [heard('l-arret'), heard(null, 'l-arret')])
      expect(still).toMatchObject({ trajet: 0, nuit: 0, jour: 1 });
    expect(aboardLayer(layers, 'aubrune', null, () => false)).toBeNull();
    for (const [place, { stopped }] of Object.entries(ambience.aboard))
      for (const scene of stopped) expect(content.places[place]?.scenes[scene]).toBeDefined();
  });
});
