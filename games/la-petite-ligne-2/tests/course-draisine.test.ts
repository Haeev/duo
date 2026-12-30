// Course de draisine (`simulation/courses/`, règle: docs/jeux/jeu-1/refonte/draisine-et-rayon.md):
// la course du portail jouée à deux jusqu'au temps final, le rythme qui compte, l'abandon, la
// reprise d'une sauvegarde, la même course chez l'invité (coupure comprise), et une course
// factice tirée du gabarit. Tests courts, graine fixe.
import { describe, expect, it, vi } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { RailVehicleState } from '../src/etat/vehicules';
import { DATA_SCHEMA } from '../src/etat/monde';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import {
  formatRaceTime,
  raceKey,
  raceOffered,
  raceRecord,
  raceView,
} from '../src/simulation/courses/lecture';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { idleInput, type Intent, type StepInput } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { step, type Sim } from '../src/simulation/noyau/pas';
import { recall, remember } from '../src/simulation/regles/memoire';
import { TEXTS } from '../src/interface/textes';
import { createVehicleGauge } from '../src/interface/vehicule';
import { plan } from '../outils/nouveau';
import { fileURLToPath } from 'node:url';
import { MEMBERS, newSim } from './aides';
import { cutBench, type Turn } from './aides-coupure';
import { installDom } from './aides-dom';
import { contentWith, contextOf } from './aides-l3';

type Json = Record<string, unknown>;
const RACE = 'course-du-portail';
/** Point de pose de la draisine: la traversée `trav`, arrêt « halte ». */
const LAUNCH_X = 214;
const TEMPLATE_DIR = fileURLToPath(new URL('../donnees/_gabarits/', import.meta.url));

function aubrune(edit?: (files: Record<string, Json>) => void): Content {
  return contentWith((files) => {
    const settings = files['commun/reglages.json'] as { start: Json };
    settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
    edit?.(files);
  });
}

const content = aubrune();

function put(sim: Sim, player: PlayerIndex, x: number, y: number, facing = 0): void {
  sim.world.players[player].body = { x, y, facing, speed: 0 };
}

function vehicle(sim: Sim): RailVehicleState {
  const state = sim.world.places.aubrune?.vehicles?.draisine;
  if (state === undefined) throw new Error('draisine sans état');
  return state;
}

function tick(
  sim: Sim,
  intents: readonly { player: PlayerIndex; intent: Intent }[] = [],
  held: readonly [Partial<StepInput>, Partial<StepInput>] = [{}, {}],
): GameEvent[] {
  step(
    sim,
    [
      { ...idleInput(sim.world.tick), ...held[0] },
      { ...idleInput(sim.world.tick), ...held[1] },
    ],
    intents,
  );
  return [...sim.events];
}

/** Aubrune après « Les lettres en retard »: clé tournée, draisine sortie, les deux à bord. */
function aboard(c: Content = content): Sim {
  const sim = newSim(c);
  remember(contextOf(sim), 'aubrune.draisine.sortie', true, 'duo');
  remember(contextOf(sim), 'aubrune.lettres.fini', true, 'duo');
  // La grille de la Compagnie (verrou v8, acte 3) ouvre la ligne jusqu'au portail.
  remember(contextOf(sim), 'aubrune.verrou.v8', true, 'duo');
  put(sim, 0, 219.3, 92.5);
  tick(sim, [{ player: 0, intent: { type: 'act' } }]);
  put(sim, 0, LAUNCH_X + 0.9, 98.6, -Math.PI / 2);
  put(sim, 1, LAUNCH_X - 0.9, 98.6, -Math.PI / 2);
  tick(sim, [
    { player: 0, intent: { type: 'act' } },
    { player: 1, intent: { type: 'act' } },
  ]);
  expect(vehicle(sim).riders).toEqual([0, 1]);
  return sim;
}

const ACT: Intent = { type: 'act' };
const TOGGLE: Intent = { type: 'race_toggle' };

/**
 * Pompe en alternance jusqu'à la fin de la course (ou `seconds`): un coup tous les `gap`
 * secondes; `miss`: un coup sur `miss` part en retard de 0,3 s (rythme approximatif).
 * `unison`: les deux appuient ensemble (matraquage).
 */
function race(
  sim: Sim,
  gap: number,
  options: { miss?: number; unison?: boolean; seconds?: number } = {},
): GameEvent[] {
  const events: GameEvent[] = [];
  let count = 0;
  let next = sim.world.tick;
  for (let i = 0; i < (options.seconds ?? 200) * SIM_HZ; i++) {
    const intents: { player: PlayerIndex; intent: Intent }[] = [];
    if (sim.world.tick >= next) {
      if (options.unison === true)
        intents.push({ player: 0, intent: ACT }, { player: 1, intent: ACT });
      else intents.push({ player: count % 2 === 0 ? 0 : 1, intent: ACT });
      count += 1;
      const late = options.miss !== undefined && count % options.miss === 0 ? 0.3 : 0;
      next = sim.world.tick + Math.round((gap + late) * SIM_HZ);
    }
    const now = tick(sim, intents);
    events.push(...now);
    if (now.some((e) => e.type === 'race_finished' || e.type === 'race_abandoned')) break;
  }
  return events;
}

function finished(events: readonly GameEvent[]): Extract<GameEvent, { type: 'race_finished' }> {
  const end = events.find((e) => e.type === 'race_finished');
  if (end?.type !== 'race_finished') throw new Error('course pas finie');
  return end;
}

describe('course de draisine: la course du portail', () => {
  it('proposée à la halte une fois la suite des lettres finie; jouée à deux jusqu’au temps final, record retenu', () => {
    const locked = aboard();
    Reflect.deleteProperty(locked.world.progress.memory, 'aubrune.lettres.fini');
    expect(raceOffered(content, locked.world, 0)).toBeNull();

    const sim = aboard();
    expect(raceOffered(content, sim.world, 1)?.id).toBe(RACE);
    // L'invité (joueur 1) la prépare; la draisine se tourne vers le portail; le chrono attend.
    vehicle(sim).dir = -1;
    const ready = tick(sim, [{ player: 1, intent: TOGGLE }]);
    expect(ready).toContainEqual({ type: 'race_ready', race: RACE, player: 1 });
    expect(vehicle(sim)).toMatchObject({ dir: 1, race: { id: RACE, phase: 'ready', leg: 0 } });
    tick(sim);
    tick(sim);
    expect(raceView(content, sim.world, 0)).toMatchObject({ phase: 'ready', time: 0 });

    const events = race(sim, 0.45);
    expect(events.some((e) => e.type === 'race_started')).toBe(true);
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'race_checkpoint', race: RACE, leg: 0 }),
    );
    const end = finished(events);
    // Au battement parfait: sous le temps d'Émile (62 s), au-dessus de ce que la voie permet.
    expect(end.time).toBeGreaterThan(45 * 100);
    expect(end.time).toBeLessThan(62 * 100);
    expect(end).toMatchObject({ best: null, record: true, beaten: true });
    expect(raceRecord(sim.world, RACE)).toBe(end.time);
    expect(recall(sim.world, raceKey(RACE, 'parties'))?.v).toBe(1);
    expect(recall(sim.world, 'aubrune.draisine.temps-d-emile')?.v).toBe(true);
    expect(vehicle(sim).race).toBeUndefined();
    process.stdout.write(`course du portail, battement parfait: ${formatRaceTime(end.time)}\n`);

    // Un coup sur trois en retard: plus lent, le record reste, l'exploit ne rejoue pas. Les temps
    // écrits (parfait, approximatif) calent le temps à battre (draisine-et-rayon.md).
    // (Ramenée à la halte d'un coup: le retour en marche n'est pas ce qu'on teste ici.)
    Object.assign(vehicle(sim), { s: LAUNCH_X, speed: 0, stop: 'halte' });
    tick(sim, [{ player: 0, intent: TOGGLE }]);
    expect(vehicle(sim).race).toMatchObject({ phase: 'ready' });
    const slow = finished(race(sim, 0.45, { miss: 3 }));
    process.stdout.write(
      `course du portail, un coup sur trois en retard: ${formatRaceTime(slow.time)}\n`,
    );
    expect(slow.time).toBeGreaterThan(end.time);
    expect(slow).toMatchObject({ best: end.time, record: false, beaten: false });
    expect(raceRecord(sim.world, RACE)).toBe(end.time);
    expect(recall(sim.world, raceKey(RACE, 'parties'))?.v).toBe(2);
  });

  it('le rythme compte: à matraquer ensemble, la draisine ne part pas et le chrono attend', () => {
    const sim = aboard();
    tick(sim, [{ player: 0, intent: TOGGLE }]);
    const events = race(sim, 0.2, { unison: true, seconds: 10 });
    expect(events.some((e) => e.type === 'race_started')).toBe(false);
    expect(vehicle(sim).race).toMatchObject({ phase: 'ready' });
    // Entrée avant le départ annule la course préparée.
    expect(tick(sim, [{ player: 1, intent: TOGGLE }])).toContainEqual({
      type: 'race_abandoned',
      race: RACE,
      reason: 'cancel',
    });
    expect(vehicle(sim).race).toBeUndefined();
  });

  it('abandon sans rien perdre quand quelqu’un descend; une sauvegarde en pleine course l’oublie', () => {
    const sim = aboard();
    tick(sim, [{ player: 0, intent: TOGGLE }]);
    race(sim, 0.45, { seconds: 6 });
    expect(vehicle(sim).race).toMatchObject({ phase: 'running' });

    const saved = JSON.parse(JSON.stringify(snapshotOf(sim.world))) as { data: unknown };
    const restored = restoreWorld(content, { dataSchema: DATA_SCHEMA, data: saved.data }, MEMBERS);
    if (!restored.ok) throw new Error(restored.reason);
    expect(restored.world.places.aubrune?.vehicles?.draisine?.race).toBeUndefined();

    for (let i = 0; i < 6 * SIM_HZ && vehicle(sim).speed > 0; i++)
      tick(sim, [], [{ run: true }, {}]);
    tick(sim);
    const events = tick(sim, [], [{}, { moveY: 1 }]);
    expect(vehicle(sim).riders).toEqual([0, null]);
    expect(events).toContainEqual({
      type: 'race_abandoned',
      race: RACE,
      reason: 'left',
    });
    expect(raceRecord(sim.world, RACE)).toBeNull();
  });
});

describe('course de draisine à deux machines', () => {
  it('l’invité prépare la course, chacun pompe chez soi, la liaison tombe et revient: même chrono, même record', () => {
    const sim = aboard();
    const bench = cutBench(sim);
    bench.step({ guest: [TOGGLE] });
    bench.run(3);
    expect(vehicle(sim).race).toMatchObject({ phase: 'ready' });
    let beat = 0;
    const pump = (i: number): Turn => {
      if (i % Math.round(0.45 * SIM_HZ) !== 0) return {};
      beat += 1;
      return beat % 2 === 0 ? { host: [ACT] } : { guest: [ACT] };
    };
    bench.run(12 * SIM_HZ, pump);
    const before = raceView(content, sim.world, 0)?.time ?? 0;
    expect(before).toBeGreaterThan(5 * 100);
    // Chez l'invité, le même chrono, lu dans le même état (à l'écart de transmission près).
    const seen = bench.guest().world();
    if (seen === null) throw new Error('invité sans état');
    expect(raceView(content, seen, 1)?.phase).toBe('running');
    expect(Math.abs((raceView(content, seen, 1)?.time ?? 0) - before)).toBeLessThan(50);

    // Coupure: la pause arrête le chrono; il reprend où il était.
    bench.cut();
    const paused = raceView(content, sim.world, 0)?.time ?? 0;
    bench.back();
    expect(raceView(content, sim.world, 0)?.time).toBe(paused);
    let index = 0;
    const done = bench.until(
      () => bench.guestEvents.some((e) => e.type === 'race_finished'),
      () => pump((index += 1)),
      150,
    );
    expect(done).toBe(true);
    const end = bench.guestEvents.find((e) => e.type === 'race_finished');
    expect(end).toMatchObject({ race: RACE, record: true });
    bench.expectSameState();
    const guestWorld = bench.guest().world();
    if (guestWorld === null) throw new Error('invité sans état');
    expect(raceRecord(guestWorld, RACE)).toBe(raceRecord(sim.world, RACE));
    expect(bench.errors()).toEqual([]);
  });
});

describe('course: gabarit', () => {
  it('une course factice tirée du gabarit se propose et se court, sans une ligne de moteur', () => {
    const files = plan(TEMPLATE_DIR, 'course', 'course-factice', 'aubrune');
    const factice = aubrune((all) => {
      // La course du jeu est retirée: la factice part du même arrêt.
      Reflect.deleteProperty(all, `lieux/aubrune/courses/${RACE}.json`);
      // Et les deux répliques de Firmin sur son record, qui n'ont plus rien à lire.
      for (const id of ['firmin-record-battu', 'firmin-record-draisine'])
        Reflect.deleteProperty(all, `lieux/aubrune/dialogues/${id}.json`);
      for (const file of files) all[file.path] = file.value;
    });
    expect(factice.places.aubrune?.races['course-factice']?.via).toEqual(['eglise', 'halte']);
    const sim = aboard(factice);
    expect(raceOffered(factice, sim.world, 0)?.id).toBe('course-factice');
    tick(sim, [{ player: 0, intent: TOGGLE }]);
    const end = finished(race(sim, 0.45, { seconds: 120 }));
    expect(end.race).toBe('course-factice');
    expect(raceRecord(sim.world, 'course-factice')).toBe(end.time);
  });

  it('refuse une course dont le véhicule ou un arrêt manque, ou dont le temps dépasse la limite', () => {
    const broken =
      (edit: (race: Json) => void): (() => Content) =>
      () =>
        aubrune((files) => {
          const race = files[`lieux/aubrune/courses/${RACE}.json`];
          if (race === undefined) throw new Error('course absente');
          edit(race);
        });
    expect(broken((r) => (r.vehicle = 'velorail'))).toThrow(/véhicule inconnu/);
    expect(broken((r) => (r.via = ['moulin']))).toThrow(/arrêt « moulin »/);
    expect(broken((r) => (r.target = { seconds: 200, name: 'x' }))).toThrow(/limite/);
  });

  it('au lecteur d’écran: la règle, le départ, chaque passage; le chrono se tait', () => {
    const sim = aboard();
    const page = installDom();
    const gauge = createVehicleGauge(
      page.body as unknown as HTMLElement,
      content,
      (code) => code,
      () => 'aubrune',
    );
    const heard: string[] = [];
    const look = (): void => {
      gauge.frame(sim.world.tick * 30, sim.world, 0, false);
      const text = page.body.querySelector('.draisine-dite')?.textContent ?? '?';
      if (text !== heard.at(-1)) heard.push(text);
    };
    look();
    expect(heard[0]).toContain(content.places.aubrune?.races[RACE]?.lines.rule);
    // Les touches, une fois; un menu passé devant ne fait rien redire (CH08, DK01).
    expect(heard[0]).toContain(TEXTS.vehicle.pump);
    gauge.frame(0, sim.world, 0, true);
    look();
    expect(heard).toHaveLength(2);
    expect(heard.pop()).toBe('');
    expect(page.body.querySelector('.rail')?.getAttribute('role')).toBe('group');
    tick(sim, [{ player: 0, intent: TOGGLE }]);
    look();
    expect(heard).toHaveLength(2);
    race(sim, 0.8, { seconds: 1 });
    for (let i = 0; i < 6; i++) {
      race(sim, 0.8, { seconds: 1 });
      look();
    }
    // Six relevés du chrono, un seul message: le passage visé.
    expect(heard).toHaveLength(3);
    expect(heard[2]).toMatch(/^(Prochain passage|Arrivée)/u);
    gauge.frame(0, sim.world, 0, true);
    expect(page.body.querySelector('.draisine-dite')?.textContent).toBe('');
    gauge.dispose();
    vi.unstubAllGlobals();
  });
});
