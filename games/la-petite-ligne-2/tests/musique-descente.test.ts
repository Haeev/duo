// Du dernier arrêt du prologue au quai, et ce qui sonne pendant les coups (relecture du temps 7:
// IQ01 à IQ07, IP01, IM08).
import { describe, expect, it } from 'vitest';
import { aboardLayer, layerGains, onlyLayer } from '../src/audio/ambiance';
import { choose, type MusicContext } from '../src/audio/musique/choix';
import { ContextReader } from '../src/audio/musique/contexte';
import { createMusicDirector, type MusicDirector } from '../src/audio/musique/regie';
import { Silences } from '../src/audio/musique/rythme';
import { loadMusicTable } from '../src/audio/musique/table';
import { loadTables } from '../src/audio/table';
import type { WorldState } from '../src/etat/monde';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { bindSessionClock } from '../src/simulation/noyau/heure-session';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { sceneKey } from '../src/simulation/quetes/faits';
import { gameContent, newSim } from './aides';
import { cutBench } from './aides-coupure';
import { soundSeconds } from './aides-oreille';
import { fakeAudio, fakeLoad, fakeRandom } from './aides-regie';

const content = gameContent();
const table = loadMusicTable();
const { ambience } = loadTables();
const { timing } = table;
const fileOf = (jingle: string): string => table.jingles[jingle]?.file ?? '';
const THEME = fileOf('arrivee-aubrune');

interface Part {
  readonly file: string;
  readonly from: number;
  /** Fin demandée (s), `null`: jusqu'au bout du fichier. */
  to: number | null;
}

/** La régie d'un joueur, image par image; ce qui part, quand, et jusqu'à quand. */
async function listenTo(
  world: () => WorldState | null,
  now?: () => number,
): Promise<{
  director: MusicDirector;
  clock: () => number;
  parts: readonly Part[];
  jingles: () => readonly Part[];
  send: (event: GameEvent) => void;
  frames: (seconds: number, each?: () => void) => Promise<void>;
}> {
  const audio = fakeAudio();
  const listeners: ((event: GameEvent) => void)[] = [];
  const parts: Part[] = [];
  const context = audio.host.context as unknown as Record<string, () => Record<string, unknown>>;
  const make = context.createBufferSource;
  if (make === undefined) throw new Error('contexte factice');
  context.createBufferSource = () => {
    const node = make();
    let part: Part | null = null;
    node.start = (at: number) => {
      part = { file: (node.buffer as { file: string }).file, from: at, to: null };
      parts.push(part);
    };
    node.stop = (at: number = audio.now()) => {
      if (part !== null) part.to = at;
    };
    return node;
  };
  const director = createMusicDirector({
    host: audio.host,
    view: {
      content,
      localIndex: () => 0,
      world,
      onEvent: (listener: (event: GameEvent) => void) => {
        listeners.push(listener);
        return () => undefined;
      },
    } as never,
    table,
    assetUrl: (file) => file,
    random: fakeRandom,
    load: async (url) => Object.assign(await fakeLoad(), { file: url }),
    sessionNow: now ?? (() => (1_798_000_000 + audio.now()) * 1000),
  });
  await director.ready();
  const names = new Set(Object.values(table.jingles).map(({ file }) => file));
  return {
    director,
    clock: () => audio.now(),
    parts,
    // Un départ repris dans la même image ne s'est pas entendu.
    jingles: () =>
      parts.filter(({ file, from, to }) => names.has(file) && (to === null || to > from + 0.02)),
    send(event) {
      for (const listener of listeners) listener(event);
    },
    async frames(seconds, each) {
      for (let i = 0; i < Math.round(seconds * SIM_HZ); i++) {
        each?.();
        audio.advance(1 / SIM_HZ);
        director.frame(1 / SIM_HZ);
        if (i % 8 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
      }
    },
  };
}

function at(place: string, minutes: number): WorldState {
  const { world } = newSim(content);
  Object.assign(world.common, { place, phase: 'day', weather: 'clear', day: 3 });
  world.minutes = minutes;
  return world;
}
const scene = (world: WorldState, id: string | null, beat = 0): void => {
  Object.assign(world.common, {
    story: { tracked: [null, null], queue: [], scene: id === null ? null : { id, beat } },
  });
};
const seen = (world: WorldState, id: string): void => {
  const { place, day } = world.common;
  world.progress.memory[sceneKey(place, id)] = { v: day, by: 'duo', day };
};

describe('le dernier arrêt du prologue', () => {
  it('ni roulement ni musique, de la scène à la descente, même quand le souvenir tarde (IQ01)', async () => {
    const world = at('train-de-nuit', 361);
    const heard = await listenTo(() => world);
    await heard.frames(3);
    expect(heard.director.state().track).toBe('train');
    scene(world, 'l-arret');
    await heard.frames(5);
    expect(heard.director.state().track).toBeNull();
    const started = heard.parts.length;
    // Chez l'invité, la fin de la scène arrive avant son souvenir (deux tranches).
    scene(world, null);
    await heard.frames(0.7);
    seen(world, 'l-arret');
    await heard.frames(30);
    expect(heard.director.state().track).toBeNull();
    expect(heard.parts).toHaveLength(started);
    heard.director.dispose();
  });

  it('on y entend le petit matin, pas les grillons (IQ06)', () => {
    const { stopped, outside } = ambience.aboard['train-de-nuit'] ?? { stopped: [], outside: '' };
    expect(stopped).toEqual(['l-arret']);
    expect(ambience.layers[outside]?.when).toBe('day');
    const layer = (now: string | null, past: readonly string[]): string | null =>
      aboardLayer(ambience, 'train-de-nuit', now, (id) => past.includes(id));
    expect(layer(null, [])).toBe('trajet');
    expect(layer('le-tunnel', [])).toBe('trajet');
    expect(layer('l-arret', [])).toBe(outside);
    expect(layer(null, ['l-arret'])).toBe(outside);
    expect(aboardLayer(ambience, 'aubrune', null, () => false)).toBeNull();
    expect(onlyLayer(ambience, outside)).toEqual({ jour: 1, nuit: 0, trajet: 0 });
    // En voyage, rien ne change.
    expect(layerGains(ambience, 720, true)).toEqual(onlyLayer(ambience, 'trajet'));
  });

  it('`train` y garde sa mélodie: pas de couche de nuit (IQ07)', () => {
    const ctx: MusicContext = {
      place: 'train-de-nuit',
      zone: null,
      hour: 21.6,
      weather: 'clear',
      season: 'spring',
      phase: 'day',
      scene: null,
      events: [],
    };
    expect(choose(table, ctx)).toMatchObject({ track: 'train', modifiers: ['prologue-bas'] });
  });
});

describe('la descente du train (IQ02)', () => {
  it('le train s’arrête, puis le thème sonne, puis la musique vient', async () => {
    const world = at('aubrune', 600);
    world.common.phase = 'travel';
    const heard = await listenTo(() => world);
    await heard.frames(3);
    world.common.phase = 'arrival';
    heard.send({ type: 'train_arrived', place: 'aubrune' });
    const landed = heard.clock();
    await heard.frames(2);
    world.common.phase = 'day';
    await heard.frames(16);
    const themes = heard.jingles().filter(({ file }) => file === THEME);
    expect(themes).toHaveLength(1);
    const brake = soundSeconds('train-arrive');
    expect((themes[0]?.from ?? 0) - landed).toBeGreaterThanOrEqual(brake - 0.1);
    expect((themes[0]?.from ?? 0) - landed).toBeLessThan(brake + 1);
    const air = heard.parts.find(({ file }) => file.includes('bourg-matin'));
    expect(air?.from).toBeGreaterThan((themes[0]?.from ?? 0) + timing.arrivalHoldSeconds - 0.6);
    heard.director.dispose();
  });

  it('un petit air né pendant le freinage se finit avant le thème', async () => {
    const world = at('aubrune', 600);
    world.common.phase = 'travel';
    const heard = await listenTo(() => world);
    await heard.frames(3);
    world.common.phase = 'arrival';
    await heard.frames(5.5);
    heard.send({ type: 'quest_done', quest: 'q' });
    await heard.frames(12);
    const [first, second] = heard.jingles();
    expect([first?.file, second?.file]).toEqual([fileOf('quete-terminee'), THEME]);
    expect(second?.from).toBeGreaterThanOrEqual(
      (first?.from ?? 0) + (table.jingles['quete-terminee']?.seconds ?? 0) - 0.05,
    );
    heard.director.dispose();
  });
});

describe('petits airs proches (IQ03)', () => {
  it.each([0.05, 0.1, 0.2, 0.25])(
    'la quête finit %d s après son étape: un seul air, celui de la fin',
    async (gap) => {
      const world = at('aubrune', 600);
      const heard = await listenTo(() => world);
      await heard.frames(8);
      const before = heard.jingles().length;
      heard.send({ type: 'quest_step_done', quest: 'q', step: 's', by: 0 });
      await heard.frames(gap);
      heard.send({ type: 'quest_done', quest: 'q' });
      await heard.frames(3);
      expect(
        heard
          .jingles()
          .slice(before)
          .map(({ file }) => file),
      ).toEqual([fileOf('quete-terminee')]);
      heard.director.dispose();
    },
  );

  it('la fin puis une étape neuve 0,2 s après: la fin seule; l’étape seule sonne en moins d’une demi-seconde', async () => {
    const world = at('aubrune', 600);
    const heard = await listenTo(() => world);
    await heard.frames(8);
    const before = heard.jingles().length;
    heard.send({ type: 'quest_done', quest: 'q' });
    await heard.frames(0.2);
    heard.send({ type: 'quest_step_done', quest: 'q2', step: 's', by: 0 });
    await heard.frames(6);
    expect(heard.jingles().slice(before)).toHaveLength(1);
    const now = heard.clock();
    heard.send({ type: 'quest_step_done', quest: 'q2', step: 't', by: 0 });
    await heard.frames(2);
    const last = heard.jingles().at(-1);
    expect(last?.file).toBe(fileOf('etape-quete'));
    expect((last?.from ?? 0) - now).toBeLessThan(0.5);
    heard.director.dispose();
  });
});

describe('des coups sonnent (IQ04, IQ05)', () => {
  it('le thème d’arrivée attend aussi leur fin', async () => {
    const world = at('aubrune', 312);
    scene(world, 'la-sonnerie-de-5h12', 0);
    const heard = await listenTo(() => world);
    // Le thème n'a pas encore pu partir quand les coups commencent.
    scene(world, 'la-sonnerie-de-5h12', 1);
    heard.send({ type: 'scene_beat', scene: 'la-sonnerie-de-5h12', beat: 1 });
    await heard.frames(6.4);
    expect(heard.jingles()).toEqual([]);
    await heard.frames(2);
    expect(heard.jingles().map(({ file }) => file)).toEqual([THEME]);
    heard.director.dispose();
  });

  it('« La pose longue »: avant les coups, tout sonne; pendant, rien; 7 s après, tout revient', async () => {
    const world = at('aubrune', 312);
    const heard = await listenTo(() => world);
    await heard.frames(8);
    const before = heard.jingles().length;
    scene(world, 'la-pose-longue', 1);
    await heard.frames(10);
    // L'air est tu, mais aucune cloche ne sonne: une récompense n'attend pas, on peut écouter.
    expect(heard.director.state().track).toBeNull();
    expect(heard.director.waits()).toBe(false);
    heard.send({ type: 'quest_done', quest: 'q' });
    await heard.frames(1);
    expect(heard.jingles()).toHaveLength(before + 1);
    expect(heard.director.listen('air-marche-de-la-halte')).toBe(true);
    await heard.frames(1);
    scene(world, 'la-pose-longue', 2);
    heard.send({ type: 'scene_beat', scene: 'la-pose-longue', beat: 2 });
    const bells = heard.clock();
    expect(heard.director.waits()).toBe(true);
    expect(heard.director.listening()).toBeNull();
    await heard.frames(0.5);
    // Ni l'air écouté ni le petit air commencé ne couvrent les coups.
    for (const { to, file } of heard.parts)
      if (file !== THEME) expect(to ?? Infinity, file).toBeLessThanOrEqual(bells + 0.5);
    heard.send({ type: 'collection_completed', category: 'poissons' } as never);
    await heard.frames(6);
    expect(heard.jingles()).toHaveLength(before + 1);
    await heard.frames(1.2);
    expect(heard.jingles()).toHaveLength(before + 2);
    expect(heard.clock() - bells).toBeLessThan(8);
    heard.director.dispose();
  });

  it('aucun jingle n’attend plus de 8,5 s, dans aucune scène à coups', () => {
    for (const { when } of table.rules)
      if (when.afterSeconds !== undefined) expect(when.afterSeconds).toBeLessThanOrEqual(8.5);
  });
});

describe('souvenir d’une scène', () => {
  it('une scène finie compte comme vécue tout de suite, deux secondes; après, l’état seul le dit', () => {
    const world = at('train-de-nuit', 361);
    const reader = new ContextReader(table, content);
    scene(world, 'l-arret', 1);
    reader.read(world, null, 0);
    scene(world, null);
    expect(reader.read(world, null, 0.5).seen).toEqual(['l-arret']);
    expect(reader.read(world, null, 2.4).seen).toEqual(['l-arret']);
    expect(reader.read(world, null, 3).seen).toEqual([]);
    seen(world, 'l-arret');
    expect(reader.read(world, null, 9).seen).toEqual(['l-arret']);
  });
});

describe('annonce pendant un silence qui change de rythme (IP01)', () => {
  it('du calendrier quitté ne reste que le silence commencé', () => {
    const [normal, rare] = [table.pacings.normal, table.pacings.rare];
    if (!normal || !rare) throw new Error('rythmes');
    const START = 1_798_000_000;
    for (let seed = 1; seed <= 40; seed++) {
      const silences = new Silences(seed, 0);
      let t = START;
      while (!silences.quiet('normal', normal, t, t % 64)) t += 0.5;
      t += 1;
      expect(silences.quiet('rare', rare, t, t % 60)).toBe(true);
      const told = silences.upcoming(t, 60, 5);
      expect(told).toHaveLength(5);
      // Ce que l'on entendra vraiment en laissant le temps passer.
      const heardAt: [number, number][] = [];
      let from: number | null = t;
      for (; heardAt.length < 4; t += 0.5) {
        const quiet = silences.quiet('rare', rare, t, t % 60);
        if (quiet) from ??= t;
        else if (from !== null) {
          heardAt.push([from, t]);
          from = null;
        }
      }
      heardAt.forEach(([a, b], i) => {
        if (i > 0)
          expect(Math.abs((told[i]?.[0] ?? 0) - a), `graine ${String(seed)}`).toBeLessThanOrEqual(
            1,
          );
        expect(Math.abs((told[i]?.[1] ?? 0) - b), `graine ${String(seed)}`).toBeLessThanOrEqual(1);
      });
    }
  });
});

describe('la régie de l’invité sur l’état vraiment reçu (IM08)', () => {
  it('se tait et reprend avec celle de l’hôte, pause comprise', async () => {
    const sim = newSim(content);
    Object.assign(sim.world.common, {
      place: 'essai-gare',
      phase: 'day',
      weather: 'clear',
      day: 3,
    });
    sim.world.minutes = 15 * 60;
    const clock = { read: (): number => 0 };
    const now = (): number => 1_798_000_000_000 + clock.read();
    bindSessionClock(sim.world, now);
    const bench = cutBench(sim);
    clock.read = () => bench.now();
    const [host, guest] = [
      await listenTo(() => sim.world, now),
      await listenTo(() => bench.guest().world(), now),
    ];
    let [silent, apart, longest] = [0, 0, 0];
    const live = async (seconds: number, steps: boolean): Promise<void> => {
      for (let i = 0; i < seconds * 2; i++) {
        if (steps) bench.run(SIM_HZ / 2);
        await host.frames(0.5);
        await guest.frames(0.5);
        const [a, b] = [host, guest].map(({ director }) => director.state().quiet);
        if (a === true) silent += 0.5;
        apart = a === b ? 0 : apart + 0.5;
        longest = Math.max(longest, apart);
      }
    };
    await live(330, true);
    bench.pause();
    // Pendant la pause, la session court et la musique aussi; l'état ne bouge plus.
    const paused = bench.now();
    let extra = 0;
    clock.read = () => paused + extra;
    for (let i = 0; i < 400; i++) {
      extra += 500;
      await live(0.5, false);
    }
    expect(silent).toBeGreaterThan(60);
    expect(longest).toBeLessThanOrEqual(0.5);
    // Reprise: le banc ajoute ses propres secondes, la session ne recule pas.
    bench.back();
    const resumed = bench.now();
    clock.read = () => paused + extra + (bench.now() - resumed);
    await live(200, true);
    expect(longest).toBeLessThanOrEqual(0.5);
    host.director.dispose();
    guest.director.dispose();
  }, 60_000);
});
