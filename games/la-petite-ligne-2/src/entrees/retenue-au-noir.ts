/**
 * Les touches données pendant que l'image est au noir (ouverture, départ, arrivée): retenues dans
 * l'ordre, elles jouent quand l'image s'éclaire. Une touche ancienne, ou donnée à un autre moment de
 * la partie, est oubliée. L'action part avec l'objet que la barre tenait à ce moment-là de la file:
 * « 2 puis Espace » se sert de l'objet 2, « Espace puis 2 » de celui d'avant.
 */
import type { GameAction } from '../actions';

/** Une touche de la barre: une place (0 à 4), la suivante, ou ranger. */
export type HandKey = number | 'next' | 'stow';
export type HeldKey = 'act' | HandKey;

export interface HoldTuning {
  /** Noir vécu au plus après l'appui (ms, images figées plafonnées). */
  readonly darkMs: number;
  /** Temps réel au plus entre l'appui et la lumière (ms), images figées comprises. */
  readonly realMs: number;
  /** Une fois l'image éclairée, attente au plus de l'objet que l'action doit utiliser (ms vécues). */
  readonly waitMs: number;
}

/** Ce qui part à ce pas, dans l'ordre: une place de la barre, `null` (ranger), ou l'action. */
export type Played = 'act' | number | null;

interface Bar {
  readonly selected: number | null;
  readonly count: number;
}

export function handKeyOf(action: GameAction): HeldKey | null {
  if (action === 'act') return 'act';
  if (action === 'stow') return 'stow';
  if (action === 'slot-next') return 'next';
  const slot = /^slot-(\d)$/.exec(action)?.[1];
  return slot === undefined ? null : Number(slot) - 1;
}

/** La place où mènent ces touches depuis `from`; `undefined`: aucune, ou une barre vide à parcourir. */
export function slotAfter(
  keys: readonly HandKey[],
  from: number | null,
  count: number,
): number | null | undefined {
  let at: number | null | undefined;
  for (const key of keys) {
    if (key === 'stow') at = null;
    else if (key !== 'next') at = key;
    else if (count > 0) at = ((at === undefined ? (from ?? -1) : (at ?? -1)) + 1) % count;
  }
  return at;
}

export class DarkPresses {
  private queue: {
    readonly key: HeldKey;
    readonly at: number;
    readonly dark: number;
    readonly where: string;
  }[] = [];
  /**
   * L'action attend que la main tienne `wanted`, jusqu'à `until` (temps vécu) et jamais au-delà de
   * `realMs` après l'appui (`at`); puis la main prend `then`.
   */
  private waiting: {
    readonly wanted: number | null;
    readonly then: number | null | undefined;
    readonly until: number;
    readonly at: number;
    readonly where: string;
  } | null = null;

  constructor(private readonly tuning: HoldTuning) {}

  add(key: HeldKey, at: number, dark: number, where: string): void {
    this.queue.push({ key, at, dark, where });
  }

  clear(): void {
    this.queue = [];
    this.waiting = null;
  }

  /** Une touche de ce genre est-elle retenue, ou encore à jouer ? */
  has(kind: 'act' | 'hand'): boolean {
    if (kind === 'act' && this.waiting !== null) return true;
    return this.queue.some(({ key }) => (key === 'act') === (kind === 'act'));
  }

  /**
   * L'image est éclairée: ce qui part à ce pas. `hands`: la barre peut répondre (faux pendant un
   * choix de scène); `act`: l'action peut partir sans répondre à ce que le joueur n'a pas pu lire.
   * `aimed`: l'écran montre une cible; ce qu'elle propose dépend de l'objet, l'action l'attend donc.
   * Sans cible, l'hôte reçoit l'objet puis l'action, dans l'ordre: rien à attendre.
   * `lived`: le temps vécu (ms), images figées plafonnées.
   */
  play(
    now: number,
    lived: number,
    dark: number,
    where: string,
    bar: Bar,
    may: { readonly hands: boolean; readonly act: () => boolean; readonly aimed: boolean },
  ): readonly Played[] {
    const { waiting } = this;
    if (waiting !== null) {
      const late =
        lived >= waiting.until || now - waiting.at >= this.tuning.realMs || waiting.where !== where;
      if (!late && bar.selected !== waiting.wanted) return [];
      this.waiting = null;
      const out: Played[] = !late && may.act() ? ['act'] : [];
      if (waiting.then !== undefined && waiting.where === where && may.hands)
        out.push(waiting.then);
      return out;
    }
    if (this.queue.length === 0) return [];
    const kept = this.queue
      .filter(
        (press) =>
          press.where === where &&
          now - press.at < this.tuning.realMs &&
          dark - press.dark < this.tuning.darkMs,
      )
      .filter(({ key }) => key === 'act' || may.hands);
    const keys = kept.map(({ key }) => key);
    this.queue = [];
    const isHand = (key: HeldKey): key is HandKey => key !== 'act';
    // Une action au plus: la dernière. Les touches d'avant choisissent son objet.
    const acts = keys.lastIndexOf('act');
    const wanted = slotAfter(
      keys.slice(0, Math.max(acts, 0)).filter(isHand),
      bar.selected,
      bar.count,
    );
    const then = slotAfter(
      keys.slice(acts + 1).filter(isHand),
      wanted === undefined ? bar.selected : wanted,
      bar.count,
    );
    if (acts < 0) return then === undefined ? [] : [then];
    const ready = wanted === undefined || wanted === bar.selected;
    if (ready || !may.aimed) {
      const out: Played[] = ready ? [] : [wanted];
      if (may.act()) out.push('act');
      if (then !== undefined) out.push(then);
      return out;
    }
    const at = kept[acts]?.at ?? now;
    this.waiting = { wanted, then, until: lived + this.tuning.waitMs, at, where };
    return [wanted];
  }
}
