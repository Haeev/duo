// Sons des quilles: la boule jouée choisit son roulement par la force, ses chocs par les marques,
// et les chocs arrivent à l'heure de la course (même calcul que le modèle: friction constante).
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { soundsForEvent } from '../src/audio/regles';
import { loadTables } from '../src/audio/table';
import type { GameEvent } from '../src/simulation/noyau/evenements';

const tables = loadTables();

function rolled(over: Record<string, unknown>): GameEvent {
  return {
    type: 'skittles_rolled',
    game: 'quilles-de-la-halte',
    ball: 0,
    thrower: 0,
    aimTenths: 0,
    spin: 0,
    forceMilli: 600,
    announced: null,
    fallenMask: 0,
    first: null,
    points: 0,
    total: 0,
    special: [],
    ...over,
  } as unknown as GameEvent;
}

const names = (event: GameEvent): string[] =>
  soundsForEvent(tables.events, event, 0).map((hit) => hit.sound);

describe('sons des quilles', () => {
  it("une boule qui renverse beaucoup roule puis fait tomber beaucoup, à l'heure du choc", () => {
    const hits = soundsForEvent(
      tables.events,
      rolled({ points: 8, special: ['big'], forceMilli: 600 }),
      0,
    );
    expect(hits.map((h) => h.sound)).toEqual(['quilles-roulement-6', 'quilles-chute-beaucoup']);
    // Force 0,6: 3,28 m/s; 4,385 m avec un frein de 0,55 m/s2: 1,5 s environ.
    expect(hits[0]?.delay).toBe(0);
    expect(hits[1]?.delay).toBeGreaterThan(1.3);
    expect(hits[1]?.delay).toBeLessThan(1.7);
  });

  it('plus la boule est lente, plus le choc est tardif', () => {
    const delay = (force: number): number =>
      soundsForEvent(tables.events, rolled({ points: 1, forceMilli: force }), 0).at(-1)?.delay ?? 0;
    expect(delay(300)).toBeGreaterThan(delay(450));
    expect(delay(450)).toBeGreaterThan(delay(700));
    expect(delay(700)).toBeGreaterThan(delay(850));
  });

  it('un, quelques, aucun: selon les points, et le chef touché ajoute son sifflet', () => {
    expect(names(rolled({ points: 1 })).at(-1)).toBe('quilles-chute-une');
    expect(names(rolled({ points: 4 })).at(-1)).toBe('quilles-chute-quelques');
    expect(names(rolled({ points: 0 })).at(-1)).toBe('quilles-touche');
    const chief = names(rolled({ points: 13, special: ['chief'] }));
    expect(chief).toContain('quilles-chef');
    expect(chief.at(-1)).toBe('quilles-chute-quelques');
    expect(names(rolled({ points: 10, special: ['chief'] })).at(-1)).toBe('quilles-touche');
  });

  it('rigole, saut, boule trop lente et butée ont leur son', () => {
    expect(names(rolled({ special: ['gutter'] }))).toEqual(['quilles-rigole']);
    expect(names(rolled({ special: ['jump'], forceMilli: 950 }))).toEqual(['quilles-saut']);
    expect(names(rolled({ special: ['soft'], forceMilli: 100 }))).toEqual([
      'quilles-roulement-court',
    ]);
    expect(names(rolled({ points: 9, special: ['butt', 'big'], forceMilli: 800 }))).toContain(
      'quilles-butee',
    );
  });

  it('la boule sortie dans la terre a sa règle, tardive, et son fichier existe', () => {
    const hits = soundsForEvent(tables.events, rolled({ special: ['out'], forceMilli: 300 }), 0);
    const out = hits.find((hit) => hit.sound === 'quilles-hors');
    expect(out?.delay).toBeGreaterThan(0.3);
    expect(names(rolled({ special: ['out'] }))).toContain('quilles-hors');
    expect(names(rolled({ special: [] }))).not.toContain('quilles-hors');
    const files = tables.sounds['quilles-hors']?.files ?? [];
    expect(files.length).toBeGreaterThan(0);
    for (const file of files)
      expect(
        existsSync(fileURLToPath(new URL(`../assets/commun/son/${file}`, import.meta.url))),
      ).toBe(true);
  });

  it("tronc à la mise (sauf pour l'honneur), lot, record et lâcher", () => {
    const started = { type: 'skittles_started', honor: false } as unknown as GameEvent;
    expect(names(started)).toEqual(['quilles-tronc']);
    expect(names({ ...started, honor: true } as unknown as GameEvent)).toEqual([]);
    const ended = (prize: number, record: 'pair' | 'solo' | null): GameEvent =>
      ({ type: 'skittles_ended', prize, record, refund: false }) as unknown as GameEvent;
    expect(names(ended(200, null))).toEqual(['quilles-lot']);
    expect(names(ended(400, 'pair'))).toEqual(['quilles-lot', 'quilles-record']);
    expect(names(ended(0, null))).toEqual([]);
    expect(tables.events.cues['quilles-lancer']).toBe('quilles-lache');
  });
});
