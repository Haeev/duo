// Garde de l'ADR 0028: Aubrune n'a pas d'étage, le relief en étages ne la change pas.
// `LPL2_EMPREINTE=<fichier>` écrit l'empreinte de ses tuiles, pour la comparer d'un commit à l'autre.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fabriquer } from '../../outils/lieu/chaine';
import { chargerContexte, dossierLieu, dossierPlan, lirePlan } from '../../outils/lieu/source';
import { sceneFingerprint } from './aides-empreinte';
import { buildAubrune } from './tuiles-aubrune';

const AUBRUNE = 'aubrune';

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
    let highest = 0;
    for (let y = 0.5; y < map.height; y += 1)
      for (let x = 0.5; x < map.width; x += 1)
        highest = Math.max(highest, Math.abs(place.heightAt(x, y)));
    // Relief fin seul: aucun profil ne dépasse 2 m (`relief.ts`, `check`).
    expect(highest).toBeLessThan(2);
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
