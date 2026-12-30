/**
 * Tranche « lieu »: l'état d'un lieu. Tous les lieux visités sont dans le monde et dans la
 * sauvegarde; seul le lieu courant est simulé et transmis (ADR 0018).
 */
import * as v from 'valibot';
import { InsectsStateSchema } from '../donnees/schemas/collections';
import {
  CentsSchema,
  FiniteSchema,
  IdSchema,
  IntSchema,
  PlayerIndexSchema,
} from '../donnees/schemas/communs';
import { BrickStatesSchema } from './briques';
import { VillagerLifeStateSchema } from './habitants';
import { BodySchema, StackSchema, withoutFields } from './joueur';
import { HousingStateSchema } from './logement';
import { FishingPlaceStateSchema } from './peche';
import { ArchiveStatesSchema } from './rapprochements';
import { ServiceStateSchema } from './service';
import { TramStateSchema } from './tramway';
import { RailVehiclesSchema } from './vehicules';

/**
 * Meubles posés au plus par lieu, tous logements confondus. Tenue avant la pose par le mode déco et
 * les meubles de départ (`simulation/logement/`): le schéma refuserait le lieu entier au-delà. Une
 * partie de la 0.24.0, sans cette règle, peut la dépasser: `sauvegarde/format.ts` range le surplus.
 */
export const PLACED_MAX = 200;

const villagerSlow = {
  /** Déjà rencontré par chaque joueur. */
  met: v.tuple([v.boolean(), v.boolean()]),
  /** Joueur à qui il parle. */
  talkingWith: v.nullable(PlayerIndexSchema),
  /** Vie au fil du planning (`etat/habitants.ts`), pour les habitants qui en ont un. */
  life: v.exactOptional(VillagerLifeStateSchema),
} as const;

export const VillagerSlowSchema = v.strictObject(villagerSlow);
export const VillagerSchema = v.strictObject({ ...villagerSlow, body: BodySchema });
export type VillagerState = v.InferOutput<typeof VillagerSchema>;

/** Meuble posé par un joueur (mode déco): même catalogue et mêmes briques que ceux de la carte. */
export const PlacedPropSchema = v.strictObject({
  /** Identifiant d'instance, `pose-<n>`: il ne croise jamais ceux de la carte. */
  id: IdSchema,
  type: IdSchema,
  x: FiniteSchema,
  y: FiniteSchema,
  rotation: v.picklist([0, 1, 2, 3]),
});

/** Objet posé au sol par un joueur (« Poches pleines »: ce qui ne rentre pas reste là). */
export const GroundItemSchema = v.strictObject({
  id: v.pipe(IntSchema, v.minValue(0)),
  stack: StackSchema,
  x: FiniteSchema,
  y: FiniteSchema,
  /** Joueur qui l'a posé là exprès (pas tombé d'une poche pleine): une porte passe devant, pour lui. */
  by: v.exactOptional(v.picklist([0, 1])),
});

/**
 * Journée d'un commerce: jour et centimes dépensés en rachats ce jour-là; par article vendu, le
 * premier jour de sa période de réassort et les exemplaires vendus depuis.
 */
export const ShopDaySchema = v.strictObject({
  day: v.pipe(IntSchema, v.minValue(1)),
  spent: CentsSchema,
  sold: v.record(
    IdSchema,
    v.tuple([v.pipe(IntSchema, v.minValue(1)), v.pipe(IntSchema, v.minValue(0))]),
  ),
});
export type ShopDay = v.InferOutput<typeof ShopDaySchema>;

const placeSlow = {
  /** Jour du départ des joueurs, pour le rattrapage au retour; `null`: ils y sont. */
  leftOn: v.nullable(v.pipe(IntSchema, v.minValue(1))),
  /** Meubles posés par les joueurs. */
  placed: v.pipe(v.array(PlacedPropSchema), v.maxLength(PLACED_MAX)),
  nextPlacedId: v.pipe(IntSchema, v.minValue(0)),
  /** État des briques de chaque meuble (carte et joueurs), par identifiant d'instance. */
  objects: v.record(IdSchema, BrickStatesSchema),
  /** 80 au plus: au-delà, le rangement retire les plus anciens (budget de la tranche, `reseau/canaux.ts`). */
  ground: v.pipe(v.array(GroundItemSchema), v.maxLength(80)),
  nextGroundId: v.pipe(IntSchema, v.minValue(0)),
  /** Dernier jour où les objets au sol de la carte ont été posés ou ont réapparu; absent: pas encore (`simulation/sac/sol.ts`). */
  groundDay: v.exactOptional(v.pipe(IntSchema, v.minValue(1))),
  /** Journée de chaque commerce du lieu (stock vendu, rachats du jour): `simulation/commerces/`. */
  shops: v.exactOptional(v.record(IdSchema, ShopDaySchema)),
  /** Insectes posés (`simulation/collections/insectes.ts`). */
  insects: v.exactOptional(InsectsStateSchema),
  /** Logements du lieu (`simulation/logement/`), créés à la première visite. */
  housing: v.exactOptional(v.record(IdSchema, HousingStateSchema)),
  /** Pêche (`etat/peche.ts`), absente tant que personne n'a pêché ici. */
  fishing: v.exactOptional(FishingPlaceStateSchema),
  /** Véhicules de voie du lieu (`simulation/vehicules/`); absent d'ici: rangé dans sa remise. */
  vehicles: v.exactOptional(RailVehiclesSchema),
  /** Service de restaurant en cours (`simulation/service/`), absent hors service. */
  service: v.exactOptional(ServiceStateSchema),
  /** Tramway (`simulation/tramway/`): joueurs à bord, rendez-vous donnés; absent avant le premier. */
  tramway: v.exactOptional(TramStateSchema),
  /**
   * Prochains silences de la musique (`simulation/ambiance/`): début et fin, en secondes d'heure de
   * session. Donnée de séance: jamais sauvegardée. Absent: aucun silence ne vient.
   */
  calm: v.exactOptional(
    v.pipe(
      v.array(v.tuple([v.pipe(IntSchema, v.minValue(0)), v.pipe(IntSchema, v.minValue(0))])),
      v.maxLength(5),
    ),
  ),
  /**
   * Thème d'arrivée (`simulation/ambiance/`), écrit par l'hôte seul: 0, attendez; sinon l'heure de
   * session (s) où les deux machines le jouent. Donnée de séance: jamais sauvegardée. Absent: rien.
   */
  theme: v.exactOptional(v.pipe(IntSchema, v.minValue(0))),
  /**
   * Silences de l'ambiance écrits pour une scène (`simulation/ambiance/silence.ts`), annoncés comme
   * `calm`. Donnée de séance: l'hôte l'efface à son premier pas. Absent: aucun.
   */
  hush: v.exactOptional(
    v.pipe(
      v.array(v.tuple([v.pipe(IntSchema, v.minValue(0)), v.pipe(IntSchema, v.minValue(0))])),
      v.maxLength(5),
    ),
  ),
  /** Dossiers d'archives ouverts (`simulation/rapprochements/`), absent: aucun. */
  archives: v.exactOptional(ArchiveStatesSchema),
} as const;

/** Ce qui part dans la tranche « lieu »: tout, sauf les positions des habitants (canal rapide). */
export const PlaceSlowSchema = v.strictObject({
  ...placeSlow,
  villagers: v.record(IdSchema, VillagerSlowSchema),
});
export type PlaceSlow = v.InferOutput<typeof PlaceSlowSchema>;

export const PlaceStateSchema = v.strictObject({
  ...placeSlow,
  villagers: v.record(IdSchema, VillagerSchema),
});
export type PlaceState = v.InferOutput<typeof PlaceStateSchema>;

export function slowOfPlace(place: PlaceState): PlaceSlow {
  const villagers: PlaceSlow['villagers'] = {};
  // Tout sauf la position, qui part par le canal rapide: un champ ajouté à l'habitant suit.
  for (const [id, villager] of Object.entries(place.villagers))
    villagers[id] = withoutFields(villager, ['body']);
  // Tout le reste part tel quel: un champ ajouté au lieu par un système est transmis sans code
  // de plus (`reseau/par-cles.ts`, mission M3).
  return { ...place, villagers };
}
