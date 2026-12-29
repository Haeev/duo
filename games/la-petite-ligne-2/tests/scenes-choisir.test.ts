// Brique « choisir » d'une scène à deux (cahier 6.3, revue du lot A, AR22): un rôle choisit, l'autre
// voit l'effet, une erreur fait seulement rire. Elle se déclare dans les données; les leviers
// d'Aubrune s'en servent, et la bonne combinaison ne se trouve qu'en se parlant.
import { describe, expect, it } from 'vitest';
import type { GameAction } from '../src/actions';
import { ContentError, type Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { createControls } from '../src/entrees/commandes';
import { sceneCardModel } from '../src/interface/histoire/modele';
import type { GameView } from '../src/session';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { act, contentWith, contextOf, newSim, wait } from './aides-l3';
import {
  AUBRUNE,
  aubruneContent,
  both,
  moveTo,
  playThrough,
  quietAubrune,
  reopen,
  sceneNow,
  seen,
} from './aides-scenes';

type Json = Record<string, unknown>;

/** Une scène factice ajoutée par les seules données, comme le ferait un auteur. */
function withChoice(edit?: (gesture: Json) => void): Content {
  const gesture: Json = {
    type: 'choose',
    options: [
      { label: 'Le fil rouge', says: { a: 'Rien.', b: 'Une poule passe.' } },
      { label: 'Le fil bleu' },
    ],
    answer: 1,
  };
  edit?.(gesture);
  return contentWith((files) => {
    files['lieux/essai-gare/scenes/fils.json'] = {
      schema: 1,
      id: 'fils',
      title: 'Les fils',
      together: false,
      roles: { a: 'Aux fils', b: 'À la fenêtre' },
      trigger: null,
      beats: [
        { do: 'await', parts: [{ role: 'a', hint: 'Choisis un fil.', done: [], gesture }] },
        { do: 'wait', seconds: 0.1 },
      ],
    };
  });
}

function choose(sim: Sim, player: PlayerIndex, option: number): void {
  act(sim, player, { type: 'scene_choose', option });
}

function noteFor(sim: Sim, player: PlayerIndex): string | null {
  return sceneCardModel(sim.world, sim.content, player)?.note ?? null;
}

describe('brique « choisir »', () => {
  function started(content = withChoice()): Sim {
    const sim = newSim(content);
    wait(sim, 0.2);
    const story = sim.world.common.story;
    if (story !== undefined) Object.assign(story, { scene: null, queue: [] });
    expect(queueScene(contextOf(sim), 'fils', 0, HOOKS)).toBe(true);
    return sim;
  }

  it('ajoutée par les données: une erreur se raconte à chacun son tour, la bonne réponse avance', () => {
    const sim = started();
    const mine = sceneCardModel(sim.world, sim.content, 0);
    expect(mine?.rows[0]?.gesture).toMatchObject({
      type: 'choose',
      options: ['Le fil rouge', 'Le fil bleu'],
    });
    // L'autre sait qu'un choix est en cours, pas ce qu'il propose.
    const theirs = sceneCardModel(sim.world, sim.content, 1);
    expect(theirs?.rows[0]?.gesture).toMatchObject({ type: 'choose', options: [] });
    choose(sim, 0, 0);
    expect(sceneNow(sim)?.beat).toBe(0);
    expect([noteFor(sim, 0), noteFor(sim, 1)]).toEqual(['Rien.', 'Une poule passe.']);
    // Le choix n'appartient qu'à son rôle, et un numéro sans option ne fait rien.
    choose(sim, 1, 1);
    choose(sim, 0, 3);
    expect(sceneNow(sim)?.beat).toBe(0);
    choose(sim, 0, 1);
    expect(sceneNow(sim)?.beat).toBe(1);
  });

  it('refuse au chargement une réponse absente ou une erreur sans effet', () => {
    expect(() => withChoice((g) => (g.answer = 2))).toThrow(ContentError);
    expect(() => withChoice((g) => (g.options = [{ label: 'A' }, { label: 'B' }]))).toThrow(
      ContentError,
    );
  });

  it('un choix parti pour un autre temps ne compte pas (AT04)', () => {
    const sim = started();
    act(sim, 0, { type: 'scene_choose', option: 1, at: { scene: 'fils', beat: 9 } });
    expect(sceneNow(sim)).toMatchObject({ id: 'fils', beat: 0 });
    expect(sceneNow(sim)?.gestures?.[0].tried).toBeUndefined();
  });

  it('les touches 1 à 4 choisissent, sans changer d’outil; hors d’un choix, elles gardent la barre', () => {
    const sim = started();
    const press = (player: PlayerIndex): unknown[] => {
      const sent: unknown[] = [];
      createControls({
        input: {
          isDown: () => false,
          wasPressed: (action: GameAction) => action === 'slot-2',
          pointer: { right: false, movementX: 0, wheel: 0 },
        } as never,
        view: {
          content: sim.content,
          world: () => sim.world,
          localIndex: () => player,
          send: (intent: unknown) => sent.push(intent),
        } as unknown as GameView,
      }).step();
      return sent;
    };
    expect(press(0)).toEqual([{ type: 'scene_choose', option: 1, at: { scene: 'fils', beat: 0 } }]);
    expect(press(1)).toEqual([{ type: 'select_slot', slot: 1 }]);
  });
});

describe('les leviers d’Aubrune', () => {
  const content = aubruneContent();
  const scene = content.places[AUBRUNE]?.scenes['les-leviers'];
  const choices = (scene?.beats ?? []).flatMap((b, i) =>
    b.do === 'await'
      ? b.parts.flatMap((p) =>
          p.gesture?.type === 'choose' ? [{ beat: i, gesture: p.gesture }] : [],
        )
      : [],
  );

  it('la cabine lit les étiquettes, le dehors connaît l’ordre: aucun des deux ne suffit', () => {
    expect(choices).toHaveLength(2);
    const [first, second] = choices;
    if (first === undefined || second === undefined || scene === undefined)
      throw new Error('choix');
    expect(first.gesture.answer).not.toBe(second.gesture.answer);
    const lines = (to: 'a' | 'b' | 'both'): string =>
      scene.beats
        .slice(0, second.beat)
        .flatMap((b) => (b.do === 'say' && b.to === to ? [b.text] : []))
        .join(' ');
    // L'ordre (« l'aiguille d'abord ») n'est dit qu'à qui est dehors, les étiquettes qu'à la cabine.
    expect(lines('b')).toMatch(/d'abord/);
    expect(`${lines('a')} ${lines('both')}`).not.toMatch(/d'abord|premier levier|deuxième/i);
    expect(lines('a')).toMatch(/AIG/);
    expect(`${lines('b')} ${lines('both')}`).not.toMatch(/AIG\.|S\.MA/);
  });

  it('se tromper ne coûte rien; menée par l’invité et reprise en plein choix, elle va au bout', () => {
    const sim = quietAubrune(content, 700, 3);
    both(sim, 'po');
    queueScene(contextOf(sim), 'les-leviers', 1, HOOKS);
    const first = choices[0];
    if (first === undefined) throw new Error('choix');
    playThrough(sim, 'les-leviers', { until: first.beat });
    moveTo(sim, 1, 'poste-cabine-leviers');
    for (let option = 0; option < first.gesture.options.length; option++) {
      if (option === first.gesture.answer) continue;
      choose(sim, 1, option);
      expect(sceneNow(sim)?.beat).toBe(first.beat);
      expect(noteFor(sim, 0)).not.toBeNull();
      expect(noteFor(sim, 0)).not.toBe(noteFor(sim, 1));
    }
    const back = reopen(sim);
    expect(sceneNow(back)).toMatchObject({ id: 'les-leviers', beat: first.beat, roleA: 1 });
    expect(playThrough(back, 'les-leviers')).toBe(true);
    expect(seen(back, 'les-leviers')).toBe(true);
  });
});
