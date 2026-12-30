// Garde de l'ADR 0028: Aubrune n'a pas d'étage, le relief en étages ne la change pas.
// `LPL2_EMPREINTE=<fichier>` écrit l'empreinte de ses tuiles, pour la comparer d'un commit à l'autre.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fabriquer } from '../../outils/lieu/chaine';
import { chargerContexte, dossierLieu, dossierPlan, lirePlan } from '../../outils/lieu/source';
import { decodeTerrain } from '../../src/donnees/carte';
import type { MapDef } from '../../src/donnees/schemas/lieu';
import { wallTest } from '../../src/donnees/seuils';
import { LANDMARK_LOOKS } from '../../src/rendu/lieu/reglages-files';
import { sceneFingerprint } from './aides-empreinte';
import { buildAubrune } from './tuiles-aubrune';

const AUBRUNE = 'aubrune';

/**
 * L'emprise déclarée des coteaux (`slope` du repère, `LANDMARK_LOOKS`): leur crête (m) au point (x, y),
 * 0 hors de sa portée, derrière lui, ou sur une nature de sol qu'il ne soulève pas.
 */
function hillTest(map: MapDef): (x: number, y: number) => number {
  const cells = decodeTerrain(map);
  const nature = (x: number, y: number): string =>
    map.terrain?.legend[cells?.[Math.floor(y) * map.width + Math.floor(x)] ?? -1] ?? '';
  const hills = Object.values(map.landmarks ?? {}).flatMap((mark) => {
    const slope = LANDMARK_LOOKS[mark.kind ?? '']?.slope;
    return slope === undefined ? [] : [{ mark, slope }];
  });
  return (x, y) =>
    Math.max(
      0,
      ...hills
        .filter(({ mark, slope }) => {
          const [dx, dy] = [x - mark.x, y - mark.y];
          return Math.hypot(dx, dy) < slope.reach && slope.over.includes(nature(x, y));
        })
        .map(({ mark, slope }) => {
          // La crête baisse en s'éloignant de l'ouvrage, et s'éteint derrière lui.
          const [dx, dy] = [x - mark.x, y - mark.y];
          const front = dx * slope.toward[0] + dy * slope.toward[1];
          const side = Math.min(1, Math.max(0, 1 + front / slope.behind));
          return slope.height * (1 - Math.hypot(dx, dy) / slope.reach) * side;
        }),
    );
}

describe('Aubrune sans étage', () => {
  it('sa carte fabriquée est celle du jeu, octet pour octet, sans altitude ni marche', async () => {
    expect(existsSync(path.join(dossierPlan(AUBRUNE), 'dehors', 'etages.json'))).toBe(false);
    const made = await fabriquer(lirePlan(dossierPlan(AUBRUNE)), chargerContexte(AUBRUNE));
    const text = made.fichiers.get('carte.json') ?? '';
    expect(text === readFileSync(path.join(dossierLieu(AUBRUNE), 'carte.json'), 'utf8')).toBe(true);
    const map = JSON.parse(text) as {
      terrain: { legend: string[] };
      graph: { edges: { kind: string }[] };
    };
    expect(map).not.toHaveProperty('altitude');
    expect(map.terrain.legend).not.toContain('talus');
    expect(map.terrain.legend).not.toContain('escalier');
    expect(map.graph.edges.some((e) => e.kind === 'escalier')).toBe(false);
  });

  it('ses tuiles se construisent toutes au ras du plan de la simulation', async () => {
    const { place, stats } = await buildAubrune();
    const made = sceneFingerprint(place.root);
    expect(made.meshes).toBeGreaterThan(100);
    const { map } = place;
    const isWall = wallTest(map);
    const onHill = hillTest(map);
    let highest = 0;
    let crest = 0;
    const strays: string[] = [];
    for (let y = 0.5; y < map.height; y += 1)
      for (let x = 0.5; x < map.width; x += 1) {
        const height = Math.abs(place.heightAt(x, y));
        const walkable = !isWall(Math.floor(x), Math.floor(y));
        if (walkable) highest = Math.max(highest, height);
        if (height < 2) continue;
        const top = onHill(x, y);
        crest = Math.max(crest, top);
        if (walkable || height >= top + 2)
          strays.push(
            `(${String(x)}; ${String(y)}): ${height.toFixed(2)} m${walkable ? ', praticable' : ''}`,
          );
      }
    // Relief fin seul: aucun profil ne dépasse 2 m (`relief.ts`, `check`).
    expect(highest, 'sol où l’on marche').toBeLessThan(2);
    // Plus haut, il n'y a que le coteau du tunnel, là où sa fiche le dresse et où l'on ne va pas.
    expect(strays, 'cases à plus de 2 m hors du coteau').toEqual([]);
    expect(crest, 'le coteau est bien là').toBeGreaterThan(0);
    const file = process.env.LPL2_EMPREINTE;
    if (file !== undefined && file !== '') {
      const carte = readFileSync(path.join(dossierLieu(AUBRUNE), 'carte.json'));
      const { triangles, calls } = stats;
      const sheet = {
        carte: createHash('sha256').update(carte).digest('hex'),
        ...made,
        triangles,
        calls,
      };
      writeFileSync(file, `${JSON.stringify(sheet, null, 1)}\n`);
    }
  });
});
