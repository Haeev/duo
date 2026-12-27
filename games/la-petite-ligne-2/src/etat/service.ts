/**
 * État d'un service de restaurant en cours (`simulation/service/`), dans la tranche « lieu »: tout
 * y est, sur l'horloge des pas. La pause le suspend, la sauvegarde le reprend où il en était, et
 * l'invité en reçoit chaque champ dès qu'il change. Ce que chaque poste a le droit de VOIR se lit
 * par `simulation/service/lecture.ts`, jamais ici.
 */
import * as v from 'valibot';
import {
  CentsSchema,
  FiniteSchema,
  IdSchema,
  IntSchema,
  PlayerIndexSchema,
  TickSchema,
} from '../donnees/schemas/communs';
import { PostSchema } from '../donnees/schemas/service';

const Count = v.pipe(IntSchema, v.minValue(0), v.maxValue(99));
const Number_ = v.pipe(IntSchema, v.minValue(1), v.maxValue(99));

/** Table: nue (à dresser), dressée, occupée, à débarrasser. */
export const TABLE_STATES = ['bare', 'set', 'taken', 'dirty'] as const;

/** Client: attendu, à la porte, lit l'ardoise, appelle, attend son plat, mange, parti. */
export const CLIENT_STATES = [
  'expected',
  'door',
  'reading',
  'calling',
  'waiting',
  'eating',
  'gone',
] as const;
export type ClientState = (typeof CLIENT_STATES)[number];

export const ClientSchema = v.strictObject({
  /** Ordre d'arrivée, à partir de 1. */
  id: Number_,
  type: IdSchema,
  dish: IdSchema,
  /** Il l'a demandé sans la garniture du plat. */
  plain: v.boolean(),
  state: v.picklist(CLIENT_STATES),
  /** Numéro de sa table, `null` tant qu'il n'est pas assis. */
  table: v.nullable(Number_),
  /** Pas où il change d'état de lui-même (arrive, appelle, perd patience, s'en va). */
  until: TickSchema,
  /** Pas où l'état en cours a commencé. */
  since: TickSchema,
  /** Le pain est sur sa table: il a gagné un peu de patience, une seule fois. */
  bread: v.boolean(),
});
export type ServiceClient = v.InferOutput<typeof ClientSchema>;

/** Ticket: à faire, geste en cours, sur le feu, dans une assiette (en main), au passe. */
export const TICKET_STATES = ['todo', 'gesture', 'cooking', 'plated', 'pass'] as const;

export const TicketSchema = v.strictObject({
  /** Numéro crié entre les postes; jamais celui de la table. */
  id: Number_,
  client: Number_,
  dish: IdSchema,
  plain: v.boolean(),
  state: v.picklist(TICKET_STATES),
  /** Feu ou plan de travail où il se fait. */
  station: v.nullable(IdSchema),
  /** Note du geste, 0: pas encore fait. */
  grade: v.pipe(IntSchema, v.minValue(0), v.maxValue(3)),
  garnished: v.boolean(),
  /** Sur le feu: pas où il est cuit. Dressé: pas où il sera froid. */
  until: TickSchema,
  /** Son client est parti: l'assiette n'attend plus personne. */
  orphan: v.boolean(),
});
export type ServiceTicket = v.InferOutput<typeof TicketSchema>;

/** Ce que porte un joueur: une assiette dressée, ou la vaisselle sale d'une table. */
export const CarrySchema = v.variant('what', [
  v.strictObject({ what: v.literal('plate'), ticket: Number_ }),
  v.strictObject({ what: v.literal('dirty'), table: Number_ }),
]);
export type ServiceCarry = v.InferOutput<typeof CarrySchema>;

/** Travaux qui prennent du temps; `gesture`: le mini-jeu de cuisine, joué sur la machine du joueur. */
export const WORK_KINDS = ['order', 'bread', 'clear', 'set', 'garnish', 'wash', 'gesture'] as const;
export const WorkSchema = v.strictObject({
  kind: v.picklist(WORK_KINDS),
  target: IdSchema,
  since: TickSchema,
  until: TickSchema,
  /** Geste de cuisine: le ticket (`null`: on coupe des garnitures) et la graine du mini-jeu. */
  ticket: v.nullable(Number_),
  seed: v.pipe(IntSchema, v.minValue(0)),
});
export type ServiceWork = v.InferOutput<typeof WorkSchema>;

const Pair = <T extends v.GenericSchema>(schema: T): v.TupleSchema<[T, T], undefined> =>
  v.tuple([schema, schema]);

export const ServiceStateSchema = v.strictObject({
  id: IdSchema,
  /** `gathering`: un seul tablier est pris; `open`: le service tourne. */
  phase: v.picklist(['gathering', 'open']),
  posts: Pair(v.nullable(PostSchema)),
  stars: v.pipe(IntSchema, v.minValue(1), v.maxValue(5)),
  /** Pas de l'ouverture et de la fermeture prévue, moitié du service comprise entre les deux. */
  start: TickSchema,
  end: TickSchema,
  /** Le patron a crié la mi-service. */
  halfTold: v.boolean(),
  /** L'ardoise du jour (recettes). */
  menu: v.pipe(v.array(IdSchema), v.maxLength(5)),
  tables: v.pipe(
    v.array(v.strictObject({ id: Number_, state: v.picklist(TABLE_STATES) })),
    v.maxLength(8),
  ),
  clients: v.pipe(v.array(ClientSchema), v.maxLength(24)),
  tickets: v.pipe(v.array(TicketSchema), v.maxLength(24)),
  nextTicket: Number_,
  plates: v.strictObject({ clean: Count, dirty: Count }),
  /** Garnitures coupées d'avance, prêtes à poser. */
  garnishes: Count,
  carry: Pair(v.nullable(CarrySchema)),
  work: Pair(v.nullable(WorkSchema)),
  /** Échange de postes demandé: par qui, et le pas où la demande tombe. */
  swap: v.nullable(v.strictObject({ by: PlayerIndexSchema, until: TickSchema })),
  /** Pas où chaque joueur est sorti de la salle, `null`: il y est. */
  outSince: Pair(v.nullable(TickSchema)),
  tally: v.strictObject({
    served: Count,
    /** Partis sans manger. */
    lost: Count,
    /** Servis avant la moitié de leur patience. */
    calm: Count,
    tips: CentsSchema,
    swaps: Count,
  }),
  /** Facteur de patience de l'aide partagée (le plus haut réglage des deux), figé à l'ouverture. */
  patience: v.pipe(FiniteSchema, v.minValue(1), v.maxValue(2)),
});
export type ServiceState = v.InferOutput<typeof ServiceStateSchema>;
