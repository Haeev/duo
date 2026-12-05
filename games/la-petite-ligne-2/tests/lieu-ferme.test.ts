// Un lieu fermé (`open: false` dans `lieu.json`) est chargé mais reste hors du jeu: le départ
// vers lui se comporte comme s'il n'existait pas (écran « À suivre »); le même lieu ouvert est
// atteignable. Le lieu d'essai est la halte, reliée à la gare d'essai.
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { STORY } from '../src/simulation/quetes/reglages';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { boardRefusal, placeIsOpen } from '../src/simulation/voyage';
import { contentWith, contextOf, newSim, wait } from './aides-l3';

type Json = Record<string, unknown>;
const FROM = 'essai-gare';
const TO = 'essai-halte';
const ending = { id: 'a-suivre', title: 'À suivre', lines: ['Le train repart.'] };

function contentFor(open: boolean | undefined): Content {
  return contentWith((files) => {
    if (open !== undefined) (files[`lieux/${TO}/lieu.json`] as Json).open = open;
    files[`lieux/${FROM}/scenes/depart.json`] = {
      schema: 1,
      id: 'depart',
      title: 'Départ',
      together: false,
      roles: { a: 'Au levier', b: 'Au quai' },
      trigger: null,
      beats: [
        { do: 'effects', effects: [{ type: 'travel_to', place: TO, ending }] },
        { do: 'wait', seconds: 0.5 },
      ],
    };
  });
}

function departFromScene(content: Content): ReturnType<typeof wait> {
  const sim = newSim(content);
  wait(sim, 0.2);
  const story = sim.world.common.story;
  if (story !== undefined) {
    story.scene = null;
    story.queue = [];
  }
  expect(queueScene(contextOf(sim), 'depart', 0, HOOKS)).toBe(true);
  return wait(sim, 0.9 + STORY.departureDelaySeconds + 1);
}

describe('lieu fermé', () => {
  it('fermé: chargé, mais le départ vers lui montre l’écran « À suivre »', () => {
    const content = contentFor(false);
    expect(content.places[TO]).toBeDefined();
    expect(placeIsOpen(content, TO)).toBe(false);
    const events = departFromScene(content);
    expect(events).toContainEqual({ type: 'chapter_ended', place: FROM, ending: 'a-suivre' });
    expect(events.some((e) => e.type === 'train_departed')).toBe(false);
  });

  it('fermé: le quai ne propose pas la ligne', () => {
    const sim = newSim(contentFor(false));
    expect(boardRefusal(contextOf(sim), 0, TO)).toBe('no-line');
  });

  it('ouvert (ou sans champ): le même départ devient réel', () => {
    for (const open of [true, undefined]) {
      const content = contentFor(open);
      expect(placeIsOpen(content, TO)).toBe(true);
      const events = departFromScene(content);
      expect(events.some((e) => e.type === 'train_departed')).toBe(true);
      expect(events.some((e) => e.type === 'chapter_ended')).toBe(false);
    }
  });

  it('le champ est validé: un texte à la place du booléen est refusé', () => {
    expect(() =>
      contentWith((files) => {
        (files[`lieux/${TO}/lieu.json`] as Json).open = 'non';
      }),
    ).toThrow();
  });
});
