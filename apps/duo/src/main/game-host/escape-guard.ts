// Échap d'un jeu qui l'a prise (pont 1.2, ADR 0025, partie A): le principal envoie `escape` au
// jeu et garde deux garde-fous qui rendent la main au joueur si le jeu se fige ou se trompe.
// G1: pas d'accusé `escapeAck` du bon numéro en 1 s, ou accusé négatif: pause commune.
// G2: Échap tenue 1 s (du `keyDown` au `keyUp`): pause commune, quoi qu'ait répondu le jeu.
// Sans annonce du jeu, ou d'un jeu du pont 1.0 ou 1.1, Échap reste la pause immédiate.
import { parseBridgeVersion } from '@duo/protocol';

/** G1: délai d'accusé. 1 s couvre un à-coup de compilation de shaders sur le PC de référence. */
export const ESCAPE_ACK_TIMEOUT_MS = 1000;
/** G2: durée d'Échap tenue qui ouvre la pause commune. */
export const ESCAPE_HOLD_MS = 1000;

export type EscapePauseCause = 'ack-timeout' | 'ack-negative' | 'held';

export interface EscapeGuardDeps {
  /** Envoie `escape { seq }` à la page du jeu. */
  sendEscape(seq: number): void;
  /** Pause commune (sans effet si la partie est déjà en pause). */
  pause(cause: EscapePauseCause): void;
}

/** Ce que le principal fait d'un appui sur Échap. */
export type EscapeRoute = 'game' | 'pause';

export class EscapeGuard {
  private gameMinor = -1;
  private owned = false;
  private seq = 0;
  private readonly pending = new Map<number, ReturnType<typeof setTimeout>>();
  private holdTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly deps: EscapeGuardDeps) {}

  /** Le jeu a-t-il pris Échap (annonce retenue)? */
  get gameOwnsEscape(): boolean {
    return this.owned;
  }

  /** Nouvelle partie: tout est oublié (annonce, numéros, minuteurs). */
  reset(): void {
    this.cancel();
    this.gameMinor = -1;
    this.owned = false;
    this.seq = 0;
  }

  /** Pont annoncé par le jeu dans `hello`. */
  setGameBridge(bridge: string): void {
    const version = parseBridgeVersion(bridge);
    this.gameMinor = version?.major === 1 ? version.minor : -1;
  }

  /**
   * Annonce `escapeOwner` du jeu. Retenue seulement d'un jeu qui a annoncé le pont 1.2 ou plus
   * dans `hello`; renvoie vrai si l'état retenu a changé.
   */
  setOwner(owned: boolean): boolean {
    const next = owned && this.gameMinor >= 2;
    if (next === this.owned) return false;
    this.owned = next;
    if (!next) this.cancel();
    return true;
  }

  /**
   * Appui sur Échap (sans répétition). `routable`: partie démarrée, pas en pause, carnet fermé.
   * `game`: le message est parti et les garde-fous sont armés; `pause`: chemin du pont 1.1.
   */
  keyDown(routable: boolean): EscapeRoute {
    if (!routable || !this.owned) return 'pause';
    const seq = ++this.seq;
    this.pending.set(
      seq,
      setTimeout(() => {
        this.pending.delete(seq);
        this.fire('ack-timeout');
      }, ESCAPE_ACK_TIMEOUT_MS),
    );
    this.clearHold();
    this.holdTimer = setTimeout(() => {
      this.holdTimer = null;
      this.fire('held');
    }, ESCAPE_HOLD_MS);
    this.deps.sendEscape(seq);
    return 'game';
  }

  /** Échap relâchée. */
  keyUp(): void {
    this.clearHold();
  }

  /** La vue du jeu perd le focus (Alt+Tab pendant l'appui: le `keyUp` n'arrive jamais). */
  blur(): void {
    this.clearHold();
  }

  /** Accusé du jeu; un accusé tardif ou d'un numéro inconnu est ignoré. */
  ack(seq: number, handled: boolean): void {
    const timer = this.pending.get(seq);
    if (timer === undefined) return;
    clearTimeout(timer);
    this.pending.delete(seq);
    if (!handled) this.fire('ack-negative');
  }

  /** Pause, arrêt ou destruction de la vue: plus aucun garde-fou en attente. */
  cancel(): void {
    for (const timer of this.pending.values()) clearTimeout(timer);
    this.pending.clear();
    this.clearHold();
  }

  /** Une seule pause par alerte: les autres minuteurs en cours n'ont plus d'objet. */
  private fire(cause: EscapePauseCause): void {
    this.cancel();
    this.deps.pause(cause);
  }

  private clearHold(): void {
    if (this.holdTimer !== null) clearTimeout(this.holdTimer);
    this.holdTimer = null;
  }
}
