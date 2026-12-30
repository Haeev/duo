/**
 * Contrat d'une action de la touche d'action. Une cible est toujours un objet visible: un meuble
 * (ses briques), un objet posé au sol, un habitant. Chaque action tient dans un fichier de ce
 * dossier et s'inscrit dans `registre.ts`.
 */
import type { Content } from '../../donnees/charger';
import type { Brick, BrickId } from '../../donnees/schemas/briques';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { BrickStates } from '../../etat/briques';
import type { DeepReadonly, ReadonlyWorld } from '../../etat/monde';
import type { SimContext } from '../noyau/systemes';

/**
 * Ce que lit un contrôle (`refuse`) ou la visée: l'état transmis et le contenu, rien d'autre.
 * L'invité peut donc évaluer la même cible que l'hôte pour prédire son geste (ADR 0020).
 * Un `SimContext` convient aussi.
 */
export interface Look {
  readonly content: Content;
  readonly world: ReadonlyWorld;
}

/** Geste court joué avant l'effet (1,5 s au plus, validé par les données). */
export interface GestureSpec {
  readonly clip: string;
  readonly seconds: number;
  /** Geste long (la toilette): une direction l'interrompt, il échappe au plafond de 1,5 s. */
  readonly long?: boolean;
}

/** Le meuble visé: son instance, la brique déclarée dans ses données et l'état de ses briques. */
export interface BrickTarget<B extends Brick = Brick, S = BrickStates> {
  readonly id: string;
  /** Type du meuble (`donnees/commun/meubles/<type>.json`). */
  readonly type: string;
  readonly x: number;
  readonly y: number;
  readonly rotation: 0 | 1 | 2 | 3;
  readonly params: B;
  readonly states: S;
}
export type BrickView<B extends Brick = Brick> = BrickTarget<B, DeepReadonly<BrickStates>>;

export interface BrickBehaviour<B extends Brick = Brick> {
  /** Verbe de la bulle d'action quand la brique n'en porte pas dans ses données. */
  readonly verb: string;
  /** Verbe selon la cible et l'outil en main (bêcher, semer, arroser); absent: `verb`. Pur. */
  verbOf?(look: Look, player: PlayerIndex, target: BrickView<B>): string;
  /** Clé de la proposition (`Aim.key`), si `verbOf` y met une valeur qui change. Pur. */
  keyOf?(look: Look, player: PlayerIndex, target: BrickView<B>): string;
  /** Geste joué avant l'effet; absent ou `null`: l'effet est immédiat. */
  gesture?(look: Look, player: PlayerIndex, target: BrickView<B>): GestureSpec | null;
  /** Vrai: la brique n'offre rien en ce moment, son meuble n'est pas une cible (verrou ouvert). Pur. */
  inert?(look: Look, player: PlayerIndex, target: BrickView<B>): boolean;
  /** Clé de texte du refus, ou `null` si la brique peut servir à ce joueur maintenant. Pur. */
  refuse(look: Look, player: PlayerIndex, target: BrickView<B>): string | null;
  /**
   * `false`: pas de nouveau contrôle à la fin du geste (un geste long qui comble un besoin
   * finirait refusé une fois le besoin comblé). Absent: contrôle refait.
   */
  readonly recheckAtEnd?: boolean;
  /** La brique sert: effet sur l'état (à la fin du geste s'il y en a un). */
  use(sim: SimContext, player: PlayerIndex, target: BrickTarget<B>): void;
}

export type BrickRegistry = {
  readonly [K in BrickId]?: BrickBehaviour<Extract<Brick, { brick: K }>>;
};

/** Actions sur ce qui n'est pas un meuble: objet au sol, habitant. */
export interface EntityBehaviour {
  readonly verb: string;
  gesture?(look: Look, player: PlayerIndex, id: string): GestureSpec | null;
  refuse(look: Look, player: PlayerIndex, id: string): string | null;
  use(sim: SimContext, player: PlayerIndex, id: string): void;
}

export type AimKind = 'prop' | 'ground' | 'villager' | 'vehicle';
/**
 * `service`: ce qu'offre un meuble au poste de ce joueur pendant un service (`simulation/service/`);
 * `archive`: le meuble est le pupitre d'un dossier ouvert (`simulation/rapprochements/`);
 * `tram`: la portière d'une rame à quai, le panneau d'un arrêt (`simulation/tramway/`).
 */
export type ActionId = BrickId | 'pickup' | 'talk' | 'vehicle' | 'service' | 'archive' | 'tram';

/** La cible de la touche d'action d'un joueur et ce que fera l'appui. */
export interface Aim {
  readonly kind: AimKind;
  /**
   * Identifiant dans l'état: instance de meuble, habitant, `sol-<n>` pour un objet au sol,
   * `vehicule-<id>` ou `remise-<id>` pour un véhicule de voie (`vehicules/cible.ts`).
   */
  readonly id: string;
  readonly action: ActionId;
  /** Un seul verbe, à montrer avant l'appui. */
  readonly verb: string;
  /**
   * Ce que propose la bulle, quand son verbe porte une valeur qui change (un prix, un numéro de
   * ticket); absente: le verbe suffit. Lue par `offerKey`.
   */
  readonly key?: string;
  /** Seconde réponse, à la touche de validation (« Dormir sans réveil »); absente: une seule action. */
  readonly second?: string;
  /** Ce qu'il faut savoir avant d'appuyer (durée, prix), sous le verbe; absent: le verbe suffit. */
  readonly detail?: string;
  /** Le verbe se fait à la touche de validation, et non d'action (« Couper le réveil »). */
  readonly byConfirm?: true;
  /** Clé de texte de ce qui manque; `null`: l'appui agit. */
  readonly refusal: string | null;
  /** Point visé (m), pour la bulle et le cap du personnage. */
  readonly x: number;
  readonly y: number;
}

/** Où est la cible cherchée seule (`only` de la visée): écrit par la visée. */
export interface Near {
  /** Distance (m); infinie: elle n'est plus là. `null`: ce joueur ne vise rien en ce moment. */
  distance: number | null;
}

/** Ce que propose une bulle, sans prix ni numéro: deux machines y lisent la même chose. */
export function offerKey(aim: Pick<Aim, 'verb' | 'key'>): string {
  // Coupée à ce que le message admet (`LabelSchema`): les deux machines coupent au même endroit.
  return (aim.key ?? aim.verb).slice(0, 40);
}
