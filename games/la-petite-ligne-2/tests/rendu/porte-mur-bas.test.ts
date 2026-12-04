// Porte sur un mur du devant (coupé bas) et fond des pièces (revue du 2026-12-04, défauts 12 et
// 13). Coupée, la porte se lit en huisserie: montants arrêtés à la coupe sous un chapeau à
// l'encre, sans le bas du vantail qui dessinait un bac. Le fond s'éteint du terre-plein vers la
// vignette, et seul le terre-plein prend le reflet des lampes. Logique pure: aucun contexte WebGL.
import { type BufferGeometry, Color } from 'three';
import { describe, expect, it } from 'vitest';
import { doorVolumes } from '../../src/rendu/lieu/description';
import { DOOR_CUT_COUNT, DOOR_CUT_START, standInGeometry } from '../../src/rendu/lieu/formes';
import { MAP_STATES } from '../../src/rendu/lieu/presents';
import { buildRoom } from '../../src/rendu/lieu/piece-geometrie';
import { roomPlan } from '../../src/rendu/lieu/pieces';
import { ROOM_SETTINGS } from '../../src/rendu/lieu/reglages-pieces';
import { TILE_SETTINGS } from '../../src/rendu/lieu/reglages-tuiles';

const CUT = 0.42;
const SILL = { kind: 'wall', x: 24, y: 306, nx: 0, ny: -1, halfWidth: 0.5 } as const;
const look = TILE_SETTINGS.interior.door;

/** Teintes (hex) des sommets dessinés entre deux index, et leur plus grande hauteur. */
function drawn(
  geometry: BufferGeometry,
  from: number,
  to: number,
): { hues: Set<string>; top: number } {
  const index = geometry.getIndex();
  const position = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  const hues = new Set<string>();
  let top = -Infinity;
  if (index === null) return { hues, top };
  for (let i = from; i < to; i += 1) {
    const v = index.getX(i);
    top = Math.max(top, position.getY(v));
    hues.add(new Color(color.getX(v), color.getY(v), color.getZ(v)).getHexString());
  }
  return { hues, top };
}

function ranges(state: string | null): { geometry: BufferGeometry; start: number; count: number } {
  const [door] = doorVolumes('porte', SILL, true, undefined, CUT);
  if (door === undefined) throw new Error('porte absente');
  const geometry = standInGeometry(door, undefined, undefined, state);
  const start: unknown = geometry.userData[DOOR_CUT_START];
  const count: unknown = geometry.userData[DOOR_CUT_COUNT];
  if (typeof start !== 'number' || typeof count !== 'number') throw new Error('porte sans coupe');
  return { geometry, start, count };
}

describe('porte sur un mur coupé bas', () => {
  const hex = (c: string): string => new Color(c).getHexString();

  it('coupée: huisserie et chapeaux à la hauteur du mur, ni vantail ni barre de seuil', () => {
    const { geometry, start, count } = ranges(null);
    expect(start).toBeGreaterThan(0);
    const cut = drawn(geometry, start, count);
    expect(cut.top).toBeCloseTo(CUT, 5);
    expect(cut.hues).toContain(hex(look.frameColor));
    expect(cut.hues).toContain(hex(look.cutColor));
    expect(cut.hues).not.toContain(hex(look.leafColor));
    expect(cut.hues).not.toContain(hex(look.panelColor));
    // Entière, elle garde tout son vantail jusqu'au sol.
    const whole = drawn(geometry, 0, start);
    expect(whole.hues).toContain(hex(look.leafColor));
    expect(whole.top).toBeLessThanOrEqual(CUT);
  });

  it('fermée par l’histoire, coupée, elle garde le bas de son vantail et sa planche', () => {
    const { geometry, start, count } = ranges(MAP_STATES.closed);
    expect(start).toBe(0);
    expect(drawn(geometry, start, count).hues).toContain(hex(look.leafColor));
  });
});

describe('fond d’une pièce', () => {
  it('du terre-plein à la vignette, sans retour au clair; reflet des lampes au pied des murs seul', () => {
    const plan = roomPlan({ id: 'factice', at: { x: 20, y: 300 }, width: 8, height: 6 }, []);
    const backdrop = buildRoom(plan).backdrop;
    const b = ROOM_SETTINGS.backdrop;
    const position = backdrop.getAttribute('position');
    const color = backdrop.getAttribute('color');
    const ink = backdrop.getAttribute('aInk');
    const cx = (plan.x0 + plan.x1) / 2;
    const cz = (plan.z0 + plan.z1) / 2;
    // Distance au pied des murs (rectangle extérieur arrondi), puis clarté et reflet par sommet.
    const samples: { d: number; light: number; glow: number }[] = [];
    for (let i = 0; i < position.count; i += 1) {
      const dx = Math.max(
        0,
        Math.abs(position.getX(i) - cx) - (plan.x1 - plan.x0) / 2 - plan.thickness,
      );
      const dz = Math.max(
        0,
        Math.abs(position.getZ(i) - cz) - (plan.z1 - plan.z0) / 2 - plan.thickness,
      );
      const light = color.getX(i) + color.getY(i) + color.getZ(i);
      samples.push({ d: Math.hypot(dx, dz), light, glow: ink.getY(i) });
    }
    samples.sort((a, c) => a.d - c.d);
    for (let i = 1; i < samples.length; i += 1) {
      const a = samples[i - 1];
      const c = samples[i];
      if (a === undefined || c === undefined) continue;
      expect(c.light).toBeLessThanOrEqual(a.light + 1e-6);
      expect(c.glow).toBeLessThanOrEqual(a.glow + 1e-6);
    }
    const near = samples[0];
    const far = samples[samples.length - 1];
    expect(near?.glow).toBeCloseTo(b.glow, 5);
    expect(far?.d).toBeGreaterThan(b.edge);
    expect(far?.glow).toBe(0);
  });
});
