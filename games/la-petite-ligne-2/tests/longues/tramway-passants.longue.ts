// L'heure figée à chaque minute de pointe du matin et du soir: la rame qui finit d'arriver ne traverse
// aucun passant (`tests/tramway-passants.test.ts` en joue une sur six).
//   pnpm test:longues tramway-passants
import { it } from 'vitest';
import { crowdStage, nobodyRunOver, RUSH } from '../aides-passants';

it('aucune rame ne traverse un passant figé, à toutes les minutes de pointe', async () => {
  nobodyRunOver(await crowdStage(), RUSH);
});
