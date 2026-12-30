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
  /** Client dont il a copié la commande, `null`: il a choisi seul. */
  copies: v.nullable(Number_),
  /** Tickets d'un autre qu'on lui a déjà apportés. */
  refused: v.pipe(v.array(Number_), v.maxLength(24)),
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
  /** Son client a changé d'avis (une fois au plus): la cuisine le voit sur le papier. */
  changed: v.boolean(),
  /** La salle l'a relancé: la cuisine le voit marqué. */
  rushed: v.boolean(),
});
export type ServiceTicket = v.InferOutput<typeof TicketSchema>;

/** Ce que porte un joueur: une assiette dressée, la vaisselle sale d'une table, l'assiette oubliée. */
export const CarrySchema = v.variant('what', [
  v.strictObject({ what: v.literal('plate'), ticket: Number_ }),
  v.strictObject({ what: v.literal('dirty'), table: Number_ }),
  v.strictObject({ what: v.literal('bell') }),
]);
export type ServiceCarry = v.InferOutput<typeof CarrySchema>;

/** Travaux qui prennent du temps; `gesture`: le mini-jeu de cuisine, joué sur la machine du joueur. */
export const WORK_KINDS = [
  'order',
  'bread',
  'clear',
  'set',
  'fold',
  'garnish',
  'wash',
  'gesture',
] as const;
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

/** L'assiette oubliée d'un service passé: cachée, au passe-plat sous sa cloche, en main, mangée. */
export const BELL_STATES = ['hidden', 'pass', 'carried', 'eaten'] as const;

/** Plats à l'ardoise, le plat imposé compris: au-delà, l'état ne se lirait plus. */
export const MENU_MAX = 5;

const Pair = <T extends v.GenericSchema>(schema: T): v.TupleSchema<[T, T], undefined> =>
  v.tuple([schema, schema]);

export const ServiceStateSchema = v.strictObject({
  id: IdSchema,
  /** Créneau joué (`sessions` de la fiche), `null`: celui de la fiche. */
  session: v.nullable(IdSchema),
  /** `gathering`: un seul tablier est pris; `open`: le service tourne. */
  phase: v.picklist(['gathering', 'open']),
  posts: Pair(v.nullable(PostSchema)),
  stars: v.pipe(IntSchema, v.minValue(1), v.maxValue(5)),
  /** Joué à la plus haute étoile ouverte: réussi, il compte pour la suivante. */
  ranked: v.boolean(),
  /** Pas de l'ouverture et de la fermeture prévue, moitié du service comprise entre les deux. */
  start: TickSchema,
  end: TickSchema,
  /** Suspendu depuis ce pas: l'image d'un joueur est au noir (`voyage/noir.ts`). */
  heldAt: v.exactOptional(TickSchema),
  /** Pas suspendus en tout: la fermeture est d'autant plus tard que l'heure du créneau. */
  held: v.exactOptional(TickSchema),
  /** Le patron a crié la mi-service. */
  halfTold: v.boolean(),
  /** Le patron a crié la dernière demi-minute, et ce qu'on y a rangé. */
  closing: v.boolean(),
  tidied: Count,
  /** Le toast du patron est porté (créneaux `toast`). */
  toasted: v.boolean(),
  /** L'ardoise du jour (recettes). */
  menu: v.pipe(v.array(IdSchema), v.maxLength(MENU_MAX)),
  /** Celui de ses plats que le patron impose. */
  imposed: v.nullable(IdSchema),
  tables: v.pipe(
    v.array(v.strictObject({ id: Number_, state: v.picklist(TABLE_STATES) })),
    v.maxLength(8),
  ),
  clients: v.pipe(v.array(ClientSchema), v.maxLength(24)),
  tickets: v.pipe(v.array(TicketSchema), v.maxLength(24)),
  /** Le prochain numéro crié, et ceux qui restent dans le paquet mélangé: rien n'y suit l'ordre des commandes. */
  nextTicket: Number_,
  deck: v.pipe(v.array(Number_), v.maxLength(60)),
  /** Ce que chacun a choisi aux flèches: un ticket à cuire, une assiette à prendre; `null`: le premier. */
  pick: Pair(v.nullable(Number_)),
  plates: v.strictObject({ clean: Count, dirty: Count }),
  /** Garnitures coupées d'avance, prêtes à poser. */
  garnishes: Count,
  /** Serviettes pliées d'avance: chacune fait patienter le prochain client assis. */
  napkins: Count,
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
    /** Ce que chacun a fait de bien, pour sa ligne de la carte de fin. */
    by: Pair(
      v.strictObject({
        orders: Count,
        served: Count,
        smiles: Count,
        dishes: Count,
        perfect: Count,
        washed: Count,
      }),
    ),
  }),
  /** L'assiette oubliée qui ressort aujourd'hui. */
  bell: v.nullable(v.strictObject({ dish: IdSchema, state: v.picklist(BELL_STATES) })),
  /** Pas où chaque coup de main (serveurs de trop, patron) finit ce qu'il fait, 0: rien à faire. */
  help: v.strictObject({
    tables: TickSchema,
    dishes: TickSchema,
    garnishes: TickSchema,
    orders: TickSchema,
  }),
  /** Le client qui écrit sur le service a été servi, et tout était parfait ou non. */
  review: v.nullable(v.strictObject({ type: IdSchema, good: v.boolean() })),
  /** Facteur de patience de l'aide partagée (le plus haut réglage des deux), pour les attentes à venir. */
  patience: v.pipe(FiniteSchema, v.minValue(1), v.maxValue(2)),
});
export type ServiceState = v.InferOutput<typeof ServiceStateSchema>;
