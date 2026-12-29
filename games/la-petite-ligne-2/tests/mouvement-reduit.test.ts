// « Mouvement réduit » arrive jusqu'au rendu 3D (audit d'Aubrune, C66): réglage de Duo, de
// l'ordinateur ou du carnet, lu au lancement. Le réglage à chaud attend le lot du rendu.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { motionReduced } from '../src/plateforme/reglages-machine';

const MAIN = readFileSync(join(import.meta.dirname, '../src/main.ts'), 'utf8');

describe('mouvement réduit', () => {
  it('vaut dès que Duo, le système ou le carnet le demande', () => {
    expect(motionReduced({ duo: false, system: false, carnet: false })).toBe(false);
    expect(motionReduced({ duo: true, system: false, carnet: false })).toBe(true);
    expect(motionReduced({ duo: false, system: true, carnet: false })).toBe(true);
    expect(motionReduced({ duo: false, system: false, carnet: true })).toBe(true);
  });

  // `main.ts` ne se lance pas dans Node et le rendu ne montre pas cette option: on lit l'appel.
  it.each(['createRenderer({', 'createGameObjectViewer('])('%s la reçoit dans main.ts', (call) => {
    const at = MAIN.indexOf(` = ${call}`);
    expect(at).toBeGreaterThan(0);
    const options = MAIN.slice(at, MAIN.indexOf(');', at));
    expect(options).toMatch(/[{\s]reducedMotion[,\s]/);
  });
});
