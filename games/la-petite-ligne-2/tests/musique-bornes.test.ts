// Silences d'un bout à l'autre d'une journée (relecture du temps 4: IG01, IG02, IG05 à IG07, IH01,
// IH04 à IH06): fêtes, changements de rythme et de zone, voyage. L'heure de session est réelle.
import { describe, expect, it } from 'vitest';
import { SharedQuiet } from '../src/audio/musique/calme';
import { bandOf, choose, type MusicContext } from '../src/audio/musique/choix';
import { Silences, silenceAt } from '../src/audio/musique/rythme';
import type { MusicTable } from '../src/audio/musique/schemas';
import { loadMusicTable, parseMusicTable } from '../src/audio/musique/table';
import type { WorldState } from '../src/etat/monde';
import { gameContent, newSim } from './aides';
import { machine } from './aides-regie';

const content = gameContent();
const table = loadMusicTable();
const { secondsPerHour } = content.settings.clock;
const SESSION = 1_798_000_000;
const session = (elapsed: number): number => SESSION + elapsed;
const hold = table.timing.arrivalHoldSeconds + 2;

function aubrune(minutes: number, day: number): WorldState {
  const { world } = newSim(content);
  Object.assign(world.common, { place: 'aubrune', phase: 'day', weather: 'clear', day });
  world.minutes = minutes;
  world.progress.memory['aubrune.acte3.fini'] = { v: true, by: 'duo', day: 1 };
  for (const player of world.players)
    Object.assign(player.body, { x: 208, y: 113.5 }, { speed: 0 });
  return world;
}

/** Suit l'état d'une machine: durées des silences entiers (s). */
function watch(): { see(quiet: boolean, t: number): void; readonly quiets: number[] } {
  const quiets: number[] = [];
  let since: number | null = null;
  return {
    quiets,
    see(quiet, t) {
      if (quiet) since ??= t;
      else if (since !== null) {
        quiets.push(t - since);
        since = null;
      }
    },
  };
}

describe('fêtes et veillées, par la vraie régie', () => {
  it('arrivés à 9 h un jour de fête, on y entend des silences de 40 à 70 s', async () => {
    const world = aubrune(9 * 60, 13);
    const { director, wait } = machine(content, world, 0, table, session);
    await director.ready();
    await wait(hold);
    world.minutes = 10 * 60;
    const seen = watch();
    for (let t = 0; t < 900; t += 1) {
      world.minutes = 10 * 60 + (t * 60) / secondsPerHour;
      await wait(1);
      seen.see(director.state().quiet, t);
    }
    const [low, high] = table.pacings.long?.quietSeconds ?? [0, 0];
    expect(seen.quiets.length).toBeGreaterThanOrEqual(2);
    for (const quiet of seen.quiets) {
      expect(quiet).toBeGreaterThanOrEqual(low - 1);
      expect(quiet).toBeLessThanOrEqual(high + 1);
    }
    director.dispose();
  }, 20_000);

  it('reprise pendant la veillée, un joueur au quai, l’autre à la rivière: les mêmes silences', async () => {
    const world = aubrune(18 * 60 + 45, 9);
    Object.assign(world.players[1].body, { x: 132.5, y: 131.5 });
    const pair = [0, 1].map((local) => machine(content, world, local as 0 | 1, table, session));
    for (const { director } of pair) await director.ready();
    let quiet = 0;
    let apart = 0;
    for (let t = 0; t < 380; t += 0.5) {
      world.minutes = 18 * 60 + 45 + (t * 60) / secondsPerHour;
      // Il rejoint l'autre au quai.
      if (t === 200) Object.assign(world.players[1].body, { x: 208, y: 113.5 });
      for (const { wait } of pair) await wait(0.5);
      if (t < hold) continue;
      const [a, b] = pair.map(({ director }) => director.state().quiet);
      if (a === true) quiet += 0.5;
      if (a !== b) apart += 1;
    }
    expect(quiet).toBeGreaterThanOrEqual(39);
    expect(apart).toBe(0);
    for (const { director } of pair) director.dispose();
  }, 20_000);

  it('une scène lancée dans un silence de fête, l’horloge arrêtée: la musique revient', async () => {
    const world = aubrune(10 * 60, 13);
    const { director, wait } = machine(content, world, 0, table, session);
    await director.ready();
    await wait(hold);
    let t = hold;
    for (; t < 420 && !director.state().quiet; t += 0.5) {
      world.minutes = 10 * 60 + (t * 60) / secondsPerHour;
      await wait(0.5);
    }
    expect(director.state().quiet).toBe(true);
    Object.assign(world.common, {
      story: { tracked: [null, null], queue: [], scene: { id: 'les-lisses-en-fleurs', beat: 1 } },
    });
    await wait((table.pacings.long?.quietSeconds[1] ?? 0) + 1);
    expect(director.state()).toMatchObject({ quiet: false, track: 'air-marche-de-la-halte' });
    director.dispose();
  }, 20_000);
});

const at = (patch: Partial<MusicContext>): MusicContext => ({
  place: 'aubrune',
  zone: null,
  hour: 10,
  weather: 'clear',
  season: 'spring',
  phase: 'day',
  scene: null,
  events: [],
  ...patch,
});

/** Un moment sans changement d'air ni de silence, et ce qu'il a traversé. */
interface Stretch {
  readonly quiet: boolean;
  readonly seconds: number;
  readonly pacings: ReadonlySet<string>;
  /** Une soirée ou une scène a pris la main pendant ce moment, ou à sa fin. */
  readonly cut: boolean;
}

const DT = 0.5;
interface Life {
  readonly from: number;
  readonly to: number;
  readonly events?: Readonly<Record<string, readonly [number, number]>>;
  /** Zone du joueur à cet instant (s depuis le début). */
  readonly zone?: (t: number) => string | null;
}

/** Une machine du matin au soir, sans la partie sonore: à chaque pas, se tait-elle ? */
function live(
  seed: number,
  life: Life,
  mine: MusicTable = table,
): { quiet: boolean[]; stretches: Stretch[] } {
  const calm = new SharedQuiet(mine, seed, () => secondsPerHour);
  calm.arrive();
  const line: boolean[] = [];
  const stretches: Stretch[] = [];
  let now = { quiet: false, seconds: 0, pacings: new Set<string>(), cut: false };
  let rule: string | null = null;
  const seconds = (life.to - life.from) * secondsPerHour;
  for (let t = 0; t < seconds; t += DT) {
    const hour = life.from + t / secondsPerHour;
    const events = Object.entries(life.events ?? {}).filter(([, [a, b]]) => hour >= a && hour < b);
    const ctx = at({
      hour: hour % 24,
      zone: life.zone?.(t) ?? null,
      events: events.map(([id]) => id),
      eventStarts: Object.fromEntries(events.map(([id, [a]]) => [id, a * 60])),
    });
    const choice = choose(mine, ctx);
    const quiet = calm.quiet(ctx, choice, SESSION + t);
    const cut = choice.rule !== rule && (choice.entrance || choice.pacing === 'steady');
    rule = choice.rule;
    if (quiet !== now.quiet) {
      // Le rythme qui l'arrête compte aussi: il a pu changer à cet instant.
      const pacings = new Set([...now.pacings, choice.pacing]);
      stretches.push({ ...now, pacings, cut: now.cut || cut });
      now = { quiet, seconds: 0, pacings: new Set(), cut };
    }
    now.cut ||= cut;
    now.seconds += DT;
    now.pacings.add(choice.pacing);
    line.push(quiet);
  }
  return { quiet: line, stretches: stretches.slice(1) };
}

const FEAST = { 'fete-des-barrieres-fleuries': [10, 22] } as const;
const VIGIL = { 'veillee-du-quai-ete': [18.5, 22] } as const;
const SEEDS = Array.from({ length: 60 }, (_, i) => i * 7919 + 1);
const rhythm = (id: string): NonNullable<MusicTable['pacings'][string]> => {
  const found = table.pacings[id];
  if (found === undefined || found === null) throw new Error(id);
  return found;
};

describe('d’un bout à l’autre de la journée', () => {
  it.each<[string, Life]>([
    ['un jour ordinaire, jusqu’à 5 h', { from: 6, to: 29 }],
    ['un jour de fête', { from: 9, to: 26, events: FEAST }],
    ['un soir de veillée', { from: 15, to: 26, events: VIGIL }],
  ])('%s: chaque silence et chaque plage de jeu tiennent leurs bornes', (_name, life) => {
    let [quiets, plays, across] = [0, 0, 0];
    for (const seed of SEEDS)
      for (const { quiet, seconds, pacings, cut } of live(seed, life).stretches) {
        if (cut) continue;
        const ranges = [...pacings].map((id) =>
          quiet ? rhythm(id).quietSeconds : rhythm(id).playSeconds,
        );
        const said = `graine ${String(seed)}, ${quiet ? 'silence' : 'jeu'}, ${[...pacings].join(' puis ')}`;
        expect(seconds, said).toBeGreaterThanOrEqual(Math.min(...ranges.map(([a]) => a)) - 1);
        expect(seconds, said).toBeLessThanOrEqual(Math.max(...ranges.map(([, b]) => b)) + 1);
        if (quiet) quiets += 1;
        else plays += 1;
        if (pacings.size > 1) across += 1;
      }
    expect(Math.min(quiets, plays)).toBeGreaterThanOrEqual(2 * SEEDS.length);
    expect(across).toBeGreaterThan(SEEDS.length / 4);
  });

  it.each<[string, Life]>([
    ['un jour ordinaire', { from: 15, to: 28 }],
    ['un soir de veillée', { from: 15, to: 26, events: VIGIL }],
    ['un jour de fête', { from: 9, to: 26, events: FEAST }],
  ])('%s: qui va et vient à la rivière se tait avec l’autre', (_name, life) => {
    for (const seed of SEEDS.slice(0, 20)) {
      const stays = live(seed, life).quiet;
      for (const stroll of [37, 90, 260]) {
        const zone = (t: number): string | null =>
          Math.floor(t / stroll) % 2 === 1 ? 'riviere' : null;
        expect(live(seed, { ...life, zone }).quiet).toEqual(stays);
      }
    }
  });

  it('chaque soirée s’ouvre en musique, quelle que soit la graine', () => {
    const [low] = rhythm('long').playSeconds;
    for (const [life, openings] of [
      [{ from: 9, to: 22, events: FEAST }, [10, 18]],
      [{ from: 17, to: 22, events: VIGIL }, [18.5]],
    ] as const)
      for (const seed of SEEDS) {
        const { quiet } = live(seed, life);
        for (const hour of openings) {
          const start = ((hour - life.from) * secondsPerHour) / DT;
          expect(quiet.slice(start, start + low / DT - 2), `${String(hour)} h`).not.toContain(true);
        }
      }
  });
});

describe('arrivée en train', () => {
  it.each([
    ['un jour ordinaire', {}],
    ['en pleine fête', { events: ['fete-des-barrieres-fleuries'] }],
  ])('%s: les 60 s de musique comptent à la descente du wagon', (_name, patch) => {
    for (const seed of SEEDS) {
      const calm = new SharedQuiet(table, seed, () => secondsPerHour);
      const see = (t: number, more: Partial<MusicContext>): boolean => {
        const ctx = at({
          hour: 14,
          ...patch,
          eventStarts: { 'fete-des-barrieres-fleuries': 600 },
          ...more,
        });
        return calm.quiet(ctx, choose(table, ctx), SESSION + seed + t);
      };
      calm.arrive();
      for (let t = 0; t < 45; t += DT) expect(see(t, { phase: 'travel' })).toBe(false);
      for (let t = 45; t < 45 + table.timing.arrivalPlaySeconds; t += DT)
        expect(see(t, {}), `graine ${String(seed)}, ${String(t - 45)} s`).toBe(false);
    }
  });
});

describe('garde d’arrivée et ouverture après le voyage, chacune seule (IG07)', () => {
  const short = {
    playSeconds: [20, 20],
    quietSeconds: [30, 30],
  } satisfies MusicTable['pacings'][string];

  it('la garde de 60 s ne se dépense pas dans le wagon', () => {
    for (const seed of SEEDS) {
      const silences = new Silences(seed, 60);
      silences.arrive();
      for (let t = 0; t < 45; t += DT) silences.quiet('steady', null, SESSION + t, 0);
      // L'ouverture seule ne donnerait que 20 s de musique.
      for (let t = 45; t < 45 + 60; t += DT)
        expect(silences.quiet('court', short, SESSION + t, 1000), String(t)).toBe(false);
    }
  });

  it('après le voyage, une plage de jeu entière s’ouvre, même sans garde', () => {
    const [low] = rhythm('normal').playSeconds;
    for (const seed of SEEDS) {
      const silences = new Silences(seed, 0);
      for (let t = 0; t < 45; t += DT) silences.quiet('steady', null, SESSION + seed + t, 0);
      for (let t = 45; t < 45 + low - 1; t += DT)
        expect(silences.quiet('normal', rhythm('normal'), SESSION + seed + t, 1000)).toBe(false);
    }
  });
});

describe('après une nuit dormie (II02)', () => {
  it.each([22, 23.5, 2])('couchés à %d h, le matin commence en musique', (bed) => {
    const [low] = rhythm('normal').playSeconds;
    let slept = 0;
    for (const seed of SEEDS)
      for (const wait of [20, 80, 140, 200]) {
        const calm = new SharedQuiet(table, seed, () => secondsPerHour);
        const see = (hour: number, t: number): boolean => {
          const ctx = at({ hour });
          return calm.quiet(ctx, choose(table, ctx), SESSION + seed + t);
        };
        let quiet = false;
        for (let t = 0; t < wait; t += DT) quiet = see((bed + t / secondsPerHour) % 24, t);
        if (quiet) slept += 1;
        for (let t = 0; t < low - 1; t += DT)
          expect(see(6 + t / secondsPerHour, wait + t), `graine ${String(seed)}`).toBe(false);
      }
    expect(slept).toBeGreaterThan(20);
  });
});

describe('de la nuit au mystère (II04)', () => {
  it('jamais plus de 3 min 10 sans musique, silence de nuit et ambiance de 5 h compris', () => {
    let worst = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const calm = new SharedQuiet(table, seed, () => secondsPerHour);
      let mute = 0;
      for (let t = 0; t < 2.5 * secondsPerHour; t += DT) {
        const ctx = at({ hour: 3.5 + t / secondsPerHour });
        const choice = choose(table, ctx);
        const quiet = calm.quiet(ctx, choice, SESSION + seed * 31 + t);
        mute = quiet || choice.track === null ? mute + DT : 0;
        worst = Math.max(worst, mute);
      }
    }
    expect(worst).toBeGreaterThan(145);
    expect(worst).toBeLessThanOrEqual(190);
  });

  it('avec « La pose longue », la scène comprise: 3 min 20 si l’on lit vingt secondes (IN08)', () => {
    // Le duo veille: silence de nuit, ambiance de 5 h, puis la scène de 5 h 12 jusqu'à la fin des coups.
    const READING = 20;
    let worst = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const calm = new SharedQuiet(table, seed, () => secondsPerHour);
      let mute = 0;
      const bells = 1 + READING;
      for (let t = 0; t < 1.7 * secondsPerHour + bells + 10; t += DT) {
        const scene = t - 1.7 * secondsPerHour;
        const beat = scene < 1 ? 0 : scene < bells ? 1 : 2;
        const ctx = at({
          hour: 3.5 + Math.min(t, 1.7 * secondsPerHour) / secondsPerHour,
          ...(scene < 0
            ? {}
            : {
                scene: 'la-pose-longue',
                beat,
                beatAges: [scene, scene - 1, scene - bells].slice(0, beat + 1),
              }),
        });
        const choice = choose(table, ctx);
        const quiet = calm.quiet(ctx, choice, SESSION + seed * 31 + t);
        mute = quiet || choice.track === null ? mute + DT : 0;
        worst = Math.max(worst, mute);
      }
      expect(mute).toBe(0);
    }
    expect(worst).toBeGreaterThan(170);
    expect(worst).toBeLessThanOrEqual(200);
  });

  it('nuit dormie, vue par la régie: le matin entre en musique (II02)', async () => {
    const world = aubrune(23 * 60, 3);
    const { director, wait } = machine(content, world, 0, table, session);
    await director.ready();
    for (let i = 0; i < 700 && !director.state().quiet; i++) await wait(0.5);
    expect(director.state()).toMatchObject({ quiet: true, track: null });
    world.minutes = 6 * 60;
    world.common.day += 1;
    await wait(1);
    expect(director.state()).toMatchObject({ quiet: false, track: 'bourg-aube' });
    director.dispose();
  });
});

describe('hasard des silences (II05)', () => {
  it.each(['normal', 'rare', 'long'])('le rythme %s ne bat pas comme une horloge', (id) => {
    const starts: number[] = [];
    let before = false;
    for (let t = 0; t < 4 * 3600; t += DT) {
      const quiet = silenceAt(rhythm(id), 11, SESSION + t) !== null;
      if (quiet && !before) starts.push(t);
      before = quiet;
    }
    const gaps = starts.slice(1).map((t, i) => t - (starts[i] ?? 0));
    expect(gaps.length).toBeGreaterThan(20);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(15);
  });
});

describe('ouverture des soirées', () => {
  const openings = table.rules
    .filter((rule) => rule.entrance === true)
    .flatMap((rule) =>
      (rule.when.events ?? []).map((event) => ({ id: rule.id, event, bands: rule.when.bands })),
    );

  it.each(openings)('$id ($event) compte depuis le moment où elle prend la main', (opening) => {
    const found = Object.entries(content.time.events)
      .flatMap(([place, events]) => events.map((event) => ({ place, event })))
      .find(({ event }) => event.id === opening.event);
    if (found === undefined) throw new Error(opening.event);
    const { from, to } = found.event.hours;
    const length = (to - from + 1440) % 1440;
    for (let m = 0; m < length; m++) {
      const minutes = (from + m) % 1440;
      const choice = choose(
        table,
        at({
          place: found.place,
          hour: minutes / 60,
          events: [opening.event],
          eventStarts: { [opening.event]: from },
        }),
      );
      if (choice.rule !== opening.id) continue;
      expect(choice.openSince, bandOf(table, minutes / 60) ?? '').toBeLessThanOrEqual(1);
      return;
    }
    throw new Error(`« ${opening.id} » ne prend jamais la main`);
  });

  it('le bal de 18 h coupe le silence du jour: il s’ouvre en musique', async () => {
    const world = aubrune(17 * 60 + 58, 13);
    const { director, wait } = machine(content, world, 0, table, session);
    await director.ready();
    // Reprise un peu avant: la musique garantie à l'arrivée est passée quand 18 h sonne.
    await wait(hold + table.timing.arrivalPlaySeconds);
    world.minutes = 18 * 60;
    for (let t = 0; t < (table.pacings.long?.playSeconds[0] ?? 0) - 2; t += 1) {
      world.minutes = 18 * 60 + (t * 60) / secondsPerHour;
      await wait(1);
      if (t > 1)
        expect(director.state()).toMatchObject({ rule: 'fete-barrieres-bal', quiet: false });
    }
    director.dispose();
  }, 20_000);
});

describe('un rythme et une tranche ajoutés aux seules données', () => {
  it('le rythme factice tient ses bornes, la tranche factice a sa règle', () => {
    const copy = structuredClone(table);
    copy.pacings.factice = { playSeconds: [30, 60], quietSeconds: [20, 30] };
    // Les tranches se lisent dans l'ordre: la plus précise d'abord.
    copy.bands = { sieste: [13, 17], ...copy.bands };
    copy.rules.unshift({
      id: 'sieste',
      when: { places: ['aubrune'], bands: ['sieste'] },
      play: 'bourg-aube',
      pacing: 'factice',
    });
    const mine = parseMusicTable(copy);
    expect(choose(mine, at({ hour: 14 })).rule).toBe('sieste');
    expect(choose(mine, at({ hour: 17.1 })).rule).toBe('bourg-apres-midi');
    const { stretches } = live(5, { from: 13, to: 17 }, mine);
    expect(stretches.length).toBeGreaterThan(3);
    for (const { quiet, seconds } of stretches) {
      expect(seconds).toBeGreaterThanOrEqual((quiet ? 20 : 30) - 1);
      expect(seconds).toBeLessThanOrEqual((quiet ? 30 : 60) + 1);
    }
  });
});
