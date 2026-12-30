// Une scène fige l'heure, donc les passants; la rame en route finit d'arriver. Celui qui était sur le
// passage piéton dégage la voie, et reprend sa place quand l'heure repart.
// Ici une minute sur six; toutes les minutes dans `tests/longues/tramway-passants.longue.ts`.
import { beforeAll, describe, it } from 'vitest';
import { crowdStage, nobodyRunOver, RUSH } from './aides-passants';

let stage: Awaited<ReturnType<typeof crowdStage>>;
beforeAll(async () => {
  stage = await crowdStage();
}, 120_000);

describe('les passants pendant une scène', () => {
  it('aucune rame ne traverse un passant figé, et personne ne saute', () => {
    nobodyRunOver(
      stage,
      RUSH.filter((_, i) => i % 6 === 0),
    );
  }, 60_000);
});
