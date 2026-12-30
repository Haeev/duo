// Le relevé que lit la mesure de densité (`dessiner_plan.py`, section 13) est celui du jeu d'aujourd'hui:
// une vitrine changée, une chaise déplacée, et il faut le refaire (`pnpm densite:vivante`).
import { expect, it } from 'vitest';
import { releverVivant } from '../outils/densite-vivante';

const RELEVE = '../../../docs/jeux/jeu-1/refonte/hautefonte/plan/vivant-densite.json';

it('vitrines vues et clients en terrasse: le relevé versionné est à jour', async () => {
  const vivant = await releverVivant();
  expect(vivant.vitrines.length).toBeGreaterThan(20);
  expect(vivant.clients['735']?.length).toBeGreaterThan(vivant.clients['495']?.length ?? 0);
  await expect(`${JSON.stringify(vivant, null, 1)}\n`).toMatchFileSnapshot(RELEVE);
});
