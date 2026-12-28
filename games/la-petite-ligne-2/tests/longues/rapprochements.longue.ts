// Les parties d'archives entières, sans rien sauter: chaque attente d'indice pas à pas, et les milliers
// d'essais du robot tous joués par les gestes. La suite rapide en garde les mêmes assertions.
import { beforeAll, describe, it } from 'vitest';
import type { Content } from '../../src/donnees/charger';
import { openHautefonte } from '../aides-hautefonte';
import { wait } from '../aides-l3';
import { hintsHideTheOther, hintsToTheEnd, robotTriesAll } from '../aides-parties-rapprochements';

let content: Content;
beforeAll(async () => {
  content = await openHautefonte();
}, 30_000);

describe('le dossier de la cote 17, joué en entier', () => {
  it('par les seuls indices, toutes les attentes jouées', () => {
    hintsToTheEnd(content, wait);
  });

  it('par un robot qui essaie vraiment tout', () => {
    robotTriesAll(content, 1);
  });

  it('sans qu’un indice trahisse l’autre pupitre', () => {
    hintsHideTheOther(content, wait);
  });
});
