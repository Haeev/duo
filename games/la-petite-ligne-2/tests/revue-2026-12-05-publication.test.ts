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
import { moveBody, type Blockers } from '../src/simulation/noyau/grille';
import { gestureTick } from '../src/simulation/peche/a-deux';
import { strokeLever, strokeTick, type Stroke } from '../src/simulation/vehicules/pompe';
import { gameContent } from './aides';
import { blockedCells } from './aides-acces';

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

  // Corrigé le 2026-12-05 (level designer): l'emprise de V3 est la brèche (5 x 3, rangs 134 à
  // 136), et le gué va de la zone du bourg à celle de la ferme sans traverser la rivière (zones B
  // et F, dehors/zones.json), pour qu'aucune lisière ne pousse sur ses pierres. Ce test était un
  // `it.fails` qui prouvait le défaut (rangs 133, 137, 138 et 139 bloqués avec leurs pierres).
  it("l'emprise du verrou V3 bloque exactement les rangs du gué qui n'ont plus de pierres", () => {
    const rects = map.locks?.v3?.rects ?? [];
    const relief = createRelief(groundField(map), map);
    const stoned = new Set(relief.slabs(ford).map((s) => Math.floor((s.z0 + s.z1) / 2)));
    const blocked: number[] = [];
    for (const r of rects) for (let y = r.y; y < r.y + r.h; y++) blocked.push(y);
    const bare: number[] = [];
    for (let y = ford.y0; y < ford.y1; y++) if (!stoned.has(y)) bare.push(y);
    expect(blocked).toEqual([134, 135, 136]);
    expect(bare).toEqual(blocked);
    for (const r of rects) expect([r.x, r.w]).toEqual([ford.x0, ford.x1 - ford.x0]);
  });

  describe('au corps du jeu', () => {
    const content = gameContent();
    const place = content.places.aubrune;
    if (place === undefined) throw new Error('Aubrune absente');
    const { radius } = content.settings.movement;
    const blockers = (open: ReadonlySet<string>): Blockers => ({
      width: place.map.width,
      height: place.map.height,
      fixed: blockedCells(content, place, open),
      props: new Uint8Array(place.map.width * place.map.height),
    });
    /** Pousse le corps 16 m vers (dx, dy) à pas de 5 cm; rend sa position finale. */
    const push = (b: Blockers, x: number, y: number, dx: number, dy: number): number => {
      const pos = { x, y };
      const norm = Math.hypot(dx, dy);
      for (let k = 0; k < 320; k++)
        moveBody(b, pos, (dx / norm) * 0.05, (dy / norm) * 0.05, radius);
      return pos.y;
    };
    const lanes = [180.4, 181.5, 182.5, 183.5, 184.6];
    const slants = [-0.3, 0, 0.3];

    it('fermé, on marche sur les pierres jusqu’au bord de la brèche, des deux rives, sans passer', () => {
      const b = blockers(new Set());
      for (const x of lanes) {
        // Par le nord (route du passage à niveau): on bute contre le rang 134, pierres 133 sous les pieds.
        // (au pas de 5 cm près).
        const north = push(b, x, 128.5, 0, 1);
        expect(north).toBeLessThanOrEqual(134 - radius);
        expect(north).toBeGreaterThan(134 - radius - 0.06);
        // Par le sud (rampe de la ferme): on bute contre le rang 136, pierres 137 sous les pieds.
        const south = push(b, x, 143.5, 0, -1);
        expect(south).toBeGreaterThanOrEqual(137 + radius);
        expect(south).toBeLessThan(137 + radius + 0.06);
        // Ni en biais, ni par l'eau à côté.
        for (const s of slants) {
          expect(push(b, x, 128.5, s, 1)).toBeLessThan(134);
          expect(push(b, x, 143.5, s, -1)).toBeGreaterThan(137);
        }
      }
    });

    it('levé, on traverse le gué dans les deux sens', () => {
      const b = blockers(new Set(['v3']));
      for (const x of [181.5, 182.5, 183.5]) {
        expect(push(b, x, 128.5, 0, 1)).toBeGreaterThan(141);
        expect(push(b, x, 143.5, 0, -1)).toBeLessThan(130);
      }
    });
  });
});
