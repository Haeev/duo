// Sols de ville (Hautefonte): bord lissé du trottoir, bordure et passages, marches des quais
// hauts, grille et mur construits par le moteur, boîte d'occultation d'une tour resserrée au fût.
import { describe, expect, it } from 'vitest';
import { CityGround, type CityGroundSource } from '../../src/rendu/lieu/bords-de-ville';
import { builtRunGeometry, hasPillar, standsPillar } from '../../src/rendu/lieu/files-construites';
import { RunLayout } from '../../src/rendu/lieu/files';
import { RELIEF_SETTINGS, type ReliefProfile } from '../../src/rendu/lieu/reglages-relief';
import { RUN_SORTS } from '../../src/rendu/lieu/reglages-files';
import { landmarkShape } from '../../src/rendu/lieu/immeubles-ville';
import { boxesProfile } from '../../src/rendu/lieu/tuile';
import type { GroundLook } from '../../src/rendu/lieu/reglages-tuiles';

const PROFILES = RELIEF_SETTINGS.profiles;
const QUAI = PROFILES.quai;
if (QUAI === undefined) throw new Error('profil du quai absent');
const HIGH: ReliefProfile = { ...QUAI, level: 0.55 };

/** Un petit lieu de cases nommées (une lettre par case). */
function source(rows: readonly string[]): CityGroundSource {
  const names: Record<string, string> = {
    T: 'trottoir',
    R: 'route',
    P: 'place',
    Q: 'quai-ville-55',
    s: 'sentier',
  };
  const looks = new Map<string, GroundLook>();
  const at = (x: number, y: number): string | null => {
    const c = rows[y]?.[x];
    return c === undefined ? null : (names[c] ?? null);
  };
  return {
    width: rows[0]?.length ?? 0,
    height: rows.length,
    nameAt: at,
    lookAt: (x, y) => {
      const n = at(x, y);
      if (n === null) return null;
      const look = looks.get(n) ?? { color: n, surface: 'pave' };
      looks.set(n, look);
      return look;
    },
    profileAt: (x, y) => {
      const n = at(x, y);
      if (n === null) return null;
      if (n === 'quai-ville-55') return HIGH;
      return PROFILES[n] ?? null;
    },
  };
}

describe('sols de ville', () => {
  it('un lieu sans trottoir n’est pas une ville (Aubrune ne change pas)', () => {
    expect(CityGround.present(source(['RRPP', 'RRPP']), RELIEF_SETTINGS.city.natures)).toBe(false);
    expect(CityGround.present(source(['RRTP']), RELIEF_SETTINGS.city.natures)).toBe(true);
  });

  it('une marche de grille en biais devient une droite à 45 degrés; un bord droit reste au bord des cases', () => {
    // Trottoir au nord-ouest d'un escalier d'un mètre: case (x, y) trottoir si x + y < 6.
    const rows = Array.from({ length: 8 }, (_, y) =>
      Array.from({ length: 8 }, (_, x) => (x + y < 6 ? 'T' : 'R')).join(''),
    );
    const city = new CityGround(
      source(rows),
      {},
      RELIEF_SETTINGS.city,
      RELIEF_SETTINGS.platformSteps,
    );
    // La ligne passe par les milieux des côtés entre les milieux de cases: x + y = 6,5.
    for (const t of [2.2, 3.1, 3.7, 4.4, 5.3]) {
      expect(city.onWalk(t, 6.5 - t - 0.08)).toBe(true);
      expect(city.onWalk(t, 6.5 - t + 0.08)).toBe(false);
    }
    const segs = city.segments({ x0: 0, y0: 0, x1: 8, y1: 8 });
    expect(segs.length).toBeGreaterThan(6);
    for (const s of segs) {
      expect(s.kind).toBe('kerb');
      expect(s.ax + s.az).toBeCloseTo(6.5, 6);
      expect(s.bx + s.bz).toBeCloseTo(6.5, 6);
    }
    const straight = new CityGround(
      source(['TTTT', 'TTTT', 'RRRR', 'RRRR']),
      {},
      RELIEF_SETTINGS.city,
      RELIEF_SETTINGS.platformSteps,
    );
    for (const x of [0.6, 1.5, 2.4]) {
      expect(straight.onWalk(x, 1.97)).toBe(true);
      expect(straight.onWalk(x, 2.03)).toBe(false);
    }
  });

  it('contre la place, une ligne de pierre à fleur; un pavé sous la bordure n’est pas posé', () => {
    const city = new CityGround(
      source(['TTPP', 'TTPP']),
      {},
      RELIEF_SETTINGS.city,
      RELIEF_SETTINGS.platformSteps,
    );
    expect(city.segments({ x0: 0, y0: 0, x1: 4, y1: 2 }).every((s) => s.kind === 'band')).toBe(
      true,
    );
    const road = new CityGround(
      source(['TTRR', 'TTRR']),
      {},
      RELIEF_SETTINGS.city,
      RELIEF_SETTINGS.platformSteps,
    );
    const segs = road.segments({ x0: 0, y0: -1, x1: 4, y1: 3 });
    const under = {
      x0: 1.9,
      z0: 0.9,
      x1: 2.1,
      z1: 1.1,
      tops: [0, 0, 0, 0] as const,
      bottom: -0.02,
      tone: 1,
    };
    const beside = {
      x0: 1.2,
      z0: 0.9,
      x1: 1.5,
      z1: 1.1,
      tops: [0, 0, 0, 0] as const,
      bottom: -0.02,
      tone: 1,
    };
    expect(road.buried(under, segs)).toBe(true);
    expect(road.buried(beside, segs)).toBe(false);
  });

  it('un chemin qui traverse la chaussée y pose un passage piéton, d’équerre à la rue', () => {
    const rows = ['TTTTTTT', 'RRRRRRR', 'RRRRRRR', 'RRRRRRR', 'RRRRRRR', 'TTTTTTT'];
    const map = {
      graph: {
        nodes: { a: { x: 3.4, y: 0.5 }, b: { x: 3.9, y: 5.5 } },
        edges: [{ a: 'a', b: 'b', kind: 'rue' as const, lock: null }],
      },
    };
    const city = new CityGround(
      source(rows),
      map,
      RELIEF_SETTINGS.city,
      RELIEF_SETTINGS.platformSteps,
    );
    const bands = city
      .stones({ x0: 0, y0: 0, x1: 7, y1: 6 }, 0.05)
      .filter((s) => s.color === RELIEF_SETTINGS.city.crossing.color);
    expect(bands.length).toBeGreaterThanOrEqual(2);
    // Bandes d'équerre: chacune de 3 m le long de la rue (x), une demi-largeur de pas en travers.
    for (const { slab } of bands) {
      expect(slab.x1 - slab.x0).toBeCloseTo(RELIEF_SETTINGS.city.crossing.width, 3);
      expect(slab.z1 - slab.z0).toBeCloseTo(RELIEF_SETTINGS.city.crossing.pitch, 3);
    }
  });

  it('un chemin qui entre sur un quai haut y trouve des marches, et les pieds les montent', () => {
    const rows = ['ssQQQQ', 'ssQQQQ', 'ssQQQQ', 'ssQQQQ'];
    const map = {
      graph: {
        nodes: { a: { x: 0.5, y: 1.5 }, b: { x: 5.5, y: 1.5 } },
        edges: [{ a: 'a', b: 'b', kind: 'chemin' as const, lock: null }],
      },
    };
    const city = new CityGround(
      source(rows),
      map,
      RELIEF_SETTINGS.city,
      RELIEF_SETTINGS.platformSteps,
    );
    const tread = RELIEF_SETTINGS.platformSteps.tread;
    // Face du quai en x = 2; marches dans la case basse, de plus en plus hautes vers le quai.
    const far = city.stepAt(2 - tread * 2.5, 1.5);
    const near = city.stepAt(2 - tread * 0.5, 1.5);
    expect(far).not.toBeNull();
    expect(near).not.toBeNull();
    expect(near ?? 0).toBeGreaterThan(far ?? 0);
    expect(near ?? 1).toBeLessThan(0.55);
    expect(city.stepAt(0.2, 1.5)).toBeNull();
    const steps = city.stones({ x0: 0, y0: 0, x1: 6, y1: 4 }, 0.05);
    expect(steps.filter((s) => s.color === RELIEF_SETTINGS.platformSteps.color).length).toBe(
      Math.ceil((0.55 - (PROFILES.sentier?.level ?? 0)) / RELIEF_SETTINGS.platformSteps.riser) - 1,
    );
  });
});

describe('grille et mur construits', () => {
  it('piliers aux bouts, aux angles et tous les 5 m; barreaux et lances sur un mur bahut', () => {
    expect(hasPillar(['e'], 3, 0, 5)).toBe(true);
    expect(hasPillar(['e', 's'], 3, 0, 5)).toBe(true);
    expect(hasPillar(['e', 'w'], 10, 0, 5)).toBe(true);
    expect(hasPillar(['e', 'w'], 11, 0, 5)).toBe(false);
    const layout = new RunLayout(12, RUN_SORTS);
    for (let x = 0; x < 12; x++)
      layout.cells.set(x, {
        sort: 'grille',
        x,
        y: 0,
        model: '',
        quarter: 0,
        mirror: false,
        piece: 7,
      });
    const built = RUN_SORTS.grille?.built;
    expect(built?.kind).toBe('grille');
    if (built === undefined) return;
    const geometry = builtRunGeometry([...layout.cells.values()], layout, built, null);
    expect(geometry).not.toBeNull();
    const box = geometry?.boundingBox;
    expect(box?.max.y).toBeGreaterThan(built.height);
    expect(box?.max.y).toBeLessThan(built.height + 0.5);
    // Le pilier compté en x = 10 est à 1 m de celui du bout (x = 11): il ne se pose pas.
    const cells = [...layout.cells.values()];
    expect(cells.filter((cell) => standsPillar(layout, cell, 5)).map(({ x }) => x)).toEqual([
      0, 5, 11,
    ]);
    const wall = RUN_SORTS.mur?.built;
    expect(wall?.kind).toBe('mur');
    expect(wall?.height).toBeCloseTo(2.2, 6);
  });
});

describe('occultation d’une tour', () => {
  it('la boîte ne cache que le fût au-dessus du socle', () => {
    const rect = { x: 0, y: 0, w: 10, h: 18 };
    const tower = landmarkShape('tour', rect, { x: 5, y: 18 }, { kind: 'tour', height: 50 });
    const p = boxesProfile(tower.walls, rect);
    const topAt = (x: number, z: number): number =>
      p.tops[Math.floor((z - p.z0) / p.cell) * p.columns + Math.floor((x - p.x0) / p.cell)] ?? 0;
    // Au bout de l'emprise (socle seul): la hauteur du socle; au milieu (fût): bien plus haut.
    expect(topAt(5, 1)).toBeLessThan(6);
    expect(topAt(5, 9)).toBeGreaterThan(40);
  });
});
