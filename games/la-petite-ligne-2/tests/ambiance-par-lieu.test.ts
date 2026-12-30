/**
 * Chaque lieu dit ses couches d'ambiance (`places` d'`ambiances.json`); un lieu qui n'en dit aucune est
 * muet, plutôt que d'emprunter les oiseaux d'Aubrune. Les silences écrits pour une scène sont annoncés
 * par l'hôte, à la même heure pour les deux machines, comme ceux de la musique.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { layerGains, layersHere } from '../src/audio/ambiance';
import raw from '../src/audio/donnees/ambiances.json';
import { createAudioEngine, type AudioEngineOptions } from '../src/audio/moteur';
import { playableTables } from '../src/audio/lancement';
import { AmbienceTableSchema, type AmbienceTable } from '../src/audio/schemas';
import { loadTables, parseTables, RAW_TABLES, type AudioTables } from '../src/audio/table';
import { byteLength, sliceMessage } from '../src/reseau/tranches';
import { stripComments } from '../outils/nouveau';
import { lotPlaces } from '../src/donnees/lots';
import { snapshotOf } from '../src/sauvegarde/sauvegarde';
import { ambienceSystem } from '../src/simulation/ambiance/index';
import { HostHush } from '../src/simulation/ambiance/silence';
import { SIM_DT } from '../src/simulation/noyau/constantes';
import * as v from 'valibot';
import { gameContent, newSim } from './aides';
import { fakeAudio, fakeRandom } from './aides-regie';

const content = gameContent();
const { ambience } = loadTables();
const NOON = 12 * 60;
const SESSION = 1_798_000_000;

type World = ReturnType<typeof newSim>['world'];

/** Le moteur des ambiances d'une machine, sur ce monde; `level`: niveau demandé de la couche de jour. */
async function machine(
  world: World,
  local: 0 | 1,
  tables: AudioTables,
): Promise<{
  now(): number;
  level(): number;
  live(seconds: number): Promise<void>;
  dispose(): void;
}> {
  const audio = fakeAudio();
  const context = audio.host.context as unknown as Record<string, () => Record<string, unknown>>;
  const make = context.createBufferSource;
  if (make === undefined) throw new Error('contexte factice');
  let gain: { readonly value: number } = { value: Number.NaN };
  context.createBufferSource = () => {
    const node = make();
    node.start = () => {
      const [into] = node.to as readonly { readonly gain: { readonly value: number } }[];
      const { file } = node.buffer as { readonly file: string };
      if (file === ambience.layers.jour?.file && into !== undefined) gain = into.gain;
    };
    return node;
  };
  const view = {
    content,
    world: () => world,
    localIndex: () => local,
    aim: () => null,
    onEvent: () => () => undefined,
  } as unknown as AudioEngineOptions['view'];
  const engine = createAudioEngine({
    host: audio.host,
    view,
    tables,
    assetUrl: (file) => file,
    random: fakeRandom,
    cameraYaw: () => 0,
    now: () => audio.now() * 1000,
    sessionNow: () => (SESSION + audio.now()) * 1000,
    load: (file) => Promise.resolve({ file, duration: 32 } as unknown as AudioBuffer),
  });
  await engine.ready();
  return {
    now: () => audio.now(),
    level: () => gain.value,
    live: async (seconds) => {
      for (let t = 0; t < seconds - 1e-9; t += SIM_DT) {
        audio.advance(SIM_DT);
        engine.frame(SIM_DT);
      }
      await Promise.resolve();
    },
    dispose: () => {
      engine.dispose();
    },
  };
}

describe('ce que chaque lieu fait entendre', () => {
  it.each(['aubrune', 'essai-gare', 'essai-halte'])(
    '%s: à chaque minute, exactement les couches d’avant',
    (place) => {
      for (let minutes = 0; minutes < 1440; minutes++)
        expect(layersHere(ambience, place, layerGains(ambience, minutes, false))).toEqual({
          ...layerGains(ambience, minutes, false),
          'ville-jour': 0,
          'ville-nuit': 0,
        });
    },
  );

  it('les couches, leurs niveaux et leurs heures n’ont pas bougé', () => {
    expect(raw.layers).toMatchObject({
      jour: { file: 'ambiances/jour.ogg', when: 'day', volumeDb: -22 },
      nuit: { file: 'ambiances/nuit.ogg', when: 'night', volumeDb: -22 },
      trajet: { file: 'ambiances/trajet.ogg', when: 'travel', volumeDb: -16 },
    });
    expect([raw.dawn, raw.dusk, raw.fadeSeconds]).toEqual([[5.5, 7.5], [19, 21], 3]);
  });

  it('Combe-Veilleuse, sans déclaration: muette de jour et de nuit, le trajet s’entend', () => {
    for (const minutes of [NOON, 0, 6 * 60])
      expect(
        Object.values(
          layersHere(ambience, 'combe-veilleuse', layerGains(ambience, minutes, false)),
        ),
      ).toEqual([0, 0, 0, 0, 0]);
    expect(layersHere(ambience, 'combe-veilleuse', layerGains(ambience, NOON, true)).trajet).toBe(
      1,
    );
  });

  it('aucun lieu livré n’est muet par oubli', () => {
    // Les lieux du départ, et ceux qui arrivent par un lot: leurs noms suffisent, rien à fabriquer.
    const places = [...Object.keys(content.places), ...lotPlaces];
    expect(places).toEqual(expect.arrayContaining(['aubrune', 'hautefonte']));
    for (const place of places)
      expect(place in ambience.places || place in ambience.aboard, place).toBe(true);
  });

  it('une couche inconnue est une faute des tables; en jeu, elle ne coûte que ce lieu', () => {
    const broken = {
      ...RAW_TABLES,
      ambience: { ...raw, places: { ...raw.places, ailleurs: { layers: ['vagues'] } } },
    };
    expect(() => parseTables(broken)).toThrow(/places\.ailleurs: couche inconnue « vagues »/);
    const shapeless = { ...raw, places: { ...raw.places, ailleurs: { layers: 'jour' } } };
    const { tables, problems } = playableTables({ ...RAW_TABLES, ambience: shapeless });
    expect(problems.join()).toMatch(/places\.ailleurs/);
    expect(tables.ambience.places).toEqual(ambience.places);
  });
});

/** Le gabarit commenté, tel qu'on le copie: une ligne de commentaire commence par `//`. */
function template(): AmbienceTable['places'] {
  const text = readFileSync(
    new URL('../src/audio/donnees/ambiance.gabarit.jsonc', import.meta.url),
    'utf8',
  );
  const data = JSON.parse(stripComments(text)) as object;
  return v.parse(AmbienceTableSchema, { ...raw, places: data }).places;
}

describe('un lieu factice ajouté par les seules données (gabarit)', () => {
  const [name = '', here] = Object.entries(template())[0] ?? [];
  const table: AmbienceTable = {
    ...ambience,
    places: { ...ambience.places, 'essai-gare': here ?? { layers: [], silences: [] } },
  };
  const [quiet] = here?.silences ?? [];

  it('le gabarit est complet: des couches et un silence', () => {
    expect(name).toBe('mon-lieu');
    expect(here?.layers.length).toBeGreaterThan(0);
    expect(quiet).toBeDefined();
  });

  /** Une partie à la gare d'essai, avec la scène du gabarit jouée jusqu'à ce temps. */
  function world(beat: number | null): World {
    const { world: made } = newSim(content);
    Object.assign(made.common, { place: 'essai-gare', phase: 'day', weather: 'clear' });
    made.minutes = NOON;
    play(made, beat);
    return made;
  }
  function play(made: World, beat: number | null): void {
    made.common.story = {
      tracked: [null, null],
      queue: [],
      scene: beat === null ? null : ({ id: quiet?.scene ?? '', beat } as never),
    };
  }

  it('l’hôte annonce le silence un peu d’avance, une fois, puis l’efface', () => {
    const host = new HostHush(table.places, 0.5);
    const made = world(null);
    let time = SESSION + 0.2;
    const run = (seconds: number): void => {
      for (const end = time + seconds; time < end; time += SIM_DT) host.look(made, time);
    };
    run(1);
    expect(host.look(made, time)).toEqual([]);
    play(made, quiet?.fromBeat ?? 0);
    const reached = time;
    const [[from, to] = [0, 0], ...others] = host.look(made, time);
    expect(others).toEqual([]);
    expect(from - reached).toBeGreaterThanOrEqual(0.5 + (quiet?.afterSeconds ?? 0));
    expect(from - reached).toBeLessThanOrEqual(1.5 + (quiet?.afterSeconds ?? 0) + SIM_DT);
    expect(to - from).toBe(quiet?.seconds);
    run(to - time + 1);
    expect(host.look(made, time)).toEqual([]);
  });

  it('une scène reprise d’une sauvegarde après ce temps: le silence est passé', () => {
    const host = new HostHush(table.places, 0.5);
    expect(host.look(world((quiet?.fromBeat ?? 0) + 1), SESSION)).toEqual([]);
  });

  it('une pause avant le silence le repousse d’autant; changer de lieu l’oublie', () => {
    const host = new HostHush(table.places, 0.5);
    const made = world(null);
    host.look(made, SESSION);
    play(made, quiet?.fromBeat ?? 0);
    const [[from] = [0]] = host.look(made, SESSION + 0.1);
    host.pause();
    const [[later] = [0]] = host.look(made, SESSION + 60.1);
    expect(later - from).toBe(60);
    made.common.place = 'essai-halte';
    expect(host.look(made, SESSION + 60.2)).toEqual([]);
  });

  it('les deux machines se taisent et reprennent à la même image', async () => {
    const made = world(null);
    const place = made.places['essai-gare'];
    if (place === undefined) throw new Error('lieu');
    const tables = { ...loadTables(), ambience: table };
    const pair = [await machine(made, 0, tables), await machine(made, 1, tables)];
    const levels = (): readonly number[] => pair.map((one) => one.level());
    const live = async (seconds: number): Promise<void> => {
      for (const one of pair) await one.live(seconds);
    };
    await live(1);
    const [full = 0] = levels();
    expect(full).toBeCloseTo(10 ** (-22 / 20), 5);
    const start = SESSION + (pair[0]?.now() ?? 0);
    place.hush = [[Math.ceil(start) + 1, Math.ceil(start) + 4]];
    await live(0.5);
    expect(levels()).toEqual([full, full]);
    await live(2.5);
    expect(levels()).toEqual([0, 0]);
    await live(3);
    expect(levels()).toEqual([full, full]);
    for (const one of pair) one.dispose();
  });
});

describe('l’annonce dans l’état partagé', () => {
  it('rien de livré n’en écrit; une vieille annonce relue s’efface au premier pas', () => {
    const sim = newSim(content);
    const place = sim.world.places[sim.world.common.place];
    if (place === undefined) throw new Error('lieu');
    place.hush = [[SESSION, SESSION + 3]];
    const context = { world: sim.world, content, touch: () => undefined } as never;
    ambienceSystem.step?.(context);
    expect(place.hush).toBeUndefined();
  });

  /** `sauvegarde/` doit d'abord oublier `hush`, comme `calm` et `theme`: confié au réseau. */
  it('aucun lieu livré ne déclare de silence tant que la sauvegarde écrirait l’annonce', () => {
    const { world } = newSim(content);
    const place = world.places[world.common.place];
    if (place === undefined) throw new Error('lieu');
    place.hush = [[SESSION, SESSION + 3]];
    const saved = JSON.stringify(snapshotOf(world).data).includes('"hush"');
    const declared = Object.entries(ambience.places).filter(
      ([, { silences }]) => silences.length > 0,
    );
    if (saved) expect(declared.map(([id]) => id)).toEqual([]);
  });

  it('coûte 34 octets à la tranche « lieu » pour un silence', () => {
    const { world } = newSim(content);
    const place = world.places[world.common.place];
    if (place === undefined) throw new Error('lieu');
    const without = byteLength(sliceMessage(world, 'place'));
    place.hush = [[SESSION, SESSION + 3]];
    expect(byteLength(sliceMessage(world, 'place')) - without).toBeLessThanOrEqual(34);
  });
});
