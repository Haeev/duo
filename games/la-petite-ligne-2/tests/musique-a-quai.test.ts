// Le train déjà à quai du prologue, et ce qui attend son tour (relecture de la tranche IP et IQ:
// IS01, IS04 à IS06, VE02 à VE06, IQ01).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import listening from '../src/audio/donnees/ecoute.json';
import { readListening } from '../src/audio/musique/contexte';
import { loadMusicTable } from '../src/audio/musique/table';
import { crossProblems, loadTables } from '../src/audio/table';
import type { WorldState } from '../src/etat/monde';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { bindSessionClock } from '../src/simulation/noyau/heure-session';
import type { Intent } from '../src/simulation/noyau/entrees';
import type { Sim } from '../src/simulation/noyau/pas';
import { sceneKey } from '../src/simulation/quetes/faits';
import { sceneView } from '../src/simulation/scenes/lecture';
import { gameContent, newSim } from './aides';
import { contentWith, wait } from './aides-l3';
import { cutBench, type CutBench } from './aides-coupure';
import { ears, soundSeconds, type Ears } from './aides-oreille';

const content = gameContent();
const table = loadMusicTable();
const { ambience } = loadTables();
const { timing } = table;
const THEME = table.jingles['arrivee-aubrune']?.file ?? '';
const TRACKS = new Set(
  Object.values(table.tracks).flatMap(({ stems }) => Object.values(stems).map(({ file }) => file)),
);
const BRAKE = 'effets/train-arrive.ogg';
const ROLLING = ambience.layers.trajet?.file ?? '';
const DAWN = ambience.layers.jour?.file ?? '';
const SESSION_MS = 1_798_000_000_000;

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
const bell = (id: string, beat: number) => ({ type: 'scene_beat', scene: id, beat }) as const;

/** Deux machines sur le banc du réseau, chacune avec son oreille, à la même heure de session. */
interface Pair {
  readonly bench: CutBench;
  readonly host: Ears;
  guest: Ears;
  /** Laisse passer `seconds`, pas compris hors de la pause. */
  live(seconds: number, turn?: () => { host: Intent[]; guest: Intent[] }): Promise<void>;
  relaunch(): Promise<void>;
}
async function pair(sim: Sim): Promise<Pair> {
  const clock = { extra: 0, read: (): number => 0 };
  const now = (): number => SESSION_MS + clock.extra + clock.read();
  bindSessionClock(sim.world, now);
  const bench = cutBench(sim);
  clock.read = () => bench.now();
  const paused = (): boolean => bench.paused();
  const guestEars = (): Promise<Ears> =>
    ears(sim.content, () => bench.guest().world(), { local: 1, now, paused });
  const made: Pair = {
    bench,
    host: await ears(sim.content, () => sim.world, { now, paused }),
    guest: await guestEars(),
    async live(seconds, turn) {
      for (let i = 0; i < Math.round(seconds * SIM_HZ); i++) {
        if (bench.paused()) clock.extra += 1000 / SIM_HZ;
        else bench.step(turn?.());
        await made.host.frame();
        await made.guest.frame();
      }
    },
    async relaunch() {
      made.guest.dispose();
      bench.relaunchGuest();
      made.guest = await guestEars();
    },
  };
  bench.onHostEvent((event) => {
    made.host.send(event);
  });
  bench.onGuestEvent((event) => {
    made.guest.send(event);
  });
  return made;
}

/** Le prologue, réveillé: les deux ont dormi, « L'arrêt » va s'ouvrir. */
function lastNight(): Sim {
  const sim = newSim(
    contentWith((files) => {
      const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
      settings.start = { ...settings.start, place: 'train-de-nuit', minute: 1290 };
    }),
  );
  const { world } = sim;
  expect(world.common.place).toBe('train-de-nuit');
  wait(sim, 1);
  const quest = world.progress.quests.terminus;
  if (quest === undefined) throw new Error('quête du prologue');
  Object.assign(quest, { step: 'descendre', passed: ['papiers', 'chariot', 'manger', 'dormir'] });
  world.common.day = 2;
  world.minutes = 361;
  world.common.story = {
    tracked: [null, null],
    scene: null,
    queue: ['l-arret'],
  };
  return sim;
}

describe('le prologue, de « L’arrêt » au quai d’Aubrune, vraies scènes et vraie étape (IS01, IQ01)', () => {
  it('ni roulement, ni musique de voyage, ni freinage, chez les deux; le thème sonne à la descente', async () => {
    const sim = lastNight();
    const { world } = sim;
    const duo = await pair(sim);
    const { bench, host, guest } = duo;
    const read = (): { host: Intent[]; guest: Intent[] } => {
      const next = (player: 0 | 1): Intent[] => {
        const view = sceneView(sim.world, content, player);
        return view?.beat.kind === 'say' && view.beat.mine ? [{ type: 'scene_next' }] : [];
      };
      return sim.world.tick % SIM_HZ === 0
        ? { host: next(0), guest: next(1) }
        : { host: [], guest: [] };
    };
    for (let i = 0; i < 40 && world.common.story?.scene?.id !== 'l-arret'; i++)
      await duo.live(0.25);
    expect(world.common.story?.scene?.id).toBe('l-arret');
    await duo.live(1.2);
    // Le petit air de la quête finie peut sonner; aucun morceau.
    const airs = ({ parts }: Ears): readonly string[] =>
      parts.map(({ file }) => file).filter((file) => TRACKS.has(file));
    const before = [host, guest].map(airs);
    const quiet = (): void => {
      for (const [who, one] of [
        ['hôte', host],
        ['invité', guest],
      ] as const) {
        expect(one.level(ROLLING), `${who}: roulement`).toBe(0);
        expect(one.level(DAWN), `${who}: petit matin`).toBeGreaterThan(0);
      }
    };
    for (let i = 0; i < 80 && world.common.story?.scene !== null; i++) {
      await duo.live(0.25, read);
      quiet();
    }
    expect(world.common.story?.scene ?? null).toBeNull();
    expect(world.progress.memory[sceneKey('train-de-nuit', 'l-arret')]).toBeDefined();
    await duo.live(1);
    quiet();
    // Tous les deux à la porte: l'étape « descendre » ouvre le trajet.
    const door = content.places['train-de-nuit']?.map.points.porte;
    if (door === undefined) throw new Error('porte');
    for (const p of [0, 1] as const)
      Object.assign(world.players[p].body, { x: door.x + (p === 0 ? -0.4 : 0.4), y: door.y });
    for (let i = 0; i < 40 && world.common.phase !== 'travel'; i++) await duo.live(0.25);
    expect(world.common).toMatchObject({ phase: 'travel', place: 'aubrune' });
    const loaded = { type: 'place_loaded', place: 'aubrune' } as const;
    await duo.live(0.1, () => ({ host: [loaded], guest: [loaded] }));
    const rolling = (): boolean => world.common.phase === 'travel';
    while (rolling()) {
      await duo.live(0.25);
      if (rolling()) quiet();
    }
    const landed = [host.clock(), guest.clock()];
    expect([host, guest].map(airs)).toEqual(before);
    await duo.live(12);
    for (const [i, heard] of [host, guest].entries()) {
      expect(heard.heard(BRAKE)).toEqual([]);
      const themes = heard.heard(THEME);
      expect(themes).toHaveLength(1);
      // Départ commun aux deux machines (VQ01), 2 s au plus: 0,5 s pour que chacune dise son noir,
      // 0,5 s pour l'annonce de l'hôte, puis la seconde entière suivante; 0,1 s d'image et de
      // réseau. Mesuré ici: 1,8 s.
      expect((themes[0]?.from ?? 0) - (landed[i] ?? 0)).toBeLessThanOrEqual(2.1);
      expect(heard.director.state().track).toBe('bourg-matin');
      heard.dispose();
    }
    expect(bench.errors()).toEqual([]);
  }, 60_000);

  it('le vrai trajet d’une gare à l’autre, lui, roule et freine', async () => {
    const world = at('aubrune', 600);
    const heard = await ears(content, () => world);
    await heard.frames(8);
    Object.assign(world.common, {
      phase: 'travel',
      travel: { to: 'aubrune', boarded: [true, true], loaded: [true, true], since: world.tick },
    });
    await heard.frames(2);
    expect(heard.level(ROLLING)).toBeGreaterThan(0);
    expect(heard.director.state().track).toBe('train');
    world.common.phase = 'arrival';
    heard.send({ type: 'train_arrived', place: 'aubrune' });
    await heard.frames(1);
    expect(heard.heard(BRAKE)).toHaveLength(1);
    heard.dispose();
  });
});

describe('le souvenir en retard, pour l’ambiance aussi (IS05, VE04)', () => {
  it('la scène finie avant son souvenir: le wagon reste à l’arrêt', async () => {
    const world = at('train-de-nuit', 361);
    const heard = await ears(content, () => world);
    scene(world, 'l-arret');
    await heard.frames(1);
    expect(heard.level(ROLLING)).toBe(0);
    scene(world, null);
    for (let i = 0; i < 3; i++) {
      await heard.frames(0.5);
      expect(heard.level(ROLLING)).toBe(0);
    }
    heard.dispose();
  });
});

describe('« Écouter » pendant que le thème attend (IS04)', () => {
  it('n’est pas offert, et l’air du bourg ne part pas sous le freinage', async () => {
    const world = at('aubrune', 600);
    world.common.phase = 'travel';
    const heard = await ears(content, () => world);
    await heard.frames(1);
    expect(heard.director.listen('air-marche-de-la-halte')).toBe(true);
    await heard.frames(1);
    world.common.phase = 'arrival';
    heard.send({ type: 'train_arrived', place: 'aubrune' });
    await heard.frames(1);
    expect(heard.director.waits()).toBe(true);
    expect(heard.director.listen('air-marche-de-la-halte')).toBe(false);
    heard.director.stopListening();
    heard.director.hush(true);
    heard.director.hush(false);
    await heard.frames(4);
    expect(heard.parts.filter(({ file }) => file.includes('bourg-matin'))).toEqual([]);
    await heard.frames(timing.trainStopSeconds + timing.arrivalHoldSeconds);
    expect(heard.director.waits()).toBe(false);
    expect(heard.director.state().track).toBe('bourg-matin');
    heard.dispose();
  });
});

describe('une scène en chasse une autre pendant les coups (IS06)', () => {
  it('rien ne part avant leur fin; ensuite la nouvelle scène a sa musique', async () => {
    const world = at('aubrune', 325);
    const heard = await ears(content, () => world);
    await heard.frames(8);
    scene(world, 'l-autorail-creme', 1);
    heard.send(bell('l-autorail-creme', 1));
    await heard.frames(3);
    const started = heard.parts.length;
    scene(world, 'les-pas-blancs', 0);
    await heard.frames(5);
    expect(heard.director.state().track).toBeNull();
    expect(heard.parts).toHaveLength(started);
    expect(heard.director.waits()).toBe(true);
    await heard.frames(2);
    expect(heard.director.waits()).toBe(false);
    expect(heard.parts.length).toBeGreaterThan(started);
    heard.dispose();
  });

  it('une seconde scène à coups garde les siens entiers, comptés depuis leur départ', async () => {
    const world = at('aubrune', 312);
    const heard = await ears(content, () => world);
    await heard.frames(8);
    scene(world, 'l-autorail-creme', 1);
    heard.send(bell('l-autorail-creme', 1));
    await heard.frames(6);
    scene(world, 'la-sonnerie-de-5h12', 1);
    heard.send(bell('la-sonnerie-de-5h12', 1));
    await heard.frames(6.5);
    expect(heard.director.state().track).toBeNull();
    await heard.frames(1.5);
    expect(heard.director.state().track).toBe('mystere');
    heard.dispose();
  });
});

describe('le thème d’arrivée sur deux machines (VE02, VE03, VE06)', () => {
  /** Le duo roule vers la halte d'essai, tout est chargé. */
  async function riding(): Promise<Pair & { until(phase: string): Promise<void> }> {
    const sim = newSim(content);
    const { world } = sim;
    Object.assign(world.common, { place: 'essai-gare', phase: 'day', weather: 'clear', day: 3 });
    world.minutes = 10 * 60;
    world.progress.opened = ['essai-gare', 'essai-halte'];
    const duo = await pair(sim);
    await duo.live(8);
    world.common.story = {
      tracked: [null, null],
      scene: null,
      queue: [],
      departure: { to: 'essai-halte', since: world.tick, ending: null },
    };
    const until = async (phase: string): Promise<void> => {
      for (let i = 0; i < 400 && world.common.phase !== phase; i++) await duo.live(0.1);
      expect(world.common.phase).toBe(phase);
    };
    await until('travel');
    const loaded = { type: 'place_loaded', place: 'essai-halte' } as const;
    await duo.live(0.1, () => ({ host: [loaded], guest: [loaded] }));
    return Object.assign(duo, { until });
  }
  const themes = (one: Ears): readonly { from: number }[] => one.heard(THEME);

  it('coupure à l’arrivée: personne ne l’entend pendant la pause, les deux après, presque ensemble', async () => {
    const duo = await riding();
    const { bench, host, guest } = duo;
    const before = themes(host).length;
    for (let i = 0; i < 400 && bench.sim.world.common.phase === 'travel'; i++) {
      // La liaison tombe juste avant l'arrivée: l'hôte seul descend.
      const left = content.settings.travel.minSeconds * SIM_HZ;
      const { since } = bench.sim.world.common.travel ?? { since: null };
      if (bench.sim.world.tick - (since ?? 0) >= left - 5) break;
      await duo.live(1 / SIM_HZ);
    }
    bench.cut();
    expect(bench.sim.world.common.phase).not.toBe('travel');
    expect(bench.guest().world()?.common.phase).toBe('travel');
    await duo.live(40);
    expect([themes(host).length, themes(guest).length]).toEqual([before, before]);
    bench.back();
    const back = host.clock();
    await duo.live(14);
    const [a, b] = [themes(host).at(-1), themes(guest).at(-1)];
    expect([themes(host).length, themes(guest).length]).toEqual([before + 1, before + 1]);
    expect((a?.from ?? 0) - back).toBeLessThanOrEqual(timing.trainStopSeconds + 1);
    expect(Math.abs((a?.from ?? 0) - (b?.from ?? 0))).toBeLessThanOrEqual(2.6);
    expect(host.director.state().track).toBe(guest.director.state().track);
    for (const heard of [host, guest]) heard.dispose();
  }, 60_000);

  it('invité relancé en pleine partie: pas de thème chez lui, l’air de l’hôte tout de suite', async () => {
    const sim = newSim(content);
    Object.assign(sim.world.common, {
      place: 'essai-gare',
      phase: 'day',
      weather: 'clear',
      day: 3,
    });
    sim.world.minutes = 10 * 60;
    const duo = await pair(sim);
    await duo.live(20);
    // Au début de la partie, chacun l'a entendu.
    expect([duo.host, duo.guest].map((heard) => themes(heard).length)).toEqual([1, 1]);
    duo.bench.pause();
    await duo.relaunch();
    await duo.live(3);
    duo.bench.back();
    await duo.live(2);
    const { track } = duo.host.director.state();
    expect(track).not.toBeNull();
    expect(duo.guest.director.state().track).toBe(track);
    await duo.live(10);
    expect(themes(duo.guest)).toEqual([]);
    expect(themes(duo.host)).toHaveLength(1);
    for (const heard of [duo.host, duo.guest]) heard.dispose();
  }, 60_000);
});

describe('relecture de la fournée 76 (RF02, RF04, RF05, RF07, RF08)', () => {
  /** Une gare d'essai, deux machines, l'histoire emmène le duo à la halte; rend au milieu du trajet. */
  async function onTheWay(): Promise<Pair> {
    const sim = newSim(content);
    const { world } = sim;
    Object.assign(world.common, { place: 'essai-gare', phase: 'day', weather: 'clear', day: 3 });
    world.minutes = 10 * 60;
    world.progress.opened = ['essai-gare', 'essai-halte'];
    const duo = await pair(sim);
    await duo.live(8);
    world.common.story = {
      tracked: [null, null],
      scene: null,
      queue: [],
      departure: { to: 'essai-halte', since: world.tick, ending: null },
    };
    for (let i = 0; i < 100 && world.common.phase !== 'travel'; i++) await duo.live(0.1);
    const loaded = { type: 'place_loaded', place: 'essai-halte' } as const;
    await duo.live(0.1, () => ({ host: [loaded], guest: [loaded] }));
    await duo.live(4);
    expect(world.common.phase).toBe('travel');
    return duo;
  }

  it('invité relancé pendant un vrai trajet: freinage, puis thème, puis musique, comme l’hôte (RF05)', async () => {
    const duo = await onTheWay();
    const { sim } = duo.bench;
    duo.bench.pause();
    await duo.relaunch();
    await duo.live(3);
    duo.bench.back();
    const loaded = { type: 'place_loaded', place: 'essai-halte' } as const;
    await duo.live(0.1, () => ({ host: [], guest: [loaded] }));
    for (let i = 0; i < 200 && sim.world.common.phase === 'travel'; i++) await duo.live(0.1);
    const { host, guest } = duo;
    const landed = [host, guest].map((one) => one.clock());
    await duo.live(5);
    expect(guest.director.state().track).toBeNull();
    await duo.live(11);
    const [a, b] = [host, guest].map(
      (one, i) => (one.heard(THEME).at(-1)?.from ?? 0) - (landed[i] ?? 0),
    );
    expect(guest.heard(THEME)).toHaveLength(1);
    expect(guest.heard(BRAKE)).toHaveLength(1);
    expect(b).toBeGreaterThan(timing.trainStopSeconds - 0.6);
    expect(Math.abs((a ?? 0) - (b ?? 0))).toBeLessThan(1);
    expect(guest.director.state().track).toBe(host.director.state().track);
    for (const one of [host, guest]) one.dispose();
  }, 60_000);

  it('un air écouté au carnet pendant le trajet se tait à la descente (RF07)', async () => {
    const world = at('aubrune', 600);
    world.common.phase = 'travel';
    const heard = await ears(content, () => world);
    await heard.frames(1);
    expect(heard.director.listen('air-marche-de-la-halte')).toBe(true);
    await heard.frames(1);
    world.common.phase = 'arrival';
    const landed = heard.clock();
    await heard.frames(1);
    expect(heard.director.listening()).toBeNull();
    const air = heard.parts.filter(({ file }) => file.includes('air-marche-de-la-halte'));
    expect(air).toHaveLength(2);
    for (const { to } of air) expect(to ?? Infinity).toBeLessThan(landed + 2);
    heard.dispose();
  });

  it('wagon à l’arrêt, le lendemain encore: ni musique ni roulement (RF04)', async () => {
    const world = at('train-de-nuit', 361);
    const { day } = world.common;
    world.progress.memory[sceneKey('train-de-nuit', 'l-arret')] = { v: day, by: 'duo', day };
    const heard = await ears(content, () => world);
    await heard.frames(3);
    expect(heard.director.state().track).toBeNull();
    world.common.day = day + 1;
    await heard.frames(8);
    expect(heard.director.state().track).toBeNull();
    expect(heard.level(ROLLING)).toBe(0);
    heard.dispose();
  });

  it('coupure à la descente: la pause garde l’air du voyage, puis thème et une minute de musique (RF02)', async () => {
    const duo = await onTheWay();
    const { bench, host, guest } = duo;
    const { world } = bench.sim;
    const since = world.common.travel?.since ?? 0;
    const left = content.settings.travel.minSeconds * SIM_HZ;
    while (world.tick - since < left - 5) await duo.live(1 / SIM_HZ);
    bench.cut();
    expect(world.common.phase).not.toBe('travel');
    await duo.live(1);
    for (let i = 0; i < 400; i += 5) {
      await duo.live(5);
      expect([host, guest].map((one) => one.director.state().track)).toEqual(['train', 'train']);
    }
    bench.back();
    const back = host.clock();
    const themes = host.heard(THEME).length;
    await duo.live(timing.trainStopSeconds + 2);
    expect(host.heard(THEME)).toHaveLength(themes + 1);
    // L'air du voyage s'est éteint avant le thème.
    const theme = host.heard(THEME).at(-1)?.from ?? 0;
    expect(theme - back).toBeGreaterThanOrEqual(timing.fadeSeconds - 0.1);
    await duo.live(timing.arrivalHoldSeconds + 2);
    for (let i = 0; i < timing.arrivalPlaySeconds - 5; i++) {
      await duo.live(1);
      for (const one of [host, guest]) {
        expect(one.director.state().quiet).toBe(false);
        expect(one.director.state().track).not.toBeNull();
      }
    }
    for (const one of [host, guest]) one.dispose();
  }, 60_000);

  it('le thème attend que l’image soit éclairée, et rien ne joue avant lui (RF01)', async () => {
    const world = at('train-de-nuit', 361);
    const { day } = world.common;
    world.progress.memory[sceneKey('train-de-nuit', 'l-arret')] = { v: day, by: 'duo', day };
    const screen = { lit: true };
    const heard = await ears(content, () => world, { lit: () => screen.lit });
    await heard.frames(3);
    screen.lit = false;
    Object.assign(world.common, { place: 'aubrune', phase: 'day' });
    world.minutes = 480;
    await heard.frames(6);
    expect(heard.heard(THEME)).toEqual([]);
    expect(heard.director.state().track).toBeNull();
    screen.lit = true;
    const lit = heard.clock();
    await heard.frames(2);
    expect(heard.heard(THEME)).toHaveLength(1);
    expect((heard.heard(THEME)[0]?.from ?? 0) - lit).toBeLessThan(0.2);
    await heard.frames(timing.arrivalHoldSeconds + 2);
    expect(heard.director.state().track).toBe('bourg-matin');
    heard.dispose();
  });

  it.each([{}, { memoryLagSeconds: 'deux' }, null, [], { ...listening, autre: 1 }])(
    '`ecoute.json` abîmé (%j): dit au journal, le réglage sûr sert (RF08)',
    (raw) => {
      const { table: read, problems } = readListening(raw);
      // Un champ en trop ne coûte rien aux autres: ceux du paquet restent.
      const kept = raw !== null && 'autre' in raw;
      expect(read).toEqual({
        memoryLagSeconds: 2,
        townWaitSeconds: 2,
        darkWaitSeconds: 10,
        longestFrameSeconds: 3,
        retrySeconds: kept ? listening.retrySeconds : [],
        answerSeconds: 10,
      });
      expect(problems.join()).toMatch(/^ecoute\.json: /);
    },
  );

  it('`ecoute.json` livré est sans faute, et le jeu dirait les siennes', () => {
    expect(readListening(listening)).toEqual({ table: listening, problems: [] });
    const source = readFileSync(new URL('../src/audio/index.ts', import.meta.url), 'utf8');
    expect(source).toContain('LISTENING.problems');
  });
});

describe('réglages et références', () => {
  it('main.ts dit la pause de Duo à la musique', () => {
    const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    const made = main.slice(main.indexOf('createGameMusic({'));
    expect(made.slice(0, made.indexOf('});'))).toContain('paused: () => session.paused(),');
    expect(made.slice(0, made.indexOf('});'))).toContain('lit: () => renderer?.lit() ?? true,');
    // Reprise en ville: ses sons aussi sont attendus, avant la boucle.
    const wait = main.indexOf('await Promise.all([music.readyToOpen(), sound.readyToOpen()])');
    expect(wait).toBeGreaterThan(0);
    expect(wait).toBeLessThan(main.indexOf('duo.loop.start('));
  });

  it('le freinage attendu dure ce que dure son fichier', () => {
    expect(timing.trainStopSeconds).toBe(soundSeconds('train-arrive'));
  });

  it('`aboard` qui nomme une couche inconnue est une faute, dite avec son champ', () => {
    const tables = structuredClone(loadTables());
    expect(crossProblems(tables)).toEqual([]);
    const wagon = tables.ambience.aboard['train-de-nuit'];
    if (wagon === undefined) throw new Error('wagon');
    wagon.outside = 'jours';
    expect(crossProblems(tables)).toEqual([
      'ambiances.json: aboard.train-de-nuit.outside: couche inconnue « jours »',
    ]);
  });
});
