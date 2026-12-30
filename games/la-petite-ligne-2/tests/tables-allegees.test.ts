// Les valeurs par défaut des tables sonores: écrites une fois dans le schéma, plus dans chaque
// entrée. Ce que le jeu lit reste, entrée par entrée, ce qu'il lisait avant.
import { describe, expect, it } from 'vitest';
import eventsRaw from '../src/audio/donnees/evenements.json';
import soundsRaw from '../src/audio/donnees/sons.json';
import { playableTables } from '../src/audio/lancement';
import musicRaw from '../src/audio/musique/donnees/musique.json';
import { playableMusicTable } from '../src/audio/musique/lancement';
import { loadMusicTable, parseMusicTable } from '../src/audio/musique/table';
import { loadTables, parseTables, RAW_TABLES } from '../src/audio/table';
import frozen from './figes/tables-sonores.json';

/** Copie figée le 30 décembre 2026, avant l'allégement. Un son réglé exprès s'y change aussi. */
const { sons, regles } = frozen as {
  readonly sons: Readonly<Record<string, object>>;
  readonly regles: readonly { readonly on: string; readonly where?: object }[];
};

describe('tables sonores sans valeurs répétées', () => {
  const read = loadTables();

  it('chaque son figé se lit comme avant, aux essais et en jeu', () => {
    const played = playableTables(RAW_TABLES);
    expect(played.problems).toEqual([]);
    for (const [id, sound] of Object.entries(sons)) {
      expect(read.sounds[id], id).toEqual(sound);
      expect(played.tables.sounds[id], id).toEqual(sound);
    }
  });

  it('chaque règle figée aussi, dans son ordre', () => {
    const known = read.events.rules.map((rule) => JSON.stringify(sorted(rule)));
    let from = 0;
    for (const rule of regles) {
      const filled = { actor: 'player', where: {}, ...rule };
      const at = known.indexOf(JSON.stringify(sorted(filled)), from);
      expect(at, `${rule.on} ${JSON.stringify(rule.where)}`).toBeGreaterThanOrEqual(from);
      from = at + 1;
    }
  });

  it('la table de musique figée se lit comme avant, aux essais et en jeu', () => {
    const { musique } = frozen as { readonly musique: Readonly<Record<string, unknown>> };
    const filled = { ...parseMusicTable(musique) };
    expect(loadMusicTable()).toEqual(filled);
    const played = playableMusicTable(musicRaw, null, new Set());
    expect(played.problems).toEqual([]);
    expect(played.table).toEqual(filled);
    // La copie figée écrit tout: aucune de ses tiges ni de ses règles ne doit rien aux défauts.
    for (const rule of (musique.rules ?? []) as readonly object[])
      expect(rule).toHaveProperty('pacing');
    expect(JSON.stringify(musicRaw)).not.toMatch(/"pacing":"steady"|"volumeDb":0[,}]|"audience":"both"/);
  });

  it('aucune entrée ne recopie une valeur par défaut', () => {
    const DEFAULTS = {
      category: 'effects',
      pitchVariation: 0,
      gainVariationDb: 0.5,
      priority: 2,
      maxVoices: 1,
      minIntervalMs: 0,
    };
    const again = (entry: object, defaults: object): readonly string[] =>
      Object.entries(defaults).flatMap(([field, value]) =>
        (entry as Record<string, unknown>)[field] === value ? [field] : [],
      );
    for (const [id, sound] of Object.entries(soundsRaw))
      expect(again(sound, DEFAULTS), id).toEqual([]);
    for (const rule of eventsRaw.rules)
      expect(again(rule, { audience: 'both', placed: false }), rule.on).toEqual([]);
    // Ces valeurs sont bien celles que le schéma remplit.
    const bare = parseTables({
      ...RAW_TABLES,
      sounds: { ...soundsRaw, nu: { files: ['effets/porte.ogg'], volumeDb: -9 } },
    });
    expect(bare.sounds.nu).toEqual({ files: ['effets/porte.ogg'], volumeDb: -9, ...DEFAULTS });
  });

  it('une valeur fausse reste refusée, et un champ sans défaut reste exigé', () => {
    const withSound = (nu: object): unknown =>
      parseTables({ ...RAW_TABLES, sounds: { ...soundsRaw, nu } });
    expect(() => withSound({ files: ['effets/porte.ogg'] })).toThrow(/nu\.volumeDb/);
    expect(() => withSound({ files: ['effets/porte.ogg'], volumeDb: -9, priority: 9 })).toThrow(
      /nu\.priority/,
    );
    const rules = [...eventsRaw.rules, { on: 'fed', sound: 'nul-part' }];
    expect(() => parseTables({ ...RAW_TABLES, events: { ...eventsRaw, rules } })).toThrow(
      /son inconnu « nul-part »/,
    );
  });
});

/** Mêmes champs, même ordre: deux règles égales donnent le même texte. */
function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, inner]) => [key, sorted(inner)]),
  );
}
