/**
 * `donnees/lieux/<lieu>/commerces/<id>.json`: un commerçant vend sa liste et ne rachète que ce
 * qui touche à son métier, à son prix (réponse 34, cahier 4.6). Prix en centimes d'euro, multiples
 * de 10 (tout prix affiché tombe sur 0,10 €). Moteur: `src/simulation/commerces/`.
 */
import * as v from 'valibot';
import {
  CentsSchema,
  FileVersionSchema,
  FiniteSchema,
  IdSchema,
  IntSchema,
  ItemIdSchema,
  LabelSchema,
  TextSchema,
} from './communs';
import { ITEM_FAMILIES } from './objets';
import { ConditionSchema, FactKeySchema } from './regles';
import { SeasonSchema, WeekdaySchema } from './temps';

/** Prix en centimes, multiple de 10 centimes, 0,10 € au moins. */
const Price = v.pipe(
  CentsSchema,
  v.minValue(10),
  v.multipleOf(10, 'prix: multiple de 10 centimes'),
);
const MinuteOfDay = v.pipe(IntSchema, v.minValue(0), v.maxValue(1440));

/**
 * Qui paie un article: `purse` sa bourse (par défaut); `purse-or-chest` la bourse ou, au choix,
 * le coffre commun (un meuble); `household` le coffre commun, complété par la bourse (pièces de
 * la maison, cuisine, salle d'eau, établi: cahier 4.6).
 */
export const PAYMENTS = ['purse', 'purse-or-chest', 'household'] as const;
export type Payment = (typeof PAYMENTS)[number];

export const ShopSellSchema = v.strictObject({
  item: ItemIdSchema,
  price: Price,
  /** Exemplaires disponibles par réassort, ou `null` (sans limite). */
  dailyStock: v.nullable(v.pipe(IntSchema, v.minValue(1), v.maxValue(999))),
  /** Jours entre deux réassorts (1: chaque matin). Absent: 1. */
  restockDays: v.exactOptional(v.pipe(IntSchema, v.minValue(1), v.maxValue(28))),
  /** Part de chaque joueur dans un réassort: l'autre a toujours la sienne. Absente: pas de part. */
  perPlayer: v.exactOptional(v.pipe(IntSchema, v.minValue(1), v.maxValue(99))),
  /** L'article n'apparaît qu'une fois la condition vraie pour ce joueur (fait d'histoire, amitié). */
  unlock: v.exactOptional(ConditionSchema),
  payment: v.exactOptional(v.picklist(PAYMENTS)),
});
export type ShopSell = v.InferOutput<typeof ShopSellSchema>;

/**
 * Une ligne du rayon tournant: un article qui peut paraître au rayon du jour, s'il est de la
 * saison et du jour de la semaine (listes absentes: toujours). Sans paiement au coffre commun:
 * le rayon tournant ne vend que des petites choses, de la bourse.
 */
export const RotatingLineSchema = v.strictObject({
  item: ItemIdSchema,
  price: Price,
  /** Exemplaires du jour, ou `null` (sans limite). */
  dailyStock: v.nullable(v.pipe(IntSchema, v.minValue(1), v.maxValue(99))),
  seasons: v.exactOptional(v.pipe(v.array(SeasonSchema), v.minLength(1), v.maxLength(4))),
  weekdays: v.exactOptional(v.pipe(v.array(WeekdaySchema), v.minLength(1), v.maxLength(7))),
});
export type RotatingLine = v.InferOutput<typeof RotatingLineSchema>;

/**
 * Rayon tournant (règle: `docs/jeux/jeu-1/refonte/draisine-et-rayon.md`): chaque jour, `count`
 * articles de `lines` (ceux de la saison et du jour), tirés de la graine de la partie et du jour.
 * Le chargement refuse un rayon qui pourrait être vide ou enfermer un objet indispensable.
 */
export const RotatingShelfSchema = v.strictObject({
  /** Nom du rayon, montré sur ses articles (« L'étal de saison »). */
  name: LabelSchema,
  /** Pourquoi ce commerçant vend ces choses-là (règle « cohérence du monde »). Ignoré du moteur. */
  pourquoi: TextSchema,
  /** Articles montrés chaque jour. */
  count: v.pipe(IntSchema, v.minValue(1), v.maxValue(4)),
  lines: v.pipe(v.array(RotatingLineSchema), v.minLength(1), v.maxLength(16)),
});
export type RotatingShelf = v.InferOutput<typeof RotatingShelfSchema>;

/**
 * Pièce de tenue en vente (brique « vendre une tenue »): une pièce du catalogue des personnages
 * étiquetée `a-gagner`. L'achat, payé de la bourse, l'ajoute à la garde-robe de l'acheteur seul
 * (cahier 2.1: les tenues sont à chacun); déjà à lui, elle ne se rachète pas. Sans stock.
 */
export const ShopPieceSchema = v.strictObject({
  piece: IdSchema,
  price: Price,
  /** La pièce n'apparaît qu'une fois la condition vraie pour ce joueur (fait d'histoire, amitié). */
  unlock: v.exactOptional(ConditionSchema),
});
export type ShopPiece = v.InferOutput<typeof ShopPieceSchema>;

/** Le commerçant ne rachète cette ligne qu'une fois la condition vraie pour ce joueur (fait d'histoire, amitié). */
const BuyUnlock = { unlock: v.exactOptional(ConditionSchema) } as const;

/** Rachats: par objet précis (prix, ou coefficient du prix de sa famille ici) ou par famille. */
export const ShopBuySchema = v.union([
  v.strictObject({ item: ItemIdSchema, price: Price, ...BuyUnlock }),
  /** Coefficient du prix de la famille de l'objet dans ce même commerce (ligne `family` requise). */
  v.strictObject({
    item: ItemIdSchema,
    factor: v.pipe(FiniteSchema, v.minValue(0.1), v.maxValue(5)),
    ...BuyUnlock,
  }),
  v.strictObject({ family: v.picklist(ITEM_FAMILIES), price: Price, ...BuyUnlock }),
]);
export type ShopBuy = v.InferOutput<typeof ShopBuySchema>;

export const ShopSchema = v.strictObject({
  schema: FileVersionSchema,
  id: IdSchema,
  name: LabelSchema,
  /** L'habitant qui tient le commerce. Absent (lu ''): un tronc, `unattended` dit ce qu'on y lit. */
  keeper: v.optional(v.union([IdSchema, v.literal('')]), ''),
  /**
   * Commerce sans vendeur (une table, un prix, un tronc): ni portrait, ni « Parler », ni amitié, ni
   * rachat. `label`: la plaque à la place du nom; `principle`: une ligne qui dit comment on paie;
   * `thanks`, `noMoney`: ce que dit l'écriteau après un achat, et quand l'argent manque. `pages`: ce
   * qu'on lit une fois l'achat fait, une page par jour, à tour de rôle (la une du journal).
   * Exactement l'un des deux: `keeper` ou `unattended`.
   */
  unattended: v.exactOptional(
    v.strictObject({
      label: LabelSchema,
      principle: TextSchema,
      thanks: TextSchema,
      noMoney: TextSchema,
      pages: v.exactOptional(v.pipe(v.array(TextSchema), v.minLength(2), v.maxLength(14))),
    }),
  ),
  /** Picto du métier sur la plaque du commerçant (sprite de l'interface); absent: une échoppe. */
  icon: v.exactOptional(IdSchema),
  /** Heures d'ouverture, en minutes depuis minuit; la plage peut passer minuit. */
  hours: v.strictObject({ from: MinuteOfDay, to: MinuteOfDay }),
  /**
   * Commerce conditionné par l'histoire: fermé (ni achat ni vente, comptoir compris) tant qu'une
   * de ces conditions est fausse (le commerçant n'est pas encore arrivé). Absent: toujours tenu.
   */
  when: v.exactOptional(v.pipe(v.array(ConditionSchema), v.minLength(1), v.maxLength(8))),
  sells: v.array(ShopSellSchema),
  /** Rayon tournant: quelques articles qui changent chaque jour. Absent: aucun. */
  rotating: v.exactOptional(RotatingShelfSchema),
  /** Pièces de tenue en vente, après les objets dans l'écran de boutique. Absent: aucune. */
  pieces: v.exactOptional(v.pipe(v.array(ShopPieceSchema), v.maxLength(40))),
  /** Le plus précis l'emporte: objet, puis famille. Rien d'autre n'est racheté. */
  buys: v.array(ShopBuySchema),
  /** Ce que le commerçant dépense au plus par jour en rachats, en centimes. Absent: sans plafond. */
  dailyBuyCap: v.exactOptional(v.pipe(CentsSchema, v.minValue(10))),
  /** Candidats au besoin du jour (payé plus cher, cahier 4.6). Absent: les objets de `buys`. */
  dailyNeeds: v.exactOptional(v.pipe(v.array(ItemIdSchema), v.minLength(1))),
  /**
   * Précisions par candidat de `dailyNeeds`: ses saisons (absent: toutes), le fait qui le fait entrer
   * au tour le lendemain (`after`), et ce que le commerçant en dit à la fin d'une conversation.
   */
  needRules: v.exactOptional(
    v.record(
      // Pas `ItemIdSchema`: la règle des réserves lit déjà ces objets dans `dailyNeeds`, exigé au chargement.
      IdSchema,
      v.strictObject({
        seasons: v.exactOptional(v.pipe(v.array(SeasonSchema), v.minLength(1), v.maxLength(4))),
        after: v.exactOptional(FactKeySchema),
        says: v.exactOptional(TextSchema),
      }),
    ),
  ),
  /** Bonus d'amitié sur les rachats: à partir de `hearts` cœurs du joueur, prix multiplié par `factor`. */
  friendship: v.exactOptional(
    v.array(
      v.strictObject({
        hearts: v.pipe(IntSchema, v.minValue(1), v.maxValue(5)),
        factor: v.pipe(FiniteSchema, v.minValue(1), v.maxValue(1.5)),
      }),
    ),
  ),
  /** Ce qu'il dit, avec son caractère, d'un objet qu'il ne rachète pas (« Ça sent la vase. »). */
  refusal: v.exactOptional(TextSchema),
  /**
   * Répliques de comptoir, dites dans l'écran de boutique (`shopSays` de
   * `simulation/commerces/prix.ts`): après un achat du joueur (`bought`), après une vente
   * (`sold`), quand l'argent manque (`noMoney`). Absente: le texte commun de l'écran. `closed`:
   * dite en fin de conversation (avec `talk`) un jour où un événement ferme le commerce (`closes`
   * de l'événement: « Fermé pour la fête »); absente, il ne dit rien de plus.
   */
  lines: v.exactOptional(
    v.strictObject({
      bought: v.exactOptional(TextSchema),
      sold: v.exactOptional(TextSchema),
      noMoney: v.exactOptional(TextSchema),
      closed: v.exactOptional(TextSchema),
    }),
  ),
  /**
   * Choix offert à la fin de toute conversation avec le commerçant, boutique ouverte, quand le
   * dialogue joué ne l'ouvre pas lui-même (`simulation/dialogues/`): `open` ouvre la boutique,
   * `leave` clôt. Ainsi un dialogue de quête ne masque jamais le commerce.
   */
  talk: v.exactOptional(v.strictObject({ open: TextSchema, leave: TextSchema })),
});
export type ShopDef = v.InferOutput<typeof ShopSchema>;
