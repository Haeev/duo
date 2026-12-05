// Corrections de rendu de la revue visuelle n° 2 d'Aubrune (2026-12-04): un seul appareil de
// pavés au sol des rues, joints à mi-encre (N1, N12); chemins lissés sans toucher aux cases (N4);
// flaque lisible sous les lampes des pièces le soir (N11); pierres du gué posées une à une (N13).
// Logique pure: aucun WebGL.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { MapSchema, type MapDef } from '../../src/donnees/schemas/lieu';
import { ambianceAt, gameAmbiances } from '../../src/rendu/encre/ambiances';
import { PAVING_PIECE } from '../../src/rendu/encre/couches';
import { INK_SETTINGS } from '../../src/rendu/encre/reglages';
import { roomPlan } from '../../src/rendu/lieu/pieces';
import { PATH_EDGES } from '../../src/rendu/lieu/reglages-lisieres';
import { RELIEF_SETTINGS } from '../../src/rendu/lieu/reglages-relief';
import { createRelief } from '../../src/rendu/lieu/relief';
import { reliefGround } from '../../src/rendu/lieu/relief-sol';
import { groundField } from '../../src/rendu/lieu/terrain-rendu';
import { tileRect } from '../../src/rendu/lieu/tuiles';

const MAP = fileURLToPath(new URL('../../donnees/lieux/aubrune/carte.json', import.meta.url));
const map: MapDef = v.parse(MapSchema, JSON.parse(readFileSync(MAP, 'utf8')) as unknown);
const field = groundField(map);
const relief = createRelief(field, map);
const nameAt = (x: number, y: number): string =>
  field.names[field.cells[Math.floor(y) * field.width + Math.floor(x)] ?? 0] ?? '';

describe('pavés des rues (N1, N12)', () => {
  it('un seul appareil de 4 rangs par mètre, sans joint droit entre la place et la rue', () => {
    const { place, rue, route } = RELIEF_SETTINGS.profiles;
    expect(place?.paving).toBeDefined();
    expect(place?.paving).toBe(rue?.paving);
    expect(route?.paving).toBe(rue?.paving);
    expect(rue?.paving?.rows).toBe(4);
    // La rue traverse la place en croix (rangée 116: rue de 195 à 212, place autour).
    expect(nameAt(205.5, 116.5)).toBe('rue');
    expect(nameAt(206.5, 112.5)).toBe('place');
    // Le long du bord est de la rue (x = 206, rangées 111 à 113 et 118 à 121), des pavés
    // l'enjambent: le dallage continue au lieu de se couper au bord des cases.
    const slabs = relief.slabs({ x0: 192, y0: 108, x1: 224, y1: 124 });
    const across = slabs.filter((s) => s.x0 < 206 - 0.05 && s.x1 > 206 + 0.05);
    expect(across.length).toBeGreaterThan(8);
    // Même largeur de rang partout hors des bordures: 25 cm, joint compris.
    const depths = new Set(slabs.map((s) => Math.round((s.z1 - s.z0 + 0.02) * 100)));
    expect([...depths].every((d) => d === 25 || d < 25)).toBe(true);
  });

  it('joints à mi-encre sur la pièce des pavés, et la tuile de la place reste sous son plafond', () => {
    expect(INK_SETTINGS.outline.jointInk).toBeGreaterThan(0.3);
    expect(INK_SETTINGS.outline.jointInk).toBeLessThan(0.7);
    const steps = reliefGround(relief, tileRect(map, 3 * 12 + 6));
    let step = steps.next();
    while (step.done !== true) step = steps.next();
    const geometry = step.value;
    if (geometry === null) throw new Error('sol vide');
    const ink = geometry.getAttribute('aInk');
    let paved = 0;
    for (let i = 0; i < ink.count; i++) if (ink.getY(i) === PAVING_PIECE) paved++;
    expect(paved).toBeGreaterThan(1000);
    // 28 442 triangles avant la correction: les pavés plus larges ne l'alourdissent pas.
    expect((geometry.index?.count ?? 0) / 3).toBeLessThanOrEqual(28_442);
    geometry.dispose();
  });
});

describe('chemins lissés (N4)', () => {
  it('le bord du chemin au sud du moulin file droit, sans les marches de la grille', () => {
    // Jusqu'au 2026-12-04, le sentier de l'Île descendait en biais très plat (marches d'un mètre
    // tous les 3 à 7 m, que le lissage des bords ne rattrapait qu'à 0,3 m près). Restes de la
    // revue n° 2: le plan le redresse sur la rangée 133 à 135 entre `i2b` (126) et `i1b` (140,5).
    // Sur la grille, son bord nord est la même rangée d'un bout à l'autre; le bord montré,
    // ondulation du trait comprise, reste à moins d'un quart de mètre de sa ligne.
    const onPath = (x: number, y: number): boolean => {
      const look = relief.shownLookAt(x, y);
      return look !== null && look === field.looks[field.names.indexOf('sentier')];
    };
    const edges: number[] = [];
    for (let x = 126.25; x < 141.5; x += 0.25) {
      expect(nameAt(x, 132.5), `${String(x)}, 132.5`).not.toBe('sentier');
      expect(nameAt(x, 133.5), `${String(x)}, 133.5`).toBe('sentier');
      let y = 132;
      while (y < 137 && !onPath(x, y)) y += 0.01;
      edges.push(y);
    }
    const mean = edges.reduce((a, b) => a + b, 0) / edges.length;
    expect(Math.max(...edges.map((y) => Math.abs(y - mean)))).toBeLessThan(0.25);
  });

  it('le sentier de l’Île en biais raide ne se pince pas sur la grille près de l’eau', () => {
    // Bord nord de x = 118 à 126: marches d'un mètre tous les 1 à 2 m (rangées 139 à 133), droite
    // par le milieu des contremarches extrêmes. Écarts mesurés en travers de cette droite.
    // Jusqu'au 2026-12-04, les noeuds entre le chemin et les cases qui touchent l'eau (x = 124 à
    // 125, rangée 134) ne bougeaient dans aucun des deux champs: 0,63 m au pire. La demi-case
    // borne le reste: aucune droite ne passe à moins de 0,60 m de tous les coins de cet escalier,
    // plus que la portée (0,45 m); le bord garde une dent juste après chaque contremarche
    // (0,48 m au pire, en x = 119,15).
    const cos = Math.cos(Math.atan(0.625));
    const line = (x: number): number => 138.5 - 0.625 * (x - 118);
    const sentier = field.looks[field.names.indexOf('sentier')];
    let grid = 0;
    let shown = 0;
    for (let x = 118; x <= 126.001; x += 0.05) {
      let g = 130;
      while (g < 141 && nameAt(x, g + 0.5) !== 'sentier') g += 1;
      let y = 130;
      while (y < 141 && relief.shownLookAt(x, y) !== sentier) y += 0.01;
      grid = Math.max(grid, Math.abs(g - line(x)) * cos);
      shown = Math.max(shown, Math.abs(y - line(x)) * cos);
    }
    expect(grid).toBeGreaterThan(0.45);
    expect(shown).toBeLessThan(0.52);
  });

  it('reste à moins d’une demi-case des cases, immobile près de l’eau, sans repli', () => {
    const paths = relief.paths;
    let worst = 0;
    for (let i = 0; i < paths.bytes.length; i += 2) {
      const dx = (((paths.bytes[i] ?? 128) - 128) / 127) * paths.span;
      const dy = (((paths.bytes[i + 1] ?? 128) - 128) / 127) * paths.span;
      worst = Math.max(worst, Math.hypot(dx, dy));
    }
    expect(worst).toBeLessThanOrEqual(PATH_EDGES.settings.reach + paths.span / 127);
    // Rien ne bouge dans une case d'eau ni dans une case qui la touche.
    for (let y = 120; y < 145; y += 0.37)
      for (let x = 110; x < 160; x += 0.41) {
        let wet = false;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++)
            if (nameAt(x + dx, y + dy) === 'eau' && nameAt(x, y) !== '') wet = true;
        if (!wet) continue;
        paths.sample(x, y);
        expect(Math.hypot(paths.sx, paths.sy)).toBe(0);
      }
    // Le point lu avance toujours avec le point affiché (limites et chemins ensemble).
    const e = 0.02;
    const read = (x: number, y: number): [number, number] => {
      relief.edges.sample(x, y);
      paths.sample(x, y);
      return [x + relief.edges.sx + paths.sx, y + relief.edges.sy + paths.sy];
    };
    let least = Infinity;
    for (let y = 128; y < 140; y += 0.11)
      for (let x = 116; x < 146; x += 0.11) {
        const [ax, ay] = read(x, y);
        const [bx, by] = read(x + e, y);
        const [cx, cy] = read(x, y + e);
        least = Math.min(least, ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / (e * e));
      }
    expect(least).toBeGreaterThan(0.1);
  });
});

describe('pièces le soir (N11)', () => {
  it('une flaque plus claire sous chaque applique, des coins plus sombres d’un quart environ', () => {
    const plan = roomPlan({ id: 'factice', at: { x: 20, y: 300 }, width: 10, height: 7 }, [
      { kind: 'wall', x: 25, y: 307, halfWidth: 0.5 },
    ]);
    // La flaque ne couvre plus toute la pièce: moins de la moitié de sa largeur.
    for (const lamp of plan.lamps) expect(lamp.radius).toBeLessThan(4);
    const ambiance = ambianceAt(gameAmbiances(), {
      sheet: null,
      minutes: 21 * 60 + 30,
      indoor: 1,
      weather: null,
      room: true,
    });
    const luminance = (c: readonly number[]): number =>
      0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0);
    const lstar = (y: number): number => Math.cbrt(y);
    const corner = luminance(ambiance.shade);
    const pool = corner + luminance(ambiance.lampColor) * ambiance.lamps;
    const darker = 1 - lstar(corner) / lstar(pool);
    expect(darker).toBeGreaterThan(0.15);
    expect(darker).toBeLessThan(0.35);
    // Le fond du soir reste chaud (la lumière des lampes rebondit), pas le bleu du dehors.
    expect(ambiance.shade[0]).toBeGreaterThan(ambiance.shade[2]);
  });
});

describe('gué (N13)', () => {
  const ford = { x0: 180, y0: 131, x1: 185, y1: 140 };

  it('pierres de 0,35 à 1 m, en rangs décalés, deux ou trois manques, tons variés', () => {
    // Depuis les verrous (2026-12-05), le milieu du gué est sous le verrou V3: fermé, il montre
    // une brèche de trois rangs (testée plus bas). Les manques de N13, eux, sont ceux du gué
    // entier: on les compte sur le gué levé, pierres remises, comme avant les verrous.
    const v3 = map.locks?.v3?.rects ?? [];
    const whole = createRelief(field, map);
    whole.openBreach(v3, true);
    const stones = whole.slabs(ford);
    for (const s of stones) {
      expect(s.x1 - s.x0).toBeGreaterThan(0.35);
      expect(s.x1 - s.x0).toBeLessThan(1);
      expect(s.z1 - s.z0).toBeGreaterThan(0.35);
      expect(s.z1 - s.z0).toBeLessThan(1);
    }
    // Rangs décalés: les pierres d'un même rang ne s'alignent pas sur un même bord.
    const fronts = new Set(stones.map((s) => s.z0.toFixed(2)));
    expect(fronts.size).toBeGreaterThan(stones.length / 2);
    const gue = RELIEF_SETTINGS.profiles.gue;
    const emporte = RELIEF_SETTINGS.profiles['gue-emporte'];
    const paving = gue?.paving;
    if (gue === undefined || emporte === undefined || paving?.scatter === undefined)
      throw new Error('gué sans pierres');
    // Le gué et le gué emporté partagent leur dallage (mêmes pierres, mêmes rangs).
    expect(emporte.paving).toBe(paving);
    const all = { ...paving, scatter: { ...paving.scatter, missing: 0 } };
    const full = createRelief(field, map, {
      ...RELIEF_SETTINGS,
      profiles: {
        ...RELIEF_SETTINGS.profiles,
        gue: { ...gue, paving: all },
        'gue-emporte': { ...emporte, paving: all },
      },
    });
    full.openBreach(v3, true);
    const missing = full.slabs(ford).length - stones.length;
    expect(missing).toBeGreaterThanOrEqual(2);
    expect(missing).toBeLessThanOrEqual(3);
    // De ± 8 de L* au moins autour de la teinte du gué (#b5ad99, L* 71).
    const tones = stones.map((s) => s.tone);
    const l = (k: number): number => 116 * Math.cbrt(0.42 * k) - 16;
    expect(l(Math.max(...tones)) - l(Math.min(...tones))).toBeGreaterThan(14);
    // Déterministe: le même lieu donne les mêmes pierres chez l'hôte et l'invité.
    const again = createRelief(groundField(map), map);
    again.openBreach(v3, true);
    expect(again.slabs(ford)).toEqual(stones);
  });

  it('un seul gué: fermé (V3), une brèche franche de trois rangs au milieu; levé, les pierres reviennent', () => {
    // Revue visuelle 7, N18: deux gués côte à côte (le tablier du moteur et le modèle du verrou).
    // Décision du 2026-12-05: le tablier est le gué, aucun modèle ne s'y pose.
    const v3 = map.locks?.v3;
    expect(v3?.look?.model).toBeNull();
    expect(v3?.look?.open).toBeNull();
    const closed = createRelief(field, map);
    const lifted = createRelief(field, map);
    expect(lifted.openBreach(v3?.rects ?? [], true)).toBe(true);
    const rowsOf = (stones: readonly { z0: number; z1: number }[]): Set<number> =>
      new Set(stones.map((s) => Math.floor((s.z0 + s.z1) / 2)));
    const shut = rowsOf(closed.slabs(ford));
    const open = rowsOf(lifted.slabs(ford));
    // Le gué va de 131 à 139: les rangs 134 à 136 (son milieu) n'ont plus une pierre, d'un bord
    // à l'autre; tous les autres rangs en gardent, et le gué levé les a tous.
    expect([134, 135, 136].filter((y) => shut.has(y))).toEqual([]);
    expect([131, 132, 133, 137, 138, 139].every((y) => shut.has(y))).toBe(true);
    expect([131, 132, 133, 134, 135, 136, 137, 138, 139].every((y) => open.has(y))).toBe(true);
    // Hors de la brèche, ce sont les mêmes pierres: rien ne bouge à la levée.
    const outside = (s: { z0: number; z1: number }): boolean =>
      ![134, 135, 136].includes(Math.floor((s.z0 + s.z1) / 2));
    expect(lifted.slabs(ford).filter(outside)).toEqual(closed.slabs(ford));
    // Refermer deux fois ne refait rien; rouvrir rend l'état fermé.
    expect(lifted.openBreach(v3?.rects ?? [], true)).toBe(false);
    expect(lifted.openBreach(v3?.rects ?? [], false)).toBe(true);
    expect(lifted.slabs(ford)).toEqual(closed.slabs(ford));
  });
});
