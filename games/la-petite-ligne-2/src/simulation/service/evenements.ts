/**
 * Événements d'un service: les deux machines les reçoivent tous (sons, annonces). L'interface ne
 * montre à chacun que ce qui regarde son poste; ce qu'un poste voit se lit par `serviceView`.
 * `to`: le joueur du poste concerné, seul à entendre le son (la salle ou la cuisine).
 */
import * as v from 'valibot';
import { CentsSchema, IdSchema, IntSchema, PlayerIndexSchema } from '../../donnees/schemas/communs';
import { PostSchema } from '../../donnees/schemas/service';

const Count = v.pipe(IntSchema, v.minValue(0), v.maxValue(99));
const Stars = v.pipe(IntSchema, v.minValue(1), v.maxValue(5));
const Ticket = v.pipe(IntSchema, v.minValue(1), v.maxValue(99));

export const SHOUTS = [
  'start',
  'order',
  'ready',
  'half',
  'end',
  'imposed',
  'lost',
  'bell',
  'toast',
  'smaller',
  'closing',
] as const;

/** Ce qu'un joueur a le mieux fait, et combien de fois. */
export const FEATS = [
  'smiles',
  'served',
  'orders',
  'perfect',
  'dishes',
  'washed',
  'steady',
] as const;
const FeatSchema = v.strictObject({ what: v.picklist(FEATS), n: Count });
export type Feat = v.InferOutput<typeof FeatSchema>;

export const SERVICE_EVENTS = [
  /** Un tablier pris (`post`) ou rendu (`null`) avant l'ouverture: l'autre peut prendre le sien. */
  v.strictObject({
    type: v.literal('service_apron'),
    service: IdSchema,
    player: PlayerIndexSchema,
    post: v.nullable(PostSchema),
  }),
  /** Les deux tabliers sont pris: le service commence. */
  v.strictObject({ type: v.literal('service_opened'), service: IdSchema }),
  /**
   * Le patron crie: `line`, l'indice de la réplique dans la liste de ce moment, au niveau et au
   * créneau joués (`linesOf`).
   */
  v.strictObject({
    type: v.literal('service_shout'),
    service: IdSchema,
    moment: v.picklist(SHOUTS),
    line: v.pipe(IntSchema, v.minValue(0), v.maxValue(11)),
    stars: Stars,
    session: v.nullable(IdSchema),
  }),
  /**
   * Un client s'assoit (la porte), s'impatiente (`fidgets`: il passe au dernier cran de sa
   * patience), ou s'en va (la salle seule le voit).
   */
  v.strictObject({
    type: v.literal('service_client'),
    what: v.picklist(['seated', 'fidgets', 'lost']),
    to: PlayerIndexSchema,
    client: Ticket,
    kind: IdSchema,
    table: Ticket,
  }),
  /** Une assiette jetée (touche X): son plat est à refaire. */
  v.strictObject({ type: v.literal('service_dropped'), ticket: Ticket }),
  /** Un ticket part en cuisine. */
  v.strictObject({ type: v.literal('service_ticket'), ticket: Ticket, to: PlayerIndexSchema }),
  /** « Ticket 5 prêt ! »: une assiette au passe-plat (cloche). */
  v.strictObject({ type: v.literal('service_ready'), ticket: Ticket }),
  /** Une table servie; `verdict`: ce que le client en dit. */
  v.strictObject({
    type: v.literal('service_served'),
    ticket: Ticket,
    table: Ticket,
    tip: CentsSchema,
    verdict: v.picklist(['good', 'garnish', 'cold']),
    to: PlayerIndexSchema,
  }),
  /** Un client change d'avis sur sa garniture: `plain`, ce qu'il veut maintenant. */
  v.strictObject({
    type: v.literal('service_changed'),
    ticket: Ticket,
    table: Ticket,
    kind: IdSchema,
    dish: IdSchema,
    plain: v.boolean(),
    /** Le joueur en cuisine: son papier a changé. */
    to: PlayerIndexSchema,
  }),
  /** La salle relance la cuisine: ce ticket est marqué, la cuisine le prend si elle veut. */
  v.strictObject({
    type: v.literal('service_rushed'),
    ticket: Ticket,
    table: Ticket,
    to: PlayerIndexSchema,
  }),
  /** Le client de ce ticket est parti; `started`: son plat est commencé, l'assiette n'attend plus personne. */
  v.strictObject({ type: v.literal('service_orphan'), ticket: Ticket, started: v.boolean() }),
  /** L'assiette oubliée ressort au passe-plat; quelqu'un qui n'a rien commandé la mange. */
  v.strictObject({ type: v.literal('service_bell'), what: v.literal('out') }),
  v.strictObject({
    type: v.literal('service_bell'),
    what: v.literal('eaten'),
    table: Ticket,
    tip: CentsSchema,
    to: PlayerIndexSchema,
  }),
  /** L'assiette d'un autre: elle reste en main. */
  v.strictObject({
    type: v.literal('service_wrong'),
    ticket: Ticket,
    table: Ticket,
    to: PlayerIndexSchema,
  }),
  /** Échange demandé, repris par qui l'a demandé, éteint au bout du délai, fait. */
  v.strictObject({
    type: v.literal('service_swap'),
    what: v.picklist(['asked', 'cancelled', 'expired', 'done']),
    by: PlayerIndexSchema,
  }),
  /**
   * Fin: pourboires comptés et partagés (`shares`). `finished`: mené jusqu'à la fermeture; sinon
   * un joueur est sorti, ce qui est gagné reste gagné. `expected` sous `needed`: pris
   * trop tard, c'était un entraînement.
   */
  v.strictObject({
    type: v.literal('service_ended'),
    service: IdSchema,
    finished: v.boolean(),
    served: Count,
    lost: Count,
    expected: Count,
    tips: CentsSchema,
    bonus: CentsSchema,
    /** `bonus`: toutes les primes. Dont le rangement de la dernière demi-minute, et la prime à quatre mains. */
    tidy: CentsSchema,
    hands: CentsSchema,
    /** La prime du niveau réussi. */
    prime: CentsSchema,
    shares: v.tuple([CentsSchema, CentsSchema]),
    /** Meilleurs pourboires du duo à ce niveau. */
    record: v.boolean(),
    stars: Stars,
    /** Le niveau qui s'ouvre au prochain service, `null`: rien de nouveau. */
    rise: v.nullable(Stars),
    /** Ce que le client qui écrit a pensé, `null`: il n'est pas venu, ou n'a pas mangé. */
    review: v.nullable(v.strictObject({ type: IdSchema, good: v.boolean() })),
    /** Réussi ? et les clients qu'il fallait servir. */
    success: v.boolean(),
    needed: Count,
    /** Encore à table, ou debout à la porte, à la fermeture. */
    left: Count,
    /** L'étoile suivante et les services réussis qu'elle attend encore, `null`: aucune. */
    next: v.nullable(v.strictObject({ stars: Stars, wins: Count })),
    /** Une ligne de fierté pour chacun. */
    feats: v.tuple([FeatSchema, FeatSchema]),
    /** Interrompu: qui a quitté la salle, et peut-on reprendre un tablier aujourd'hui ? */
    leaver: v.nullable(PlayerIndexSchema),
    again: v.boolean(),
    /** Heure du prochain service tenu aujourd'hui (minutes), `null`: pas avant demain. */
    later: v.nullable(v.pipe(IntSchema, v.minValue(0), v.maxValue(1440))),
    /** Deux ratés de suite, et l'aide n'est pas au plus haut: la carte rappelle qu'elle existe. */
    nudge: v.boolean(),
  }),
] as const;
