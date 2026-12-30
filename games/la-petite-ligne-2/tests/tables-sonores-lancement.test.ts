// Aucune table sonore fautive n'arrête le jeu ni n'emporte ce qui va bien (relecture du temps 3:
// IF01, IF02, IF05, IF06). La fabrication, elle, refuse toujours (`parseTables`, `parseMusicTable`).
import type { Audio } from '@duo/sdk';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ambience from '../src/audio/donnees/ambiances.json';
import events from '../src/audio/donnees/evenements.json';
import sounds from '../src/audio/donnees/sons.json';
import tuning from '../src/audio/donnees/reglages.json';
import voices from '../src/audio/donnees/voix.json';
import { createGameAudio, type GameAudioOptions } from '../src/audio/index';
import { playableTables } from '../src/audio/lancement';
import { choose, type MusicContext } from '../src/audio/musique/choix';
import raw from '../src/audio/musique/donnees/musique.json';
import timbresRaw from '../src/audio/musique/donnees/timbres.json';
import { createGameMusic, type GameMusicOptions } from '../src/audio/musique/index';
import { playableMusicTable } from '../src/audio/musique/lancement';
import { playableTimbres } from '../src/audio/musique/timbres';
import { parseTables } from '../src/audio/table';
import { lotPlaces } from '../src/donnees/lots';
import { gameContent, newSim } from './aides';
import { fakeAudio, fakeRandom } from './aides-regie';

const content = gameContent();
const evening = (patch: Partial<MusicContext>): MusicContext => ({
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
type Bag = Record<string, unknown>;
const bag = (value: unknown): Bag => value as Bag;
const music = (change: (copy: typeof raw) => void): ReturnType<typeof playableMusicTable> => {
  const copy = structuredClone(raw);
  change(copy);
  return playableMusicTable(copy, content, lotPlaces);
};

afterEach(() => {
  vi.doUnmock('../src/audio/musique/donnees/timbres.json');
  vi.resetModules();
});

describe('musique: la référence morte s’écarte seule', () => {
  it('une couche abîmée ne fait perdre ni la valse ni les bals (IF01)', () => {
    const { table, problems } = music((copy) => {
      const layer = copy.modifiers.find((m) => m.id === 'nuit-depouillee');
      bag(layer).lowpassHz = 'grave';
    });
    expect(problems.join('\n')).toMatch(/couche inconnue « nuit-depouillee »/);
    expect(table.rules).toHaveLength(raw.rules.length);
    expect(choose(table, evening({ hour: 20, events: ['veillee-du-quai-ete'] })).track).toBe(
      'air-valse-de-la-minute',
    );
    expect(choose(table, evening({ hour: 20, events: ['concours-de-la-soupe'] })).track).toBe(
      'fete',
    );
  });

  it.each<[string, (copy: typeof raw) => void]>([
    ['une tranche', (copy) => void (bag(copy.bands).nuit = 'la nuit')],
    ['un rythme', (copy) => void (bag(copy.pacings).normal = { playSeconds: 3 })],
    ['la musique des lieux', (copy) => void (bag(copy).placeMusic = 7)],
    ['les réglages', (copy) => void (bag(copy).defaults = null)],
  ])('%s abîmée laisse jouer le reste (IF02)', (_name, change) => {
    const { table, problems } = music(change);
    expect(problems.length).toBeGreaterThan(0);
    expect(table.rules).toHaveLength(raw.rules.length);
    expect(choose(table, evening({})).track).toBe('bourg-matin');
    expect(choose(table, evening({ hour: 15 })).track).toBe('bourg-apres-midi');
  });

  it('un jeu rendu muet le dit en clair', () => {
    expect(playableMusicTable('rien', content, lotPlaces).problems.join()).toMatch(
      /aucune musique ne jouera/,
    );
  });
});

describe('effets, babil et ambiances (IF05)', () => {
  const all = { sounds, events, voices, ambience, tuning };
  const open = (change: (copy: typeof all) => void): ReturnType<typeof playableTables> => {
    const copy = structuredClone(all);
    change(copy);
    return playableTables(copy);
  };

  it('les tables livrées passent sans rien écarter', () => {
    const { tables, problems } = playableTables(all);
    expect(problems).toEqual([]);
    expect(tables).toEqual(parseTables(all));
  });

  it.each<[string, (copy: typeof all) => void, RegExp]>([
    ['un son', (c) => void (bag(c.sounds).reussite = { files: [] }), /sons\.json: reussite/],
    ['une règle', (c) => void (bag(c.events.rules[0]).audience = 'tous'), /rules\.0/],
    ['une voix', (c) => void (bag(c.voices.voices).medium = 3), /voices\.medium/],
    ['une ambiance', (c) => void (bag(c.ambience.layers).jour = {}), /layers\.jour/],
    ['une surface', (c) => void (bag(c.tuning.steps.surfaces).bois = 5), /surfaces\.bois/],
    ['un roulement', (c) => void (bag(c.tuning.held[0]).rate = 'vite'), /held\.0/],
    ['les distances', (c) => void (bag(c.tuning).space = null), /space/],
    ['une référence morte', (c) => void (bag(c.events.cues)['carnet-ouvre'] = 'perdu'), /perdu/],
  ])('%s fautive: dite, le reste sonne', (_name, change, said) => {
    const { tables, problems } = open(change);
    expect(problems.join('\n')).toMatch(said);
    expect(Object.keys(tables.sounds).length).toBeGreaterThan(Object.keys(sounds).length - 2);
    expect(tables.events.rules.length).toBeGreaterThan(events.rules.length - 2);
    // La fabrication la refuse toujours.
    const copy = structuredClone(all);
    change(copy);
    expect(() => parseTables(copy)).toThrow(said);
  });

  it('même illisibles, elles donnent un moteur qui démarre et babille sans planter', async () => {
    const { tables, problems } = playableTables({
      sounds: 1,
      events: null,
      voices: [],
      ambience: 'x',
      tuning: undefined,
    });
    expect(problems.length).toBeGreaterThan(4);
    const { createAudioEngine } = await import('../src/audio/moteur');
    const { world } = newSim(content);
    const engine = createAudioEngine({
      host: fakeAudio().host,
      view: {
        content,
        localIndex: () => 0,
        world: () => world,
        aim: () => null,
        onEvent: () => () => undefined,
      } as unknown as GameAudioOptions['view'],
      tables,
      assetUrl: () => null,
      random: fakeRandom,
      cameraYaw: () => 0,
    });
    engine.frame(0.5);
    engine.onBabble({ villager: 'marthe', char: 'a' });
    engine.cue('carnet-ouvre');
    engine.dispose();
  });
});

describe('timbres de la musique jouée (IF05)', () => {
  it('un timbre abîmé cède sa place au repli, une table illisible garde un son', () => {
    const copy = structuredClone(timbresRaw);
    bag(copy.timbres).clarinette = { harmonics: [] };
    const one = playableTimbres(copy);
    expect(one.problems.join()).toMatch(/timbres\.clarinette/);
    expect(one.table.timbres.cornet).toBeDefined();
    const none = playableTimbres(null);
    expect(none.problems.length).toBeGreaterThan(0);
    expect(none.table.timbres[none.table.fallback]).toBeDefined();
    const noCornet = structuredClone(timbresRaw);
    bag(noCornet.timbres).cornet = 0;
    const { table } = playableTimbres(noCornet);
    expect(table.timbres[table.fallback]).toBeDefined();
  });

  it('createGameStage démarre et le dit au journal', async () => {
    vi.resetModules();
    vi.doMock('../src/audio/musique/donnees/timbres.json', () => ({ default: { fallback: 1 } }));
    const fresh = await import('../src/audio/musique/jouee');
    const audio = fakeAudio().host as unknown as Audio;
    const warn = vi.fn();
    const played = fresh.createGameStage({
      audio,
      music: { input: () => fakeAudio().host.bus('music'), hush: () => undefined } as never,
      sessionNow: () => 0,
      warn,
    });
    expect(warn).toHaveBeenCalled();
    played.dispose();
  });
});

describe("lieu à lots qui n'arrive qu'en jeu (IF06)", () => {
  it('ses fautes de musique se disent au journal à son arrivée, une fois', () => {
    const [later] = lotPlaces;
    const model = content.places['essai-gare'];
    if (later === undefined || model === undefined) throw new Error('lieu à lots');
    const { world } = newSim(content);
    const places: Record<string, unknown> = { ...content.places };
    const warn = vi.fn<(message: string) => void>();
    const music = createGameMusic({
      audio: fakeAudio().host as unknown as Audio,
      view: {
        content: { ...content, places },
        localIndex: () => 0,
        world: () => world,
        onEvent: () => () => undefined,
      },
      random: fakeRandom,
      storage: null,
      sessionNow: () => 0,
      warn,
    } as unknown as GameMusicOptions);
    const said = (): string[] =>
      warn.mock.calls.map(([message]) => message).filter((m) => m.includes('perdu'));
    for (let i = 0; i < 4; i++) music.frame(0.5);
    expect(said()).toEqual([]);
    places[later] = {
      ...model,
      def: { ...model.def, id: later, music: { day: 'perdu', night: 'train' } },
    };
    world.common.place = later;
    for (let i = 0; i < 8; i++) music.frame(0.5);
    expect(said()).toHaveLength(1);
    music.dispose();
  });
});

describe('le vrai jeu', () => {
  it('createGameAudio démarre avec les tables livrées', () => {
    const audio = createGameAudio({
      audio: fakeAudio().host as unknown as Audio,
      view: {
        content,
        localIndex: () => 0,
        world: () => null,
        aim: () => null,
        onEvent: () => () => undefined,
      } as unknown as GameAudioOptions['view'],
      random: fakeRandom,
      cameraYaw: () => 0,
      storage: null,
    });
    audio.dispose();
  });
});
