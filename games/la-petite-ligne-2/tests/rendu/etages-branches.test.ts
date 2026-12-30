// Le relief en étages dans le vrai rendu (ADR 0028): son code attend qu'un lieu le demande, puis
// tout ce qui se pose à Combe-Veilleuse suit l'altitude de base.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Mesh, Raycaster, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { storeysOf, storeysReady } from '../../src/rendu/lieu/porte-etages';
import { assisesDe, calculerEtages } from '../../outils/lieu/etages';
import { dossierPlan, lirePlan } from '../../outils/lieu/source';
import { dessusDuTerrain } from '../../outils/lieu/vue-etages';
import { altitudeOf } from '../../src/donnees/schemas/altitude-champ';
import { CameraRig } from '../../src/rendu/camera';
import { FocusRise } from '../../src/rendu/hauteur-visee';
import { gameCameraSettings } from '../../src/rendu/moteur';
import { STAIRS } from '../../src/simulation/noyau/reglages-marches';
import { buildCombe, type Combe, COMBE } from '../aides-combe';
import { buildEverything } from './aides-empreinte';

const SRC = fileURLToPath(new URL('../../src/', import.meta.url));

describe('étages dans le rendu', () => {
  let combe: Combe;
  beforeAll(async () => {
    combe = await buildCombe();
  }, 60_000);

  it('le démarrage n’importe pas leur code: une seule porte, à la demande', () => {
    const wanting = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts'))
      .filter((file) =>
        /from '[^']*\/(hauteur-visee|rendu\/lieu\/etages|reglages-etages)'/.test(
          readFileSync(path.join(SRC, file), 'utf8'),
        ),
      )
      .map((file) => file.split(path.sep).join('/'));
    expect(wanting).toEqual(['rendu/lieu/etages.ts']);
    expect(readFileSync(path.join(SRC, 'rendu/lieu/porte-etages.ts'), 'utf8')).toContain(
      "import('./etages')",
    );
  });

  it('un lieu plat est prêt tout de suite, un lieu en étages attend leur code', async () => {
    const flat = { width: 4, height: 4 };
    expect(storeysReady(flat)).toBe(true);
    expect(storeysOf(flat)).toBeNull();
    const { content, place } = combe;
    expect(storeysReady(place.map)).toBe(false);
    await expect.poll(() => storeysReady(place.map)).toBe(true);

    const built = await buildEverything(content, COMBE);
    // Quai, haut de l'escalier A, Grand-Rue: le relief fin s'y ajoute, 0,7 m au plus.
    expect(Math.abs(built.heightAt(73, 209))).toBeLessThan(0.7);
    expect(built.heightAt(42, 165.5)).toBeCloseTo(8, 1);
    const storeys = storeysOf(place.map);
    if (storeys === null) throw new Error('étages absents');

    // Partout où l'on marche dehors, le sol dessiné est sous les pieds, à 12 cm près.
    built.root.updateMatrixWorld(true);
    const ground: Mesh[] = [];
    built.root.traverse((object) => {
      if (object instanceof Mesh && (object.name === 'sol' || object.name === 'etages'))
        ground.push(object as Mesh);
    });
    expect(ground.some((mesh) => mesh.name === 'etages')).toBe(true);
    const down = new Vector3(0, -1, 0);
    const spots = [
      [73, 209],
      [42, 183.3],
      [42, 174],
      [42, 168],
      [40, 156],
      [100, 153],
      [140, 153],
      [96, 176],
      [120, 180],
    ] as const;
    for (const [x, y] of spots) {
      const stand = built.heightAt(x, y);
      const ray = new Raycaster(new Vector3(x + 0.03, stand + 3, y + 0.03), down);
      const [hit] = ray.intersectObjects(ground, false);
      expect(hit, `(${String(x)}; ${String(y)})`).toBeDefined();
      expect(
        Math.abs((hit?.point.y ?? Infinity) - stand),
        `(${String(x)}; ${String(y)})`,
      ).toBeLessThan(0.12);
    }

    // Critère 6: le contrôle par rayons (`casesCachees`) juge le terrain qu'on dessine vraiment, murs
    // compris: nulle part le maillage ne dépasse de plus de 20 cm ce qu'il a compté.
    const plan = lirePlan(dossierPlan(COMBE));
    const { etages, batiments } = plan;
    if (etages === undefined) throw new Error('étages absents du plan');
    const { largeur, hauteur } = plan.lieu.taille;
    const counted = dessusDuTerrain(
      calculerEtages(etages, largeur, hauteur, hauteur, assisesDe(batiments.batiments)),
      largeur,
      hauteur,
    );
    const above: string[] = [];
    for (const wall of place.map.altitude?.walls ?? [])
      for (const [x0, y, n] of wall.rows)
        for (let x = x0 - 1; x <= x0 + n; x += 3) {
          const ray = new Raycaster(new Vector3(x + 0.5, 60, y + 0.5), down);
          const [hit] = ray.intersectObjects(ground, false);
          const top = hit?.point.y ?? Number.NEGATIVE_INFINITY;
          // Pas de sol sous un mur: il en percerait le pied.
          const under = ray.intersectObjects(
            ground.filter((mesh) => mesh.name === 'sol'),
            false,
          );
          if (x >= x0 && x < x0 + n && under.length > 0)
            above.push(`${wall.id} (${String(x)}; ${String(y)}): du sol dessous`);
          // Le mur d'une route en biais glisse avec elle: le calcul se lit là où le sol le montre.
          const road = built.relief?.roads?.field;
          road?.sample(x + 0.5, y + 0.5);
          if (top > counted(x + 0.5 + (road?.sx ?? 0), y + 0.5 + (road?.sy ?? 0)) + 0.2)
            above.push(`${wall.id} (${String(x)}; ${String(y)}): ${top.toFixed(2)} m`);
        }
    expect(above).toEqual([]);

    // Une maison d'aval, montée à son étage, s'efface devant qui passe derrière elle.
    const feet = { x: 60, y: built.heightAt(60, 156), z: 156 };
    expect(feet.y).toBeGreaterThan(7);
    const toCamera = { x: 0, y: Math.sin(0.87), z: Math.cos(0.87) };
    for (let i = 0; i < 40; i++) built.update(1 / 20, 60, 156, 12, 0, [feet], toCamera);
    const house = Object.entries(place.map.buildings ?? {}).find(
      ([, { rect }]) => rect.x < 60 && rect.x + rect.w > 60 && rect.y > 156 && rect.y < 166,
    )?.[0];
    expect(house).toBeDefined();
    expect(built.occlusion.opacity(`${house ?? ''}-murs`)).toBeLessThan(0.5);
  }, 60_000);

  it('pendant la montée, le joueur reste au tiers central et la vue ne saute jamais (critère 5)', () => {
    const { place } = combe;
    const field = altitudeOf(place.map);
    if (field === null) throw new Error('lieu plat');
    const settings = gameCameraSettings('encre');
    const aspect = 864 / 1536;
    for (const width of [6, 18, 28]) {
      const rig = new CameraRig(settings);
      rig.set(45, width);
      const rise = new FocusRise();
      const dt = 1 / 60;
      const pace = 1.5 * STAIRS.pace * STAIRS.plan;
      let y = 186;
      let last: { x: number; h: number; y: number } | null = null;
      while (y > 160) {
        const speed = y < 183 && y > 166 ? pace : 1.5;
        y -= speed * dt;
        rig.update(dt, {}, { x: 42, y, speed, facing: -Math.PI / 2 }, place.map);
        const pose = rig.pose();
        const h = rise.update(dt, field.standAt(pose.x, pose.y)) + settings.focusHeight;
        if (last !== null)
          expect(Math.hypot(pose.x - last.x, h - last.h, pose.y - last.y)).toBeLessThan(0.1);
        last = { x: pose.x, h, y: pose.y };
        // Place du buste dans l'image, en part de sa hauteur, 0 au milieu.
        const dx = 42 - pose.x;
        const dz = y - pose.y;
        const up =
          (dx * Math.sin(pose.yaw) - dz * Math.cos(pose.yaw)) * Math.sin(pose.pitch) +
          (field.standAt(42, y) + 1 - h) * Math.cos(pose.pitch);
        expect(
          Math.abs(up / (pose.width * aspect)),
          `largeur ${String(width)}, y ${y.toFixed(1)}`,
        ).toBeLessThan(1 / 6);
      }
    }
  });

  it('une grille d’altitudes fausse est refusée au chargement, avant tout lieu, et dite', async () => {
    const { made } = combe;
    const map = JSON.parse(made.fichiers.get('carte.json') ?? '{}') as {
      altitude: { runs: number[] };
    };
    map.altitude.runs = map.altitude.runs.slice(0, -2);
    // L'hôte et l'invité lisent leurs fiches par la même fonction (`loadContent`).
    await expect(buildCombe({ [`lieux/${COMBE}/carte.json`]: map })).rejects.toThrow(
      /combe-veilleuse.*altitude: \d+ cases pour \d+ attendues/s,
    );
  });
});
