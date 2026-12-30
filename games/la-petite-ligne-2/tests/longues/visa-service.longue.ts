// Le premier service du midi à la brasserie, joué par deux robots jusqu'à son heure de fin: le visa, les
// pourboires et la recette tombent (`tests/visa-brasserie.test.ts` en compte trois d'avance et ferme au sixième).
//   pnpm test:longues visa-service
import { expect, it } from 'vitest';
import { isKnown } from '../../src/simulation/cuisine/recettes';
import { converse, openHautefonte, passed, read } from '../aides-hautefonte';
import { brasserieAt, takeAprons } from '../aides-midi';
import { playService, standAt } from '../aides-service';

it('le service entier donne le visa, les pourboires et la recette', async () => {
  const content = await openHautefonte();
  const sim = brasserieAt(content, 720, { briefed: false });
  standAt(sim, 0, 'brasserie-comptoir');
  converse(sim, 0, '');
  const money = sim.world.players.map((p) => p.money);
  takeAprons(sim);
  const end = playService(sim).events.find((e) => e.type === 'service_ended');
  if (end?.type !== 'service_ended') throw new Error('service sans fin');
  expect(end.served).toBeGreaterThanOrEqual(6);
  read(sim, () => passed(sim.world).includes('visa-brasserie'));
  const recipe = content.recipes['sandre-meuniere'];
  if (recipe === undefined) throw new Error('recette absente');
  expect(isKnown(sim.world, recipe)).toBe(true);
  expect(sim.world.players.map((p) => p.money)).toEqual(
    money.map((m, i) => m + (end.shares[i] ?? 0)),
  );
});
