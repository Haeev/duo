/**
 * Pas de côté d'un passant devant un joueur ou un habitant (ADR 0026, décision 5). Logique pure,
 * sans Three.js: calculée à l'image par le rendu à partir des personnages affichés, jamais lue par
 * la simulation. Le pas voulu (`sidestep`) se tire des positions; il change de côté quand une
 * personne coupe la ligne du passant, alors le décalage affiché le rejoint à vitesse bornée
 * (`SidestepMemory`): jamais de saut. Le passant ne ralentit jamais (son horaire est celui des
 * deux machines), ne sort pas de son couloir et ne bloque personne.
 */
import type { CrowdWalker } from '../../simulation/foule';
import { CROWD_LOOK, type CrowdLook } from './reglages';

/** Une personne à éviter, en coordonnées de la carte. */
export interface CrowdObstacle {
  x: number;
  y: number;
}

function smooth(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/**
 * Décalage (m, le long de la normale `nx`, `ny` du passant) qui l'écarte des `count` premières
 * personnes de `obstacles` (et des autres passants, `extra`). Borné par `maxSide` et par le jeu
 * laissé dans le couloir.
 */
export function sidestep(
  walker: Readonly<CrowdWalker>,
  obstacles: readonly CrowdObstacle[],
  count: number,
  look: CrowdLook['avoid'] = CROWD_LOOK.avoid,
  extra = 0,
): number {
  let push = 0;
  for (let i = 0; i < count; i++) {
    const o = obstacles[i];
    if (o === undefined) continue;
    const dx = o.x - walker.x;
    const dy = o.y - walker.y;
    // Devant (positif) ou derrière, le long de sa marche; et de côté, le long de la normale.
    const ahead = dx * walker.fx + dy * walker.fy;
    const across = dx * walker.nx + dy * walker.ny;
    const gap = Math.abs(across);
    if (gap >= look.clearance) continue;
    const before = smooth((look.near.ahead + look.fade - ahead) / look.fade);
    const after = smooth((ahead + look.near.behind + look.fade) / look.fade);
    const weight = Math.min(before, after);
    if (weight <= 0) continue;
    // Du côté opposé à la personne; pile sur sa ligne, vers le milieu du couloir s'il y a la place
    // (côté du plus grand jeu), toujours le même côté donc sans hésitation d'une image à l'autre.
    const away = across > 0 ? -1 : across < 0 ? 1 : walker.high >= -walker.low ? 1 : -1;
    // Plus elle est près de sa ligne, plus il s'écarte; à `clearance`, plus rien (continu).
    push += away * (look.clearance - gap) * weight;
  }
  // `extra`: l'écart voulu entre passants (`crowdSpacing`), borné avec le reste.
  const bounded = Math.max(-look.maxSide, Math.min(look.maxSide, push + extra));
  return Math.max(walker.low, Math.min(walker.high, bounded));
}

/**
 * Décalage (m, le long de la normale) qui écarte `walker` des autres passants de la vue (`walkers`
 * aux indices `order[0..count)`, sauf lui-même, `self`): ceux qui sont sur sa ligne, devant ou
 * juste derrière. Chacun des deux s'écarte de son côté: ils se croisent ou se doublent sans se
 * traverser. Non borné: `couche.ts` l'ajoute au pas de côté et borne la somme.
 */
export function crowdSpacing(
  walker: Readonly<CrowdWalker>,
  walkers: readonly Readonly<CrowdWalker>[],
  order: Int32Array,
  count: number,
  self: number,
  look: CrowdLook['avoid'] = CROWD_LOOK.avoid,
): number {
  const near = look.crowd;
  const reach = near.near.ahead + near.fade;
  let push = 0;
  for (let i = 0; i < count; i++) {
    const index = order[i] ?? -1;
    if (index === self) continue;
    const o = walkers[index];
    if (o === undefined) continue;
    const dx = o.x - walker.x;
    const dy = o.y - walker.y;
    if (Math.abs(dx) > reach || Math.abs(dy) > reach) continue;
    const ahead = dx * walker.fx + dy * walker.fy;
    const across = dx * walker.nx + dy * walker.ny;
    const gap = Math.abs(across);
    if (gap >= near.clearance) continue;
    const before = smooth((near.near.ahead + near.fade - ahead) / near.fade);
    const after = smooth((ahead + near.near.behind + near.fade) / near.fade);
    const weight = Math.min(before, after);
    if (weight <= 0) continue;
    // Pile sur sa ligne: l'identifiant départage, toujours le même côté pour chacun des deux.
    const away = across > 0 ? -1 : across < 0 ? 1 : walker.id < o.id ? 1 : -1;
    push += away * (near.clearance - gap) * weight;
  }
  return push;
}

/** Rapproche `from` de `to` d'au plus `step` (valeur absolue). */
export function approach(from: number, to: number, step: number): number {
  if (to > from) return Math.min(to, from + step);
  return Math.max(to, from - step);
}

const EMPTY = -1;

/**
 * Décalage affiché de chaque passant d'une image à l'autre, par identifiant, sans allocation:
 * deux tables à adressage ouvert, l'une lue (image d'avant), l'autre écrite (cette image), puis
 * échangées. Un passant parti n'y laisse rien.
 */
export class SidestepMemory {
  private readKeys: Float64Array;
  private readValues: Float64Array;
  private writeKeys: Float64Array;
  private writeValues: Float64Array;
  private readonly mask: number;

  constructor(capacity: number) {
    let size = 16;
    while (size < capacity * 2) size *= 2;
    this.mask = size - 1;
    this.readKeys = new Float64Array(size).fill(EMPTY);
    this.readValues = new Float64Array(size);
    this.writeKeys = new Float64Array(size).fill(EMPTY);
    this.writeValues = new Float64Array(size);
  }

  private static slot(keys: Float64Array, mask: number, id: number): number {
    let i = (Math.imul(id | 0, 0x9e3779b1) ^ Math.floor(id / 4294967296)) & mask;
    for (let probe = 0; probe <= mask; probe++) {
      const key = keys[i];
      if (key === id || key === EMPTY) return i;
      i = (i + 1) & mask;
    }
    return -1;
  }

  /** Décalage de l'image d'avant (0 pour un passant qui vient d'entrer). */
  previous(id: number): number {
    const i = SidestepMemory.slot(this.readKeys, this.mask, id);
    return i >= 0 && this.readKeys[i] === id ? (this.readValues[i] ?? 0) : 0;
  }

  /** Retient le décalage de cette image. */
  keep(id: number, value: number): void {
    const i = SidestepMemory.slot(this.writeKeys, this.mask, id);
    if (i < 0) return;
    this.writeKeys[i] = id;
    this.writeValues[i] = value;
  }

  /** Fin de l'image: ce qui a été écrit devient l'image d'avant. */
  swap(): void {
    const keys = this.readKeys;
    const values = this.readValues;
    this.readKeys = this.writeKeys;
    this.readValues = this.writeValues;
    this.writeKeys = keys;
    this.writeValues = values;
    this.writeKeys.fill(EMPTY);
  }
}
