/**
 * Intentions du noyau (lot L2). Une intention est une demande ponctuelle d'un joueur, validée
 * par schéma à l'arrivée chez l'hôte; les commandes tenues (marche, action maintenue) passent par
 * `StepInput`. Chaque lot déclare les siennes dans son dossier (`*_INTENTS`), jamais ici.
 */
import * as v from 'valibot';
import { IdSchema, IntSchema, LabelSchema, TickSchema } from '../../donnees/schemas/communs';
import { GenderSchema, LookSchema } from '../../donnees/schemas/personnage';

export const CORE_INTENTS = [
  /**
   * Appui sur la touche d'action: le jeu choisit le geste selon la cible et l'outil en main.
   * `tick`: pas que l'écran du joueur montrait à l'appui (un geste minuté, comme le coup de
   * balancier de la draisine, se juge sur ce pas: `vehicules/pompe.ts`). `target`: la cible que cet
   * écran montrait (`null`: aucune), `verb`: ce qu'il en proposait (`offerKey`); l'hôte fait cela ou
   * refuse, jamais autre chose (`briques/appui.ts`). `verb` se compare, il ne s'affiche jamais.
   */
  v.strictObject({
    type: v.literal('act'),
    tick: v.exactOptional(TickSchema),
    target: v.exactOptional(v.nullable(IdSchema)),
    // Illisible, il ne vaut aucune proposition: l'appui est refusé, le reste du message (les
    // commandes du pas) n'est pas perdu avec lui.
    verb: v.exactOptional(v.fallback(LabelSchema, '?')),
  }),
  /** Case de la barre prise en main, `null`: ranger l'outil. */
  v.strictObject({
    type: v.literal('select_slot'),
    slot: v.nullable(v.pipe(IntSchema, v.minValue(0), v.maxValue(9))),
  }),
  /** Validation de l'éditeur de personnage; `gender` règle les accords (absent: inchangé). */
  v.strictObject({
    type: v.literal('set_look'),
    name: LabelSchema,
    look: LookSchema,
    gender: v.exactOptional(GenderSchema),
  }),
  /** « Débloquer mon personnage » (menu): replacé sur la case libre la plus proche reliée au quai. */
  v.strictObject({ type: v.literal('unstick') }),
] as const;
