/**
 * Canaux et messages entre les deux machines (ADR 0007 et 0019). L'état part en tranches, une
 * par canal en mode `latest` (une tranche n'en écrase jamais une autre), chacune avec un budget
 * de taille: le SDK arrête la partie des deux côtés au-delà de 64 Kio par message.
 */
import * as v from 'valibot';
import { FiniteSchema, IdSchema, IntSchema, TickSchema } from '../donnees/schemas/communs';
import { SceneRunSchema, StoryStateSchema } from '../donnees/schemas/scene';
import { CommonSchema } from '../etat/commun';
import { StaminaValueSchema } from '../etat/endurance';
import { PlayerSlowSchema } from '../etat/joueur';
import { PlaceSlowSchema } from '../etat/lieu';
import type { Slice } from '../etat/monde';
import { ProgressSchema } from '../etat/progression';
import { IntentSchema, StepInputSchema } from '../simulation/noyau/entrees';
import { GameEventSchema } from '../simulation/noyau/evenements';
import {
  PROGRESS_PART_BUDGET_BYTES,
  PROGRESS_PART_CHANNEL,
  ProgressPartSchema,
} from './progression';
import { PLACE_PART_BUDGET_BYTES, PLACE_PART_CHANNEL, PlacePartSchema } from './etat-lieu';

/**
 * Canaux (0 à 15), les mêmes chez les deux. Le canal 5 est libre: la progression ne part plus en
 * tranche entière mais par différences et par morceaux, sur un canal fiable (`progression.ts`).
 * Le canal 7 est réservé aux activités (pêche, mini-jeux).
 */
export const CHANNEL = {
  guestInput: 0,
  common: 1,
  fast: 2,
  events: 3,
  players: 4,
  place: 6,
  /** Fiable, schéma `ProgressPartSchema`. */
  progressPart: PROGRESS_PART_CHANNEL,
  /** Fiable, schéma `PlacePartSchema`: l'état lent du lieu par différences et par morceaux (M3). */
  placePart: PLACE_PART_CHANNEL,
} as const;

/** Limite du SDK par message, en octets: au-delà, il arrête la partie des deux côtés. */
export const SDK_MESSAGE_BYTES = 65_536;

/**
 * Budget de chaque message, en octets de JSON. Tenu par `tests/tailles.test.ts`, qui garde 15 % de
 * libre dans « commun »; dépassé en jeu, l'hôte le journalise et le message part quand même.
 */
export const BUDGET_BYTES = {
  guestInput: 2048,
  common: 1024,
  fast: 3072,
  events: 4096,
  players: 8192,
  /** Taille de la progression entière: plus un message, mais la borne de l'état (sauvegarde, test « au pire »). */
  progress: 32_768,
  place: 32_768,
  /** Un morceau de progression. */
  progressPart: PROGRESS_PART_BUDGET_BYTES,
  /** Un morceau de l'état du lieu (M3). */
  placePart: PLACE_PART_BUDGET_BYTES,
} as const;

/**
 * Borne de l'état des meubles d'un lieu (`place.objects`), en octets de JSON (ADR 0022). Dans un
 * grand lieu, il ne tient plus dans la tranche « lieu » au pire (59 Ko mesurés pour Aubrune): il
 * part par différences et par morceaux sur le canal 5, comme la progression (lot L1). Ce n'est
 * pas une taille de message: aucun message ne dépasse 32 Kio.
 *
 * Garde d'essai, aucun effet en jeu; pire atteignable mesuré: 88 989 octets (Aubrune, 51 armoires
 * pleines), reçus entiers par l'invité (`tests/reseau-murs.test.ts`).
 */
export const PLACE_OBJECTS_STATE_BYTES = 65_536;

/** Une tranche lourde part au plus tous les N pas; « joueurs » et « commun » partent au pas même, le lieu aussi pour `SERVICE_HANDS`. */
export const SLICE_EVERY_TICKS: Readonly<Record<Slice, number>> = {
  common: 1,
  players: 1,
  progress: 15,
  place: 6,
};
/** Champs du service (`etat/service.ts`) qui font partir le lieu au pas même: ce que les mains
 * font, l'étoile qu'elles choisissent et les assiettes qu'elles peuvent prendre. */
export const SERVICE_HANDS = [
  'work',
  'carry',
  'pick',
  'posts',
  'swap',
  'stars',
  'tickets',
] as const;
/** Sans changement, chaque tranche repart quand même tous les N pas (filet de sécurité). */
export const SLICE_KEEPALIVE_TICKS = 150;

/** Invité vers hôte: ses commandes depuis le dernier envoi et ses intentions. */
export const GuestInputSchema = v.strictObject({
  inputs: v.pipe(v.array(StepInputSchema), v.maxLength(16)),
  intents: v.pipe(v.array(IntentSchema), v.maxLength(16)),
});
export type GuestInput = v.InferOutput<typeof GuestInputSchema>;

/** Un mobile: x, y, cap, vitesse. */
const MoverSchema = v.tuple([FiniteSchema, FiniteSchema, FiniteSchema, FiniteSchema]);
/** Les trois jauges: faim, sommeil, hygiène. */
const GaugesSchema = v.tuple([FiniteSchema, FiniteSchema, FiniteSchema]);

/** Ce qui bouge à chaque pas: positions, heure, jauges des besoins et endurance. */
export const FastSchema = v.strictObject({
  tick: TickSchema,
  /** Dernière commande de l'invité jouée par l'hôte (réconciliation de la prédiction), -1 avant la première. */
  ack: v.pipe(IntSchema, v.minValue(-1)),
  minutes: FiniteSchema,
  /** Jour de cette heure: lu dans « commun », il passait l'aube avant ou après elle. */
  day: v.pipe(IntSchema, v.minValue(1)),
  /** Lieu de ces positions: pendant un voyage, l'invité écarte un instantané d'un lieu qu'il n'a pas encore. */
  place: IdSchema,
  players: v.tuple([MoverSchema, MoverSchema]),
  needs: v.tuple([GaugesSchema, GaugesSchema]),
  /** Jauge d'endurance de chaque joueur (part de la jauge de base). */
  stamina: v.tuple([StaminaValueSchema, StaminaValueSchema]),
  /** Habitants du lieu courant, dans l'ordre de ses données. */
  villagers: v.pipe(v.array(MoverSchema), v.maxLength(32)),
});
export type FastMessage = v.InferOutput<typeof FastSchema>;

export const EventsSchema = v.strictObject({
  tick: TickSchema,
  events: v.pipe(v.array(GameEventSchema), v.maxLength(64)),
});
export type EventsMessage = v.InferOutput<typeof EventsSchema>;

/** Les tranches lentes, validées champ par champ chez l'invité. */
export const SLICE_SCHEMAS = {
  /**
   * `seed`: la graine de la partie. Elle ne change jamais, mais des lectures communes aux deux
   * machines en tirent leurs résultats (le besoin du jour des boutiques, `commerces/prix.ts`):
   * sans elle, l'invité voyait un autre besoin du jour, donc d'autres prix, que ceux de l'hôte.
   */
  common: v.strictObject({ tick: TickSchema, seed: IntSchema, common: CommonSchema }),
  players: v.strictObject({
    tick: TickSchema,
    players: v.tuple([PlayerSlowSchema, PlayerSlowSchema]),
  }),
  progress: v.strictObject({ tick: TickSchema, progress: ProgressSchema }),
  place: v.strictObject({ tick: TickSchema, id: IdSchema, place: PlaceSlowSchema }),
} as const;
const StoryEntries = v.omit(StoryStateSchema, ['queue']).entries;
const RankSchema = v.pipe(IntSchema, v.minValue(0));
/** Deux « oui ou non » en un chiffre: 1 pour le premier, 2 pour le second (13 octets en booléens). */
const PairSchema = v.picklist([0, 1, 2, 3]);
/**
 * « commun » tel qu'il voyage (`packCommon`, `tranches.ts`). Les annonces de demain y sont le rang
 * de leur fiche dans le calendrier du lieu, le même des deux côtés, comme les habitants du canal
 * rapide: en toutes lettres, elles prenaient à elles seules le quart du budget. Une annonce sans
 * fiche garde son nom. La scène en cours aussi est un rang; sans fiche,
 * elle garde son nom. La file, toujours vide pour l'invité, ne voyage pas. Ce que
 * la scène a de lu et de fait tient en deux chiffres: la place des scènes rangées (QF01) est prise
 * là. La scène ne dit pas son lieu: c'est toujours le lieu courant.
 */
export const CommonWireSchema = v.strictObject({
  tick: TickSchema,
  seed: IntSchema,
  common: v.strictObject({
    ...CommonSchema.entries,
    outlook: v.exactOptional(
      v.strictObject({
        ...CommonSchema.entries.outlook.wrapped.entries,
        events: v.pipe(v.array(v.union([RankSchema, IdSchema])), v.maxLength(8)),
      }),
    ),
    story: v.exactOptional(
      v.strictObject({
        ...StoryEntries,
        scene: v.nullable(
          v.strictObject({
            ...v.omit(SceneRunSchema, ['place']).entries,
            id: v.union([RankSchema, IdSchema]),
            read: PairSchema,
            parts: PairSchema,
          }),
        ),
        /** Les scènes rangées de ce lieu, un nombre chacune (`shelvedCode`, `tranches.ts`). */
        paused: v.exactOptional(v.pipe(v.array(RankSchema), v.maxLength(8))),
        /** Sans sa fin de chapitre: l'hôte seul la pose. */
        departure: v.exactOptional(v.omit(StoryEntries.departure.wrapped, ['ending', 'arrival'])),
        train: v.exactOptional(
          v.strictObject({
            ...StoryEntries.train.wrapped.entries,
            place: v.exactOptional(IdSchema),
          }),
        ),
      }),
    ),
  }),
});
export type CommonWire = v.InferOutput<typeof CommonWireSchema>;

export type SliceMessage<S extends Slice> = v.InferOutput<(typeof SLICE_SCHEMAS)[S]>;

/** La progression par morceaux (canal `progressPart`, fiable): schéma tenu par `progression.ts`. */
export { ProgressPartSchema };
/** L'état du lieu par morceaux (canal `placePart`, fiable): schéma tenu par `etat-lieu.ts`. */
export { PlacePartSchema };
