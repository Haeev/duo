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
import type { Sim } from '../src/simulation/noyau/pas';
import { placeSystem, type PlaceEngine } from '../src/simulation/noyau/systeme-de-lieu';
import {
  loadPlaceSystems,
  PLACE_SYSTEMS,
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

const ARRIVED = ['systèmes foule,tramway, lieu absent', `lieu ${HAUTEFONTE}`];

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
      while (sim.world.minutes < 656) wait(sim, 1);
      expect(tram.now()?.rideNow(sim, 0)).toBeNull();
    },
    30_000,
  );

  it('une partie reprise à Hautefonte retrouve sa foule, la même chez les deux joueurs', async () => {
    const seen = async (seed: number): Promise<string[]> => {
      crowdSystem.provide(null as unknown as CrowdEngine);
      const { content, places } = machine(loadPlaceSystems, whole);
      expect(crowdSystem.now()).toBeNull();
      await places.load([HAUTEFONTE]);
      const engine = crowdSystem.now();
      const place = content.places[HAUTEFONTE];
      if (engine === null || place === undefined) throw new Error('foule sans moteur');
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
    const host = await seen(41);
    expect(host[0]?.split('\n').length).toBeGreaterThan(20);
    expect(await seen(41)).toEqual(host);
    expect(await seen(42)).not.toEqual(host);
  }, 30_000);

  it('chaque lieu déclare les systèmes dont il a les fiches', async () => {
    const files = await hautefonteFiles();
    const FILES: Readonly<Record<string, RegExp>> = {
      foule: /\/foule\.json$/,
      tramway: /\/tramway\//,
    };
    expect(Object.keys(FILES).sort()).toEqual([...PLACE_SYSTEMS.keys()].sort());
    for (const card of Object.keys(files).filter((file) =>
      /^lieux\/[^/]+\/lieu\.json$/.test(file),
    )) {
      const folder = card.slice(0, -'lieu.json'.length);
      const used = Object.keys(FILES).filter((id) =>
        Object.keys(files).some((file) => file.startsWith(folder) && FILES[id]?.test(file)),
      );
      expect((files[card] as { systems?: string[] }).systems ?? [], card).toEqual(used);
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

  it('le gabarit suffit: porte fermée, rien; ouverte, son moteur s’exécute à son rang', async () => {
    let steps = 0;
    const engine: typeof gabarit = {
      ...gabarit,
      system: {
        ...gabarit.system,
        step: (sim) => {
          steps += 1;
          gabarit.system.step?.(sim);
        },
      },
    };
    const door = placeSystem<typeof gabarit>('exemple', () => Promise.resolve(engine));
    const sim = contextOf(newSim(loadContent(gameDataFiles())));
    expect(door.now()).toBeNull();
    door.system.step?.(sim);
    expect(steps).toBe(0);
    await loadPlaceSystems(['exemple'], new Map([[door.id, door]]));
    door.system.step?.(sim);
    expect(steps).toBe(1);
    expect(door.now()?.greet(sim)).toBe('jour 1');
    // Chaque porte dont le moteur agit à chaque pas a sa place dans leur ordre, et elle seule.
    await loadPlaceSystems(PLACE_SYSTEMS.keys());
    for (const door of PLACE_SYSTEMS.values())
      expect(SYSTEMS.includes(door.system), door.id).toBe(door.now()?.system !== undefined);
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
