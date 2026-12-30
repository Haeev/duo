/**
 * Petites demandes d'habitants (plan de fin d'Aubrune, ligne 3.5). Deux sortes de fichiers par
 * lieu, tous deux facultatifs: `lieux/<lieu>/demandes.json` (les règles du tirage et les
 * répliques communes) et `lieux/<lieu>/demandes/<id>.json` (une demande: qui, quel objet, quelle
 * récompense, ce que dit l'habitant). Moteur: `src/simulation/demandes/`; le dialogue de chaque
 * demande est fabriqué au chargement (`src/donnees/demandes.ts`), aucune ligne de moteur par demande.
 */
import * as v from 'valibot';
import {
  CentsSchema,
  CountSchema,
  FileVersionSchema,
  IdSchema,
  IntSchema,
  ItemIdSchema,
  LabelSchema,
  TextSchema,
} from './communs';
import { EMOTES } from './dialogue';
import { ConditionSchema } from './regles';

const Probability = v.pipe(v.number(), v.minValue(0), v.maxValue(1));
const Why = v.pipe(v.string(), v.minLength(1), v.maxLength(1200));

/** Règles du tirage d'un lieu (`demandes.json`): tout ce qui s'équilibre est ici, pas dans le code. */
export const RequestSettingsSchema = v.strictObject({
  schema: FileVersionSchema,
  /** Chance (0 à 1) qu'un jour donné porte une demande: jamais plus d'une par jour. */
  chance: Probability,
  /** Premier jour de jeu qui peut porter une demande (le temps de s'installer). */
  firstDay: v.pipe(IntSchema, v.minValue(1), v.maxValue(100)),
  /** Jours d'écart minimum entre deux demandes du même habitant (2: jamais deux jours de suite). */
  villagerGapDays: v.pipe(IntSchema, v.minValue(2), v.maxValue(30)),
  /** Jours avant qu'une même demande puisse ressortir, honorée ou non. */
  repeatAfterDays: v.pipe(IntSchema, v.minValue(2), v.maxValue(200)),
  /**
   * Priorité du dialogue de la demande: au-dessus du quotidien, sous les dialogues d'histoire
   * (une réplique d'histoire de l'habitant passe donc toujours avant). Au moins 10 pour que la
   * bulle « a quelque chose pour toi » s'affiche.
   */
  priority: v.pipe(IntSchema, v.minValue(10), v.maxValue(29)),
  /** Plafonds de récompense: contrôlés sur chaque fiche (l'économie du bourg ne s'emballe pas). */
  maxMoneyCents: CentsSchema,
  maxBond: v.pipe(IntSchema, v.minValue(1), v.maxValue(100)),
  /** Texte du bouton qui remet l'objet, et de celui qui remet à plus tard (communs, 40 caractères). */
  giveText: LabelSchema,
  laterText: LabelSchema,
  /** Réponse de l'habitant au second, quand les deux remettent l'objet en même temps. */
  givenText: TextSchema,
  /** Suite de `givenText`, dite seulement à qui a l'objet sur lui (« garde-le »). */
  keepText: TextSchema,
  pourquoi: v.exactOptional(Why),
});
export type RequestSettingsDef = v.InferOutput<typeof RequestSettingsSchema>;

/** Récompense: de l'argent, des objets, ou les deux, et toujours un peu de lien. */
export const RequestRewardSchema = v.strictObject({
  money: v.pipe(CentsSchema, v.minValue(0)),
  items: v.pipe(
    v.array(
      v.strictObject({
        item: ItemIdSchema,
        count: v.pipe(CountSchema, v.minValue(1), v.maxValue(9)),
      }),
    ),
    v.maxLength(2),
  ),
  /** Points d'amitié avec l'habitant (100 points font un cœur). */
  bond: v.pipe(IntSchema, v.minValue(1), v.maxValue(100)),
});
export type RequestRewardDef = v.InferOutput<typeof RequestRewardSchema>;

export const RequestSchema = v.strictObject({
  schema: FileVersionSchema,
  /** Unique dans le lieu (c'est aussi le nom du fichier). */
  id: IdSchema,
  /** L'habitant du lieu qui demande. */
  villager: IdSchema,
  /** Titre court, pour le carnet et les rapports. */
  title: LabelSchema,
  /** L'objet demandé, remis en main propre, et en quelle quantité. */
  item: ItemIdSchema,
  count: v.pipe(CountSchema, v.minValue(1), v.maxValue(9)),
  /**
   * Quand elle peut sortir (toutes vraies): saison (`season_is`), fait d'histoire. Le validateur
   * vérifie que l'objet s'obtient bien dans toutes les saisons permises et que la condition qui
   * ouvre sa source (boutique à déverrouiller) est reprise ici.
   */
  when: v.array(ConditionSchema),
  /** Une à deux répliques de l'habitant, 150 caractères au plus chacune (nom et détail du bourg). */
  ask: v.pipe(v.array(TextSchema), v.minLength(1), v.maxLength(2)),
  emote: v.nullable(v.picklist(EMOTES)),
  /** Réplique de remerciement, dite quand l'objet est remis. */
  thanks: TextSchema,
  /** Réponse au second quand l'autre vient de la remettre; absent: `givenText` des réglages. */
  given: v.exactOptional(TextSchema),
  /** Suite de `given` pour qui a l'objet sur lui; avec `given` seul, il n'entend rien de plus. */
  keep: v.exactOptional(TextSchema),
  reward: RequestRewardSchema,
  /** Pourquoi cet habitant, pourquoi cet objet (obligatoire: une demande sans raison est retirée). */
  pourquoi: Why,
});
export type RequestDef = v.InferOutput<typeof RequestSchema>;
