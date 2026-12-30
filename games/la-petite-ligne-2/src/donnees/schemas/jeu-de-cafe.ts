/**
 * `donnees/lieux/<lieu>/jeux/<id>.json`: un jeu de café (les quilles de la Halte). Qui le tient,
 * quand, où (l'objet du plan qui porte la brique `skittles`), la planche et ses quilles, le score,
 * les mises, les records, l'aide et les répliques. Un autre jeu de la même sorte dans un autre lieu
 * est un autre fichier, sans code. Moteur: `src/simulation/quilles/`. Conception:
 * `docs/jeux/jeu-1/refonte/quilles-du-cafe.md`.
 */
import * as v from 'valibot';
import {
  CentsSchema,
  FileVersionSchema,
  FiniteSchema,
  IdSchema,
  PropIdSchema,
  IntSchema,
  LabelSchema,
  TextSchema,
} from './communs';
import { ConditionSchema, WORLD_WEATHERS } from './regles';

/** Sortes de jeux de café: une sorte = un module de calcul (`simulation/quilles/` pour `skittles`). */
export const CAFE_GAME_KINDS = ['skittles'] as const;

/** Repère d'une quille (« 1 » à « 9 »): court, il voyage dans les événements. */
export const PinIdSchema = v.pipe(v.string(), v.regex(/^[a-z0-9][a-z0-9-]{0,9}$/));

const Positive = v.pipe(FiniteSchema, v.minValue(0.001));
const Minutes = v.pipe(IntSchema, v.minValue(0), v.maxValue(1440));
const Degrees = v.pipe(FiniteSchema, v.minValue(0), v.maxValue(90));

const PinSchema = v.strictObject({
  id: PinIdSchema,
  /** Le long de la piste depuis la ligne de lancer (m), et à droite du lanceur (m). */
  u: FiniteSchema,
  v: FiniteSchema,
  /** Modèle (nœud livré par l'artiste, forme simple sinon). */
  model: IdSchema,
  /** `chief`: la quille qui vaut gros touchée en premier (le chef de gare). */
  role: v.exactOptional(v.picklist(['chief'])),
});

/** Les événements d'une partie qui font parler (`lines`): une réplique au plus par boule. */
export const LINE_TRIGGERS = [
  'start',
  'start-pair',
  'start-solo',
  'chief',
  'record',
  'gutter',
  'big',
  'jump',
  'butt',
  'end-under-record',
] as const;

export const CafeGameSchema = v.strictObject({
  schema: FileVersionSchema,
  id: IdSchema,
  name: LabelSchema,
  kind: v.picklist(CAFE_GAME_KINDS),
  /** Habitant qui tient le jeu, et l'activité de son planning pendant laquelle il le tient. */
  keeper: IdSchema,
  keeperActivity: v.exactOptional(IdSchema),
  /** Heures d'ouverture (minutes depuis minuit, `to` exclu). */
  hours: v.strictObject({ from: Minutes, to: Minutes }),
  closedWeather: v.array(v.picklist(WORLD_WEATHERS)),
  /** Conditions d'histoire pour qu'il existe (vide: toujours). */
  when: v.array(ConditionSchema),
  place: v.strictObject({
    /** Objet du plan qui porte la brique `skittles` de ce jeu (où l'on paie et lance la partie). */
    start: IdSchema,
    /** Objet de l'ardoise du record (facultatif tant qu'elle n'est pas posée). */
    board: v.exactOptional(IdSchema),
    /** Ligne de lancer, au milieu de la planche (m, repère de la carte). */
    origin: v.tuple([FiniteSchema, FiniteSchema]),
    /** Sens du lancer. */
    facing: v.picklist(['north', 'east', 'south', 'west']),
  }),
  lane: v.strictObject({
    length: Positive,
    halfWidth: Positive,
    gutter: v.pipe(FiniteSchema, v.minValue(0)),
    friction: Positive,
    stepSeconds: v.pipe(FiniteSchema, v.minValue(0.001), v.maxValue(0.05)),
    /** Joint de la planche (m depuis la ligne): une boule trop forte y saute. */
    joint: v.exactOptional(Positive),
  }),
  slope: v.strictObject({
    stepPerNotch: v.pipe(FiniteSchema, v.minValue(0)),
    /** Poids des crans de -3 à +3. */
    weights: v.pipe(v.array(v.pipe(IntSchema, v.minValue(0))), v.length(7)),
  }),
  ball: v.strictObject({
    radius: Positive,
    speedMin: Positive,
    speedSpan: Positive,
    jumpAbove: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1)),
    aimMaxDeg: v.pipe(FiniteSchema, v.minValue(0.1), v.maxValue(10)),
    /** Vitesse sous laquelle la boule s'arrête (m/s). */
    stopSpeed: v.exactOptional(Positive),
    /** Part de la vitesse perdue selon la normale au choc, puis part gardée après le choc. */
    hitNormalLoss: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1))),
    hitKeep: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1))),
    model: v.exactOptional(IdSchema),
  }),
  spin: v.strictObject({
    levels: v.pipe(IntSchema, v.minValue(0), v.maxValue(4)),
    gain: v.pipe(FiniteSchema, v.minValue(0)),
    ref: v.pipe(FiniteSchema, v.minValue(0)),
    floor: Positive,
  }),
  pins: v.strictObject({
    radius: Positive,
    height: Positive,
    fallEnergy: Positive,
    chainKeep: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1)),
    reach: Positive,
    cone: v.strictObject({ minDeg: Degrees, gainDeg: Degrees, energyRef: Positive }),
    layout: v.pipe(v.array(PinSchema), v.minLength(1), v.maxLength(16)),
  }),
  balls: v.pipe(IntSchema, v.minValue(1), v.maxValue(12)),
  pairTurns: v.picklist(['alternate']),
  scoring: v.strictObject({
    perPin: v.pipe(IntSchema, v.minValue(0)),
    allDown: v.pipe(IntSchema, v.minValue(0)),
    chiefFirst: v.pipe(IntSchema, v.minValue(0)),
    announced: v.pipe(IntSchema, v.minValue(0)),
    announceable: v.array(PinIdSchema),
  }),
  stakes: v.strictObject({
    entryCents: CentsSchema,
    splitPair: v.boolean(),
    /** Paliers: total au moins `[0]` donne `[1]` centimes, par ordre croissant. */
    tiers: v.array(v.tuple([v.pipe(IntSchema, v.minValue(0)), CentsSchema])),
    tillCents: CentsSchema,
    /** Minute du matin où le tronc est regarni. */
    tillRefill: Minutes,
  }),
  records: v.strictObject({
    pair: v.strictObject({
      score: v.pipe(IntSchema, v.minValue(0)),
      by: LabelSchema,
      when: v.exactOptional(LabelSchema),
    }),
    solo: v.strictObject({
      score: v.pipe(IntSchema, v.minValue(0)),
      by: LabelSchema,
      when: v.exactOptional(LabelSchema),
    }),
  }),
  help: v.strictObject({
    failStreak: v.pipe(IntSchema, v.minValue(1)),
    slopeFactor: v.pipe(FiniteSchema, v.minValue(0), v.maxValue(1)),
    traceMeters: v.pipe(FiniteSchema, v.minValue(0)),
  }),
  reward: v.strictObject({ firstHouseRecord: v.nullable(PropIdSchema) }),
  /** Répliques: `jeux/repliques/<id>.json` du même lieu. */
  lines: IdSchema,
  /** Modèle de la planche (rendu), facultatif. */
  boardModel: v.exactOptional(IdSchema),
  pourquoi: v.exactOptional(TextSchema),
});
export type CafeGameDef = v.InferOutput<typeof CafeGameSchema>;
export type PinDef = CafeGameDef['pins']['layout'][number];

/** `jeux/repliques/<id>.json`: ce que disent le tenancier et les habitués, sur un événement. */
export const CafeLinesSchema = v.strictObject({
  schema: FileVersionSchema,
  id: IdSchema,
  lines: v.pipe(
    v.array(
      v.strictObject({
        /**
         * Habitant qui parle. Un habitué ne parle que s'il est près de la planche; sinon c'est la
         * réplique du tenancier pour le même moment. `big` d'un habitué suit son `start` (un pari).
         */
        speaker: IdSchema,
        on: v.picklist(LINE_TRIGGERS),
        text: v.pipe(v.string(), v.minLength(1), v.maxLength(150)),
      }),
    ),
    v.minLength(1),
    v.maxLength(30),
  ),
});
export type CafeLinesDef = v.InferOutput<typeof CafeLinesSchema>;
