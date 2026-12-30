// Le plafond de 400 compte les meubles dont l'état voyage et se sauvegarde, pas ceux qui n'ont rien
// à retenir: une ardoise à lire a une brique mais aucun état (tranche de réseau, décembre).
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { PLACE_BRICK_OBJECTS_MAX } from '../src/donnees/schemas/lieu';
import { validateContent } from '../src/donnees/valider';
import { initialBrickStates } from '../src/etat/briques';
import { gameContent } from './aides';

const content = gameContent();
const HALTE = 'essai-halte';

/** Un meuble des fiches qui a des briques, avec ou sans état de départ. */
function pick(stateful: boolean): string {
  const found = Object.values(content.props).find(
    ({ bricks }) =>
      bricks.length > 0 && Object.keys(initialBrickStates(bricks)).length > 0 === stateful,
  );
  if (found === undefined) throw new Error('aucun meuble de ce genre');
  return found.id;
}

/** Ce que le validateur dit du nombre de meubles, pour la halte d'essai ainsi meublée. */
function told(stateful: number, bare: number): string[] {
  const place = content.places[HALTE];
  if (place === undefined) throw new Error(HALTE);
  const row = (type: string, count: number) =>
    Array.from({ length: count }, (_, i) => ({
      ...{ id: `${type}-essai-${String(i)}`, type, x: 1, y: 1, rotation: 0 as const },
    }));
  const objects = [...row(pick(true), stateful), ...row(pick(false), bare)];
  const map = { ...place.map, objects };
  const filled: Content = {
    ...content,
    places: { ...content.places, [HALTE]: { ...place, map } },
  };
  return validateContent(filled).filter((line) => line.includes('meubles à '));
}

describe('meubles à état d’un lieu', () => {
  it('400 et des ardoises sans état: acceptés', () => {
    expect(told(PLACE_BRICK_OBJECTS_MAX, 60)).toEqual([]);
  });

  it('401: refusés, avec le compte', () => {
    expect(told(PLACE_BRICK_OBJECTS_MAX + 1, 60)).toEqual([
      expect.stringContaining('401 meubles à état, 400 au plus'),
    ]);
  });
});
