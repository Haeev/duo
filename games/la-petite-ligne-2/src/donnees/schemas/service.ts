/**
 * Le service d'un restaurant, à deux postes (salle et cuisine) reliés par un passe-plat (moteur:
 * `src/simulation/service/`, conception: hautefonte/02-gameplay-exclusif.md, section 3).
 *
 * - `donnees/lieux/<lieu>/services/<id>.json`: un service (son créneau, sa salle, ses niveaux);
 * - `donnees/lieux/<lieu>/clients/<id>.json`: un type de client;
 * - un plat de l'ardoise: une recette ordinaire avec son champ `service` (`recette.ts`).
 */
import * as v from 'valibot';
import {
  CentsSchema,
  FileVersionSchema,
  FiniteSchema,
  IdSchema,
  IntSchema,
  LabelSchema,
} from './communs';
import { LookSchema } from './personnage';
import { ConditionSchema, EffectSchema } from './regles';

/** Les deux postes: la salle voit les gens, la cuisine voit les papiers. */
export const POSTS = ['salle', 'cuisine'] as const;
export const PostSchema = v.picklist(POSTS);
export type Post = (typeof POSTS)[number];

/** Une réplique criée ou dite pendant le coup de feu: courte, lue d'un coup d'œil. */
const Shout = v.pipe(v.string(), v.minLength(2), v.maxLength(110));
const Minutes = v.pipe(IntSchema, v.minValue(0), v.maxValue(1440));
const Objects = v.pipe(v.array(IdSchema), v.minLength(1), v.maxLength(16));
const Stars = v.pipe(IntSchema, v.minValue(1), v.maxValue(5));
/** Répliques d'un moment: l'une d'elles, tirée au sort. */
const Shouts = v.pipe(v.array(Shout), v.minLength(1), v.maxLength(12));
const Seconds = v.pipe(FiniteSchema, v.minValue(0.5), v.maxValue(120));

/**
 * Manies d'un client: ce qui le rend reconnaissable à table, pas seulement à ses répliques. Toutes
 * facultatives et combinables; un client sans manie commande, attend, mange et s'en va.
 */
export const ClientQuirksSchema = v.strictObject({
  /** Secondes à lire l'ardoise, et à manger (celles du moteur sinon). */
  read: v.exactOptional(Seconds),
  eat: v.exactOptional(Seconds),
  /** Il change d'avis sur la garniture après tant de secondes d'attente, une fois par repas. */
  whim: v.exactOptional(Seconds),
  /** Il commande la même chose que ce client-là s'il est à table, à la garniture près. */
  copies: v.exactOptional(IdSchema),
  /** Tout ou rien: le plus gros pourboire si tout est parfait, le plus petit sinon. */
  strict: v.exactOptional(v.literal(true)),
  /** Il parle si fort que la cuisine l'entend: son ticket est marqué pressé sans qu'on le relance. */
  loud: v.exactOptional(v.literal(true)),
});

export const ClientTypeSchema = v.strictObject({
  schema: FileVersionSchema,
  id: IdSchema,
  /** Comme la salle le désigne, avec son article: « le gourmand », « la dame au chapeau ». */
  name: LabelSchema,
  /** Secondes réelles avant de perdre patience, à chaque attente (commander, être servi). */
  patience: v.pipe(FiniteSchema, v.minValue(30), v.maxValue(60)),
  /** Ce qu'il dit pendant qu'il attend son plat. */
  tic: Shout,
  /** Recettes qu'il commande plus volontiers (et paie mieux), et celles qu'il ne commande jamais. */
  likes: v.pipe(v.array(IdSchema), v.maxLength(8)),
  dislikes: v.pipe(v.array(IdSchema), v.maxLength(8)),
  /** Répliques d'arrivée et de départ (servi). */
  arrival: Shout,
  departure: Shout,
  /** Son apparence, `null`: composée d'office. */
  look: v.nullable(LookSchema),
  // ---- Facultatif: les huit champs ci-dessus suffisent à le voir paraître.
  /** Ce qu'il dit à la première bouchée, quand il s'en va sans manger, et quand il change d'avis. */
  served: v.exactOptional(Shout),
  lost: v.exactOptional(Shout),
  whim: v.exactOptional(Shout),
  quirks: v.exactOptional(ClientQuirksSchema),
  /** Il ne vient qu'entre ces niveaux (étoiles, bornes comprises). */
  stars: v.exactOptional(v.strictObject({ from: Stars, to: Stars })),
  /** Qui s'assoit en face de lui (même table, même assiette). */
  companion: v.exactOptional(LookSchema),
  /** Ce qu'il écrit du service, lu à la fermeture: servi parfaitement, sinon. */
  review: v.exactOptional(v.strictObject({ good: Shout, bad: Shout })),
});
export type ClientTypeDef = v.InferOutput<typeof ClientTypeSchema>;

/** Un niveau de service (étoiles): le dernier dont les conditions sont vraies se joue. */
export const ServiceLevelSchema = v.strictObject({
  stars: Stars,
  when: v.array(ConditionSchema),
  /** Clients attendus, tables ouvertes (couverts), plats à l'ardoise. */
  clients: v.pipe(IntSchema, v.minValue(1), v.maxValue(24)),
  covers: v.pipe(IntSchema, v.minValue(1), v.maxValue(8)),
  dishes: v.pipe(IntSchema, v.minValue(1), v.maxValue(5)),
  /**
   * Clients admis: ceux du lieu dont la patience atteint ce seuil (s). Haut, aucun client
   * difficile; 30, tout le monde. Une fiche de client ajoutée au lieu paraît donc d'elle-même.
   */
  minPatience: v.pipe(FiniteSchema, v.minValue(30), v.maxValue(60)),
  // ---- Facultatif: sans ces champs, le rythme commun de `simulation/service/reglages.ts`.
  /** Un plat de `impose` s'ajoute à l'ardoise; on le commande plus que les autres. */
  imposed: v.exactOptional(v.literal(true)),
  /**
   * Écart visé entre deux arrivées, le plus court permis, et la fin sans arrivée (s). `wave`: les
   * premiers clients, qui poussent la porte presque ensemble à l'ouverture.
   */
  pace: v.exactOptional(
    v.strictObject({
      every: Seconds,
      atLeast: Seconds,
      tail: Seconds,
      wave: v.exactOptional(v.pipe(IntSchema, v.minValue(1), v.maxValue(6))),
    }),
  ),
  /** Cuisson sur le feu, une fois le geste fait (s). */
  cook: v.exactOptional(v.pipe(FiniteSchema, v.minValue(2), v.maxValue(12))),
  /** Deux tickets du même plat à cuire partent ensemble sur un feu, d'un seul geste. */
  batch: v.exactOptional(v.literal(true)),
  /** La salle peut relancer la cuisine depuis une table: son ticket est marqué, la cuisine décide. */
  rush: v.exactOptional(v.literal(true)),
  /** Durée visée d'un geste de cuisine (s). */
  aim: v.exactOptional(v.pipe(FiniteSchema, v.minValue(3), v.maxValue(6))),
  /** Part du service où le patron annonce l'échange de postes (la moitié sans ce champ). */
  half: v.exactOptional(v.pipe(FiniteSchema, v.minValue(0.2), v.maxValue(0.8))),
  /** Vaisselle au départ. */
  plates: v.exactOptional(
    v.strictObject({
      clean: v.pipe(IntSchema, v.minValue(1), v.maxValue(40)),
      dirty: v.pipe(IntSchema, v.minValue(0), v.maxValue(40)),
    }),
  ),
  /**
   * Les serveurs de trop du patron: l'un refait une table, l'autre lave une assiette, et le patron
   * coupe une garniture, toutes les tant de secondes. Les joueurs vont plus vite s'ils s'y mettent.
   * `orders`: qui appelle depuis tant de secondes voit un serveur de trop noter sa commande. `spare`:
   * un filet seulement, pour qui a perdu la moitié de sa patience, une commande à la fois.
   */
  help: v.exactOptional(
    v.strictObject({
      tables: v.exactOptional(Seconds),
      dishes: v.exactOptional(Seconds),
      garnishes: v.exactOptional(Seconds),
      orders: v.exactOptional(Seconds),
      spare: v.exactOptional(v.literal(true)),
    }),
  ),
  /** Prime du patron (centimes) quand le service est réussi à ce niveau. */
  prime: v.exactOptional(CentsSchema),
  /** Ce que crie le patron à l'ouverture de ce niveau, après le mot du créneau. */
  start: v.exactOptional(Shout),
  /** Écrit sous l'ardoise des deux postes: pourquoi ce niveau n'est pas comme les autres. */
  card: v.exactOptional(Shout),
});
export type ServiceLevelDef = v.InferOutput<typeof ServiceLevelSchema>;

/** Ce que crie le patron, par moment. */
export const ServiceLinesSchema = v.strictObject({
  start: Shout,
  /** Le mot du créneau de la fiche (« Midi ! »), dit avant l'annonce d'un niveau. */
  hello: v.exactOptional(Shout),
  order: Shouts,
  ready: Shouts,
  half: Shout,
  end: Shout,
  /** Facultatifs: le plat imposé, un client perdu, l'assiette oubliée qui ressort, le toast. */
  imposed: v.exactOptional(Shouts),
  lost: v.exactOptional(Shouts),
  bell: v.exactOptional(Shouts),
  toast: v.exactOptional(Shouts),
  /** La dernière demi-minute: on range. */
  closing: v.exactOptional(Shouts),
  /** Il propose plus petit, après deux services ratés de suite. */
  smaller: v.exactOptional(Shouts),
});
export type ServiceLines = v.InferOutput<typeof ServiceLinesSchema>;

/**
 * Un autre créneau du même service (le soir, les fêtes): mêmes meubles, mêmes niveaux, une fois par
 * jour lui aussi. Il ne s'ouvre qu'au niveau `stars`.
 */
export const ServiceSessionSchema = v.strictObject({
  id: IdSchema,
  name: LabelSchema,
  from: Minutes,
  to: Minutes,
  lastStart: Minutes,
  stars: Stars,
  when: v.array(ConditionSchema),
  /** Seulement ces jours de la saison (le 14: jour de fête à Hautefonte). */
  seasonDays: v.exactOptional(
    v.pipe(v.array(v.pipe(IntSchema, v.minValue(1), v.maxValue(28))), v.minLength(1)),
  ),
  /** Types de clients qui viennent en plus, quel que soit leur niveau. */
  guests: v.exactOptional(v.pipe(v.array(IdSchema), v.maxLength(4))),
  /** Dans le dernier tiers, le patron porte un toast: tous ceux qui attendent retrouvent leur patience. */
  toast: v.exactOptional(v.literal(true)),
  /** Ce que le patron crie autrement qu'au créneau de la fiche. */
  lines: v.strictObject({
    start: v.exactOptional(Shout),
    order: v.exactOptional(Shouts),
    ready: v.exactOptional(Shouts),
    half: v.exactOptional(Shout),
    end: v.exactOptional(Shout),
    toast: v.exactOptional(Shouts),
  }),
});
export type ServiceSessionDef = v.InferOutput<typeof ServiceSessionSchema>;

export const ServiceSchema = v.strictObject({
  schema: FileVersionSchema,
  id: IdSchema,
  name: LabelSchema,
  /** Où il se tient, préposition comprise (« à la brasserie »). Absent: on dit le service sans son lieu. */
  where: v.exactOptional(LabelSchema),
  /** Qui mène le service: il crie les ordres et compte les pourboires. */
  keeper: IdSchema,
  /** Intérieur où il se joue: en sortir l'interrompt. */
  interior: IdSchema,
  /** Créneau (minutes du jour); on ne prend plus son tablier après `lastStart`. */
  from: Minutes,
  to: Minutes,
  lastStart: Minutes,
  /** Ce qui l'ouvre (toutes vraies). */
  when: v.array(ConditionSchema),
  /** Les meubles de la carte où il se joue. */
  room: v.strictObject({
    /** Tables dans l'ordre de leur numéro (1, 2, 3...), et la chaise du client de chacune. */
    tables: v.pipe(
      v.array(
        v.strictObject({
          table: IdSchema,
          seat: IdSchema,
          /** Chaise d'en face, pour un client accompagné. */
          across: v.exactOptional(IdSchema),
        }),
      ),
      v.minLength(1),
      v.maxLength(8),
    ),
    /** Le passe-plat: la seule chose que les deux postes partagent. */
    pass: IdSchema,
    /** Où est la cuisine, vue du passe-plat: la salle ne la voit pas, et l'inverse. */
    kitchen: v.picklist(['north', 'east', 'south', 'west']),
    /** Où attend le premier client sans table (m, depuis le coin nord-ouest de l'intérieur). */
    queue: v.strictObject({
      x: FiniteSchema,
      y: FiniteSchema,
      /** Vers où la file s'allonge. */
      toward: v.picklist(['north', 'east', 'south', 'west']),
    }),
    /** Crochets à tabliers: on y prend son poste, on y échange les casquettes. */
    hooks: v.strictObject({ salle: IdSchema, cuisine: IdSchema }),
    /** Feux (un plat chacun), plans de travail, plonge. */
    cook: Objects,
    prep: Objects,
    sink: IdSchema,
  }),
  /** Plats de la maison, toujours à l'ardoise, même si le duo n'en connaît pas la recette. */
  house: v.pipe(v.array(IdSchema), v.maxLength(3)),
  levels: v.pipe(v.array(ServiceLevelSchema), v.minLength(1), v.maxLength(5)),
  /** Plats que le patron impose aux niveaux `imposed`, connus du duo ou non. */
  impose: v.exactOptional(v.pipe(v.array(IdSchema), v.minLength(1), v.maxLength(8))),
  /** Autres créneaux (le soir, les fêtes). */
  sessions: v.exactOptional(v.pipe(v.array(ServiceSessionSchema), v.maxLength(4))),
  /** Points d'amitié du patron, à chacun: service mené au bout, et en plus s'il est réussi. */
  bond: v.exactOptional(
    v.strictObject({
      finished: v.pipe(IntSchema, v.minValue(0), v.maxValue(50)),
      success: v.pipe(IntSchema, v.minValue(0), v.maxValue(50)),
    }),
  ),
  /** Étoiles à partir desquelles la consigne dit les tours de main plutôt que les bases. */
  tricks: Stars,
  /** Patience d'un client dont le type a disparu des fiches (s). */
  patience: Seconds,
  /** Pourboire d'une table servie (centimes): du plus petit au plus grand. */
  tip: v.strictObject({ min: CentsSchema, max: CentsSchema }),
  /** Petit bonus par tranche de clients servis sans attente. */
  calm: v.strictObject({ every: v.pipe(IntSchema, v.minValue(1)), cents: CentsSchema }),
  /**
   * Récompenses données une seule fois, au premier service qui sert au moins `served` clients et
   * trouve les conditions `when` vraies à sa fermeture (compteurs du service à jour).
   */
  rewards: v.pipe(
    v.array(
      v.strictObject({
        id: IdSchema,
        served: v.pipe(IntSchema, v.minValue(0), v.maxValue(24)),
        when: v.exactOptional(v.array(ConditionSchema)),
        effects: v.pipe(v.array(EffectSchema), v.minLength(1), v.maxLength(6)),
      }),
    ),
    v.maxLength(6),
  ),
  lines: ServiceLinesSchema,
});
export type ServiceDef = v.InferOutput<typeof ServiceSchema>;
