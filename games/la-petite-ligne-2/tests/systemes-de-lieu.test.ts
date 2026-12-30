// Systèmes de lieu (ADR 0031): le moteur du tramway n'est pas là au démarrage, arrive avant le lieu
// qui le déclare chez les deux joueurs, avant une reprise à bord, et son absence tient le lieu fermé.
import { startLocalDuo } from '@duo/sdk-dev';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import manifest from '../duo-game.json';
import { PAQUET } from '../outils/lieu/source';
import { readLots } from '../outils/lots-lieux';
import type { GameAction } from '../src/actions';
import { loadContent, type Content } from '../src/donnees/charger';
import { createPlaceLoader, type PlaceLoader } from '../src/donnees/lieux-a-la-demande';
import { snapshotOf, savedPlaces } from '../src/sauvegarde/sauvegarde';
import { createSession, type Session } from '../src/session';
import * as gabarit from '../src/simulation/noyau/_gabarit-systeme-de-lieu';
import { idleInput } from '../src/simulation/noyau/entrees';
import { step, type Sim } from '../src/simulation/noyau/pas';
import { placeSystem, type PlaceEngine } from '../src/simulation/noyau/systeme-de-lieu';
import {
  loadPlaceSystems,
  PLACE_SYSTEMS,
  registerPlaceSystem,
  systemsWanted,
} from '../src/simulation/noyau/systemes-de-lieu';
import { SYSTEMS } from '../src/simulation/noyau/systemes';
import type { CrowdWalker } from '../src/simulation/foule';
import { crowdSystem } from '../src/simulation/foule/porte';
import { tram } from '../src/simulation/tramway/porte';
import { gameDataFiles, newSim } from './aides';
import { contextOf, wait } from './aides-l3';
import { askToLeave, shareAll, type Files } from './aides-lots';
import { HAUTEFONTE, hautefonteFiles } from './aides-hautefonte';
import { atDoor, inTown } from './aides-tram';

type Engine = NonNullable<ReturnType<typeof tram.now>>;
type CrowdEngine = NonNullable<ReturnType<typeof crowdSystem.now>>;

let start: Files;
let lot: Files;
let whole: Files;

beforeAll(async () => {
  const declared = readLots(PAQUET).find((l) => l.place === HAUTEFONTE);
  if (declared === undefined) throw new Error('Hautefonte sans lot.json');
  const shared = shareAll(await hautefonteFiles(), [declared]);
  start = shared.start;
  whole = shared.lotOf(HAUTEFONTE);
  // Le contrôle de la foule est long: seuls les tests qui la regardent la gardent.
  lot = Object.fromEntries(Object.entries(whole).filter(([file]) => !file.endsWith('/foule.json')));
}, 30_000);

// Les aides des tests ouvrent toutes les portes: ici, on repart comme le jeu, portes fermées.
beforeEach(() => {
  tram.provide(null as unknown as Engine);
  crowdSystem.provide(null as unknown as CrowdEngine);
});

interface Machine {
  readonly content: Content;
  readonly places: PlaceLoader;
  /** Dans l'ordre: systèmes demandés, puis lieu entré dans le contenu. */
  readonly log: string[];
}

function machine(
  systems: (ids: readonly string[]) => Promise<void> = loadPlaceSystems,
  files: Files = lot,
): Machine {
  const log: string[] = [];
  const content = loadContent(start, new Set([HAUTEFONTE]));
  const places = createPlaceLoader({
    content,
    read: () => Promise.resolve(files),
    systems: async (ids) => {
      await systems(ids);
      log.push(`systèmes ${ids.join()}, lieu ${HAUTEFONTE in content.places ? 'là' : 'absent'}`);
    },
    onLoaded: (place) => log.push(`lieu ${place}`),
  });
  return { content, places, log };
}

const ARRIVED = ['systèmes foule,tramway,service, lieu absent', `lieu ${HAUTEFONTE}`];

describe('systèmes de lieu', () => {
  it('Aubrune ne charge rien de plus: ni système demandé, ni moteur, ni erreur', async () => {
    const files = gameDataFiles();
    expect(systemsWanted(files, new Set())).toEqual([]);
    await loadPlaceSystems(systemsWanted(files, new Set()));
    const content = loadContent(files);
    expect(content.places.aubrune).toBeDefined();
    expect(content.places.aubrune?.def.systems).toBeUndefined();
    expect([tram.now(), crowdSystem.now()]).toEqual([null, null]);
    expect(content.places.aubrune?.crowd).toBeNull();
    // Hautefonte connue mais pas encore visitée: rien non plus.
    expect(systemsWanted(start, new Set([HAUTEFONTE]))).toEqual([]);
    machine();
    expect(tram.now()).toBeNull();
  });

  it('au voyage, l’hôte et l’invité ont le moteur avant le lieu, donc avant le premier pas', async () => {
    const [mine, theirs] = [machine(), machine()];
    const duo = await startLocalDuo<GameAction>({
      manifest,
      conditions: { latencyMs: 2, jitterMs: 0, spikeProbability: 0 },
      seed: 5,
    });
    try {
      await duo.start();
      const host = createSession({ duo: duo.hostGame, ...mine });
      const guest = createSession({ duo: duo.guestGame, ...theirs });
      const sim = host.hostSim();
      if (sim === null) throw new Error('hôte sans simulation');
      const late: string[] = [];
      const both: readonly Session[] = [host, guest];
      const play = async (until: () => boolean): Promise<void> => {
        for (let i = 1; i < 6000 && !until(); i++) {
          for (const side of both) {
            side.step(idleInput(i));
            // Aucun pas ne se joue à Hautefonte sans son moteur, ni chez l'un ni chez l'autre.
            if (side.view.world()?.common.place === HAUTEFONTE && tram.now() === null)
              late.push(side === host ? 'hôte' : 'invité');
          }
          await new Promise((resolve) => setTimeout(resolve, 1));
        }
        expect(until()).toBe(true);
      };
      await play(() => guest.view.world() !== null);
      expect([mine.log, theirs.log]).toEqual([[], []]);
      askToLeave(sim, HAUTEFONTE, null);
      await play(() => both.every((side) => side.view.world()?.common.place === HAUTEFONTE));
      expect(late).toEqual([]);
      expect([mine.log, theirs.log]).toEqual([ARRIVED, ARRIVED]);
      expect(theirs.content.time.trams[HAUTEFONTE]?.lines.ceinture).toBeDefined();
      expect(duo.logs.filter((entry) => entry.level === 'error')).toEqual([]);
    } finally {
      duo.dispose();
    }
  }, 60_000);

  // Vingt secondes de roulage après la reprise: la fin du trajet est gardée en longue
  // (`tests/longues/reprise-tram.longue.ts`).
  it.each(['à bord', 'à l’arrêt'])(
    'une partie enregistrée %s se reprend moteur chargé, et le trajet continue',
    async (where) => {
      // La partie se joue moteur ouvert, puis tout est refermé comme au lancement du jeu.
      await tram.load();
      const files = { ...start, ...lot };
      const played = inTown(loadContent(townStart(files)), 605);
      atDoor(played, 0);
      wait(played, 0.2);
      if (where === 'à bord') {
        act(played);
        wait(played, 20);
        expect(tram.now()?.rideNow(played, 0)?.view.phase).toBe('rolling');
      }
      const saved = snapshotOf(played.world);
      tram.provide(null as unknown as Engine);

      const { content, places, log } = machine();
      await places.load(savedPlaces(saved));
      expect(log).toEqual(ARRIVED);
      const sim: Sim = { ...played, content, world: structuredClone(played.world), events: [] };
      if (where === 'à l’arrêt') act(sim);
      expect(tram.now()?.rideNow(sim, 0)).not.toBeNull();
      const avant = tram.now()?.rideNow(sim, 0)?.view.since ?? Number.NaN;
      wait(sim, 20);
      expect(tram.now()?.rideNow(sim, 0)?.view.phase).toBe('rolling');
      expect(tram.now()?.rideNow(sim, 0)?.view.since).toBeGreaterThan(avant);
    },
    30_000,
  );

  let host: string[] = [];
  // La première machine se charge et compte sa foule hors du cas: la seconde, dans le cas, doit dire
  // la même.
  beforeAll(async () => {
    crowdSystem.provide(null as unknown as CrowdEngine);
    host = (await ouvrir())(41);
  });

  it('une partie reprise à Hautefonte retrouve sa foule, la même chez les deux joueurs', async () => {
    const second = await ouvrir();
    expect(host[0]?.split('\n').length).toBeGreaterThan(20);
    expect(second(41)).toEqual(host);
    expect(second(42)).not.toEqual(host);
  }, 30_000);

  /** Une machine neuve qui charge le lieu avec sa foule; rend ses passants pour une graine. */
  async function ouvrir(): Promise<(seed: number) => string[]> {
    crowdSystem.provide(null as unknown as CrowdEngine);
    const { content, places } = machine(loadPlaceSystems, whole);
    expect(crowdSystem.now()).toBeNull();
    await places.load([HAUTEFONTE]);
    const engine = crowdSystem.now();
    const place = content.places[HAUTEFONTE];
    if (engine === null || place === undefined) throw new Error('foule sans moteur');
    return (seed) => {
      const plan = engine.prepareCrowd(place, seed, content.settings.clock.secondsPerHour);
      if (plan === null) throw new Error('foule absente');
      return [480, 750, 1110, 1380].map((minutes) => {
        const out: CrowdWalker[] = [];
        const all = { minX: 0, minY: 0, maxX: 1000, maxY: 1000 };
        const n = engine.crowdAtTime(plan, 3 * 1440 + minutes, all, out, 400);
        return out
          .slice(0, n)
          .map((w) => `${String(w.id)} ${w.x.toFixed(3)} ${w.y.toFixed(3)} ${String(w.look)}`)
          .join('\n');
      });
    };
  }

  it('chaque lieu déclare les systèmes dont il a les fiches', async () => {
    const files = await hautefonteFiles();
    for (const card of Object.keys(files).filter((file) =>
      /^lieux\/[^/]+\/lieu\.json$/.test(file),
    )) {
      const folder = card.slice(0, -'lieu.json'.length);
      const declared = (files[card] as { systems?: string[] }).systems ?? [];
      // Chaque porte dit quelles fiches sont à elle: un lieu qui les a la déclare, et l'inverse.
      for (const { id, sheets } of PLACE_SYSTEMS.values()) {
        if (sheets === null) continue;
        const used = Object.keys(files).some(
          (file) => file.startsWith(folder) && sheets.test(file.slice(folder.length)),
        );
        expect(declared.includes(id), `${card}: ${id}`).toBe(used);
      }
    }
  });

  it('un moteur qui ne se charge pas: le lieu reste fermé et la faute le nomme', async () => {
    const broken = placeSystem<PlaceEngine>('tramway', () => Promise.reject(new Error('coupé')));
    const { content, places, log } = machine((ids) =>
      loadPlaceSystems(ids, new Map([...PLACE_SYSTEMS, ['tramway', broken]])),
    );
    const said = `le lieu « ${HAUTEFONTE} » ne peut pas s'ouvrir: système de lieu « tramway » illisible`;
    await expect(places.load([HAUTEFONTE])).rejects.toThrow(said);
    expect(content.places[HAUTEFONTE]).toBeUndefined();
    expect(content.awaited[HAUTEFONTE]).toBeDefined();
    expect(content.time.trams[HAUTEFONTE]).toBeUndefined();
    expect(log).toEqual([]);
    // La séance la relance au pas suivant: le jeu s'arrête en le disant.
    expect(() => {
      places.check();
    }).toThrow(said);
  });

  it('un système inconnu ou oublié se dit au contrôle des fiches', async () => {
    const card = `lieux/${HAUTEFONTE}/lieu.json`;
    const with_ = (systems: string[] | undefined): Files => {
      const rest = Object.fromEntries(
        Object.entries(start[card] as object).filter(([key]) => key !== 'systems'),
      );
      return { ...start, ...lot, [card]: systems === undefined ? rest : { ...rest, systems } };
    };
    await expect(loadPlaceSystems(['telepherique'])).rejects.toThrow('« telepherique »');
    expect(() => loadContent(with_(undefined))).toThrow('"systems": ["tramway"]');
    await tram.load();
    expect(() => loadContent(with_(['foule', 'tramway', 'telepherique']))).toThrow(
      '« telepherique »',
    );
  });

  it('le gabarit suffit: un exemplaire factice, déclaré par un lieu, s’exécute en jeu à son rang', async () => {
    const seen: string[] = [];
    const engine: typeof gabarit = {
      ...gabarit,
      system: {
        ...gabarit.system,
        step: (sim) => {
          seen.push(gabarit.greet(sim));
          gabarit.system.step?.(sim);
        },
      },
    };
    // Ce que fait la recette: une porte, une ligne dans la liste des portes, un mot dans `lieu.json`.
    const door = placeSystem<typeof gabarit>('exemple', () => Promise.resolve(engine));
    const remove = registerPlaceSystem(door);
    try {
      // Un lieu du démarrage, lu comme le fait `src/main.ts`.
      const files = structuredClone(gameDataFiles()) as Files;
      const card = files['lieux/aubrune/lieu.json'] as { systems?: string[] };
      expect(() => loadContent(files)).not.toThrow();
      const quiet = newSim(loadContent(files));
      wait(quiet, 0.1);
      expect(seen).toEqual([]);
      card.systems = ['exemple'];
      await loadPlaceSystems(systemsWanted(files, new Set()));
      const sim = newSim(loadContent(files));
      step(sim, [idleInput(1), idleInput(1)], []);
      expect(seen).toEqual(['jour 1']);

      // Un lieu à la demande: le chargeur du jeu amène aussi son moteur.
      door.provide(null as unknown as typeof gabarit);
      const town = structuredClone(start);
      (town[`lieux/${HAUTEFONTE}/lieu.json`] as { systems: string[] }).systems.push('exemple');
      const content = loadContent(town, new Set([HAUTEFONTE]));
      await createPlaceLoader({ content, read: () => Promise.resolve(lot) }).load([HAUTEFONTE]);
      expect(content.places[HAUTEFONTE]).toBeDefined();
      expect(door.now()).toBe(engine);
    } finally {
      remove();
    }
    // À son rang: après les véhicules, avant les briques, sans ligne à lui dans `SYSTEMS`.
    const rank = SYSTEMS.map((s) => s.id);
    expect(rank.indexOf('systemes-de-lieu')).toBeGreaterThan(rank.indexOf('courses'));
    expect(rank.indexOf('systemes-de-lieu')).toBeLessThan(rank.indexOf('briques'));
  });

  it('un appui qu’un système de lieu a servi n’atteint pas les suivants', () => {
    const door = placeSystem<PlaceEngine>('avaleur', () => Promise.reject(new Error('inutile')));
    door.provide({ system: { id: 'avaleur', intent: (_sim, _p, i) => i.type === 'act' } });
    const remove = registerPlaceSystem(door);
    try {
      const sim = newSim(loadContent(gameDataFiles()));
      const me = sim.world.players[0];
      me.toolbar[0] = { item: 'pain', count: 1 };
      me.selected = 0;
      me.needs.hunger = 10;
      step(sim, [idleInput(1), idleInput(1)], [{ player: 0, intent: { type: 'act' } }]);
      expect(sim.events.filter((e) => e.type === 'ate' || e.type === 'refused')).toEqual([]);
      expect(me.toolbar[0]).toEqual({ item: 'pain', count: 1 });
    } finally {
      remove();
    }
  });
});

function act(sim: Sim): void {
  const ctx = contextOf(sim);
  const aim = tram.now();
  if (aim === null) throw new Error('moteur absent');
  aim.useTram(ctx, 0, 'tram-ceinture-gare');
}

/** Le jeu qui commence à Hautefonte (comme `tramContent`, sur ces fiches-ci). */
function townStart(files: Files): Files {
  const settings = structuredClone(files['commun/reglages.json']) as {
    start: Record<string, unknown>;
  };
  settings.start = { ...settings.start, place: HAUTEFONTE, minute: 600 };
  return { ...files, 'commun/reglages.json': settings };
}
