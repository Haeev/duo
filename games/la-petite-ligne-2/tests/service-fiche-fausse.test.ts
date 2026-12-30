// Le contrôle des services arrive avec leur moteur (ADR 0031): une fiche fausse est refusée à
// l'entrée dans la ville, avec le message d'une lecture complète, et le lieu reste fermé.
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { PAQUET } from '../outils/lieu/source';
import { readLots } from '../outils/lots-lieux';
import { ContentError, loadContent } from '../src/donnees/charger';
import { createPlaceLoader } from '../src/donnees/lieux-a-la-demande';
import { loadPlaceSystems } from '../src/simulation/noyau/systemes-de-lieu';
import { restaurant } from '../src/simulation/service/porte';
import { HAUTEFONTE, hautefonteFiles } from './aides-hautefonte';
import { shareAll, type Files } from './aides-lots';

type Engine = NonNullable<ReturnType<typeof restaurant.now>>;

const SHEET = `lieux/${HAUTEFONTE}/services/midi-pile.json`;
const FAULT = `${SHEET}: habitant inconnu « personne »`;

let start: Files;
let lot: Files;

beforeAll(async () => {
  const declared = readLots(PAQUET).find((l) => l.place === HAUTEFONTE);
  if (declared === undefined) throw new Error('Hautefonte sans lot.json');
  const shared = shareAll(await hautefonteFiles(), [declared]);
  start = shared.start;
  // Le contrôle de la foule est long, et ne regarde pas les services.
  lot = Object.fromEntries(
    Object.entries(shared.lotOf(HAUTEFONTE)).filter(([file]) => !file.endsWith('/foule.json')),
  );
}, 30_000);

// Les aides des tests ouvrent toutes les portes: ici, on repart comme le jeu, porte fermée.
beforeEach(() => {
  restaurant.provide(null as unknown as Engine);
});

const faulty = (): Files => ({
  ...lot,
  [SHEET]: { ...(lot[SHEET] as object), keeper: 'personne' },
});

/** Entre dans la ville, moteurs chargés par `systems`: les fautes dites, et le lieu est-il ouvert ? */
async function enter(
  files: Files,
  systems: (ids: readonly string[]) => Promise<void> = loadPlaceSystems,
): Promise<{ problems: readonly string[]; open: boolean }> {
  const content = loadContent(start, new Set([HAUTEFONTE]));
  expect(restaurant.now(), 'au lancement, le moteur du service n’est pas là').toBeNull();
  const places = createPlaceLoader({ content, read: () => Promise.resolve(files), systems });
  let problems: readonly string[] = [];
  try {
    await places.load([HAUTEFONTE]);
  } catch (error) {
    if (!(error instanceof ContentError)) throw error;
    problems = error.problems;
  }
  return { problems, open: HAUTEFONTE in content.places };
}

it('fiche fausse: refusée à l’entrée, même message que tout lu ensemble, lieu fermé', async () => {
  expect(await enter(faulty())).toEqual({ problems: [FAULT], open: false });
  let whole: unknown = null;
  try {
    loadContent({ ...start, ...faulty() });
  } catch (error) {
    whole = error;
  }
  expect(whole).toBeInstanceOf(ContentError);
  expect((whole as ContentError).problems).toEqual([FAULT]);
}, 30_000);

it('moteur absent: les services ne passent pas sans contrôle; moteur là, la ville s’ouvre', async () => {
  const others = (ids: readonly string[]): Promise<void> =>
    loadPlaceSystems(ids.filter((id) => id !== 'service'));
  expect(await enter(lot, others)).toEqual({
    problems: [
      `lieux/${HAUTEFONTE}/services: système « service » déclaré, mais pas chargé avant la lecture (ADR 0031)`,
    ],
    open: false,
  });
  expect(await enter(lot)).toEqual({ problems: [], open: true });
}, 30_000);
