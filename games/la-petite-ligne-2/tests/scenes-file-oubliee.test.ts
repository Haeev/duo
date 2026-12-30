// Une scène de lieu en file dont l'heure passe pendant qu'on est ailleurs s'oublie. Les quatorze scènes
// d'Aubrune à qui cela peut arriver: les joueurs le lisent, chacune revient (le lendemain, ou à la fête
// suivante), et l'étape de quête qui l'attend se franchit alors.
import { describe, expect, it, vi } from 'vitest';
import { missedText } from '../src/interface/histoire/manquee';
import type { SceneDef } from '../src/donnees/schemas/scene';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { STORY } from '../src/simulation/quetes/reglages';
import { remember } from '../src/simulation/regles/memoire';
import { inWindow } from '../src/simulation/scenes/attente';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { YEAR } from './aides-fetes';
import { contextOf, wait } from './aides-l3';
import { both, playThrough, rest, sceneNow, seen } from './aides-scenes';
import { AUBRUNE, aubruneAt, aubruneContent, passed } from './aides-suites-aubrune';

vi.setConfig({ testTimeout: 60_000 });

const content = aubruneContent();
const SOUP_DAY = 41;
const LANTERN_DAY = 27;
/** Une scène qui commence par une réplique: elle ne cède pas la place. */
const BLOCKER = 'la-sonnerie-de-5h12';

interface Case {
  readonly scene: string;
  readonly quest: string | null;
  readonly step: string;
  /** Une minute où elle se déclenche, une où son heure est passée. */
  readonly on: number;
  readonly off: number;
  readonly point: string;
  readonly feast?: { readonly day: number; readonly before: string | null };
}
const CASES: readonly Case[] = [
  {
    scene: 'l-autorail-creme',
    quest: 'ceux-qui-partent',
    step: 'veillee',
    on: 313,
    off: 420,
    point: 'pn-s',
  },
  {
    scene: 'la-pendule-repart',
    quest: 'la-minute-d-ecart',
    step: 'le-train',
    on: 600,
    off: 800,
    point: 'quai-e',
  },
  {
    scene: 'la-soupe-a-quatre-mains',
    quest: 'la-guerre-de-la-soupe',
    step: 'concours',
    on: 700,
    off: 920,
    point: 'pl',
  },
  {
    scene: 'le-concert-du-quai',
    quest: 'la-fanfare-de-la-halte',
    step: 'concert',
    on: 600,
    off: 1160,
    point: 'quai',
  },
  {
    scene: 'le-train-des-cinq',
    quest: 'ceux-qui-partent',
    step: 'train-des-cinq',
    on: 600,
    off: 800,
    point: 'quai',
  },
  {
    scene: 'la-pose-longue',
    quest: 'ceux-qui-partent',
    step: 'pose-longue',
    on: 313,
    off: 420,
    point: 'pn-s',
  },
  {
    scene: 'le-trombone-du-bief',
    quest: 'la-fanfare-de-la-halte',
    step: 'trombone',
    on: 600,
    off: 1290,
    point: 'peche-fosse',
  },
  {
    scene: 'la-repetition-de-la-fanfare',
    quest: 'la-fanfare-de-la-halte',
    step: 'repetition',
    on: 600,
    off: 1040,
    point: 'gr5',
  },
  {
    scene: 'la-main-dans-le-sel',
    quest: 'la-guerre-de-la-soupe',
    step: 'guet',
    on: 1351,
    off: 200,
    point: 'gr3',
  },
  {
    scene: 'le-geant-pale',
    quest: 'le-fantome-du-moulin',
    step: 'premier-guet',
    on: 1390,
    off: 200,
    point: 'guet-moulin',
  },
  { scene: 'les-arrosoirs-d-emile', quest: null, step: '', on: 600, off: 1250, point: 'jd' },
  {
    scene: 'les-marmites-de-la-place',
    quest: 'le-concours-de-la-soupe',
    step: 'ouverture',
    on: 640,
    off: 1030,
    point: 'pl',
    feast: { day: SOUP_DAY, before: null },
  },
  {
    scene: 'tous-premiers',
    quest: 'le-concours-de-la-soupe',
    step: 'palmares',
    on: 1030,
    off: 1330,
    point: 'pl',
    feast: { day: SOUP_DAY, before: 'les-marmites-de-la-place' },
  },
  {
    scene: 'le-lumignon-de-la-barriere',
    quest: 'la-nuit-des-lumignons',
    step: 'allumage',
    on: 1240,
    off: 200,
    point: 'pn-s',
    feast: { day: LANTERN_DAY, before: 'la-cire-et-la-meche' },
  },
];

/** Les minutes du jour où ce déclencheur peut partir. */
function hoursOf({ trigger }: SceneDef): ReadonlySet<number> {
  const range = trigger?.when.find((c) => c.type === 'time_is');
  const at = trigger?.at ?? null;
  const inRange = (m: number): boolean =>
    range === undefined ||
    (range.from <= range.to ? m >= range.from && m < range.to : m >= range.from || m < range.to);
  const all = Array.from({ length: 1440 }, (_, m) => m);
  return new Set(all.filter((m) => inRange(m) && (at === null || inWindow(m, at))));
}

/** Ces deux déclencheurs peuvent-ils valoir au même contrôle (heures, faits, lieux, fêtes) ? */
function meet(a: SceneDef, b: SceneDef): boolean {
  const points = content.places[AUBRUNE]?.map.points ?? {};
  const [ofA, ofB] = [a.trigger?.when ?? [], b.trigger?.when ?? []];
  const hours = hoursOf(b);
  if (![...hoursOf(a)].some((m) => hours.has(m))) return false;
  const follows = (when: typeof ofA, scene: string): boolean =>
    when.some((c) => c.type === 'scene_seen' && c.scene === scene);
  if (follows(ofA, b.id) || follows(ofB, a.id)) return false;
  return ofA.every((x) =>
    ofB.every((y) => {
      if (x.type === 'remembered' && y.type === 'remembered')
        return x.key !== y.key || x.equals === y.equals;
      if (x.type === 'event_is' && y.type === 'event_is')
        return x.events.some((event) => y.events.includes(event));
      if (x.type !== 'reach' || y.type !== 'reach') return true;
      const [p, q] = [points[x.point], points[y.point]];
      if (p === undefined || q === undefined) throw new Error(`${x.point}, ${y.point}`);
      const reach = (x.radius ?? STORY.reachRadius) + (y.radius ?? STORY.reachRadius);
      return Math.hypot(p.x - q.x, p.y - q.y) <= reach;
    }),
  );
}

const queue = (sim: Sim): readonly string[] => sim.world.common.story?.queue ?? [];

/** La partie à l'étape qui attend cette scène, à son heure, le jour qu'il faut. */
function ready(c: Case): Sim {
  const line = c.quest === null ? undefined : content.places[AUBRUNE]?.quests[c.quest];
  const steps = line?.chapters.flatMap((ch) => ch.steps) ?? [];
  const at = steps.findIndex((s) => s.id === c.step);
  if (c.quest !== null) expect(at, c.step).toBeGreaterThanOrEqual(0);
  const quests = c.quest === null ? {} : { [c.quest]: steps.slice(0, at).map((s) => s.id) };
  const sim = aubruneAt(content, quests);
  both(sim, 'portail');
  sim.world.common.day = c.feast?.day ?? 3;
  sim.world.minutes = 600;
  const { memory } = sim.world.progress;
  if (c.quest === null) {
    Reflect.deleteProperty(memory, 'aubrune.acte1.arrosoirs');
    for (const key of ['debroussailler', 'besaces', 'graines'])
      remember(contextOf(sim), `aubrune.acte1.${key}`, 'fait', 'duo');
  }
  for (const e of steps[at]?.onStart ?? [])
    if (e.type === 'remember') remember(contextOf(sim), e.key, e.value, 'duo');
  return sim;
}

/** La fête s'ouvre pour de vrai: les joueurs vont à sa première scène, à son heure, et la jouent. */
function openFeast(sim: Sim, scene: string): void {
  const when = content.places[AUBRUNE]?.scenes[scene]?.trigger?.when ?? [];
  const hour = when.find((one) => one.type === 'time_is');
  const spot = when.find((one) => one.type === 'reach');
  if (hour === undefined || spot === undefined) throw new Error(scene);
  sim.world.minutes = hour.from + 1;
  both(sim, spot.point);
  wait(sim, 1.2);
  expect(sceneNow(sim)?.id, 'ouverture').toBe(scene);
  expect(playThrough(sim, scene)).toBe(true);
  both(sim, 'portail');
  wait(sim, 0.5);
}

/** L'heure de la scène, le jour dit; à la fête, celle qui la précède vient d'être jouée. */
function atHour(sim: Sim, c: Case, day: number): void {
  rest(sim);
  sim.world.common.day = day;
  if (c.feast !== undefined) {
    // Les joueurs ailleurs, la fête commence d'elle-même.
    for (const key of ['acte3.fini', 'soupe.fini'])
      remember(contextOf(sim), `aubrune.${key}`, true, 'duo');
    sim.world.minutes = 370;
    wait(sim, 1);
    clearStage(sim);
    if (c.feast.before !== null) openFeast(sim, c.feast.before);
    sim.world.minutes = c.on;
    wait(sim, 1);
    clearStage(sim);
  }
  sim.world.minutes = c.on;
}

function clearStage(sim: Sim): void {
  const { story } = sim.world.common;
  if (story === undefined) return;
  story.scene = null;
  delete story.paused;
}

describe('une scène de lieu oubliée, son heure passée pendant qu’on est ailleurs', () => {
  it('la liste est celle des données: les scènes de lieu qui peuvent attendre derrière une autre', () => {
    const scenes = Object.values(content.places[AUBRUNE]?.scenes ?? {}).filter(
      (scene) => scene.trigger !== null,
    );
    const behind = scenes.filter(
      (scene, i) =>
        scene.trigger?.when.some((c) => c.type === 'reach') === true &&
        scenes.slice(0, i).some((first) => meet(first, scene)),
    );
    expect(CASES.map((c) => c.scene).sort()).toEqual(behind.map((scene) => scene.id).sort());
  });

  it.each(CASES)('$scene: les joueurs le lisent, elle revient, et son étape se franchit', (c) => {
    const sim = ready(c);
    const day = sim.world.common.day;
    atHour(sim, c, day);
    clearStage(sim);
    // Une autre scène tient la place: celle-ci attend en file, puis les joueurs s'en vont.
    const ctx = contextOf(sim);
    expect(queueScene(ctx, BLOCKER, 0, HOOKS)).toBe(true);
    expect(sceneNow(sim)?.id).toBe(BLOCKER);
    expect(queueScene(ctx, c.scene, 0, HOOKS)).toBe(true);
    expect(queue(sim)).toEqual([c.scene]);
    both(sim, 'portail');
    clearStage(sim);
    wait(sim, 0.1);
    expect(queue(sim), 'elle attend').toEqual([c.scene]);

    sim.world.minutes = c.off;
    const events = wait(sim, 0.2);
    expect(queue(sim)).toEqual([]);
    expect(events).toContainEqual({
      type: 'scene_ended',
      scene: c.scene,
      completed: false,
      missed: 'away',
    });
    expect(missedText(content, AUBRUNE, c.scene)).toMatch(
      c.feast === undefined
        ? /Rendez-vous à\s\d/
        : /rendez-vous le\s13 (de l’été \(jour\s27\)|de l’automne \(jour\s41\)), à\s10\sh/i,
    );
    expect(seen(sim, c.scene)).toBe(false);
    if (c.quest !== null) expect(passed(sim, c.quest)).not.toContain(c.step);

    // Le lendemain, ou un an plus tard: on y va à son heure, et elle se joue d'elle-même.
    clearStage(sim);
    atHour(sim, c, day + (c.feast === undefined ? 1 : YEAR));
    both(sim, c.point);
    wait(sim, 1.2);
    expect(sceneNow(sim)?.id).toBe(c.scene);
    expect(playThrough(sim, c.scene)).toBe(true);
    wait(sim, 0.5);
    if (c.quest !== null) expect(passed(sim, c.quest)).toContain(c.step);
  });

  it('l’étape déjà passée: rien n’est annoncé, elle n’a plus à revenir', () => {
    const c = CASES.find((one) => one.scene === 'le-trombone-du-bief');
    if (c === undefined) throw new Error('cas');
    const sim = ready(c);
    atHour(sim, c, 3);
    clearStage(sim);
    queueScene(contextOf(sim), BLOCKER, 0, HOOKS);
    queueScene(contextOf(sim), c.scene, 0, HOOKS);
    both(sim, 'portail');
    clearStage(sim);
    remember(contextOf(sim), 'aubrune.fanfare.trombone', 'fait', 'duo');
    const events = wait(sim, 0.2);
    expect(queue(sim)).toEqual([]);
    expect(events.filter((e) => e.type === 'scene_ended')).toEqual([]);
  });

  it('file pleine: celle qui cède sa place, son heure déjà passée, est annoncée elle aussi', () => {
    const c = CASES.find((one) => one.scene === 'le-trombone-du-bief');
    if (c === undefined) throw new Error('cas');
    const sim = ready(c);
    atHour(sim, c, 3);
    clearStage(sim);
    const ctx = contextOf(sim);
    queueScene(ctx, BLOCKER, 0, HOOKS);
    queueScene(ctx, c.scene, 0, HOOKS);
    const others = ['la-draisine', 'les-leviers', 'la-coulee'];
    sim.world.common.story?.queue.push(...others);
    // La première joue toujours: rien ne sort de la file avant que la cinquième n'arrive.
    sim.world.minutes = c.off;
    expect(queueScene(ctx, 'le-sac-postal', 0, HOOKS)).toBe(true);
    expect(queue(sim)).toEqual([...others, 'le-sac-postal']);
    expect(sim.events).toContainEqual({
      type: 'scene_ended',
      scene: c.scene,
      completed: false,
      missed: 'away',
    });
  });
});
