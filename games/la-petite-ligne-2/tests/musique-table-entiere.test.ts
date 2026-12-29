// Toute la table livrée, sans échantillon (relecture du temps 3: IC01, IC03, IC05): chaque règle qui
// ouvre une soirée, chaque endroit nommé, et les zones que le plan trace.
import { describe, expect, it } from 'vitest';
import { bandOf, choose, type MusicContext } from '../src/audio/musique/choix';
import { checkMusicTable } from '../src/audio/musique/contenu';
import { loadMusicTable } from '../src/audio/musique/table';
import { heardAt } from '../src/audio/musique/zones';
import { lotPlaces } from '../src/donnees/lots';
import { gameContent } from './aides';

const content = gameContent();
const table = loadMusicTable();
const place = content.places.aubrune;
if (place === undefined) throw new Error('Aubrune absente');
const names = table.zones.aubrune ?? {};

const at = (patch: Partial<MusicContext>): MusicContext => ({
  place: 'aubrune',
  zone: null,
  hour: 19,
  weather: 'clear',
  season: 'spring',
  phase: 'day',
  scene: null,
  events: [],
  ...patch,
});

describe('règles qui ouvrent une soirée', () => {
  it('ce sont exactement les fêtes, la veillée du quai et 5 h 12', () => {
    const own = table.rules.filter((r) => r.entrance === true).map((r) => r.id);
    // Tout ce que le calendrier met en musique, sauf les passages de train.
    const feasts = table.rules
      .filter((r) => r.when.events !== undefined && !r.id.startsWith('train-'))
      .map((r) => r.id);
    expect([...own].sort()).toEqual([...feasts, 'cinq-heures-douze'].sort());
  });

  it.each(table.rules.filter((r) => r.entrance === true))('$id prend la main', (rule) => {
    const { when } = rule;
    const band = when.bands?.at(-1) ?? 'soir';
    const [from] = table.bands[band] ?? [0];
    const hour = from + 0.1;
    expect(bandOf(table, hour)).toBe(band);
    for (const event of when.events ?? [null]) {
      const choice = choose(
        table,
        at({
          hour,
          events: event === null ? [] : [event],
          place: when.places?.[0] ?? 'aubrune',
        }),
      );
      expect(choice).toMatchObject({ rule: rule.id, entrance: true });
    }
  });
});

describe('endroits nommés par la table', () => {
  /** Un point de chaque intérieur et de chaque zone, trouvé sur la vraie carte. */
  function pointOf(id: string): { x: number; y: number } {
    const room = place?.interiors.find((r) => r.id === id);
    if (room !== undefined) return { x: room.at.x + 1, y: room.at.y + 1 };
    const map = place?.map;
    for (let y = 0; y < (map?.height ?? 0); y++)
      for (let x = 0; x < (map?.width ?? 0); x++)
        if (
          map !== undefined &&
          heardAt({ map: { ...map, musicZones: [] }, interiors: [] }, { [id]: id }, x, y).zone ===
            id
        )
          return { x, y };
    throw new Error(`aucun point dans « ${id} »`);
  }

  it('la liste est complète: tout ce qui est loin du quai, le bourg seul restant sans nom', () => {
    expect(Object.keys(names).sort()).toEqual(
      [
        'c',
        'f',
        'ferme-logis',
        'm',
        'moulin',
        'moulin-etage',
        'poste',
        'poste-cabine',
        'r',
        't',
        'tunnel',
        'v',
      ].sort(),
    );
    const unnamed = Object.keys(place.map.zones ?? {}).filter((id) => !(id in names));
    expect(unnamed).toEqual(['b']);
  });

  it.each(Object.entries(names))('%s se dit « %s », et la valse du quai s’y tait', (id, name) => {
    const { x, y } = pointOf(id);
    const { zone } = heardAt({ ...place, map: { ...place.map, musicZones: [] } }, names, x, y);
    expect(zone).toBe(name);
    const events = ['veillee-du-quai-ete'];
    expect(choose(table, at({ zone, events })).rule).not.toBe('veillee-du-quai');
    expect(choose(table, at({ events })).rule).toBe('veillee-du-quai');
  });

  it("une zone du plan lue par `outside` seulement n'est pas une faute (IC03)", () => {
    const plan = (name: string): string => {
      const polygon: [number, number][] = [
        [0, 0],
        [4, 0],
        [4, 4],
      ];
      const map = {
        ...place.map,
        musicZones: [...(place.map.musicZones ?? []), { name, polygon }],
      };
      const places = { ...content.places, aubrune: { ...place, map } };
      return checkMusicTable(table, { ...content, places }, lotPlaces).join('\n');
    };
    expect(plan('hors-du-bourg')).toBe('');
    expect(plan('hors-du-bour')).toMatch(/aucune règle ne lit « hors-du-bour »/);
  });
});

/**
 * Tracé de la rivière par le lot K (KH01). L'essai s'allume tout seul quand la carte le porte.
 * Points donnés avec le tracé: ponton, banc de la berge, pêche de l'aval; puis lavoir et place.
 */
describe.runIf(place.map.musicZones !== undefined)('tracé de la rivière sur la vraie carte', () => {
  it.each([
    [205.5, 130.5],
    [248, 124.5],
    [295, 133],
  ])("(%d ; %d) est au bord de l'eau", (x, y) => {
    expect(heardAt(place, names, x, y).zone).toBe('riviere');
  });
  it.each([
    [218, 117],
    [204, 116],
    [246.5, 108],
  ])('(%d ; %d) reste au bourg', (x, y) => {
    expect(heardAt(place, names, x, y).zone).toBeNull();
  });
});
