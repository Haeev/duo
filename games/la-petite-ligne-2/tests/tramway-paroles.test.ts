// Ce qui se dit à bord (une annonce ne parle que du décor qui passe), qui conduit, quelle halle, et
// les fautes de fiches que le chargement refuse.
import '../src/rendu/tramway/emprunts';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { Scenery, TramLineDef } from '../src/donnees/schemas/tramway';
import { chunkAt, planRide, rideMotion } from '../src/rendu/tramway/voyage-sequence';
import { departures } from '../src/simulation/tramway/horaires';
import {
  boardOf,
  crewOf,
  nextTram,
  rideLine,
  rideNow,
  shelterAsleep,
} from '../src/simulation/tramway/lecture';
import { TALK } from '../src/simulation/tramway/paroles';
import { depotOf, eachQuay, ramePoses, type RamePose } from '../src/simulation/tramway/rames';
import { visitsAt } from '../src/simulation/tramway/horaires';
import { stripComments } from '../outils/nouveau';
import { inTown, tramContent } from './aides-tram';
import { HAUTEFONTE } from './aides-hautefonte';

type Json = Record<string, unknown>;
let content: Content;
beforeAll(async () => {
  content = await tramContent();
}, 60_000);
const h = (hours: number, minutes = 0): number => hours * 60 + minutes;
const ceinture = (): TramLineDef => {
  const line = content.time.trams[HAUTEFONTE]?.lines.ceinture;
  if (line === undefined) throw new Error('ceinture');
  return line;
};

describe('les annonces', () => {
  it('une phrase liée à un décor ne se dit que quand il est à l’écran, toute la journée', () => {
    const sim = inTown(content, h(10));
    const line = ceinture();
    const [service] = line.services;
    if (service === undefined) throw new Error('service');
    const tied = new Map<string, Scenery>();
    for (const crew of line.crew)
      for (const list of Object.values(crew.towards))
        for (const said of list)
          if (typeof said !== 'string' && said.scenery !== undefined)
            tied.set(said.text, said.scenery);
    expect(tied.size).toBeGreaterThan(8);
    const heard = new Set<string>();
    const state = sim.world.places[HAUTEFONTE];
    if (state === undefined) throw new Error('lieu');
    for (let day = 1; day <= 6; day++)
      for (const departure of departures(service)) {
        sim.world.common.day = day;
        const ride = {
          line: line.id,
          service: service.id,
          departure,
          day,
          from: 0,
          paid: 'cash' as const,
          hurry: false,
        };
        state.tramway = { rides: [ride, null], meetings: {} };
        for (let minutes = departure + 0.1; minutes < departure + 40; minutes += 0.4) {
          sim.world.minutes = minutes;
          const view = rideNow(sim, 0)?.view;
          if (view?.phase !== 'rolling') continue;
          const text = rideLine(sim, ride, view)?.text ?? '';
          expect(text).not.toBe('');
          heard.add(text);
          const scenery = tied.get(text);
          if (scenery === undefined) continue;
          // La ville que dessine la scène du voyage: la vue montre deux morceaux de part et d'autre.
          const leg = {
            leg: 'x',
            seed: 1,
            seconds: view.minutes * (125 / 60),
            scenery: service.calls[view.rank]?.leg?.scenery ?? [],
          };
          const plan = planRide(leg);
          const { distance } = rideMotion(view.progress, leg.seconds, { distance: 0, speed: 0 });
          const at = Math.round(distance / 16);
          const shown = [-1, 0, 1].map((i) => chunkAt(plan, at + i).scenery);
          // Commencée quand le décor passe, une phrase reste le temps de se lire.
          const beat = TALK.find(({ until }) => view.progress < until);
          if (view.progress <= (beat?.looks.at(-1) ?? 1))
            expect(shown, `${text} à ${String(view.progress)}`).toContain(scenery);
        }
      }
    for (const text of tied.keys()) expect(heard, text).toContain(text);
  });

  it('Jo ne conduit que la 7, de 15 h à la fin; une autre personne tient les autres rames du soir', () => {
    const line = ceinture();
    const [service] = line.services;
    if (service === undefined) throw new Error('service');
    const jo = departures(service).filter(
      (departure) => crewOf(line, { service, departure })?.villager === 'jo',
    );
    expect(jo).toEqual([
      h(15, 12),
      h(16),
      h(16, 48),
      h(17, 36),
      h(18, 24),
      h(19, 12),
      h(20),
      h(20, 48),
      h(21, 36),
    ]);
    expect(crewOf(line, { service, departure: h(16, 12) })?.name).toBe('Le conducteur du soir');
    // Le rendez-vous de Jo se joue dans sa rame.
    expect(jo).toContain(h(16, 48));
  });
});

describe('le dépôt', () => {
  it('chaque rame rentre par la voie de sa halle, dans l’emprise de cette voie', () => {
    const rails = content.places[HAUTEFONTE]?.map.rails ?? [];
    const used = new Set<string>();
    eachQuay(content, HAUTEFONTE, (line, stop, quay) => {
      for (const visit of visitsAt(line, stop.id)) {
        if (visit.to !== 'depot') continue;
        const hall = depotOf(line, quay, visit);
        // La Rapide ne dort pas ici: elle repart par sa ligne.
        if (quay.depot === null) continue;
        if (hall === null) throw new Error('rame sans halle');
        used.add(hall.track);
        const pts = rails.find((r) => r.id === hall.track)?.points ?? [];
        const end = pts.at(-1);
        if (end === undefined) throw new Error(hall.track);
        const pool: RamePose[] = [];
        for (let minutes = visit.depart; minutes < visit.depart + 12; minutes += 0.1) {
          const count = ramePoses(content, HAUTEFONTE, minutes, pool);
          const rame = pool.slice(0, count).find((r) => r.visit === visit);
          for (const car of rame?.vehicles ?? []) {
            // Le centre de la caisse suit la voie de la Ceinture, puis celle de sa halle.
            const onLine = Math.abs(car.x - 206) < 0.4;
            const path = [...pts, [40 + end[0], end[1]] as const];
            const off = Math.min(
              ...path.slice(1).map((b, i) => {
                const a = path[i] ?? b;
                const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
                const t = Math.min(
                  1,
                  Math.max(
                    0,
                    ((car.x - a[0]) * dx + (car.y - a[1]) * dy) / (dx * dx + dy * dy || 1),
                  ),
                );
                return Math.hypot(a[0] + dx * t - car.x, a[1] + dy * t - car.y);
              }),
            );
            expect(onLine || off < 1.15, `${hall.track} ${String(car.x)} ${String(car.y)}`).toBe(
              true,
            );
          }
        }
      }
    });
    expect([...used].sort()).toEqual(['tram-depot', 'tram-depot-2', 'tram-depot-3']);
  });
});

describe('le service fini', () => {
  it('le coup d’œil dit demain, le panneau n’a plus d’heure, l’abri refuse; à 22 h 5 on attend encore', () => {
    const late = inTown(content, h(23, 5));
    expect(nextTram(late, 0)?.lines).toEqual([{ name: 'la Ceinture', at: h(6), tomorrow: true }]);
    expect(boardOf(late, 'gare').find((b) => b.line === 'ceinture')?.next).toEqual([]);
    expect(shelterAsleep(late, 'ville-abri-arret')).toBe(h(6));
    expect(shelterAsleep(inTown(content, h(22, 5)), 'ville-abri-arret')).toBeNull();
    expect(shelterAsleep(late, 'ville-banc-depot')).toBeNull();
  });
});

describe('une troisième ligne, à côté des deux autres', () => {
  /** Le gabarit, tel quel, sur la voie de la Rapide quand elle n'y est pas. */
  const third =
    (from: number) =>
    (files: Record<string, Json>): void => {
      const at = `lieux/${HAUTEFONTE}/tramway`;
      const read = (name: string): Json =>
        JSON.parse(
          stripComments(
            readFileSync(new URL(`../donnees/_gabarits/${name}.jsonc`, import.meta.url), 'utf8'),
          ),
        ) as Json;
      const line = read('ligne-de-tram') as Json & { services: Json[] };
      line.id = 'navette';
      line.services = line.services.map((s) => ({ ...s, from, to: 1300 + from - 360 }));
      files[`${at}/navette.json`] = line;
      files[`${at}/arret-factice.json`] = { ...read('arret'), id: 'arret-factice' };
      const { quays } = (files[`${at}/gare.json`] as { platform: { quays: Json[] } }).platform;
      const rapide = quays.find((q) => q.line === 'rapide');
      quays.push({ ...rapide, line: 'navette' });
    };

  it('le gabarit suffit: la ligne C est à l’horaire et à quai, sans toucher aux autres ni au code', async () => {
    const extra = await tramContent(third(365));
    const sim = inTown(extra, h(10, 4));
    expect(boardOf(sim, 'gare').map((b) => b.letter)).toEqual(
      expect.arrayContaining(['A', 'B', 'C']),
    );
    const pool: RamePose[] = [];
    const count = ramePoses(extra, HAUTEFONTE, h(10, 4), pool);
    const rames = pool.slice(0, count);
    expect(rames.find((r) => r.line === 'navette')?.phase).toBe('stopped');
    expect(rames.some((r) => r.line === 'ceinture')).toBe(true);
  });

  it('deux lignes au même quai à la même heure: refusé, en disant lesquelles et quand', async () => {
    await expect(tramContent(third(360))).rejects.toThrow(
      /« rapide » et « navette » au même quai à \d+, sur la voie « tram-rapide »/,
    );
  });
});

describe('les fautes de fiches refusées au chargement', () => {
  /** Change (ou retire) une valeur d'une fiche, dite par son chemin. */
  const set =
    (sheet: string, path: string, value?: unknown) =>
    (files: Record<string, Json>): void => {
      const keys = path.split('.');
      const last = keys.pop() ?? '';
      let node: unknown = files[`lieux/${HAUTEFONTE}/tramway/${sheet}.json`];
      for (const key of keys) node = (node as Json)[key];
      if (value === undefined) Reflect.deleteProperty(node as Json, last);
      else (node as Json)[last] = value;
    };
  const quay = 'platform.quays.0';
  const cases: [string, (files: Record<string, Json>) => void, RegExp][] = [
    ['une course qui passe minuit', set('ceinture', 'services.0.extra', [1410]), /passe minuit/],
    ['deux rames au même quai', set('ceinture', 'services.0.every', 6), /deux rames à quai/],
    ['une voie inconnue', set('gare', `${quay}.track`, 'nulle-part'), /voie inconnue/],
    [
      'une rame sans halle',
      set('gare', `${quay}.depot.2.rames`, [3]),
      /la rame de rang 0 a 0 halles/,
    ],
    [
      'une habitante dans deux rames',
      set('ceinture', 'crew.1.numbered'),
      /« jo » conduit deux rames à la fois/,
    ],
    [
      'une annonce d’un décor qui ne passe pas',
      set('ceinture', 'crew.0.towards.port', [
        'Départ.',
        { text: 'Le tunnel.', scenery: 'tunnel' },
      ]),
      /jamais dite « Le tunnel\. »/,
    ],
    [
      'une annonce vers un arrêt inconnu',
      set('ceinture', 'crew.0.towards.nulle-part', ['Ici.']),
      /arrêt inconnu/,
    ],
    [
      'un arrêt sans quai qui ne dit pas pourquoi',
      set('port', 'closed', null),
      /doit dire pourquoi/,
    ],
    [
      'un rendez-vous sur une course qui n’existe pas',
      set('neuf-secondes', 'spots.0.departure', 1009),
      /aucune course ne part à 1009/,
    ],
  ];
  it.each(cases)('%s', async (_name, edit, message) => {
    await expect(tramContent(edit)).rejects.toThrow(message);
  });
});
