/** Événements des dialogues (lot L3). */
import * as v from 'valibot';
import { IdSchema, PlayerIndexSchema } from '../../donnees/schemas/communs';

export const DIALOGUE_EVENTS = [
  v.strictObject({
    type: v.literal('talk_started'),
    player: PlayerIndexSchema,
    villager: IdSchema,
    dialogue: IdSchema,
  }),
  /**
   * `farewell`: l'habitant y met fin; `train`, sa rame l'attend (`life.farewell`); `foot`, il rentre
   * à pied (`life.leavesOnFoot`). Un joueur tout proche, ou qui lui parle pendant qu'il part, le reçoit
   * aussi, sans conversation ouverte.
   */
  v.strictObject({
    type: v.literal('talk_ended'),
    player: PlayerIndexSchema,
    villager: IdSchema,
    farewell: v.exactOptional(v.picklist(['train', 'foot'])),
  }),
  /**
   * Une page s'affiche (réplique ou choix): le babil de `speaker` part chez les deux joueurs, le
   * texte se lit dans les données au nœud `node` (`talkView`).
   */
  v.strictObject({
    type: v.literal('talk_page'),
    player: PlayerIndexSchema,
    villager: IdSchema,
    node: IdSchema,
    speaker: IdSchema,
  }),
] as const;
