// Bibliothèque au lancement: un jeu dont un fichier est tenu par un autre programme (antivirus de
// Windows) n'est pas un jeu absent. Il se relit jusqu'à ce qu'il se libère, sans rien retélécharger.
import { compareVersions } from '@duo/paquet';
import { within } from '../data/safe-write';
import type { Journal } from '../journal';
import type { Catalog, GameEntry } from './catalog';

const REREAD_MS = 3000;
const REREAD_MAX_MS = 60_000;
/** Relectures, de plus en plus espacées: une minute et demie environ. */
const BROKEN_AFTER = 5;
/** Réparations locales d'un jeu par lancement, ou par « Réessayer ». */
const REPAIRS = 3;

export type RepairResult = boolean | 'again' | { readonly version: string };

export interface ShelfDeps {
  /** `condemned`: installés, et dont les empreintes sont fausses. */
  readonly scan: (condemned: ReadonlySet<string>) => Promise<Catalog>;
  /** Publie les jeux lus. */
  readonly show: (catalog: Catalog) => Promise<void>;
  /** Faux pendant une partie: la bibliothèque ne change pas sous les joueurs. */
  readonly idle: () => boolean;
  /** Aucune partie, même un salon ouvert: assez pour relire un jeu qui vient d'échouer. */
  readonly unplayed?: () => boolean;
  /**
   * Réinstalle un jeu abîmé depuis son archive locale. Faux: rien ici ne le permet. `again`: disque
   * plein ou fichier tenu, une autre tentative peut aboutir. `version`: celle qui vient d'être posée.
   * `final`: la dernière tentative.
   */
  readonly repair?: (id: string, final: boolean) => Promise<RepairResult>;
  /** Réparé, et relu sain. */
  readonly repaired?: (game: GameEntry) => void;
  /** Un jeu est abîmé, et rien sur cet ordinateur ne permet de le réparer. */
  readonly broken: (names: readonly string[]) => void;
  /** Une réparation commence ou finit: ce qu'en dit la bibliothèque a changé. */
  readonly changed?: () => void;
  /** Bibliothèque relue et montrée. */
  readonly settled?: () => void;
  readonly journal: Journal;
  readonly delayMs?: number;
}

/** Le jeu montré est bien celui qui vient d'être posé, et non une autre version fournie avec Duo. */
function isRepaired(done: RepairResult, { source, manifest }: GameEntry): boolean {
  return typeof done === 'object'
    ? source === 'installed' && manifest.version === done.version
    : done === true;
}

export class GameShelf {
  private held = new Set<string>();
  private spoilt = new Set<string>();
  /** Noms vus depuis le lancement: un jeu abîmé garde le sien. */
  private readonly names = new Map<string, string>();
  /** Le lancement n'a pas attendu la première lecture: rien n'est encore montré. */
  private late = false;
  /** Tentatives de réparation, par jeu. */
  private readonly attempts = new Map<string, number>();
  /** Abîmés dont la réparation locale a échoué pour de bon, ou n'est pas à refaire. */
  private readonly mended = new Set<string>();
  /** Réparations dont la relecture n'a pas encore dit le résultat; `null`: en cours. */
  private readonly unsettled = new Map<string, RepairResult | null>();
  /** Abîmés pour de bon, déjà dits aux joueurs. */
  private readonly lost = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private delay: number;
  private stopped = false;
  private started = false;
  /** Un jeu a échoué en cours de route: ses joueurs, au salon, doivent savoir pourquoi. */
  private doubtful = false;
  /** Demandes de relecture: une lecture déjà partie ne répond pas à celle qui arrive pendant elle. */
  private doubts = 0;
  /** Relectures de suite où chaque jeu est resté tenu; `*`: le dossier entier. */
  private readonly tries = new Map<string, number>();
  /** Présents, et pourtant pas ceux du paquet: leurs empreintes l'ont dit. */
  private readonly condemned = new Set<string>();
  private shown = new Map<string, GameEntry>();

  constructor(private readonly deps: ShelfDeps) {
    this.delay = deps.delayMs ?? REREAD_MS;
  }

  /** Ce jeu est là, et n'a pas encore pu se lire, ou se répare ici: rien à télécharger. */
  isHeld(id: string): boolean {
    return this.isBroken(id) ? this.mayMend(id) : this.mayBeHeld(id);
  }

  /** Pas encore lu, sans que rien le dise abîmé. */
  isReading(id: string): boolean {
    return this.mayBeHeld(id) && !this.isBroken(id) && !this.isBroken('*');
  }

  /** Un jeu au moins attend d'être lu, sans que la bibliothèque le montre. */
  isWaiting(): boolean {
    return [...this.held].some((id) => id !== '*' && !this.shown.has(id) && !this.isBroken(id));
  }

  /** Relit tout au prochain repos: un fichier a pu disparaître pendant que Duo tournait. */
  recheck(): void {
    if (!this.started) return;
    this.doubtful = true;
    this.doubts += 1;
    this.later(0);
  }

  private mayShow(): boolean {
    return this.deps.idle() || (this.doubtful && this.deps.unplayed?.() === true);
  }

  private mayMend(id: string): boolean {
    if (this.deps.repair === undefined) return false;
    const waiting = [...this.toMend(), ...this.unsettled.keys()];
    // `*`: on ne sait pas encore de quels jeux il s'agit.
    return waiting.includes(id) || waiting.includes('*');
  }

  /** L'installateur a trouvé ce jeu déjà là, dans cette version: la bibliothèque doit la montrer. */
  async present(id: string, version: string): Promise<void> {
    if (this.shown.get(id)?.manifest.version !== version) await this.refresh();
  }

  /** Fichiers qui ne valent rien, ou tenus depuis trop d'essais pour un simple antivirus. */
  isBroken(id: string): boolean {
    return this.spoilt.has(id) || this.heldTooLong(id);
  }

  /** Un compte par jeu: celui d'un autre, ou d'une version d'avant, n'accuse pas celui-ci. */
  private heldTooLong(id: string): boolean {
    const count = Math.max(this.tries.get(id) ?? 0, this.tries.get('*') ?? 0);
    return count >= BROKEN_AFTER && this.mayBeHeld(id);
  }

  /** Ses fichiers sont là, et ne sont plus ceux du paquet: à réparer comme s'il en manquait. */
  condemn(id: string): void {
    this.condemned.add(id);
  }

  isCondemned(id: string): boolean {
    return this.condemned.has(id);
  }

  /** Reconnus faux, et servis malgré cela par une version fournie avec Duo, au moins aussi récente. */
  outdone(): string[] {
    return [...this.condemned].filter(
      (id) => !this.isBroken(id) && this.shown.get(id)?.source === 'bundled',
    );
  }

  /** Remis en place, ou relu: ses empreintes viennent d'être contrôlées. */
  absolve(id: string): void {
    this.condemned.delete(id);
  }

  /** Autre version posée: ce qu'on savait des fichiers d'avant ne vaut plus. */
  renew(id: string): void {
    this.absolve(id);
    this.tries.delete(id);
  }

  /** Tenu à la dernière lecture. */
  isHeldNow(id: string): boolean {
    return this.held.has(id);
  }

  /** Abîmé en apparence seulement: un autre programme retient ses fichiers, et rien ne dit qu'ils sont faux. */
  isRetained(id: string): boolean {
    return this.isBroken(id) && this.held.has(id) && !this.spoilt.has(id);
  }

  private mayBeHeld(id: string): boolean {
    return this.late || this.held.has(id) || this.held.has('*');
  }

  /** La plateforme est là: les relectures peuvent lui parler. */
  start(): void {
    this.started = true;
    // Abîmé, il se répare tout de suite: la recherche en ligne attend de savoir s'il lui faut quelque chose.
    if (this.late) this.later(0);
    else if (this.toMend().length > 0) this.later(this.mendDelay());
    else if (this.held.size > 0) this.later();
  }

  /** Au lancement: sans réponse dans ce délai, la bibliothèque s'ouvre vide et se relit ensuite. */
  async first(limitMs: number): Promise<Catalog> {
    const catalog = await within(this.read(), limitMs).catch((): Catalog => {
      this.late = true;
      this.deps.journal.write('warn', 'games', 'game-files-held', { games: ['*'] });
      return { games: [], problems: [], held: ['*'] };
    });
    this.note(catalog);
    return catalog;
  }

  /** Relit tout, sans rien publier. Un jeu tenu garde ce que l'on savait de lui: il ne disparaît pas. */
  async read(counting = false): Promise<Catalog> {
    // Condamné pendant cette lecture, un jeu attend la suivante: celle-ci n'a pas cherché qui le remplace.
    const condemned = new Set(this.condemned);
    const scanned = await this.deps.scan(condemned);
    const games = scanned.games.filter(
      ({ source, manifest }) => source !== 'installed' || !condemned.has(manifest.id),
    );
    // Servi par Duo dans une version aussi récente, il ne manque pas: la lecture ne l'a pas dit abîmé.
    // Plus ancienne, elle le remplace: un de ses fichiers tenu n'y change rien, il reste abîmé.
    const lost = [...condemned].filter(
      (id) =>
        !games.some(({ manifest }) => manifest.id === id) ||
        scanned.heldNewer?.includes(id) === true,
    );
    const catalog: Catalog = {
      ...scanned,
      games,
      broken: [...new Set([...(scanned.broken ?? []), ...lost])],
    };
    const before = this.held.size;
    this.held = new Set(catalog.held);
    for (const id of [...this.tries.keys()]) if (!this.held.has(id)) this.tries.delete(id);
    if (counting) for (const id of this.held) this.tries.set(id, (this.tries.get(id) ?? 0) + 1);
    this.spoilt = new Set(catalog.broken ?? []);
    for (const [id, name] of catalog.names ?? []) this.names.set(id, name);
    for (const { manifest } of catalog.games) this.names.set(manifest.id, manifest.name);
    if (this.held.size > 0) {
      if (before === 0)
        this.deps.journal.write('warn', 'games', 'game-files-held', { games: [...this.held] });
      if (this.started) this.later();
    } else {
      this.delay = this.deps.delayMs ?? REREAD_MS;
    }
    const read = new Map(catalog.games.map((game) => [game.manifest.id, game]));
    const kept = [...this.shown].filter(([id, { manifest }]) => {
      const found = read.get(id);
      if (!this.mayBeHeld(id)) return false;
      // Un fichier tenu un instant ne fait pas revenir à la version, plus ancienne, fournie avec Duo.
      return (
        found === undefined ||
        (!this.isBroken(id) && compareVersions(manifest.version, found.manifest.version) > 0)
      );
    });
    for (const [id, game] of kept) read.set(id, game);
    // Au lancement, rien de mieux n'a encore été montré: l'ancienne ne se joue pas sans le dire.
    for (const id of catalog.heldNewer ?? [])
      if (!this.isBroken(id) && read.get(id)?.source === 'bundled') read.delete(id);
    return { ...catalog, games: [...read.values()] };
  }

  async refresh(): Promise<void> {
    await this.publish(await this.read());
    // Posé à l'instant, et tenu: même un salon ouvert ne doit pas en suspendre la relecture.
    if (this.held.size > 0) this.doubtful = true;
    this.deps.settled?.();
    this.settle();
    // Repris par l'antivirus juste après sa pose: il se répare sans attendre le prochain lancement.
    if (this.started && this.toMend().length > 0) this.later(this.mendDelay());
  }

  /** Ce que la bibliothèque montre désormais. */
  note(catalog: Catalog): void {
    this.shown = new Map(catalog.games.map((game) => [game.manifest.id, game]));
  }

  private async publish(catalog: Catalog): Promise<void> {
    this.note(catalog);
    await this.deps.show(catalog);
  }

  private async reread(): Promise<void> {
    const { doubts } = this;
    const catalog = await this.read(true);
    // Une partie a pu commencer pendant la lecture: rien ne change sous elle.
    if (!this.mayShow()) {
      this.later();
      return;
    }
    this.late = false;
    // Tenu encore: le salon qui l'attend a besoin de la suite.
    this.doubtful = this.doubtful && (this.held.size > 0 || this.doubts !== doubts);
    await this.publish(catalog);
    this.deps.settled?.();
    this.settle();
    await this.mend();
  }

  /** Ce jeu vient d'être réinstallé à la main: ses échecs passés ne comptent plus. */
  forget(id: string): void {
    this.attempts.delete(id);
    this.mended.delete(id);
    this.lost.delete(id);
  }

  /** « Réessayer »: tout ce qui est abîmé se répare d'ici, comme au lancement. */
  retry(): void {
    this.attempts.clear();
    this.mended.clear();
    this.lost.clear();
    if (!this.started || (this.toMend().length === 0 && this.held.size === 0)) return;
    this.doubtful = true;
    this.later(0);
  }

  /** Jeux installés que la dernière lecture a trouvés entiers. */
  healthy(): GameEntry[] {
    return [...this.shown.values()].filter(
      ({ source, manifest }) =>
        source === 'installed' && !this.mayBeHeld(manifest.id) && !this.isBroken(manifest.id),
    );
  }

  /** Jeux abîmés, et s'il reste une réparation locale à tenter ou en cours. */
  brokenGames(): readonly { readonly id: string; readonly mending: boolean }[] {
    const ids = [...new Set([...this.spoilt, ...this.held])];
    return ids
      .filter((id) => id !== '*' && this.isBroken(id))
      .map((id) => ({ id, mending: this.mayMend(id) }));
  }

  /** Nom du jeu, ou son identifiant s'il ne s'est jamais lu. */
  nameOf(id: string): string {
    return this.names.get(id) ?? id;
  }

  /** Tout de suite la première fois, puis de plus en plus tard: l'antivirus finit par lâcher. */
  private mendDelay(): number {
    const tried = Math.min(...this.toMend().map((id) => this.attempts.get(id) ?? 0));
    return (this.deps.delayMs ?? REREAD_MS) * tried;
  }

  private toMend(): string[] {
    const ids = [...new Set([...this.spoilt, ...this.held])];
    return ids.filter((id) => this.isBroken(id) && !this.mended.has(id));
  }

  /** Sans archive locale, ou après `REPAIRS` tentatives, la mise à jour prendra le relais. */
  private async mend(): Promise<void> {
    const ids = this.toMend();
    if (ids.length === 0) return;
    this.deps.journal.write('error', 'games', 'game-files-broken', { games: ids });
    for (const id of ids) {
      // Un salon a pu s'ouvrir: le reste attend que Duo soit de nouveau au repos.
      if (!this.deps.idle()) {
        this.later();
        return;
      }
      this.mended.add(id);
      const tried = (this.attempts.get(id) ?? 0) + 1;
      const final = tried >= REPAIRS;
      this.attempts.set(id, tried);
      this.unsettled.set(id, null);
      this.deps.changed?.();
      this.unsettled.set(id, id !== '*' && ((await this.deps.repair?.(id, final)) ?? false));
    }
    if (!this.deps.idle()) {
      // Un salon s'est ouvert pendant la réparation: la relire libère le jeu, sans attendre sa fermeture.
      this.doubtful = true;
      this.later(0);
      return;
    }
    await this.refresh();
  }

  /** Rien ne se dit réparé, ni perdu, avant d'être relu. */
  private settle(): void {
    for (const [id, done] of [...this.unsettled]) {
      if (done === null) continue;
      // Tenu juste après sa pose: ce qui se montre à sa place ne prouve rien.
      if (!this.isBroken(id) && this.mayBeHeld(id)) continue;
      this.unsettled.delete(id);
      const game = this.shown.get(id);
      if (!this.isBroken(id)) {
        // Repris plus tard, il aura droit aux mêmes réparations.
        this.forget(id);
        if (game !== undefined && isRepaired(done, game)) this.deps.repaired?.(game);
      } else if (done !== false && (this.attempts.get(id) ?? 0) < REPAIRS) this.mended.delete(id);
    }
    const lost: string[] = [];
    for (const id of this.mended) {
      if (!this.isBroken(id)) this.lost.delete(id);
      else if (!this.unsettled.has(id) && !this.lost.has(id)) {
        this.lost.add(id);
        lost.push(id === '*' ? '' : this.nameOf(id));
      }
    }
    this.deps.changed?.();
    if (lost.length > 0) this.deps.broken(lost);
  }

  stop(): void {
    this.stopped = true;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private later(delayMs = this.delay): void {
    if (this.timer !== null) clearTimeout(this.timer);
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this.mayShow()) {
        this.later();
        return;
      }
      this.delay = Math.min(REREAD_MAX_MS, this.delay * 2);
      void this.reread().catch((error: unknown) => {
        this.deps.journal.write('warn', 'games', 'catalog-reread-failed', {
          message: error instanceof Error ? error.message : String(error),
        });
        this.later();
      });
    }, delayMs);
  }
}
