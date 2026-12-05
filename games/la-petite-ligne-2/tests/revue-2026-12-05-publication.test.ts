// Revue de code avant la publication 0.23.0 (2026-12-05, `docs/jeux/jeu-1/refonte/
// revue-code-2026-12-05-publication.md`). Preuves courtes: validation des pas datés reçus du
// réseau, borne d'un pas choisi par l'invité, et gué V3 dont la collision déborde de la brèche.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { MapSchema, type MapDef } from '../src/donnees/schemas/lieu';
import type { PumpDrive } from '../src/donnees/schemas/vehicule';
import { GuestInputSchema } from '../src/reseau/canaux';
import { createRelief } from '../src/rendu/lieu/relief';
import { groundField } from '../src/rendu/lieu/terrain-rendu';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { gestureTick } from '../src/simulation/peche/a-deux';
import { strokeLever, strokeTick, type Stroke } from '../src/simulation/vehicules/pompe';

describe('gestes datés: entrées réseau', () => {
  const sent = (intent: Record<string, unknown>): boolean =>
    v.safeParse(GuestInputSchema, { inputs: [], intents: [intent] }).success;

  it('refuse un pas négatif, non entier ou non numérique sur fish_net, fish_hold et act', () => {
    for (const base of [
      { type: 'fish_net', lane: 0 },
      { type: 'fish_hold', down: true },
      { type: 'act' },
    ]) {
      expect(sent(base)).toBe(true);
      expect(sent({ ...base, tick: 120 })).toBe(true);
      for (const tick of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, '12', null])
        expect(sent({ ...base, tick })).toBe(false);
    }
  });

  it('un pas futur ou plus vieux que 2,5 s est jugé au pas courant', () => {
    const now = 9000;
    expect(gestureTick(now, now + 1)).toBe(now);
    expect(gestureTick(now, now - 76)).toBe(now);
    expect(gestureTick(now, now - 75)).toBe(now - 75);
    expect(strokeTick(now, now - 76)).toBe(now);
    expect(strokeTick(now, now - 75)).toBe(now - 75);
  });

  it('limite connue (mineur): un client modifié choisit son écart dans la fenêtre de 2,5 s', () => {
    // Coup de l'autre au pas 1000; le joueur appuie 2 s plus tard (hors rythme) mais date son
    // coup au battement: il est jugé juste. Un client honnête envoie le pas de son écran.
    const drive: PumpDrive = {
      brick: 'pump',
      beat: 0.45,
      tolerance: 0.15,
      jam: 0.1,
      lost: 1.6,
      push: 0.55,
      offBeat: 0.5,
    };
    const lever = { seat: 0 as const, tick: 1000, gain: 0.3, rhythm: 0 };
    const out: Stroke = { kind: 'push', quality: 0, gain: 0 };
    const now = 1000 + 2 * SIM_HZ;
    strokeLever(drive, lever, 1, now, 1000 + Math.round(drive.beat * SIM_HZ), out);
    expect(out.quality).toBe(1);
    const honest = { seat: 0 as const, tick: 1000, gain: 0.3, rhythm: 0 };
    strokeLever(drive, honest, 1, now, now, out);
    expect(out.quality).toBeLessThan(1);
  });
});

describe('gué V3: collision et dessin', () => {
  const MAP = fileURLToPath(new URL('../donnees/lieux/aubrune/carte.json', import.meta.url));
  const map: MapDef = v.parse(MapSchema, JSON.parse(readFileSync(MAP, 'utf8')) as unknown);
  const ford = { x0: 180, y0: 131, x1: 185, y1: 140 };

  it.fails(
    "défaut important: l'emprise du verrou V3 (7 rangs) bloque des rangs du gué qui gardent leurs pierres",
    () => {
      // Fermé, seuls les rangs 134 à 136 n'ont plus de pierre; l'emprise bloque de 133 à 139:
      // on bute sur des pierres intactes (1 rang côté nord, 3 côté sud) avant la brèche vue.
      const rects = map.locks?.v3?.rects ?? [];
      const relief = createRelief(groundField(map), map);
      const stoned = new Set(relief.slabs(ford).map((s) => Math.floor((s.z0 + s.z1) / 2)));
      const blocked: number[] = [];
      for (const r of rects) for (let y = r.y; y < r.y + r.h; y++) blocked.push(y);
      expect(blocked.length).toBeGreaterThan(0);
      expect(blocked.filter((y) => stoned.has(y))).toEqual([]);
    },
  );
});
