// La friche du tunnel tient ce que son plan écrit (KJ01, KJ02, KJ03, KJ07), et une tache de sol au
// contour libre se peint sans déborder.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gameContent } from './aides';

const content = gameContent();
const place = content.places.aubrune;
if (place === undefined) throw new Error('Aubrune absente');
const { map } = place;
const objet = (id: string): (typeof map.objects)[number] => {
  const o = map.objects.find((m) => m.id === id);
  if (o === undefined) throw new Error(`${id} absent`);
  return o;
};
/** Distance d'un point à l'axe de la ligne. */
function axe(x: number, y: number): number {
  const points = map.rails?.find((r) => r.id === 'ligne')?.points ?? [];
  const cotes = points.slice(1).map(([bx, by], i) => {
    const [ax, ay] = points[i] ?? [bx, by];
    const long = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long));
    return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
  });
  return Math.min(...cotes);
}
const brute = JSON.parse(
  readFileSync(new URL('../donnees/lieux/aubrune/carte.json', import.meta.url), 'utf8'),
) as { width: number; terrain: { legend: string[]; runs: number[] } };
const cases = ((): number[] => {
  const { runs } = brute.terrain;
  return Array.from({ length: runs.length / 2 }, (_, i) =>
    Array<number>(runs[2 * i + 1] ?? 0).fill(runs[2 * i] ?? 0),
  ).flat();
})();
const sol = (x: number, y: number): string | undefined =>
  brute.terrain.legend[cases[Math.floor(y) * brute.width + Math.floor(x)] ?? -1];

describe('la friche du tunnel', () => {
  it('KJ01: la halte des poseurs est à 6 m de l’axe, le brasero entre le banc et la voie', () => {
    const banc = objet('poseurs-banc');
    const brasero = objet('poseurs-brasero');
    expect(Math.abs(axe(banc.x, banc.y) - 6)).toBeLessThan(0.5);
    expect(axe(brasero.x, brasero.y)).toBeLessThan(axe(banc.x, banc.y));
  });

  it('KJ02: la planche du cantonnier donne une chose, et une seule, à chaque saison', () => {
    const butin = content.resources['planche-du-cantonnier']?.loot ?? [];
    for (const saison of ['spring', 'summer', 'autumn', 'winter'] as const)
      expect(butin.filter((l) => l.seasons.includes(saison))).toHaveLength(1);
  });

  it('KJ03: ce qui se cueille ne ressemble à aucun meuble inerte', () => {
    const planche = content.props['planche-du-cantonnier'];
    const pareils = Object.values(content.props).filter((p) => p.model === planche?.model);
    expect(pareils.map((p) => p.id)).toEqual(['planche-du-cantonnier']);
  });

  it('KJ07: le jardin est en terre bêchée, bordé des quatre côtés, le tonneau sous l’égout du toit', () => {
    for (const x of [325.5, 326.5, 327.5])
      for (const y of [81.5, 82.5]) expect(sol(x, y)).toBe('potager');
    expect(map.objects.filter((o) => o.id.startsWith('jardin-bord-'))).toHaveLength(10);
    const [tonneau, guerite] = [objet('jardin-tonneau'), objet('guerite-du-cantonnier')];
    // Le toit de la guérite n'a qu'une pente, vers la voie: le tonneau est au pied de cette façade.
    expect(tonneau.y - 0.5 - (guerite.y + 1)).toBeCloseTo(0);
    expect(Math.abs(tonneau.x - guerite.x)).toBeLessThanOrEqual(1.5);
  });

  it('l’herbe garde son contour libre et s’arrête avant le bord de la carte', () => {
    expect([sol(370, 82), sol(363.5, 78.5), sol(320, 72)]).toEqual([
      'friche',
      'friche-rocheuse',
      'friche',
    ]);
    // KL02: un coteau boisé ferme le bord est, cinq cases que personne ne traverse.
    const plein = (x: number, y: number): boolean =>
      map.blocked.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
    for (let y = 62; y < 100; y++)
      for (let x = 379; x < 384; x++)
        expect([sol(x, y), plein(x, y)], `${String(x)}; ${String(y)}`).toEqual(['hors-jeu', true]);
  });
});
