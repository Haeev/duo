/**
 * Relevé du 30 décembre 2026: des gestes du bourg ne faisaient aucun bruit (filet, atelier,
 * basse-cour, courrier), ou seulement le tintement général (semer, arroser). Chacun a le sien.
 */
import { describe, expect, it } from 'vitest';
import { soundsForEvent } from '../src/audio/regles';
import { loadTables } from '../src/audio/table';
import type { GameEvent } from '../src/simulation/noyau/evenements';

const { events } = loadTables();
const heard = (event: GameEvent, local: 0 | 1): readonly string[] =>
  soundsForEvent(events, event, local).map((one) => one.sound);

const done = (clip: string): GameEvent => ({
  type: 'gesture_done',
  player: 0,
  clip,
  target: 'potager',
});

const alarm = (answer: 'set' | 'off' | 'sleep' | 'waits' | 'rings' | 'both'): GameEvent => ({
  type: 'alarm_set',
  player: 0,
  target: 'lit',
  answer,
  minutes: 300,
});

/** Ce que les deux joueurs entendent: `player` agit, l'autre l'entend placé et plus bas. */
const SHARED: readonly (readonly [string, GameEvent, readonly string[]])[] = [
  ['semer', done('sow'), ['geste-cueillette-sol']],
  ['arroser', done('water'), ['geste-arroser']],
  ['filet vide', { type: 'net_swung', player: 0, insect: null }, ['geste-filet']],
  ['filet plein', { type: 'net_swung', player: 0, insect: 'citron' }, ['geste-filet', 'ramasser']],
  [
    'coup de marteau',
    { type: 'craft_hit', player: 0, target: 'etabli', plan: 'chaise', progress: 0.5 },
    ['atelier-coup'],
  ],
  [
    'objet fabriqué',
    {
      type: 'crafted',
      player: 0,
      target: 'etabli',
      plan: 'chaise',
      item: 'chaise',
      first: true,
      together: false,
    },
    ['reussite'],
  ],
  [
    'tour de meule',
    { type: 'tool_sharpened', player: 0, item: 'hache', ratio: 0.5 },
    ['draisine-frein'],
  ],
  [
    'grain versé',
    { type: 'shelter_filled', player: 0, target: 'abri', rations: 3 },
    ['abri-grain'],
  ],
  [
    'œufs ramassés',
    { type: 'shelter_collected', player: 0, target: 'abri', count: 2 },
    ['ramasser'],
  ],
  [
    'caresse',
    { type: 'animal_petted', player: 0, target: 'abri', animal: 1, hearts: 1 },
    ['abri-caresse'],
  ],
  [
    'meuble rangé depuis le sac',
    {
      type: 'furniture_stowed',
      player: 0,
      housing: 'halte',
      item: 'chaise',
      prop: 'chaise',
      count: 1,
    },
    ['meuble-ranger'],
  ],
  ['manger', { type: 'ate', player: 0, item: 'pomme' }, ['geste-cueillette-main']],
  [
    'cadeau à un habitant',
    {
      type: 'villager_gift',
      villager: 'firmin',
      player: 0,
      item: 'pomme',
      taste: 'liked',
      points: 1,
    },
    ['poser'],
  ],
  [
    'outil amélioré',
    { type: 'tool_upgraded', player: 0, from: 'hache', to: 'hache-forgee' },
    ['reussite'],
  ],
  [
    'matériaux apportés au chantier',
    { type: 'room_supplied', player: 0, room: 'cuisine', item: 'planche', count: 4 },
    ['meuble-poser'],
  ],
  ['réveil remonté', alarm('set'), ['peche-moulinet']],
  ['réveil coupé', alarm('off'), ['poser']],
  ['réveil qui sonne pour un seul dormeur', alarm('rings'), ['reveil']],
  ['sac changé', { type: 'bag_changed', player: 0, bag: 'besace' }, ['meuble-ranger']],
  ['objet donné', { type: 'item_given', from: 0, to: 1, item: 'pomme', count: 1 }, ['poser']],
];

describe('gestes qui étaient muets', () => {
  it.each(SHARED)(
    '%s: les deux joueurs l’entendent, à la place de celui qui agit',
    (_, event, sounds) => {
      expect(heard(event, 0)).toEqual(sounds);
      expect(heard(event, 1)).toEqual(sounds);
      for (const one of soundsForEvent(events, event, 1))
        expect(one).toMatchObject({ actor: 0, own: false, placed: true });
    },
  );

  it('le courrier pris: une page, pour celui qui le lit', () => {
    const mail: GameEvent = { type: 'mail_taken', player: 0, place: 'aubrune', letters: ['une'] };
    expect(heard(mail, 0)).toEqual(['page']);
    expect(heard(mail, 1)).toEqual([]);
  });

  it('dormir sans réveil, ou attendre l’autre: rien', () => {
    expect(heard(alarm('sleep'), 0)).toEqual([]);
    expect(heard(alarm('waits'), 0)).toEqual([]);
    // Les deux au lit: la nuit passe, et c'est elle qui joue le réveil (`day_started`).
    expect(heard(alarm('both'), 0)).toEqual([]);
  });

  it('un geste sans son propre garde le tintement général', () => {
    expect(heard(done('geste-a-venir'), 0)).toEqual(['reussite']);
  });
});
