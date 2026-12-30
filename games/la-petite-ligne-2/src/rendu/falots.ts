/**
 * Falots des gardes: la lanterne que chaque joueur porte à la ceinture dans un lieu qui la déclare
 * (`lantern` de `lieu.json`). Une lampe courte par joueur, la nuit seulement; sans déclaration, aucune
 * (Aubrune, Hautefonte). Un fait d'histoire peut la baisser ou l'éteindre (`dims`). Logique pure,
 * sans Three.js: le moteur donne les places affichées et ajoute ces lampes à celles du lieu.
 */
import type { PlaceDef } from '../donnees/schemas/lieu';
import type { Condition } from '../donnees/schemas/regles';
import { hex } from './encre/couches';
import type { Lamp } from './encre/matiere';

type LanternDef = NonNullable<PlaceDef['lantern']>;

/** À la ceinture (m au-dessus du sol): plus haut que les objets bas, sous le visage. */
const BELT = 0.85;
/** Durée d'un changement de part, de plein à éteint (s): une scène le baisse sans à-coup. */
const DIM_SECONDS = 1.5;
/** Loin de tout: la lampe d'un joueur qu'on ne montre pas ne prend aucune place. */
const NOWHERE = 1e6;

interface Falot extends Lamp {
  x: number;
  y: number;
  z: number;
  share: number;
}

/** Part voulue du falot: celle du premier `dims` dont toutes les conditions sont vraies, sinon 1. */
export function lanternShare(
  def: LanternDef,
  holds: (conditions: readonly Condition[]) => boolean,
): number {
  return def.dims?.find((dim) => holds(dim.when))?.share ?? 1;
}

export class Falots {
  /** Une par joueur; vide si le lieu n'en déclare pas. Les mêmes objets d'une image à l'autre. */
  lamps: readonly Falot[] = [];
  private def: LanternDef | undefined;
  /** Première image du lieu: chaque falot prend sa part d'un coup. */
  private fresh = true;

  /** Le lieu affiché; ses lampes sont neuves à chaque déclaration. */
  setPlace(def: LanternDef | undefined): void {
    if (def === this.def) return;
    this.def = def;
    this.fresh = true;
    this.lamps =
      def === undefined
        ? []
        : [0, 1].map(() => ({
            x: NOWHERE,
            y: BELT,
            z: NOWHERE,
            radius: def.radius,
            gain: def.gain,
            shadow: false,
            // Premier rang: elle s'allume avec la première lampe de la rue, jamais de jour.
            phase: 0,
            share: 1,
            ...(def.color === undefined ? {} : { color: hex(def.color) }),
          }));
  }

  /** Suit les joueurs affichés (`null`: absent de l'image). `dt` infini: part prise d'un coup. */
  update(
    dt: number,
    at: (player: 0 | 1) => { readonly x: number; readonly y: number } | null,
    groundAt: (x: number, y: number) => number,
    holds: (player: 0 | 1, conditions: readonly Condition[]) => boolean,
  ): void {
    const { def } = this;
    if (def === undefined) return;
    for (const player of [0, 1] as const) {
      const lamp = this.lamps[player];
      if (lamp === undefined) continue;
      const seen = at(player);
      lamp.x = seen?.x ?? NOWHERE;
      lamp.z = seen?.y ?? NOWHERE;
      lamp.y = BELT + (seen === null ? 0 : groundAt(seen.x, seen.y));
      const goal = lanternShare(def, (when) => holds(player, when));
      const step = this.fresh ? 1 : dt / DIM_SECONDS;
      lamp.share =
        goal > lamp.share ? Math.min(goal, lamp.share + step) : Math.max(goal, lamp.share - step);
    }
    this.fresh = false;
  }
}
