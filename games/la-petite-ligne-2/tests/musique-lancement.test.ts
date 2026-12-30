// Une table de musique fautive ne bloque jamais le lancement chez le joueur (relecture du temps 2,
// REFUS-AU-LANCEMENT): la règle fautive est écartée et dite au journal, le reste joue. Le jeu est
// pris tel que livré: un lieu à lots n'est pas lu au départ.
import type { Audio } from '@duo/sdk';
import { describe, expect, it, vi } from 'vitest';
import { choose, type MusicContext } from '../src/audio/musique/choix';
import raw from '../src/audio/musique/donnees/musique.json';
import { createGameMusic, type GameMusicOptions } from '../src/audio/musique/index';
import { playableMusicTable } from '../src/audio/musique/lancement';
import type { MusicTable } from '../src/audio/musique/schemas';
import { loadContent } from '../src/donnees/charger';
import { DATA_FILES } from '../src/donnees/fichiers';
import { lotPlaces } from '../src/donnees/lots';
import { fakeAudio, fakeRandom } from './aides-regie';

const delivered = loadContent(DATA_FILES, lotPlaces);
const LATER = 'hautefonte';

type Raw = typeof raw;
const broken = (change: (copy: Raw & Record<string, unknown>) => void): unknown => {
  const copy = structuredClone(raw) as Raw & Record<string, unknown>;
  change(copy);
  return copy;
};
const open = (data: unknown): { table: MusicTable; problems: readonly string[] } =>
  playableMusicTable(data, delivered, lotPlaces);
const noon: MusicContext = {
  place: 'aubrune',
  zone: null,
  hour: 10,
  weather: 'clear',
  season: 'spring',
  phase: 'day',
  scene: null,
  events: [],
};

describe('lancement du jeu livré', () => {
  it('le lieu à lots est bien fermé dans cet essai', () => {
    expect(lotPlaces.has(LATER)).toBe(true);
    expect(delivered.places[LATER]).toBeUndefined();
  });

  it('la table livrée passe sans rien écarter', () => {
    const { table, problems } = open(raw);
    expect(problems).toEqual([]);
    expect(table.rules).toHaveLength(raw.rules.length);
  });

  it("garde une règle sans lieu qui nomme une scène ou une fête d'un lieu pas encore lu", () => {
    const { table, problems } = open(
      broken((copy) => {
        copy.rules.unshift(
          {
            id: 'soir',
            when: { scenes: ['le-soir-aux-arcades'] },
            play: 'fete',
            pacing: 'long',
          } as never,
          { id: 'bal', when: { events: ['bal-des-arcades'] }, play: 'fete', pacing: 'long' },
        );
      }),
    );
    expect(problems).toEqual([]);
    const later = { ...noon, place: LATER };
    expect(choose(table, { ...later, scene: 'le-soir-aux-arcades' }).rule).toBe('soir');
    expect(choose(table, { ...later, events: ['bal-des-arcades'] }).rule).toBe('bal');
  });

  it.each<[string, (copy: Raw & Record<string, unknown>) => void, RegExp]>([
    [
      'un morceau inconnu',
      (copy) =>
        copy.rules.unshift({ id: 'faute', when: {}, play: 'perdu', pacing: 'normal' } as never),
      /\(faute\): morceau inconnu/,
    ],
    [
      'un champ inventé',
      (copy) => copy.rules.unshift({ id: 'faute', when: { lieux: ['x'] }, play: 'fete' } as never),
      /rules\.0/,
    ],
    [
      'un lieu mal écrit',
      (copy) =>
        copy.rules.unshift({
          id: 'faute',
          when: { places: ['aubrunne'] },
          play: 'fete',
          pacing: 'long',
          // Le type des règles se déduit de `musique.json`: l'assertion ne sert que tant qu'aucune n'a
          // ces champs-là exactement, et le lint la dit inutile sinon.
        } as never),
      /lieu inconnu « aubrunne »/,
    ],
    [
      'une zone que personne ne trace',
      (copy) =>
        copy.rules.unshift({
          id: 'faute',
          when: { places: ['aubrune'], zones: ['rivere'] },
          play: 'fete',
          pacing: 'long',
        }),
      /zone inconnue « rivere »/,
    ],
    [
      'un morceau abîmé, et les règles qui le jouent',
      (copy) => {
        (copy.tracks as Record<string, unknown>).riviere = { seconds: 'longtemps' };
      },
      /tracks\.riviere/,
    ],
  ])('%s: la faute est écartée et dite, le bourg garde son air', (_name, change, said) => {
    const { table, problems } = open(broken(change));
    expect(problems.join('\n')).toMatch(said);
    expect(table.rules.some((rule) => rule.id === 'faute')).toBe(false);
    expect(choose(table, noon).track).toBe('bourg-matin');
  });

  it('une table illisible donne un jeu sans musique, pas un jeu arrêté', () => {
    for (const data of [
      null,
      'rien',
      {},
      broken((copy) => delete (copy as { timing?: unknown }).timing),
    ]) {
      const { table, problems } = open(data);
      expect(problems.length).toBeGreaterThan(0);
      expect(choose(table, noon).track).toBeNull();
    }
  });

  it("un nom de zone que rien ne lit, posé par le plan, n'arrête pas le jeu", () => {
    const place = delivered.places.aubrune;
    if (place === undefined) throw new Error('Aubrune absente');
    const musicZones = [
      {
        name: 'rivere',
        polygon: [
          [0, 0],
          [9, 0],
          [9, 9],
        ] as [number, number][],
      },
    ];
    const content = {
      ...delivered,
      places: { ...delivered.places, aubrune: { ...place, map: { ...place.map, musicZones } } },
    };
    const { table, problems } = playableMusicTable(raw, content, lotPlaces);
    expect(problems.join()).toMatch(/aucune règle ne lit « rivere »/);
    expect(table.rules).toHaveLength(raw.rules.length);
  });

  it('createGameMusic démarre et le dit au journal du jeu', () => {
    const warn = vi.fn();
    const options = {
      audio: fakeAudio().host as unknown as Audio,
      view: { content: { ...delivered, places: {} }, onEvent: () => () => undefined },
      random: fakeRandom,
      storage: null,
      sessionNow: () => 0,
      warn,
    } as unknown as GameMusicOptions;
    createGameMusic(options).dispose();
    expect(warn).toHaveBeenCalled();
  });
});
