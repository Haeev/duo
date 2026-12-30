// Garde de l'ADR 0028: Aubrune n'a pas d'étage, le relief en étages ne la change pas.
// Sa marche et ses maillages se comparent d'une version à l'autre à la demande
// (`outils/comparer-sans-etages.sh`).
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fabriquer } from '../../outils/lieu/chaine';
import { chargerContexte, dossierLieu, dossierPlan, lirePlan } from '../../outils/lieu/source';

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
});
