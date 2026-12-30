// La reprise d'une partie prise au tram, menée jusqu'à la fin du trajet. La version courte
// (`tests/systemes-de-lieu.test.ts`) s'arrête après vingt secondes de roulage.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PAQUET } from '../../outils/lieu/source';
import { readLots } from '../../outils/lots-lieux';
import { loadContent, type Content } from '../../src/donnees/charger';
import { createPlaceLoader, type PlaceLoader } from '../../src/donnees/lieux-a-la-demande';
import { snapshotOf, savedPlaces } from '../../src/sauvegarde/sauvegarde';
import type { Sim } from '../../src/simulation/noyau/pas';
import { loadPlaceSystems } from '../../src/simulation/noyau/systemes-de-lieu';
import { tram } from '../../src/simulation/tramway/porte';
import { contextOf, wait } from '../aides-l3';
import { shareAll, type Files } from '../aides-lots';
import { HAUTEFONTE, hautefonteFiles } from '../aides-hautefonte';
import { atDoor, inTown } from '../aides-tram';

type Engine = NonNullable<ReturnType<typeof tram.now>>;

let start: Files;
let lot: Files;

beforeAll(async () => {
  const declared = readLots(PAQUET).find((l) => l.place === HAUTEFONTE);
  if (declared === undefined) throw new Error('Hautefonte sans lot.json');
  const shared = shareAll(await hautefonteFiles(), [declared]);
  start = shared.start;
  lot = Object.fromEntries(
    Object.entries(shared.lotOf(HAUTEFONTE)).filter(([file]) => !file.endsWith('/foule.json')),
  );
}, 30_000);

beforeEach(() => {
  tram.provide(null as unknown as Engine);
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

describe('reprise au tram, jusqu’au bout', () => {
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
