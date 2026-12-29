/** Événements des quilles: l'interface, le rendu et le son des deux machines les lisent. */
import * as v from 'valibot';
import { CentsSchema, IdSchema, IntSchema, PlayerIndexSchema } from '../../donnees/schemas/communs';
import { PinIdSchema } from '../../donnees/schemas/jeu-de-cafe';
import { BALL_SPECIALS } from './reglages';

const Aim = v.pipe(IntSchema, v.minValue(-100), v.maxValue(100));
const Spin = v.pipe(IntSchema, v.minValue(-4), v.maxValue(4));
const Notch = v.pipe(IntSchema, v.minValue(-3), v.maxValue(3));
const Score = v.pipe(IntSchema, v.minValue(0), v.maxValue(9999));

export const SKITTLES_EVENTS = [
  /** L'un a lancé une partie à deux: l'autre a `seconds` pour la rejoindre (bulle « Rejoindre »). */
  v.strictObject({
    type: v.literal('skittles_invited'),
    game: IdSchema,
    by: PlayerIndexSchema,
    seconds: v.pipe(IntSchema, v.minValue(1), v.maxValue(60)),
  }),
  /**
   * La partie commence. `players`: l'ordre des lanceurs (le premier a payé au tonneau), `null`
   * en second seul. `slope`: cran du pli; `help`: planche du dimanche; `till`: tronc après les
   * mises; `stakes`: mise de chacun; `honor`: tronc vide, ni mise ni lot.
   */
  v.strictObject({
    type: v.literal('skittles_started'),
    game: IdSchema,
    players: v.tuple([PlayerIndexSchema, v.nullable(PlayerIndexSchema)]),
    slope: Notch,
    help: v.boolean(),
    till: CentsSchema,
    stakes: v.tuple([CentsSchema, CentsSchema]),
    honor: v.boolean(),
  }),
  /** Le lanceur a changé sa visée (le guetteur redessine la trace). */
  v.strictObject({
    type: v.literal('skittles_aimed'),
    player: PlayerIndexSchema,
    aimTenths: Aim,
    spin: Spin,
    gauge: v.nullable(v.pipe(IntSchema, v.minValue(0), v.maxValue(1000))),
  }),
  /** Quille annoncée (fanion vu des deux), `null`: aucune. */
  v.strictObject({
    type: v.literal('skittles_announced'),
    player: PlayerIndexSchema,
    pin: v.nullable(PinIdSchema),
  }),
  /**
   * Une boule jouée, telle que l'hôte l'a calculée: elle fait foi pour les quilles tombées
   * (`fallenMask`, bit par quille) et les points. `first`: repère de la première quille touchée.
   */
  v.strictObject({
    type: v.literal('skittles_rolled'),
    game: IdSchema,
    ball: v.pipe(IntSchema, v.minValue(0), v.maxValue(11)),
    thrower: PlayerIndexSchema,
    aimTenths: Aim,
    spin: Spin,
    forceMilli: v.pipe(IntSchema, v.minValue(0), v.maxValue(1000)),
    announced: v.nullable(PinIdSchema),
    fallenMask: v.pipe(IntSchema, v.minValue(0), v.maxValue(0xffff)),
    first: v.nullable(PinIdSchema),
    points: Score,
    total: Score,
    special: v.array(v.picklist(BALL_SPECIALS)),
  }),
  /** La première boule attend l'écran de ce joueur (`on`), ou ne l'attend plus. */
  v.strictObject({
    type: v.literal('skittles_waiting'),
    player: PlayerIndexSchema,
    on: v.boolean(),
  }),
  /** Un joueur quitte la partie; l'autre, s'il reste, lance les boules restantes. */
  v.strictObject({ type: v.literal('skittles_left'), game: IdSchema, player: PlayerIndexSchema }),
  /**
   * Fin de partie. `prize`: lot payé par le tronc (`shares`: part de chacun); `record`: record
   * battu (`pair` maison, `solo`); `refund`: quittée avant la première boule, mises rendues;
   * `offerHelp`: Colette propose la planche du dimanche; `reward`: meuble gagné (une fois).
   */
  v.strictObject({
    type: v.literal('skittles_ended'),
    game: IdSchema,
    players: v.tuple([PlayerIndexSchema, v.nullable(PlayerIndexSchema)]),
    total: Score,
    balls: v.pipe(IntSchema, v.minValue(0), v.maxValue(12)),
    prize: CentsSchema,
    shares: v.tuple([CentsSchema, CentsSchema]),
    record: v.nullable(v.picklist(['pair', 'solo'])),
    recordScore: Score,
    till: CentsSchema,
    refund: v.boolean(),
    honor: v.boolean(),
    offerHelp: v.boolean(),
    reward: v.nullable(IdSchema),
  }),
  /** Une réplique d'un habitant ou du tenancier (index dans `jeux/repliques/<lines>.json`). */
  v.strictObject({
    type: v.literal('skittles_line'),
    game: IdSchema,
    speaker: IdSchema,
    line: v.pipe(IntSchema, v.minValue(0), v.maxValue(29)),
  }),
] as const;
