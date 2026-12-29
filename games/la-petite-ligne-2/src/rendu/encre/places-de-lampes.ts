/**
 * Les six places de lumière de l'image (`MAX_LAMPS`): le nuanceur ne paie que six flaques par
 * pixel, le PC n'en porte pas plus. Les lampes de la rue passent avant celles des véhicules, les
 * plus proches du point visé d'abord. Une lampe qui perd sa place s'éteint en fondu, et la suivante
 * ne prend la place qu'ensuite: aucune flaque ne saute.
 */
import type { Lamp } from './matiere';

export interface LampSlotSettings {
  /** Durée du fondu d'une lampe qui prend ou perd sa place (s). */
  readonly fadeSeconds: number;
  /** Au-delà (m du point visé), une lampe ne demande pas de place. */
  readonly reach: number;
}

export class LampSlots {
  /** Les lampes qui ont une place, et leur part de 0 à 1 (même index). */
  readonly lamps: Lamp[] = [];
  readonly weights: number[] = [];
  /** Celles qui en demandent une, dans l'ordre: réutilisé d'une image à l'autre. */
  private readonly wanted: Lamp[] = [];
  private readonly ranks: number[] = [];

  constructor(
    private readonly max: number,
    private readonly settings: LampSlotSettings,
  ) {}

  /** `snap`: place tout d'un coup (image imposée, noir, première image d'un lieu). */
  update(
    all: readonly Lamp[],
    x: number,
    z: number,
    dt: number,
    snap: boolean,
    lit: (lamp: Lamp) => boolean,
  ): void {
    this.choose(all, x, z, lit);
    const { lamps, weights, wanted } = this;
    // Les lampes du lieu se refont quand un meuble ou une saison change: la même, au même endroit,
    // garde sa place et sa part.
    lamps.forEach((lamp, i) => {
      if (wanted.includes(lamp)) return;
      const again = wanted.find(
        (l) => l.x === lamp.x && l.y === lamp.y && l.z === lamp.z && !lamps.includes(l),
      );
      if (again !== undefined) lamps[i] = again;
    });
    const step = snap ? 1 : Math.max(0, dt) / this.settings.fadeSeconds;
    for (let i = lamps.length - 1; i >= 0; i--) {
      const lamp = lamps[i];
      const weight = weights[i] ?? 0;
      const stays = lamp !== undefined && wanted.includes(lamp);
      weights[i] = stays ? Math.min(1, weight + step) : weight - step;
      if (stays || (weights[i] ?? 0) > 0) continue;
      lamps.splice(i, 1);
      weights.splice(i, 1);
    }
    for (const lamp of wanted) {
      if (lamps.length >= this.max) break;
      if (lamps.includes(lamp)) continue;
      lamps.push(lamp);
      weights.push(Math.min(1, step));
    }
  }

  /** Place de la lampe la plus proche qui peut porter l'ombre locale, -1: aucune. */
  caster(): number {
    const lamp = this.wanted.find((l) => l.shadow && this.lamps.includes(l));
    return lamp === undefined ? -1 : this.lamps.indexOf(lamp);
  }

  private choose(all: readonly Lamp[], x: number, z: number, lit: (lamp: Lamp) => boolean): void {
    const { wanted, ranks, max } = this;
    const { reach } = this.settings;
    wanted.length = 0;
    ranks.length = 0;
    for (const lamp of all) {
      if (!lit(lamp)) continue;
      const d = Math.hypot(lamp.x - x, lamp.z - z);
      if (d > reach) continue;
      // Une lampe de véhicule passe après toutes celles de la rue.
      const rank = lamp.vehicle === true ? d + reach : d;
      let at = ranks.length;
      while (at > 0 && (ranks[at - 1] ?? 0) > rank) at -= 1;
      if (at >= max) continue;
      ranks.splice(at, 0, rank);
      wanted.splice(at, 0, lamp);
      if (wanted.length > max) {
        wanted.length = max;
        ranks.length = max;
      }
    }
  }
}
