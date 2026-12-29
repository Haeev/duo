// `takenText` d'une ressource (gabarit « ressource »): une prise qui revient demain le dit dans la
// bulle. Exemplaire factice: le champ posé par le test paraît en jeu sans autre changement.
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { promptModel } from '../src/interface/modeles';
import { aimOf } from '../src/simulation/briques/visee';
import { contentWith } from './aides-l3';
import { gameContent, newSim } from './aides';
import { put, run, send, SOUTH } from './aides-noyau';

const withText = (takenText: string): Content =>
  contentWith((files) => {
    const sheet = files['commun/ressources/caillou.json'] as Record<string, unknown>;
    sheet.takenText = takenText;
  });

/** La bulle devant le caillou de la gare d'essai, une fois ramassé. */
function refusalAfterPick(content: Content): string | null {
  const sim = newSim(content);
  put(sim, 0, 12.5, 36.4, SOUTH);
  run(sim, 0.1);
  send(sim, 0, { type: 'act' });
  run(sim, 1.6);
  const model = promptModel(sim.content, sim.world, 0, aimOf(sim, 0), { act: 'E', board: 'E' });
  return model?.kind === 'act' ? model.refusal : null;
}

describe('texte d’une ressource prise', () => {
  it('se lit dans la bulle quand la fiche en donne un', () => {
    expect(refusalAfterPick(withText('La suite demain'))).toBe('La suite demain');
  });

  it('reste « Pas encore repoussé » sans champ', () => {
    expect(refusalAfterPick(gameContent())).toBe('Pas encore repoussé');
  });

  it('est refusé au-delà de 40 signes', () => {
    expect(() => withText('x'.repeat(41))).toThrow(/takenText/);
  });
});
