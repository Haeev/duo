// Ce qui se dit à bord (une annonce ne parle que du décor qui passe), qui conduit, quelle halle, et
// les fautes de fiches que le chargement refuse.
import '../src/rendu/tramway/emprunts';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { Scenery, TramLineDef } from '../src/donnees/schemas/tramway';
import { chunkAt, planRide, rideMotion, type StopLook } from '../src/rendu/tramway/voyage-sequence';
import { departures } from '../src/simulation/tramway/horaires';
import {
  boardOf,
  crewOf,
  nextTram,
  rideLine,
  rideNow,
  shelterAsleep,
} from '../src/simulation/tramway/lecture';
import { nameOf, textOf, turnOf } from '../src/simulation/tramway/paroles';
import { depotOf, eachQuay, ramePoses, type RamePose } from '../src/simulation/tramway/rames';
import { visitsAt } from '../src/simulation/tramway/horaires';
import { stripComments } from '../outils/nouveau';
import { remember } from '../src/simulation/regles/memoire';
import { contextOf } from './aides-l3';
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
    // Le détail qu'un voyageur montre: lui aussi se dit devant son décor.
    const sights = new Set<string>();
    for (const { leg } of service.calls)
      if (leg?.sight !== undefined) {
        tied.set(leg.sight.text, leg.sight.scenery);
        sights.add(leg.sight.text);
      }
    expect(tied.size).toBeGreaterThan(12);
    const heard = new Set<string>();
    let silences = 0;
    let longest = 0;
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
        let quiet = 0;
        for (let minutes = departure + 0.1; minutes < departure + 40; minutes += 0.4) {
          sim.world.minutes = minutes;
          const view = rideNow(sim, 0)?.view;
          if (view?.phase !== 'rolling') continue;
          const text = rideLine(sim, ride, view)?.text ?? '';
          // À ce pas grossier (0,83 s), deux relevés muets de suite au plus; le vrai chiffre, 1,2 s, est
          // gardé plus bas, au dixième de seconde.
          quiet = text === '' ? quiet + 0.4 * (125 / 60) : 0;
          longest = Math.max(longest, quiet);
          const network = content.time.trams[HAUTEFONTE] ?? null;
          const seconds = view.minutes * (125 / 60);
          const look = (rank: number): StopLook => {
            const stop = network?.stops[service.calls[rank]?.stop ?? ''];
            return { scenery: stop?.scenery ?? 'rue', name: stop?.name ?? '' };
          };
          // La ville que dessine la scène du voyage: la vue montre deux morceaux de part et d'autre.
          const leg = {
            leg: 'x',
            seed: 1,
            seconds,
            scenery: service.calls[view.rank]?.leg?.scenery ?? [],
            ends: [look(view.rank - 1), look(view.rank)] as const,
          };
          const plan = planRide(leg);
          const { distance } = rideMotion(view.progress, leg.seconds, { distance: 0, speed: 0 });
          // Mètres de chaque décor dans la partie toujours visible de l'image (13 m de part et d'autre).
          const metres = (one: Scenery): number => {
            let sum = 0;
            for (let i = Math.round((distance - 13) / 16); i * 16 - 8 < distance + 13; i += 1)
              if (chunkAt(plan, i).scenery === one)
                sum += Math.min(distance + 13, i * 16 + 8) - Math.max(distance - 13, i * 16 - 8);
            return sum;
          };
          if (text === '') {
            // Une seule raison de se taire: la phrase dont c'est le tour est liée à un décor qui n'est
            // pas encore entré, ou qui est déjà sorti.
            const crew = crewOf(line, { service, departure });
            const turned = crew === null ? null : turnOf(sim, ride, view, crew);
            const wanted = turned === null ? undefined : tied.get(textOf(turned.said));
            if (wanted === undefined) throw new Error(`silence sans raison à ${String(minutes)}`);
            expect(metres(wanted), `silence devant « ${wanted} »`).toBeLessThan(4.5);
            silences += 1;
            continue;
          }
          heard.add(text);
          const scenery = tied.get(text);
          if (scenery === undefined) continue;
          // Du premier au dernier instant où la phrase est à l'écran, son décor y est.
          expect(metres(scenery), `${text} à ${String(view.progress)}`).toBeGreaterThan(3.5);
        }
      }
    for (const text of tied.keys()) expect(heard, text).toContain(text);
    // Le cas existe: sans lui, la règle du silence ne serait pas éprouvée.
    expect(silences).toBeGreaterThan(0);
    expect(longest).toBeLessThanOrEqual(1.7);
  });

  it('le silence entre deux phrases: jamais plus de 1,2 s, sur les deux lignes, détails vus ou non', () => {
    const step = 0.05;
    const second = 125 / 60;
    let longest = { seconds: 0, at: '' };
    for (const known of [false, true]) {
      const sim = inTown(content, h(10));
      const state = sim.world.places[HAUTEFONTE];
      if (state === undefined) throw new Error('lieu');
      if (known)
        for (const stop of ['port', 'arcades', 'hauteurs', 'gare'])
          remember(contextOf(sim), `tram.vu.${stop}.j0`, 'fait', 0);
      for (const line of Object.values(content.time.trams[HAUTEFONTE]?.lines ?? {}))
        for (const service of line.services)
          for (const departure of departures(service))
            for (const day of [1, 2]) {
              sim.world.common.day = day;
              const trip = { line: line.id, service: service.id, departure, day, from: 0 };
              const ride = { ...trip, paid: 'cash' as const, hurry: false };
              state.tramway = { rides: [ride, null], meetings: {} };
              let quiet = 0;
              for (let minutes = departure; minutes < departure + 40; minutes += step) {
                sim.world.minutes = minutes;
                const view = rideNow(sim, 0)?.view;
                const silent =
                  view?.phase === 'rolling' && (rideLine(sim, ride, view)?.text ?? '') === '';
                quiet = silent ? quiet + step * second : 0;
                if (quiet > longest.seconds)
                  longest = {
                    seconds: quiet,
                    at: `${line.id}, ${String(departure)}, minute ${minutes.toFixed(2)}, ${known ? 'vus' : 'jamais vus'}`,
                  };
              }
            }
    }
    process.stdout.write(`plus long silence: ${longest.seconds.toFixed(2)} s (${longest.at})\n`);
    // Le cas existe: sans lui, la règle ne serait pas éprouvée.
    expect(longest.seconds).toBeGreaterThan(0);
    expect(longest.seconds, longest.at).toBeLessThanOrEqual(1.2);
  }, 60_000);

  it('dans un tronçon, personne ne se répète, et la nuit ne se dit pas en plein jour', () => {
    const sim = inTown(content, h(10));
    const state = sim.world.places[HAUTEFONTE];
    if (state === undefined) throw new Error('lieu');
    // Tous les détails déjà vus: les phrases ordinaires se suivent sans rien entre elles.
    for (const stop of ['port', 'arcades', 'hauteurs', 'gare'])
      for (const p of [0, 1] as const)
        remember(contextOf(sim), `tram.vu.${stop}.j${String(p)}`, 'fait', p);
    for (const line of Object.values(content.time.trams[HAUTEFONTE]?.lines ?? {}))
      for (const service of line.services)
        for (const departure of departures(service))
          for (const day of [1, 2]) {
            sim.world.common.day = day;
            const trip = { line: line.id, service: service.id, departure, day, from: 0 };
            const ride = { ...trip, paid: 'cash' as const, hurry: false };
            state.tramway = { ...state.tramway, rides: [ride, null], meetings: {} };
            let leg = -1;
            let said: string[] = [];
            for (let minutes = departure + 0.1; minutes < departure + 40; minutes += 0.3) {
              sim.world.minutes = minutes;
              const view = rideNow(sim, 0)?.view;
              if (view?.phase !== 'rolling') continue;
              if (view.rank !== leg) [leg, said] = [view.rank, []];
              const text = rideLine(sim, ride, view)?.text ?? '';
              if (text === '' || text === said.at(-1)) continue;
              expect(said, `${text} à ${String(minutes)}`).not.toContain(text);
              said.push(text);
              if (minutes < h(18, 50)) expect(text).not.toMatch(/la nuit|dort|ferment/);
            }
            expect(said.length).toBeGreaterThan(1);
          }
  });

  it('une phrase de pluie ne se dit que s’il pleut; elle se dit bien quand il pleut', () => {
    const wet = new Set<string>();
    const lines = Object.values(content.time.trams[HAUTEFONTE]?.lines ?? {});
    for (const line of lines) {
      const said = [
        ...line.crew.flatMap((c) => Object.values(c.towards).flat()),
        ...line.services.flatMap((s) => s.calls.flatMap((c) => c.leg?.riders ?? [])),
      ];
      for (const s of said) if (typeof s !== 'string' && s.rain === true) wet.add(s.text);
      // Une phrase qui parle de pluie sans le dire à sa fiche se dirait en plein soleil.
      for (const s of said)
        if (/il pleut|averse/i.test(typeof s === 'string' ? s : s.text))
          expect(wet).toContain(typeof s === 'string' ? s : s.text);
    }
    expect(wet.size).toBeGreaterThan(1);
    const heardIn = (weather: 'clear' | 'rain'): Set<string> => {
      const sim = inTown(content, h(10));
      sim.world.common.weather = weather;
      const state = sim.world.places[HAUTEFONTE];
      if (state === undefined) throw new Error('lieu');
      const heard = new Set<string>();
      for (const line of lines)
        for (const service of line.services)
          for (const departure of departures(service)) {
            const day = 1 + (departure % 5);
            sim.world.common.day = day;
            const trip = { line: line.id, service: service.id, departure, day, from: 0 };
            const ride = { ...trip, paid: 'cash' as const, hurry: false };
            state.tramway = { rides: [ride, null], meetings: {} };
            for (let minutes = departure + 0.1; minutes < departure + 40; minutes += 0.4) {
              sim.world.minutes = minutes;
              const view = rideNow(sim, 0)?.view;
              if (view?.phase === 'rolling') heard.add(rideLine(sim, ride, view)?.text ?? '');
            }
          }
      return heard;
    };
    const [dry, rainy] = [heardIn('clear'), heardIn('rain')];
    for (const text of wet) expect(dry).not.toContain(text);
    expect([...wet].some((text) => rainy.has(text))).toBe(true);
  });

  it('les quatre rames du matin, et celles du soir, ont chacune la leur', () => {
    const line = ceinture();
    const [service] = line.services;
    if (service === undefined) throw new Error('service');
    const names = (from: number): string[] =>
      [0, 12, 24, 36].map((later) => {
        const call = { service, departure: from + later };
        const crew = crewOf(line, call);
        return crew === null ? '' : nameOf(line, crew, call);
      });
    expect(new Set(names(h(9))).size).toBe(4);
    expect(new Set(names(h(18, 36))).size).toBe(4);
    // La même rame garde la sienne au tour suivant.
    expect(names(h(9, 48))).toEqual(names(h(9)));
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
  const PORT_QUAY = { point: 'horloge-tour', boards: [], shelter: null };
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
      'un arrêt ouvert où la ligne n’a pas de quai',
      (files) => {
        set('port', 'closed', null)(files);
        set('port', 'platform', { ...PORT_QUAY, quays: [] })(files);
      },
      /passe à l'arrêt « port », qui n'a pas de quai pour elle/,
    ],
    [
      'un arrêt en route trop court pour descendre',
      (files) => {
        set('port', 'closed', null)(files);
        const gare = files[`lieux/${HAUTEFONTE}/tramway/gare.json`] as {
          platform: { quays: Json[] };
        };
        const quays = gare.platform.quays.filter((q) => q.line === 'ceinture');
        set('port', 'platform', { ...PORT_QUAY, quays })(files);
        set('ceinture', 'dwell', 2)(files);
      },
      /2 min d'arrêt en route, 3 au moins pour descendre/,
    ],
    [
      'la même personne dans quatre rames',
      set('ceinture', 'crew.0.names', ['Yvonne', 'Raymond', 'Yvonne', 'Edmond']),
      /4 noms différents attendus/,
    ],
    [
      'une arrivée qui ne peut que répéter le départ',
      set('ceinture', 'crew.2.towards.port', ['Départ.', { text: 'Le Port.', to: 1000 }]),
      /« Le conducteur du soir » se répète vers « port » à/,
    ],
    [
      'un détail à voir hors de ses décors',
      set('ceinture', 'services.0.calls.1.leg.sight', { text: 'Là !', scenery: 'viaduc' }),
      /le détail à voir n'est pas dans un décor du tronçon/,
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
