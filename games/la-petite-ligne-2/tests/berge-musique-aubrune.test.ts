// La zone de musique de la berge du bourg: on y entre une fois et on n'en sort qu'au bout, même en
// longeant le bord du chemin.
import { describe, expect, it } from 'vitest';
import { insidePolygon } from '../src/simulation/lieux/zones';
import { gameContent } from './aides';

const map = gameContent().places.aubrune?.map;
if (map === undefined) throw new Error('Aubrune absente');
/** Comme `zoneIn`: au centre de la case. */
const surLaBerge = (x: number, y: number): boolean =>
  (map.musicZones ?? []).some(
    ({ name, polygon }) =>
      name === 'riviere' && insidePolygon(Math.floor(x) + 0.5, Math.floor(y) + 0.5, polygon),
  );

describe('zone de musique « riviere »', () => {
  it.each([-1.5, 0, 1.5])(
    'le chemin de la Berge, à %f m de son axe, y est d’un bout à l’autre',
    (d) => {
      const noeuds = map.graph?.nodes ?? {};
      const trajet = ['bg', 'bp', 'bl', 'br-o', 'br-e', 'be1', 'bj', 'be2', 'be3', 'be4'].map(
        (id) => {
          const n = noeuds[id];
          if (n === undefined) throw new Error(`nœud ${id} absent`);
          return n;
        },
      );
      const dehors: string[] = [];
      trajet.slice(1).forEach((b, i) => {
        const a = trajet[i] ?? b;
        const long = Math.hypot(b.x - a.x, b.y - a.y);
        for (let s = 0; s <= long; s += 0.25) {
          const x = a.x + ((b.x - a.x) * s - (b.y - a.y) * d) / long;
          const y = a.y + ((b.y - a.y) * s + (b.x - a.x) * d) / long;
          if (!surLaBerge(x, y)) dehors.push(`${x.toFixed(1)}; ${y.toFixed(1)}`);
        }
      });
      expect(dehors).toEqual([]);
    },
  );

  it('prend ponton, grève, banc, pêche aval et gué; le lavoir et la place restent au bourg', () => {
    const point = (id: string): { x: number; y: number } => {
      const p = map.interests?.[id];
      if (p === undefined) throw new Error(`point ${id} absent`);
      return p;
    };
    for (const id of ['banc-ponton', 'coquillages', 'banc-berge', 'peche-aval', 'gue-p'])
      expect([id, surLaBerge(point(id).x, point(id).y)]).toEqual([id, true]);
    for (const [x, y] of [
      [218, 117],
      [204, 116],
    ] as const)
      expect(surLaBerge(x, y)).toBe(false);
  });
});
