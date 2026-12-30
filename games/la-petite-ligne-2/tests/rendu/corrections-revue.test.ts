// Corrections de rendu de la revue visuelle du 2026-12-04 (défauts 1, 6, 8 et le poteau du 10):
// flaques douces et lumière des fenêtres le soir dans les pièces, volume effacé sans ombre ni
// hachures, poteaux jamais effacés, flaque du foyer de la forge. Logique pure: aucun WebGL.
import { BoxGeometry, Color, Group, Mesh, type Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  applyAmbiance,
  createInkUniforms,
  InkMaterial,
  lampPower,
} from '../../src/rendu/encre/matiere';
import { ambianceAt, gameAmbiances } from '../../src/rendu/encre/ambiances';
import { StageSort, SUN_LAYER } from '../../src/rendu/encre/ombres';
import { INK_SETTINGS } from '../../src/rendu/encre/reglages';
import { FADED_SHADOWLESS, Fadable } from '../../src/rendu/fondu';
import { slenderModel } from '../../src/rendu/lieu/description';
import { gameLightSheets, hearthLamp, lightSheets } from '../../src/rendu/lieu/eclairage';
import { roomPlan, type RoomDef } from '../../src/rendu/lieu/pieces';
import { roomLightDirection } from '../../src/rendu/lumiere';
import { RENDER_SETTINGS } from '../../src/rendu/reglages';

const ROOM: RoomDef = { id: 'factice', at: { x: 20, y: 300 }, width: 10, height: 7 };
const DOOR = { kind: 'wall', x: 25, y: 307, halfWidth: 0.5 } as const;
const shown = (o: Object3D, layer: number): boolean => (o.layers.mask & (1 << layer)) !== 0;

describe('pièces le soir (défaut 1)', () => {
  it('les appliques posent une flaque douce, sans bord net au milieu du sol', () => {
    const plan = roomPlan(ROOM, [DOOR]);
    expect(plan.lamps.length).toBeGreaterThan(0);
    for (const lamp of plan.lamps) expect(lamp.soft).toBe(true);
    // Le signe du rayon porte la forme jusqu'au nuanceur.
    const uniforms = createInkUniforms();
    const ambiance = ambianceAt(gameAmbiances(), {
      sheet: null,
      minutes: 21 * 60,
      indoor: 1,
      weather: null,
      room: true,
    });
    applyAmbiance(uniforms, ambiance, plan.lamps, []);
    expect(uniforms.uLampPos.value[0]?.w).toBeLessThan(0);
  });

  it('après le coucher, la lumière ne passe ni par le zénith ni par une autre fenêtre', () => {
    const keys = RENDER_SETTINGS.lightKeys;
    const top = INK_SETTINGS.roomSun.maxElevationDeg;
    const out = new Vector3();
    // Entre le soleil couchant (19 h 30, à l'ouest) et la lune (21 h), le sol ne reçoit rien:
    // la hauteur descend à l'horizon sur l'azimut du soleil, puis remonte sur celui de la lune.
    let lowest = 1;
    for (let minute = 19 * 60 + 30; minute <= 21 * 60; minute += 5) {
      roomLightDirection(minute, keys, top, out);
      expect(out.y).toBeLessThanOrEqual(Math.sin((top * Math.PI) / 180) + 1e-6);
      if (minute < 20 * 60 + 15) expect(out.x).toBeLessThan(0);
      if (minute > 20 * 60 + 15) expect(out.x).toBeGreaterThan(0);
      lowest = Math.min(lowest, out.y);
    }
    expect(lowest).toBeLessThan(0.02);
    // De jour, la lumière des fenêtres reste: même direction que le soleil, hauteur plafonnée.
    roomLightDirection(15 * 60, keys, top, out);
    expect(out.y).toBeCloseTo(Math.sin((top * Math.PI) / 180), 5);
  });
});

describe('volume effacé devant le joueur (défaut 6)', () => {
  it('ne porte plus d’ombre au-delà du milieu du fondu, la retrouve plein', () => {
    const root = new Group();
    const wall = new Mesh(new BoxGeometry(1, 3, 1), new InkMaterial(createInkUniforms()));
    wall.castShadow = true;
    root.add(wall);
    const fade = new Fadable(root, new Color(0, 0, 0));
    const stages = new StageSort();
    for (let i = 0; i < 4; i++) stages.sort(root);
    expect(shown(wall, SUN_LAYER)).toBe(true);
    fade.apply(0.8, 0);
    stages.sort(root);
    expect(shown(wall, SUN_LAYER)).toBe(true);
    fade.apply(RENDER_SETTINGS.occlusion.fadedOpacity, 0);
    expect(wall.userData[FADED_SHADOWLESS]).toBe(true);
    stages.sort(root);
    expect(shown(wall, SUN_LAYER)).toBe(false);
    fade.apply(1, 0);
    stages.sort(root);
    expect(shown(wall, SUN_LAYER)).toBe(true);
    expect(wall.castShadow).toBe(true);
  });

  it('un poteau indicateur ne s’efface jamais, une armoire si', () => {
    expect(slenderModel('fingerpost')).toBe(true);
    expect(slenderModel('platform-sign')).toBe(true);
    expect(slenderModel('crossing-sign')).toBe(true);
    expect(slenderModel('scarecrow'), 'VP02').toBe(true);
    expect(slenderModel('wardrobe')).toBe(false);
  });
});

describe('flaque du foyer (défaut 8)', () => {
  const baie = { x: 266, sill: 0, z: 106, width: 2.4, height: 1.8, nx: 0, nz: 1, hearth: true };
  const pool = {
    rayon: 3,
    recul: -0.4,
    hauteur: 1,
    force: 0.8,
    couleur: '#ff9448',
    pourquoi: 'foyer factice pour le test',
  };

  it('n’existe que pendant le travail au foyer, de jour comme de nuit', () => {
    const lamp = hearthLamp(baie, pool, 266.5, 103);
    expect(lampPower(0, lamp)).toBe(0);
    expect(lampPower(1, lamp)).toBe(0);
    lamp.share = 1;
    // Plein jour (aucune lampe du bourg allumée): la flaque est là quand même.
    expect(lampPower(0, lamp)).toBe(1);
    // Posée dans la baie, du côté de la rue.
    expect(lamp.z).toBeCloseTo(105.6, 5);
    expect(lamp.x).toBe(266);
    expect(lamp.shadow).toBe(false);
  });

  it('respire avec la braise et prend un emplacement de lampe seulement allumée', () => {
    const lamp = hearthLamp(baie, pool, 266.5, 103);
    lamp.share = 1;
    const uniforms = createInkUniforms();
    const ambiance = ambianceAt(gameAmbiances(), {
      sheet: null,
      minutes: 12 * 60,
      indoor: 0,
      weather: null,
    });
    const forces = new Set<string>();
    for (const t of [0, 0.8, 1.6, 2.4]) {
      uniforms.uTime.value = t;
      applyAmbiance(uniforms, ambiance, [lamp], []);
      forces.add((uniforms.uLampTint.value[0]?.x ?? 0).toFixed(4));
    }
    expect(forces.size).toBeGreaterThan(1);
    lamp.share = 0;
    applyAmbiance(uniforms, ambiance, [lamp], []);
    expect(uniforms.uLampPos.value[0]?.w).toBe(0);
  });

  it('se déclare par un champ de la fiche du bâtiment', () => {
    expect(gameLightSheets('aubrune').get('forge')?.pool?.rayon).toBeGreaterThan(0);
    const sheets = lightSheets({
      'lieux/factice/batiments/fournil.json': {
        id: 'fournil',
        niveaux: 1,
        lumieres: {
          activites: [
            { activite: 'cuire', allume: 'foyer', pourquoi: 'le four du fournil chauffe' },
          ],
          flaque: pool,
        },
      },
    });
    expect(sheets.get('factice')?.get('fournil')?.pool?.couleur).toBe('#ff9448');
  });
});
