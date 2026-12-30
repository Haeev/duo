/**
 * Briques de la rue (cahier de densité d'Hautefonte, 12-densite.md section 2.1; Combe-Veilleuse,
 * 13-densite.md, « lire »): lire, écouter, nourrir, attendre, regarder une vitrine. Petites,
 * réutilisables dans tous les lieux, déclarées dans la fiche d'un meuble (`bricks`). Fichier à
 * part: `briques.ts` les étale dans `BRICK_SCHEMAS`, `etat/briques.ts` y prend leurs états. Il
 * n'importe rien de `briques.ts` (import circulaire). Comportements: `simulation/rue/`.
 */
import * as v from 'valibot';
import { FiniteSchema, IdSchema, IntSchema, ItemIdSchema, TextSchema } from './communs';

/** Clé d'un fait de la mémoire (`regles.ts`, `FactKeySchema`), redite ici (import circulaire). */
const FactKey = v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]*(\.[a-z0-9-]+){0,3}$/));
/** Verbe de la bulle d'action, deux ou trois mots (même borne que `briques.ts`). */
const Verb = v.pipe(v.string(), v.minLength(2), v.maxLength(20));
/** Minute du jour (0 h: 0, minuit suivant: 1440). */
const Minute = v.pipe(IntSchema, v.minValue(0), v.maxValue(1440));
/** Plage d'heures d'un jour; elle peut passer minuit (`from` après `to`). */
const HoursSchema = v.strictObject({ from: Minute, to: Minute });

/** Rythme de renouvellement des textes à lire: chaque jour, chaque semaine, chaque saison. */
export const READ_ROTATIONS = ['day', 'week', 'season'] as const;

export const STREET_BRICK_SCHEMAS = [
  /**
   * Lire (affiche, plaque, horaire, journal, page de carnet): une carte de lecture s'ouvre chez
   * qui lit. Le texte du jour est tiré parmi `texts` par la graine de la partie et la période
   * (`rotation`): les deux joueurs lisent le même. `notebook`: fait que la première lecture
   * inscrit au carnet commun (lieu découvert, horaire, rumeur), au nom de qui a lu.
   */
  v.strictObject({
    brick: v.literal('read'),
    verb: v.exactOptional(Verb),
    title: v.pipe(v.string(), v.minLength(1), v.maxLength(60)),
    texts: v.pipe(v.array(TextSchema), v.minLength(1), v.maxLength(60)),
    rotation: v.picklist(READ_ROTATIONS),
    notebook: v.exactOptional(FactKey),
  }),
  /**
   * Écouter (musicien de rue, carillon, radio, conversation de passants): le joueur s'arrête et
   * écoute; `entry` est l'air du carnet (entrée de collection de source `tune`) qui entre aux
   * « airs entendus » à la première écoute de chaque joueur. `hours`: quand la source joue
   * (`null`: toujours); hors de ces heures, rien ne joue.
   */
  v.strictObject({
    brick: v.literal('listen'),
    entry: IdSchema,
    hours: v.nullable(HoursSchema),
  }),
  /**
   * Nourrir (pigeons, moineaux, chat, cheval de fiacre): un objet de `accepts` quitte le sac au
   * bout du geste, une fois par jour et par joueur. `flock`: le groupe animé qui accourt (nom lu
   * par le rendu); `bond`: lien d'un animal nommé, qui monte d'un point par jour nourri.
   */
  v.strictObject({
    brick: v.literal('feed'),
    verb: v.exactOptional(Verb),
    clip: IdSchema,
    seconds: v.pipe(FiniteSchema, v.minValue(0.1), v.maxValue(1.5)),
    accepts: v.pipe(v.array(ItemIdSchema), v.minLength(1), v.maxLength(12)),
    flock: IdSchema,
    bond: v.exactOptional(IdSchema),
  }),
  /**
   * Attendre (banc d'abri, banc de quai, carillon): on se pose devant un horaire, un compte à
   * rebours s'affiche. `what`: ce qu'on attend (« la rame »); passages toutes les `every`
   * minutes de `from` à `to` (minutes du jour). Le temps ne file plus vite que si les deux
   * joueurs attendent le même passage. Un meuble qui a aussi `sit` assoit qui attend.
   */
  v.strictObject({
    brick: v.literal('wait'),
    what: v.pipe(v.string(), v.minLength(1), v.maxLength(40)),
    every: v.pipe(IntSchema, v.minValue(1), v.maxValue(720)),
    from: Minute,
    to: Minute,
  }),
  /**
   * Regarder une vitrine: l'assortiment du commerce `shop` du lieu, ses prix, le besoin du jour
   * à la craie et la nouveauté de la semaine; un article se note sur la liste d'envies du carnet,
   * que l'autre joueur voit. `held`: étal tenu; tant que le commerçant est derrière, la touche
   * d'action parle à lui (et la boutique s'ouvre par son dialogue); absent, l'étal se regarde.
   */
  v.strictObject({ brick: v.literal('browse'), shop: IdSchema, held: v.optional(v.boolean()) }),
] as const;

/** Qui attend à ce meuble: la minute du jour du passage attendu, par joueur (`null`: personne). */
export const WaitStateSchema = v.pipe(
  v.array(v.nullable(v.pipe(IntSchema, v.minValue(0), v.maxValue(1440)))),
  v.length(2),
);
export type WaitState = v.InferOutput<typeof WaitStateSchema>;

/**
 * Mémoire de la brique `feed`: le dernier jour nourri et le pas où chacun a nourri (pour le
 * « à deux en même temps »), par joueur.
 */
export const FeedStateSchema = v.strictObject({
  days: v.pipe(v.array(v.pipe(IntSchema, v.minValue(0))), v.length(2)),
  ticks: v.pipe(v.array(v.pipe(IntSchema, v.minValue(0))), v.length(2)),
});
export type FeedState = v.InferOutput<typeof FeedStateSchema>;
