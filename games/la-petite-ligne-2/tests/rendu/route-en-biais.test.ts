// Une route en biais d'un lieu en étages (Combe-Veilleuse): son bord et ses murs sont un fil tendu
// sur les cases, pas leurs marches d'un mètre; ce qui s'y pose suit le sol dessiné.
import { Mesh, Raycaster, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { KEEP_INK } from '../../src/rendu/encre/couches';
import { loadStoreys } from '../../src/rendu/lieu/porte-etages';
import { GROUND_LOOKS, TILE_SETTINGS } from '../../src/rendu/lieu/reglages-tuiles';
import { createRelief, type Relief } from '../../src/rendu/lieu/relief';
import { reliefGround } from '../../src/rendu/lieu/relief-sol';
import { placeGroundField } from '../../src/rendu/lieu/terrain-rendu';
import { assisesDe, calculerEtages } from '../../outils/lieu/etages';
import { dossierPlan, lirePlan } from '../../outils/lieu/source';
import { dessusDuTerrain, VUES_DU_JEU } from '../../outils/lieu/vue-etages';
import { buildCombe, COMBE } from '../aides-combe';

/** La rampe, entre le ruisseau et son coude (m). */
const [FROM, TO] = [77, 132];
const STEP = 0.25;

describe('route en biais', () => {
  let relief: Relief;
  beforeAll(async () => {
    const { place } = await buildCombe();
    await loadStoreys();
    relief = createRelief(placeGroundField(place.map, TILE_SETTINGS), place.map);
  });

  /** Bords montrés de la route en `x`: premier et dernier point pavés, du nord au sud. */
  const edges = (x: number): [number, number] => {
    const shown: number[] = [];
    for (let y = 168; y < 187; y += 0.05)
      if (relief.shownLookAt(x, y) === GROUND_LOOKS.route) shown.push(y);
    return [shown[0] ?? NaN, shown.at(-1) ?? NaN];
  };

  it('ses deux bords descendent sans marche', () => {
    let worst = 0;
    let before = edges(FROM);
    for (let x = FROM + STEP; x < TO; x += STEP) {
      const now = edges(x);
      worst = Math.max(worst, Math.abs(now[0] - before[0]), Math.abs(now[1] - before[1]));
      before = now;
    }
    expect(worst).toBeLessThan(0.4);
  });

  it('au bord de la route, le sol dessiné reste sous les pieds', () => {
    const steps = reliefGround(relief, { x0: FROM, y0: 168, x1: TO, y1: 187 });
    let drawn = steps.next();
    while (drawn.done !== true) drawn = steps.next();
    if (drawn.value === null) throw new Error('aucun sol');
    const ground = new Mesh(drawn.value);
    const down = new Vector3(0, -1, 0);
    for (let x = FROM + 0.4; x < TO; x += 2.3) {
      const [north, south] = edges(x);
      for (const y of [north + 0.35, south - 0.35]) {
        const stand = relief.heightAt(x, y);
        const [hit] = new Raycaster(new Vector3(x, stand + 3, y), down).intersectObject(ground);
        expect(
          Math.abs((hit?.point.y ?? Infinity) - stand),
          `(${String(x)}; ${y.toFixed(2)})`,
        ).toBeLessThan(0.12);
      }
    }
  });

  it('le bord glisse, pas les pavés: leurs rangs restent droits, taillés au bord', () => {
    const steps = reliefGround(relief, { x0: 84, y0: 168, x1: 108, y1: 187 });
    let drawn = steps.next();
    while (drawn.done !== true) drawn = steps.next();
    if (drawn.value === null) throw new Error('aucun sol');
    const [position, ink] = [
      drawn.value.getAttribute('position'),
      drawn.value.getAttribute('aInk'),
    ];
    let stones = 0;
    let outside = 0;
    // Dessus et flancs d'un pavé entier: vingt sommets sur les quarts de mètre, au joint près.
    for (let i = 0; i < position.count; i++) {
      if (ink.getX(i) < KEEP_INK) continue;
      const [x, z] = [position.getX(i), position.getZ(i)];
      if (relief.shownLookAt(x, z) !== GROUND_LOOKS.route) outside++;
      const off = Math.abs(z * 4 - Math.round(z * 4)) / 4;
      if (off < 0.02) stones++;
      else expect(relief.roads?.field.sample(x, z), `(${String(x)}; ${String(z)})`).toBe(true);
    }
    expect(stones).toBeGreaterThan(5000);
    expect(outside / stones).toBeLessThan(0.01);
  });

  it('le mur à sa place dessinée ne cache personne sur la rampe (critère 6)', () => {
    const plan = lirePlan(dossierPlan(COMBE));
    if (plan.etages === undefined) throw new Error('étages absents du plan');
    const { largeur, hauteur } = plan.lieu.taille;
    const etages = calculerEtages(
      plan.etages,
      largeur,
      hauteur,
      hauteur,
      assisesDe(plan.batiments.batiments),
    );
    const flat = dessusDuTerrain(etages, largeur, hauteur);
    const road = relief.roads?.field;
    // Le terrain tel qu'il se dessine: lu au point de la grille que le sol montre là.
    const top = (x: number, y: number): number => {
      road?.sample(x, y);
      return flat(x + (road?.sx ?? 0), y + (road?.sy ?? 0));
    };
    const hidden: string[] = [];
    let seen = 0;
    for (let y = 166; y < 187; y++)
      for (let x = 56; x < 139; x++) {
        if (relief.shownLookAt(x + 0.5, y + 0.5) !== GROUND_LOOKS.route) continue;
        seen++;
        const from = top(x + 0.5, y + 0.5) + 1.6;
        for (const yaw of VUES_DU_JEU.lacets)
          for (const width of VUES_DU_JEU.largeurs) {
            const a = (yaw * Math.PI) / 180;
            const rise = Math.tan((VUES_DU_JEU.plongee(width) * Math.PI) / 180);
            for (let d = 0.25; from + d * rise < 30; d += 0.25)
              if (top(x + 0.5 - Math.sin(a) * d, y + 0.5 + Math.cos(a) * d) > from + d * rise) {
                hidden.push(
                  `(${String(x)}; ${String(y)}) lacet ${String(yaw)}, ${String(width)} m`,
                );
                break;
              }
          }
      }
    expect(seen).toBeGreaterThan(300);
    expect(hidden).toEqual([]);
  });
});
