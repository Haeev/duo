// Foule à l'écran (ADR 0026, lots F3 et F4 en prototype): pas de côté devant les personnages,
// sans saut ni ralentissement; palette « foule »; silhouette dans le budget de triangles.
import { PLAYER_COLORS } from '@duo/sdk';
import { describe, expect, it } from 'vitest';
import type { CrowdWalker } from '../../src/simulation/foule';
import {
  approach,
  sidestep,
  SidestepMemory,
  type CrowdObstacle,
} from '../../src/rendu/foule/evitement';
import { CROWD_PART } from '../../src/rendu/foule/nuanceur';
import { CROWD_LOOK } from '../../src/rendu/foule/reglages';
import { crowdSilhouette } from '../../src/rendu/foule/silhouette';

const AVOID = CROWD_LOOK.avoid;

/** Passant marchant vers l'est (+x) sur un couloir de 5 m, trottoir à 1 m au sud de l'axe. */
function walker(x = 0, y = 1): CrowdWalker {
  return {
    id: 42,
    corridor: 0,
    dir: 0,
    x,
    y,
    fx: 1,
    fy: 0,
    yaw: Math.PI / 2,
    nx: 0,
    ny: 1,
    lateral: 1,
    low: -2.05 - 1,
    high: 2.05 - 1,
    along: 5,
    length: 14,
    speed: 1.75,
    cycle: 0,
    look: 0,
  };
}

const one = (x: number, y: number): CrowdObstacle[] => [{ x, y }];

describe('foule: pas de côté (ADR 0026, décision 5)', () => {
  it('un joueur sur sa ligne, devant lui: il s’écarte de tout le pas permis', () => {
    const side = sidestep(walker(), one(1, 1), 1);
    expect(Math.abs(side)).toBeCloseTo(AVOID.maxSide, 6);
    // Pile sur sa ligne: vers le milieu du couloir (côté du plus grand jeu), ici vers le nord.
    expect(side).toBeLessThan(0);
  });

  it('s’écarte du côté opposé au joueur, et pas du tout s’il est loin ou déjà à distance', () => {
    expect(sidestep(walker(), one(1, 1.3), 1)).toBeLessThan(0);
    expect(sidestep(walker(), one(1, 0.7), 1)).toBeGreaterThan(0);
    expect(sidestep(walker(), one(8, 1), 1)).toBe(0);
    expect(sidestep(walker(), one(-4, 1), 1)).toBe(0);
    expect(sidestep(walker(), one(1, 1 + AVOID.clearance + 0.01), 1)).toBe(0);
  });

  it('reste dans son couloir: borné par le jeu laissé de chaque côté', () => {
    const edge = { ...walker(), low: -0.2, high: 0.3 };
    expect(sidestep(edge, one(1, 1), 1)).toBeGreaterThanOrEqual(-0.2);
    expect(sidestep(edge, one(1, 0.8), 1)).toBeLessThanOrEqual(0.3);
  });

  it('ne touche pas sa marche: seul le décalage de côté change (aucun ralentissement)', () => {
    const w = walker();
    const before = { ...w };
    sidestep(w, one(1, 1), 1);
    expect(w).toEqual(before);
  });

  it('varie sans saut quand le joueur approche d’un côté (pas voulu continu)', () => {
    let last = sidestep(walker(), one(6, 1.4), 1);
    for (let k = 1; k <= 600; k++) {
      // Le joueur vient à sa rencontre au pas, sur une ligne voisine.
      const now = sidestep(walker(), one(6 - k * 0.025, 1.4), 1);
      expect(Math.abs(now - last)).toBeLessThan(0.02);
      last = now;
    }
  });

  it('un joueur qui coupe sa ligne: le passant change de côté en glissant, jamais d’un saut', () => {
    const memory = new SidestepMemory(8);
    const dt = 1 / 60;
    let shown = 0;
    let crossed = false;
    for (let frame = 0; frame < 120; frame++) {
      // Le joueur traverse du nord au sud, à 1 m devant le passant.
      const y = 0 + frame * (2 / 120);
      const target = sidestep(walker(), one(1, y), 1);
      const side = approach(memory.previous(42), target, AVOID.sideSpeed * dt);
      expect(Math.abs(side - shown)).toBeLessThanOrEqual(AVOID.sideSpeed * dt + 1e-12);
      if (Math.sign(side) !== Math.sign(shown) && shown !== 0) crossed = true;
      shown = side;
      memory.keep(42, side);
      memory.swap();
    }
    expect(crossed).toBe(true);
  });

  it('mémoire: un passant parti n’y laisse rien, un passant revenu repart de zéro', () => {
    const memory = new SidestepMemory(4);
    memory.keep(7, 0.5);
    memory.swap();
    expect(memory.previous(7)).toBe(0.5);
    memory.swap();
    expect(memory.previous(7)).toBe(0);
    for (let id = 0; id < 20; id++) memory.keep(id * 977, id);
    memory.swap();
    expect(memory.previous(5 * 977)).toBe(5);
  });
});

/** Clarté et teinte CIE Lab (D65) d'une couleur `#rrggbb`. */
function lab(color: string): [number, number, number] {
  const v = Number.parseInt(color.slice(1), 16);
  const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const r = lin(((v >> 16) & 255) / 255);
  const g = lin(((v >> 8) & 255) / 255);
  const b = lin((v & 255) / 255);
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function distance(a: string, b: string): number {
  const p = lab(a);
  const q = lab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

describe('foule: palette et silhouette', () => {
  const p = CROWD_LOOK.palette;
  const clothes = [...p.coats, ...p.legs, ...p.hats];

  it('palette « foule »: vêtements de clarté 35 à 65, rien près d’un profil Duo ni du rouge des stores', () => {
    for (const color of clothes) {
      const [l] = lab(color);
      expect(l, color).toBeGreaterThanOrEqual(35);
      expect(l, color).toBeLessThanOrEqual(65);
    }
    const profiles = Object.values(PLAYER_COLORS).map((profile) => profile.hex);
    expect(profiles).toHaveLength(6);
    for (const color of [...clothes, ...p.skins]) {
      for (const profile of profiles) expect(distance(color, profile), color).toBeGreaterThan(15);
      for (const store of ['#E0675A', '#80292A'])
        expect(distance(color, store), color).toBeGreaterThan(15);
    }
    // Douze manteaux au moins: « jamais deux pareils » à l'écran (hautefonte/10, ruse 5).
    expect(new Set(p.coats).size).toBeGreaterThanOrEqual(12);
  });

  it('une seule géométrie: tous les morceaux, chapeau masquable compris, sous 1 200 triangles', () => {
    const geometry = crowdSilhouette();
    const parts = geometry.getAttribute('aCrowdPart');
    const triangles = geometry.getAttribute('position').count / 3;
    expect(triangles).toBeLessThan(1200);
    const seen = new Set<number>();
    for (let i = 0; i < parts.count; i++) seen.add(parts.getX(i));
    expect([...seen].sort()).toEqual(Object.values(CROWD_PART).sort());
    // Pieds au sol, tête à hauteur d'homme.
    geometry.computeBoundingBox();
    expect(geometry.boundingBox?.min.y).toBeCloseTo(0, 6);
    expect(geometry.boundingBox?.max.y).toBeGreaterThan(1.6);
    expect(geometry.boundingBox?.max.y).toBeLessThan(1.85);
    geometry.dispose();
  });
});
