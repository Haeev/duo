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
});
export type ClientTypeDef = v.InferOutput<typeof ClientTypeSchema>;

/** Un niveau de service (étoiles): le dernier dont les conditions sont vraies se joue. */
export const ServiceLevelSchema = v.strictObject({
  stars: v.pipe(IntSchema, v.minValue(1), v.maxValue(5)),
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
});
export type ServiceLevelDef = v.InferOutput<typeof ServiceLevelSchema>;

export const ServiceSchema = v.strictObject({
  schema: FileVersionSchema,
  id: IdSchema,
  name: LabelSchema,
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
      v.array(v.strictObject({ table: IdSchema, seat: IdSchema })),
      v.minLength(1),
      v.maxLength(8),
    ),
    /** Le passe-plat: la seule chose que les deux postes partagent. */
    pass: IdSchema,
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
  /** Pourboire d'une table servie (centimes): du plus petit au plus grand. */
  tip: v.strictObject({ min: CentsSchema, max: CentsSchema }),
  /** Petit bonus par tranche de clients servis sans attente. */
  calm: v.strictObject({ every: v.pipe(IntSchema, v.minValue(1)), cents: CentsSchema }),
  /** Récompenses données une seule fois, au premier service qui sert au moins `served` clients. */
  rewards: v.pipe(
    v.array(
      v.strictObject({
        id: IdSchema,
        served: v.pipe(IntSchema, v.minValue(0), v.maxValue(24)),
        effects: v.pipe(v.array(EffectSchema), v.minLength(1), v.maxLength(6)),
      }),
    ),
    v.maxLength(6),
  ),
  /** Ce que crie le patron, par moment. */
  lines: v.strictObject({
    start: Shout,
    order: v.pipe(v.array(Shout), v.minLength(1), v.maxLength(6)),
    ready: v.pipe(v.array(Shout), v.minLength(1), v.maxLength(6)),
    half: Shout,
    end: Shout,
  }),
});
export type ServiceDef = v.InferOutput<typeof ServiceSchema>;
