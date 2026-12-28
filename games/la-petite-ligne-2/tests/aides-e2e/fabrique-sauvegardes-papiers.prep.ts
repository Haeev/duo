// Fabrique les sauvegardes de départ du parcours « Rapprochements »
// (`tests/e2e/rapprochements.spec.ts`). Hautefonte n'est pas livrée: le lieu est assemblé en
// mémoire, comme dans les tests.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, it } from 'vitest';
import type { Content } from '../../src/donnees/charger';
import type { WorldState } from '../../src/etat/monde';
import { openHautefonte } from '../aides-hautefonte';
import { act, wait } from '../aides-l3';
import {
  bothSeated,
  CASE,
  caseDef,
  caseOpen,
  choose,
  DESK_503,
  DESK_511,
  goToDesk,
  siegeWith,
  solve,
  viewOf,
} from '../aides-rapprochements';
import { FIXTURES } from './serveur';

const version = (
  JSON.parse(readFileSync(join(import.meta.dirname, '../../package.json'), 'utf8')) as {
    version: string;
  }
).version;

function write(name: string, world: WorldState): void {
  mkdirSync(FIXTURES, { recursive: true });
  const save = {
    slot: 1,
    label: 'Rapprochements',
    dataSchema: world.schema,
    gameVersion: version,
    moment: 'jour',
    savedAt: new Date().toISOString(),
    data: JSON.stringify(world),
  };
  writeFileSync(join(FIXTURES, `${name}.json`), JSON.stringify(save));
}

let content: Content;
beforeAll(async () => {
  content = await openHautefonte();
}, 30_000);

it('fabrique « papiers-lecon »: chacun d’un côté de la table du 503', () => {
  const sim = siegeWith(content, { 'hautefonte.acte1.prudence-paie': 'fait' });
  wait(sim, 1);
  goToDesk(sim, 0, DESK_503);
  goToDesk(sim, 1, DESK_503);
  write('papiers-lecon', sim.world);
});

it('fabrique « papiers-dossier »: chacun devant son pupitre, rien d’ouvert', () => {
  const sim = caseOpen(content);
  goToDesk(sim, 0, DESK_511);
  goToDesk(sim, 1, DESK_503);
  write('papiers-dossier', sim.world);
});

it('fabrique « papiers-fin »: cinq rapprochements sur six, le dernier choisi et validé', () => {
  const sim = bothSeated(content);
  for (const link of caseDef(content, CASE).links.slice(0, 5)) solve(sim, CASE, link.id);
  wait(sim, 3);
  const pick = (player: 0 | 1, piece: string, field: string): void => {
    choose(
      () => viewOf(sim, player),
      (intent) => act(sim, player, intent),
      { piece, field },
    );
  };
  pick(0, 'liste-du-directeur', 'cote-17');
  act(sim, 0, { type: 'archive_confirm' });
  // L'invité a la fiche sous les yeux; il lui reste à choisir son détail.
  pick(1, 'fiche-de-la-cote-17', 'titre');
  write('papiers-fin', sim.world);
});
