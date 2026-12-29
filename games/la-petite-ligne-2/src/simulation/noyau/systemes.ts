/**
 * Points d'extension de la simulation. Chaque lot expose un `GameSystem` depuis l'`index.ts` de
 * son dossier; la liste `SYSTEMS` est déjà branchée: un lot n'édite que son dossier. Un système qui ne
 * sert que dans certains lieux (ADR 0031) ne s'ajoute pas ici: `systemes-de-lieu.ts` a déjà sa place.
 */
import type { RandomSource } from '@duo/sdk/sim';
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { PlaceState } from '../../etat/lieu';
import type { Slice, WorldState } from '../../etat/monde';
import { ambienceSystem } from '../ambiance/index';
import { needsSystem } from '../besoins/index';
import { fishingSystem } from '../peche/index';
import { brickSystem } from '../briques/index';
import { shopSystem } from '../commerces/index';
import { cookingSystem } from '../cuisine/index';
import { craftSystem } from '../fabrication/index';
import { dialogueSystem } from '../dialogues/index';
import { cropSystem } from '../cultures/index';
import { toolSystem } from '../outils/index';
import { villagerSystem } from '../habitants/index';
import { questSystem } from '../quetes/index';
import { collectionSystem } from '../collections/index';
import { worldTimeSystem } from '../monde/index';
import { housingSystem } from '../logement/index';
import { placeSystem } from '../lieux/index';
import { bagSystem } from '../sac/index';
import { sceneSystem } from '../scenes/index';
import { travelSystem } from '../voyage/index';
import { farmSystem } from '../elevage/index';
import { vehicleSystem } from '../vehicules/index';
import { musicSystem } from '../musique/index';
import { orderSystem } from '../commandes/index';
import { requestSystem } from '../demandes/index';
import { assistSystem } from '../aide/index';
import { skittlesSystem } from '../quilles/index';
import { archiveSystem } from '../rapprochements/index';
import { serviceSystem } from '../service/index';
import { raceSystem } from '../courses/index';
import { streetSystem } from '../rue/index';
import type { Intent, StepInput } from './entrees';
import type { GameEvent } from './evenements';
import { placeSystems } from './systemes-de-lieu';

/** Ce que reçoit un système à chaque pas, chez l'hôte seulement. */
export interface SimContext {
  readonly world: WorldState;
  readonly content: Content;
  /** Durée d'un pas, en secondes. */
  readonly dt: number;
  /** Aléa à graine (jamais `Math.random`). */
  readonly random: RandomSource;
  /** Commandes du pas de chaque joueur. */
  readonly inputs: readonly [StepInput, StepInput];
  emit(event: GameEvent): void;
  /** Événements déjà émis pendant ce pas (un système placé après les autres peut y réagir). */
  readonly events?: readonly GameEvent[];
  /**
   * À appeler après toute écriture dans une tranche lente: elle repart alors vers l'invité.
   * Les champs du canal rapide (`body`, `needs`, `minutes`) n'en ont pas besoin.
   */
  touch(slice: Slice): void;
}

/**
 * Pourquoi l'activité d'un joueur ne peut pas continuer telle quelle:
 * - `pause`: la plateforme arrête les pas (Échap, liaison perdue), mais pas les horloges des
 *   machines (heure de session, son);
 * - `reload`: la partie repart d'une sauvegarde, aucune interface n'est ouverte chez personne.
 */
export type Interruption = 'pause' | 'reload';

export interface GameSystem {
  readonly id: string;
  /** Un pas de simulation, après les intentions du pas. */
  step?(sim: SimContext): void;
  /**
   * Intention reçue: le système traite les siennes et ignore les autres. Vrai: elle a servi, les
   * systèmes suivants ne la reçoivent pas (un appui ne fait pas descendre du tram ET manger).
   */
  intent?(sim: SimContext, player: PlayerIndex, intent: Intent): unknown;
  /**
   * Règle des coupures: le système dit ici comment l'activité de `player` s'annule quand elle ne
   * peut pas se suspendre, sans rien lui coûter (ce qu'elle avait pris est rendu). Sans cette
   * fonction, l'activité tient tout entière dans l'état du monde et sur l'horloge des pas: la
   * pause la suspend d'elle-même, et l'hôte la renvoie complète à l'invité à la reprise.
   * Tableau des activités: `docs/jeux/jeu-1/refonte/reconnexion-activites.md`.
   */
  interrupt?(sim: SimContext, player: PlayerIndex, why: Interruption): void;
  /**
   * Systèmes de lieu seulement: le duo quitte ce lieu pour un autre. Le système y range ce qui ne
   * doit pas l'attendre au retour.
   */
  leave?(sim: SimContext, place: PlaceState): void;
}

/** Ordre d'exécution à chaque pas. */
export const SYSTEMS: readonly GameSystem[] = [
  travelSystem,
  placeSystem,
  // Avant les briques: à bord, la touche d'action est un coup de balancier, pas une visée.
  vehicleSystem,
  // Juste après: il lit la position et les passagers que le véhicule vient de prendre au pas.
  raceSystem,
  // Avant les briques aussi: à bord d'une rame, la touche d'action fait descendre ou filer l'heure.
  placeSystems,
  brickSystem,
  bagSystem,
  shopSystem,
  needsSystem,
  dialogueSystem,
  toolSystem,
  cropSystem,
  villagerSystem,
  questSystem,
  sceneSystem,
  cookingSystem,
  craftSystem,
  worldTimeSystem,
  collectionSystem,
  housingSystem,
  fishingSystem,
  farmSystem,
  assistSystem,
  musicSystem,
  skittlesSystem,
  // Service de restaurant: après les briques (la touche d'action y mène) et les besoins.
  serviceSystem,
  // Dossiers d'archives: après les dialogues, qui libèrent un pupitre.
  archiveSystem,
  // Briques de la rue: fin des attentes et heure qui file quand les deux attendent.
  streetSystem,
  // Après les quêtes et les scènes: elle lit la scène du pas pour ne pas déranger un habitant.
  requestSystem,
  // Après tous les autres: il lit les objets reçus pendant le pas (`item_gained`).
  orderSystem,
  // En dernier: il annonce les silences de la musique d'après la scène et l'heure de la fin du pas.
  ambienceSystem,
];

/** Applique la règle des coupures aux deux joueurs (`GameSystem.interrupt`). */
export function interruptPlayers(sim: SimContext, why: Interruption): void {
  for (const player of [0, 1] as const)
    for (const system of SYSTEMS) system.interrupt?.(sim, player, why);
}
