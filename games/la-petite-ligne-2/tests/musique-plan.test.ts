// Zones de musique posées par le plan (`musicZones` de `carte.json`): lues avant les zones du jeu,
// sous le nom que lisent les règles, sans passer par `zones` de la table. Carte factice.
import { describe, expect, it } from 'vitest';
import { checkMusicTable } from '../src/audio/musique/contenu';
import type { MusicTable } from '../src/audio/musique/schemas';
import { loadMusicTable, parseMusicTable } from '../src/audio/musique/table';
import type { Content } from '../src/donnees/charger';
import type { MapDef } from '../src/donnees/schemas/lieu';
import { lotPlaces } from '../src/donnees/lots';
import { gameContent, newSim } from './aides';
import { machine } from './aides-regie';

type MusicZone = NonNullable<MapDef['musicZones']>[number];

const table = loadMusicTable();
const loaded = gameContent();

const square = (name: string, x: number, y: number, side: number): MusicZone => ({
  name,
  polygon: [
    [x, y],
    [x + side, y],
    [x + side, y + side],
    [x, y + side],
  ],
});

/** Aubrune, avec ces zones de musique en plus sur sa carte. */
function withPlan(musicZones: MusicZone[]): Content {
  const place = loaded.places.aubrune;
  if (place === undefined) throw new Error('Aubrune absente');
  const map = { ...place.map, musicZones };
  return { ...loaded, places: { ...loaded.places, aubrune: { ...place, map } } };
}

/** La table livrée, où la berge du plan a son air, inconnu de `zones` de la table. */
function withShore(): MusicTable {
  const copy = structuredClone(table);
  copy.rules.unshift({
    id: 'berge',
    when: { places: ['aubrune'], zones: ['berge-du-plan'] },
    play: 'mystere',
    pacing: 'steady',
  });
  return parseMusicTable(copy);
}

/** Règle qui joue pour qui se tient là, l'après-midi. */
async function heard(
  content: Content,
  mine: MusicTable,
  at: { x: number; y: number },
): Promise<string | null> {
  const { world } = newSim(content);
  Object.assign(world.common, { place: 'aubrune', phase: 'day', weather: 'clear', day: 1 });
  world.minutes = 15 * 60;
  Object.assign(world.players[0].body, at);
  const { director, wait } = machine(content, world, 0, mine);
  await director.ready();
  await wait(1);
  const { rule } = director.state();
  director.dispose();
  return rule;
}

/** Une place du bourg (zone `b`), et la fosse de la Baronne (zone `r`, la rivière). */
const SQUARE = { x: 208.5, y: 113.5 };
const POND = { x: 132.5, y: 131.5 };

describe('zones de musique du plan', () => {
  it("donnent leur air dans une zone du jeu qui n'en a pas", async () => {
    const plan = withPlan([square('riviere', 206, 111, 5)]);
    expect(await heard(plan, table, SQUARE)).toBe('riviere');
    expect(await heard(plan, table, { x: 220, y: 98 })).toBe('bourg-apres-midi');
  });

  it("passent avant la zone du jeu, la première de la liste l'emporte", async () => {
    const plan = withPlan([square('berge-du-plan', 130, 129, 5), square('riviere', 120, 120, 30)]);
    expect(await heard(plan, withShore(), POND)).toBe('berge');
    const other = withPlan([square('riviere', 120, 120, 30), square('berge-du-plan', 130, 129, 5)]);
    expect(await heard(other, withShore(), POND)).toBe('riviere');
  });

  it('sans elles, la zone du jeu garde son air', async () => {
    expect(await heard(loaded, table, POND)).toBe('riviere');
    expect(await heard(loaded, table, SQUARE)).toBe('bourg-apres-midi');
  });

  it('un nom que seul le plan donne suffit aux règles, un nom mal écrit est refusé', () => {
    const check = (content: Content, mine: MusicTable): string =>
      checkMusicTable(mine, content, lotPlaces).join('\n');
    expect(check(withPlan([square('berge-du-plan', 0, 0, 5)]), withShore())).toBe('');
    expect(check(loaded, withShore())).toMatch(/\(berge\): zone inconnue « berge-du-plan »/);
    expect(check(withPlan([square('rivere', 0, 0, 5)]), table)).toMatch(
      /lieux\/aubrune\/carte\.json: musicZones: aucune règle ne lit « rivere »/,
    );
  });
});
