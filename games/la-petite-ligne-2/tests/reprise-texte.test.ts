// `takenText` d'une ressource (gabarit « ressource »): une prise qui revient demain le dit dans la
// bulle. Exemplaire factice: le champ posé par le test paraît en jeu sans autre changement.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { createInterface } from '../src/interface/index';
import { promptModel } from '../src/interface/modeles';
import { aimOf } from '../src/simulation/briques/visee';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { installDom } from './aides-dom';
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

/** Le premier joueur ramasse; le second appuie pour de vrai: ce que son écran dit alors. */
function screenAfterPress(content: Content): string {
  const page = installDom();
  const sim = newSim(content);
  put(sim, 0, 12.5, 36.4, SOUTH);
  run(sim, 0.1);
  send(sim, 0, { type: 'act' });
  run(sim, 1.6);
  put(sim, 0, 2, 2, SOUTH);
  put(sim, 1, 12.5, 36.4, SOUTH);
  run(sim, 0.1);
  const listeners: ((event: GameEvent) => void)[] = [];
  const ui = createInterface({
    storage: null,
    root: page.body as unknown as HTMLElement,
    view: {
      content: sim.content,
      world: () => sim.world,
      localIndex: () => 1,
      // Sans bulle de visée: seul le refus de l'appui peut écrire le texte.
      aim: () => null,
      onEvent: (listener: (event: GameEvent) => void) => {
        listeners.push(listener);
        return () => undefined;
      },
    } as never,
    send: () => undefined,
    cameraYaw: () => 0,
    editorAtStart: false,
    veiled: () => false,
    gameMenu: {
      requestPause: () => undefined,
      openSettings: () => undefined,
      leave: () => undefined,
    },
  });
  ui.frame(0.1);
  const events = send(sim, 1, { type: 'act' });
  expect(events).toContainEqual(
    expect.objectContaining({ type: 'refused', player: 1, reason: 'not-yet-back' }),
  );
  for (const event of events) for (const listener of listeners) listener(event);
  ui.frame(0.1);
  const why = page.body.querySelector('.prompt__why')?.textContent ?? '';
  ui.dispose();
  return why;
}

describe('texte d’une ressource prise, à l’appui', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('dit celui de la fiche au second joueur, comme la bulle', () => {
    expect(screenAfterPress(withText('La suite demain'))).toBe('La suite demain');
  });

  it('reste « Pas encore repoussé » sans champ', () => {
    expect(screenAfterPress(gameContent())).toBe('Pas encore repoussé');
  });
});
