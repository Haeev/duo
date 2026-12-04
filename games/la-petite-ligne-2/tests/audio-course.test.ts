// Sons de la course de draisine: chaque événement `race_*` a sa règle, et chaque règle pointe un
// son dont les fichiers existent.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { soundsForEvent } from '../src/audio/regles';
import { loadTables } from '../src/audio/table';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { RACE_EVENTS } from '../src/simulation/courses/evenements';

const tables = loadTables();
const SONS = fileURLToPath(new URL('../assets/commun/son/', import.meta.url));

const heard = (event: Record<string, unknown>): string[] =>
  soundsForEvent(tables.events, event as unknown as GameEvent, 0).map((hit) => hit.sound);

const FINISHED = { type: 'race_finished', race: 'r', time: 6000, best: 6500, beaten: false };

describe('sons de la course', () => {
  it('chaque type d événement de course a au moins une règle', () => {
    for (const schema of RACE_EVENTS) {
      const type = schema.entries.type.literal;
      expect(
        tables.events.rules.some((rule) => rule.on === type),
        type,
      ).toBe(true);
    }
  });

  it('chaque règle de course joue un son déclaré, aux fichiers présents', () => {
    const rules = tables.events.rules.filter((rule) => rule.on.startsWith('race_'));
    expect(rules.length).toBeGreaterThanOrEqual(RACE_EVENTS.length);
    for (const rule of rules) {
      const sound = tables.sounds[rule.sound];
      expect(sound, rule.sound).toBeDefined();
      for (const file of sound?.files ?? []) {
        expect(existsSync(`${SONS}${file}`), file).toBe(true);
      }
    }
  });

  it('le moment décide du son: signal, départ, demi-tour, arrivée, record, abandon', () => {
    expect(heard({ type: 'race_ready', race: 'r', player: 0 })).toEqual(['course-prepare']);
    expect(heard({ type: 'race_started', race: 'r' })).toEqual(['course-depart']);
    expect(heard({ type: 'race_checkpoint', race: 'r', leg: 0, time: 3000 })).toEqual([
      'course-demi-tour',
    ]);
    expect(heard({ ...FINISHED, record: false })).toEqual(['course-arrivee']);
    expect(heard({ ...FINISHED, record: true })).toEqual(['course-record']);
    expect(heard({ type: 'race_abandoned', race: 'r', reason: 'left' })).toEqual([
      'course-abandon',
    ]);
  });

  it("un train qui range la draisine n'ajoute rien à l'avertissement déjà joué", () => {
    expect(heard({ type: 'race_abandoned', race: 'r', reason: 'train' })).toEqual([]);
  });
});
