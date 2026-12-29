// Ce que le son dit au journal, et ce qui le fait taire (relecture du temps 4: IF02, IF05, IG08,
// IH07). Le journal de Duo n'écrit que le message, jamais les données jointes.
import { describe, expect, it, vi } from 'vitest';
import sounds from '../src/audio/donnees/sons.json';
import events from '../src/audio/donnees/evenements.json';
import voices from '../src/audio/donnees/voix.json';
import ambience from '../src/audio/donnees/ambiances.json';
import tuning from '../src/audio/donnees/reglages.json';
import { playableTables } from '../src/audio/lancement';
import { createAudioEngine } from '../src/audio/moteur';
import { choose } from '../src/audio/musique/choix';
import raw from '../src/audio/musique/donnees/musique.json';
import { playableMusicTable } from '../src/audio/musique/lancement';
import { createMusicDirector, type MusicOptions } from '../src/audio/musique/regie';
import { createStageAudio } from '../src/audio/musique/scene';
import { loadMusicTable, parseMusicTable } from '../src/audio/musique/table';
import { loadTables } from '../src/audio/table';
import { lotPlaces } from '../src/donnees/lots';
import { gameContent, newSim } from './aides';
import { fakeAudio, fakeRandom } from './aides-regie';

const content = gameContent();
const { world } = newSim(content);
const view = {
  content,
  localIndex: () => 0,
  world: () => world,
  aim: () => null,
  onEvent: () => () => undefined,
} as unknown as MusicOptions['view'];
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('réglages des pas (IF05)', () => {
  it.each([null, 'pavé', 3, []])(
    'des surfaces illisibles (%j) n’arrêtent pas le jeu',
    (surfaces) => {
      const copy = structuredClone(tuning) as { steps: { surfaces: unknown } };
      copy.steps.surfaces = surfaces;
      const { tables, problems } = playableTables({
        sounds,
        events,
        voices,
        ambience,
        tuning: copy,
      });
      expect(problems.join('\n')).toMatch(/reglages\.json: steps/);
      expect(Object.keys(tables.sounds)).toHaveLength(Object.keys(sounds).length);
      expect(tables.tuning.maxVoices).toBe(tuning.maxVoices);
    },
  );
});

describe('durées de la musique (IF02)', () => {
  it.each(Object.keys(raw.timing))(
    'timing.%s abîmé: toute la musique se tait, et le dit',
    (field) => {
      const copy = structuredClone(raw);
      (copy.timing as Record<string, unknown>)[field] = 'longtemps';
      const { table, problems } = playableMusicTable(copy, content, lotPlaces);
      expect(problems.join('\n')).toContain(`timing.${field}`);
      expect(problems.join('\n')).toContain('aucune musique ne jouera');
      const noon = {
        place: 'aubrune',
        zone: null,
        hour: 12,
        weather: 'clear',
        season: 'spring',
        phase: 'day',
        scene: null,
        events: [],
      };
      expect(choose(table, noon).track).toBeNull();
    },
  );
});

describe('fichier muet: le journal le nomme (IG08)', () => {
  const FILE = /[a-z-]+\/[a-z0-9-]+\.ogg/;
  const failing = (): Promise<AudioBuffer> => Promise.reject(new Error('coupé'));

  it.each([
    ['absent', () => null],
    ['illisible', (file: string) => `/${file}`],
  ] as const)('effets et musique, fichier %s', async (word, assetUrl) => {
    const warn = vi.fn<(message: string, data?: unknown) => void>();
    const common = {
      host: fakeAudio().host,
      view,
      assetUrl,
      random: fakeRandom,
      load: failing,
      warn,
    };
    const engine = createAudioEngine({
      ...common,
      view: view,
      tables: loadTables(),
      cameraYaw: () => 0,
    });
    const music = createMusicDirector({ ...common, table: loadMusicTable(), sessionNow: () => 0 });
    await music.ready();
    await settle();
    const said = warn.mock.calls.map(([message]) => message);
    for (const family of ['audio', 'musique']) {
      const lines = said.filter((message) => message.startsWith(`${family}: fichier ${word}`));
      expect(lines.length, family).toBeGreaterThan(0);
      for (const line of lines) expect(line).toMatch(FILE);
    }
    engine.dispose();
    music.dispose();
  });

  it('l’accompagnement d’un air joué aussi', async () => {
    const warn = vi.fn<(message: string) => void>();
    const { context } = fakeAudio().host;
    const played = createStageAudio({
      context: context,
      output: context.createGain(),
      table: loadMusicTable(),
      timbres: { fallback: 'x', countIn: {} as never, timbres: {} },
      assetUrl: (file: string) => `/${file}`,
      sessionNow: () => 0,
      hush: () => undefined,
      load: failing,
      warn,
    });
    await played.prepare('air-marche-de-la-halte');
    const said = warn.mock.calls.map(([message]) => message).join('\n');
    expect(said).toContain('musique/air-marche-de-la-halte-fond.ogg');
    played.dispose();
  });
});

describe('bornes des silences (IH07)', () => {
  const withRhythm = (play: [number, number], quiet: [number, number]): unknown => {
    const copy = structuredClone(raw) as { pacings: Record<string, unknown> };
    copy.pacings.rare = { playSeconds: play, quietSeconds: quiet };
    return copy;
  };

  it('une plage de silence qui serait rognée est refusée, avec ce qui serait tenu', () => {
    const wide = withRhythm([90, 150], [90, 170]);
    expect(() => parseMusicTable(wide)).toThrow(/pacings\.rare: .*100 à 160 s/);
    // Chez le joueur, elle est dite et le rythme joue quand même.
    const { table, problems } = playableMusicTable(wide, content, lotPlaces);
    expect(problems.join()).toMatch(/pacings\.rare/);
    expect(table.pacings.rare).toBeDefined();
  });

  it('un silence qui varie autant que le jeu est refusé: il battrait comme une horloge (II05)', () => {
    expect(() => parseMusicTable(withRhythm([90, 150], [100, 160]))).toThrow(
      /pacings\.rare: .*même intervalle/,
    );
  });

  it('des bornes à l’envers sont refusées, et le rythme écarté chez le joueur', () => {
    const upside = withRhythm([150, 90], [60, 70]);
    expect(() => parseMusicTable(upside)).toThrow(/pacings\.rare: bornes à l'envers/);
    const { table } = playableMusicTable(upside, content, lotPlaces);
    expect(table.pacings.rare).toBeUndefined();
    expect(table.rules).toHaveLength(raw.rules.length);
  });
});
