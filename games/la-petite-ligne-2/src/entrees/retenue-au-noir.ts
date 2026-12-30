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

/** Ce que ce joueur peut faire partir à ce pas, et ce que son écran montre. */
export interface Allowed {
  /** La barre peut répondre (faux pendant un choix de scène). */
  readonly hands: boolean;
  /** L'action peut partir sans répondre à ce que le joueur n'a pas pu lire. */
  readonly act: () => boolean;
  /**
   * La cible à l'écran; `null`: aucune. Ce qu'elle propose dépend de l'objet: l'action l'attend donc.
   * Sans cible, l'hôte reçoit l'objet puis l'action, dans l'ordre: rien à attendre.
   */
  readonly target: string | null | undefined;
  /** L'objet de cette place est-il un outil ? Son geste le veut en main jusqu'au bout. */
  readonly tool: (slot: number | null) => boolean;
  /** Un geste de ce joueur est en cours. */
  readonly busy: boolean;
}

interface Held {
  readonly key: HeldKey;
  readonly at: number;
  readonly dark: number;
  readonly where: string;
  /** Donnée sans rien voir: l'écran n'a pas dit ce que l'action ferait. */
  readonly unseen: boolean;
}

const isHand = (key: HeldKey): key is HandKey => key !== 'act';

export class DarkPresses {
  private queue: Held[] = [];
  /**
   * L'action attend que la main tienne `wanted`, jusqu'à `until` (temps vécu) et jamais au-delà de
   * `realMs` après l'appui (`at`); puis la main prend `then`. Elle visait `target`: si l'écran montre
   * autre chose quand l'objet arrive, elle renonce.
   */
  private waiting: {
    readonly wanted: number | null;
    readonly then: number | null | undefined;
    readonly target: string | null | undefined;
    readonly until: number;
    readonly at: number;
    readonly where: string;
  } | null = null;
  /** La place à prendre une fois fini le geste de l'outil que l'action vient de lancer. */
  private later: { readonly slot: number | null; readonly where: string } | null = null;

  constructor(private readonly tuning: HoldTuning) {}

  add(key: HeldKey, at: number, dark: number, where: string, unseen: boolean): void {
    // L'action qui attend son objet vaut pour les Espace d'après, tant que la barre n'a pas rechangé.
    if (key === 'act' && this.waiting !== null && !this.queue.some((p) => isHand(p.key))) return;
    this.queue.push({ key, at, dark, where, unseen });
  }

  clear(): void {
    this.queue = [];
    this.waiting = null;
    this.later = null;
  }

  /** Une touche neuve prend la place de celles d'avant; une action seule laisse la barre finir. */
  replace(hands: boolean): void {
    const { later } = this;
    this.clear();
    if (!hands) this.later = later;
  }

  /** Une touche de ce genre est-elle retenue, ou encore à jouer ? */
  has(kind: 'act' | 'hand'): boolean {
    if (kind === 'act' && this.waiting !== null) return true;
    return this.queue.some(({ key }) => isHand(key) === (kind === 'hand'));
  }

  /**
   * Si l'image s'éclairait maintenant, une de ces touches partirait-elle ? La même règle que `play`,
   * jouée sur une copie: ce qu'on en dit au joueur ne peut pas s'en écarter.
   */
  wouldPlay(...now: Parameters<DarkPresses['play']>): boolean {
    if (this.queue.length === 0 && this.waiting === null && this.later === null) return false;
    const copy = new DarkPresses(this.tuning);
    copy.queue = [...this.queue];
    copy.waiting = this.waiting;
    copy.later = this.later;
    return copy.play(...now).length > 0;
  }

  /**
   * L'image est éclairée: ce qui part à ce pas. `lived`: le temps vécu (ms), images figées
   * plafonnées.
   */
  play(
    now: number,
    lived: number,
    dark: number,
    where: string,
    bar: Bar,
    may: Allowed,
  ): readonly Played[] {
    const { waiting, later } = this;
    if (later !== null) {
      if (may.busy && later.where === where) return [];
      this.later = null;
      if (later.where === where && may.hands) return [later.slot];
    }
    if (waiting !== null) {
      const late =
        lived >= waiting.until || now - waiting.at >= this.tuning.realMs || waiting.where !== where;
      if (!late && bar.selected !== waiting.wanted) return [];
      this.waiting = null;
      // Les touches de la barre données pendant l'attente suivent celles d'avant.
      const next = this.queue.findIndex(({ key }) => !isHand(key));
      const more = this.queue.splice(0, next < 0 ? this.queue.length : next);
      const keys = more.map(({ key }) => key).filter(isHand);
      const from = waiting.then === undefined ? waiting.wanted : waiting.then;
      const moved = slotAfter(keys, from, bar.count);
      const then = moved === undefined ? waiting.then : moved;
      const acts = !late && waiting.target === may.target && may.act();
      return this.finish(
        acts ? ['act'] : [],
        waiting.where === where && may.hands ? then : undefined,
        waiting.wanted,
        where,
        may,
      );
    }
    if (this.queue.length === 0) return [];
    const fresh = this.queue.map(
      (press) =>
        press.where === where &&
        now - press.at < this.tuning.realMs &&
        dark - press.dark < this.tuning.darkMs &&
        (press.key === 'act' || may.hands),
    );
    const { queue } = this;
    this.queue = [];
    // Une action au plus: la dernière. Les touches d'avant choisissent son objet: s'il en manque une
    // qui comptait, l'action partirait avec un autre, elle est donc oubliée avec elle.
    const last = queue.findLastIndex(({ key }, i) => key === 'act' && fresh[i] === true);
    const acts = last >= 0 && knowsItsObject(queue.slice(0, last), fresh) ? last : -1;
    const handsOf = (from: number, to: number): HandKey[] =>
      queue
        .filter((_, i) => i >= from && i < to && fresh[i] === true)
        .map(({ key }) => key)
        .filter(isHand);
    if (acts < 0) {
      const slot = slotAfter(handsOf(0, queue.length), bar.selected, bar.count);
      return slot === undefined ? [] : [slot];
    }
    const wanted = slotAfter(handsOf(0, acts), bar.selected, bar.count);
    const then = slotAfter(
      handsOf(acts + 1, queue.length),
      wanted === undefined ? bar.selected : wanted,
      bar.count,
    );
    // Sans cible, l'action se sert de l'objet en main (manger). Au noir, aucune bulle ne l'a dit au
    // joueur: il faut qu'il ait choisi cet objet juste avant.
    if (may.target === null && wanted === undefined && queue[acts]?.unseen === true)
      return then === undefined ? [] : [then];
    const ready = wanted === undefined || wanted === bar.selected;
    if (ready || may.target === null) {
      const out: Played[] = ready ? [] : [wanted];
      if (may.act()) out.push('act');
      return this.finish(out, then, wanted === undefined ? bar.selected : wanted, where, may);
    }
    const at = queue[acts]?.at ?? now;
    const until = lived + this.tuning.waitMs;
    this.waiting = { wanted, then, target: may.target, until, at, where };
    return [wanted];
  }

  /** Ajoute la place demandée après l'action, ou la garde pour la fin du geste de l'outil. */
  private finish(
    out: Played[],
    then: number | null | undefined,
    used: number | null,
    where: string,
    may: Allowed,
  ): readonly Played[] {
    if (then === undefined) return out;
    if (out.includes('act') && may.tool(used)) this.later = { slot: then, where };
    else out.push(then);
    return out;
  }
}

/**
 * Sait-on encore quel objet ces touches de la barre donnaient ? En remontant depuis l'action: une
 * place (ou ranger) le dit à elle seule, « la suivante » dépend de celle d'avant.
 */
function knowsItsObject(before: readonly Held[], fresh: readonly boolean[]): boolean {
  for (let i = before.length - 1; i >= 0; i--) {
    const key = before[i]?.key;
    if (key === undefined || !isHand(key)) continue;
    if (fresh[i] !== true) return false;
    if (key !== 'next') return true;
  }
  return true;
}
