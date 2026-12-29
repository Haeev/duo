/**
 * Intentions des quilles (conception, paragraphe 11): entiers seulement, bornés par l'hôte. La
 * boule se calcule chez l'hôte à partir du lancer; rien de flottant ne passe sur le fil.
 */
import * as v from 'valibot';
import { IdSchema, IntSchema } from '../../donnees/schemas/communs';
import { PinIdSchema } from '../../donnees/schemas/jeu-de-cafe';

const Aim = v.pipe(IntSchema, v.minValue(-100), v.maxValue(100));
const Spin = v.pipe(IntSchema, v.minValue(-4), v.maxValue(4));

export const SKITTLES_INTENTS = [
  /** Lancer une partie à ce jeu; `pair`: inviter l'autre (sinon seul). */
  v.strictObject({ type: v.literal('skittles_start'), game: IdSchema, pair: v.boolean() }),
  /** Rejoindre la partie à laquelle on est invité. */
  v.strictObject({ type: v.literal('skittles_join') }),
  /**
   * Le lanceur vise (au plus 10 par seconde, sur changement): le guetteur voit la trace. `gauge`:
   * la jauge tenue, en millièmes (la trace suit la jauge en direct), `null`: relâchée.
   */
  v.strictObject({
    type: v.literal('skittles_aim'),
    aimTenths: Aim,
    spin: Spin,
    gauge: v.nullable(v.pipe(IntSchema, v.minValue(0), v.maxValue(1000))),
  }),
  /** Quille annoncée pour la boule à venir (guetteur, ou lanceur seul), `null`: aucune. */
  v.strictObject({ type: v.literal('skittles_announce'), pin: v.nullable(PinIdSchema) }),
  /** Le lâcher: angle, effet, force au millième. */
  v.strictObject({
    type: v.literal('skittles_throw'),
    aimTenths: Aim,
    spin: Spin,
    forceMilli: v.pipe(IntSchema, v.minValue(0), v.maxValue(1000)),
  }),
  /** Accepter ou refuser la planche du dimanche proposée après trois parties ratées. */
  v.strictObject({ type: v.literal('skittles_help'), accept: v.boolean() }),
  /**
   * L'écran des quilles de ce joueur n'est pas encore prêt (`on`), puis il l'est: la première boule
   * l'attend, il aurait payé une partie qu'il ne peut pas jouer.
   */
  v.strictObject({ type: v.literal('skittles_wait'), on: v.boolean() }),
  /** Quitter la partie (la mise est rendue avant la première boule). */
  v.strictObject({ type: v.literal('skittles_quit') }),
] as const;
