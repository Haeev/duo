/**
 * Écrans à la demande: le mécanisme commun des écrans dont le code n'est pas au démarrage.
 *
 * Un lot (`createLot`) se charge après la première image. D'ici là, chaque écran a un remplaçant
 * (`Late`) qui retient, dans l'ordre et avec leur heure, les événements et les touches reçus, puis
 * les rejoue à l'écran neuf comme s'il avait été là: un écran demandé trop tôt s'ouvre dès que son
 * code arrive, et se dit déjà ouvert pour que le personnage ne parte pas entre-temps. Un chargement
 * raté est retenté un nombre borné de fois; au-delà, ce qui attendait est lâché et le joueur
 * l'apprend. Une nouvelle demande relance une série d'essais.
 */

/** Attente avant chaque nouvel essai (ms); un essai de plus que d'attentes. */
export const RETRY_DELAYS_MS: readonly number[] = [1000, 3000];

export interface Lot<T> {
  get(): T | null;
  /** À chaque image: charge le lot s'il le faut; sans effet pendant un essai ou une attente. */
  want(): void;
  /** Essais ratés de la série en cours. */
  failures(): number;
  /** Tous les essais de la série ont échoué: plus rien ne part sans `renew`. */
  lost(): boolean;
  /** Après un échec complet, permet une nouvelle série. */
  renew(): void;
  /** Résolu quand le lot est là; rejeté si l'essai échoue (préparation des tests). */
  load(): Promise<T>;
}

export function createLot<T>(
  read: () => Promise<T>,
  now: () => number = () => performance.now(),
): Lot<T> {
  let lot: T | null = null;
  let current: Promise<T> | null = null;
  let failures = 0;
  let retryAt = Number.NEGATIVE_INFINITY;
  const lost = (): boolean => failures > RETRY_DELAYS_MS.length;

  function load(): Promise<T> {
    if (lot !== null) return Promise.resolve(lot);
    current ??= read().then(
      (loaded) => {
        lot = loaded;
        current = null;
        return loaded;
      },
      (reason: unknown) => {
        current = null;
        retryAt = now() + (RETRY_DELAYS_MS[failures] ?? 0);
        failures += 1;
        throw reason;
      },
    );
    return current;
  }

  return {
    get: () => lot,
    load,
    want() {
      if (lot !== null || current !== null || lost() || now() < retryAt) return;
      // L'échec se lit dans `failures`: rien d'autre à en faire ici.
      load().catch(() => undefined);
    },
    failures: () => failures,
    lost,
    renew() {
      if (!lost()) return;
      failures = 0;
      retryAt = Number.NEGATIVE_INFINITY;
    },
  };
}

export interface LateSpec<T, S> {
  readonly create: (lot: T) => S;
  /** Fait passer le temps dans l'écran, entre deux appels rejoués: `at` est l'heure atteinte. */
  readonly advance: (screen: S, dtMs: number, at: number) => void;
  /** Ce qu'il faut défaire quand une ouverture en attente est lâchée (le joueur, ou l'échec). */
  readonly abandon?: () => void;
}

/** Un écran, là ou pas encore. */
export interface Late<S> {
  screen(): S | null;
  /** Donne un appel à l'écran, ou le garde pour son arrivée. */
  tell(call: (screen: S) => void): void;
  /** Le même appel, quand il ouvre l'écran: celui-ci se dit ouvert dès maintenant. */
  open(call: (screen: S) => void): void;
  /** Une touche reçue pendant l'attente: rejouée à l'écran, à son heure. */
  key(call: (screen: S) => void): void;
  /** Une ouverture attend le lot. */
  waiting(): boolean;
  /** Le joueur renonce: l'ouverture et les touches en attente sont oubliées. */
  cancel(): void;
  /** Oublie tout ce qui attend: la suite le rend caduc. */
  forget(): void;
  dispose(): void;
}

export interface LateGroup<T> {
  /** Un écran du lot; sa place parmi les éléments de l'interface est prise tout de suite. */
  add<S extends { dispose(): void }>(spec: LateSpec<T, S>): Late<S>;
  /** Une image du jeu (le monde est là): charge le lot, puis crée les écrans, un par image. */
  frame(): void;
  /** Un écran demandé attend le lot: rien ne se voit encore. */
  waiting(): boolean;
}

export interface LateGroupOptions<T> {
  readonly lot: Lot<T>;
  readonly layer: HTMLElement;
  /** Heure de l'interface (ms), celle donnée aux écrans. */
  readonly now: () => number;
  /** Un écran demandé tarde (`retry`: nouvel essai) ou ne viendra pas (`lost`). */
  readonly onTrouble: (kind: 'retry' | 'lost') => void;
}

interface Kept<S> {
  readonly kind: 'event' | 'open' | 'key';
  readonly at: number;
  readonly call: (screen: S) => void;
}

interface Member {
  created(): boolean;
  waiting(): boolean;
  create(): void;
  giveUp(): void;
}

export function createLateGroup<T>(options: LateGroupOptions<T>): LateGroup<T> {
  const { lot, layer, now } = options;
  const members: Member[] = [];
  let told = 0;
  // Une séance neuve a droit à ses essais, même si la précédente les a épuisés.
  lot.renew();

  return {
    add<S extends { dispose(): void }>(spec: LateSpec<T, S>): Late<S> {
      let screen: S | null = null;
      let disposed = false;
      let kept: Kept<S>[] = [];
      const isWaiting = (): boolean => kept.some((k) => k.kind === 'open');

      const there = lot.get();
      // Partie suivante de la même séance: le lot est là, l'écran se crée comme les autres.
      if (there !== null) screen = spec.create(there);
      const anchor = screen === null ? document.createComment('') : null;
      if (anchor !== null) layer.append(anchor);

      function create(): void {
        const loaded = lot.get();
        if (loaded === null || screen !== null || disposed || anchor === null) return;
        const before = layer.childNodes.length;
        screen = spec.create(loaded);
        // L'ordre des éléments décide de ce qui passe devant: chacun retrouve sa place.
        for (const node of [...layer.childNodes].slice(before)) layer.insertBefore(node, anchor);
        anchor.remove();
        const calls = kept;
        kept = [];
        let clock = calls[0]?.at ?? now();
        for (const { call, at } of calls) {
          spec.advance(screen, at - clock, at);
          clock = at;
          call(screen);
        }
      }

      const keep = (kind: Kept<S>['kind'], call: (screen: S) => void): void => {
        // Lot arrivé, écran pas encore créé: ce qui demande l'écran le crée tout de suite.
        if (kind !== 'event') create();
        if (screen !== null) call(screen);
        // Lot perdu: rien ne viendra rejouer ce qui n'ouvre rien.
        else if (!disposed && (kind === 'open' || !lot.lost()))
          kept.push({ kind, call, at: now() });
      };

      function cancel(): void {
        if (!isWaiting()) return;
        kept = kept.filter((k) => k.kind === 'event');
        spec.abandon?.();
      }

      members.push({
        created: () => screen !== null || disposed,
        waiting: isWaiting,
        create,
        giveUp() {
          cancel();
          kept = [];
        },
      });
      return {
        screen: () => screen,
        tell(call) {
          keep('event', call);
        },
        open(call) {
          if (screen === null && lot.lost()) {
            lot.renew();
            told = 0;
          }
          keep('open', call);
        },
        key(call) {
          keep('key', call);
        },
        waiting: isWaiting,
        cancel,
        forget() {
          kept = [];
        },
        dispose() {
          disposed = true;
          kept = [];
          anchor?.remove();
          screen?.dispose();
        },
      };
    },
    waiting: () => members.some((m) => m.waiting()),
    frame() {
      const missing = members.filter((m) => !m.created());
      if (missing.length === 0) return;
      if (lot.get() !== null) {
        const asked = missing.filter((m) => m.waiting());
        for (const m of asked.length > 0 ? asked : missing.slice(0, 1)) m.create();
        return;
      }
      lot.want();
      const waited = missing.some((m) => m.waiting());
      if (lot.lost()) for (const m of missing) m.giveUp();
      if (!waited || lot.failures() <= told) return;
      if (lot.lost()) options.onTrouble('lost');
      else if (told === 0) options.onTrouble('retry');
      told = lot.failures();
    },
  };
}

type KeyTarget = Pick<Window, 'addEventListener' | 'removeEventListener'>;

/**
 * Le clavier d'un écran qui écoute ses touches lui-même. La place dans la file des écouteurs est
 * prise dès le départ (l'ordre compte: l'écran lit une touche avant le reste de l'interface);
 * tant que l'écran manque, ses touches passent par `early`.
 */
export function createKeyRelay(
  target: KeyTarget,
  early: (event: KeyboardEvent, replay: () => void) => void,
): { readonly target: KeyTarget; dispose(): void } {
  const listeners = new Map<string, Set<(event: Event) => void>>();
  let arrived = false;
  const give = (event: Event): void => {
    for (const listener of [...(listeners.get(event.type) ?? [])]) listener(event);
  };
  const relay = (event: Event): void => {
    if (arrived) give(event);
    else if (event instanceof KeyboardEvent)
      early(event, () => {
        give(event);
      });
  };
  target.addEventListener('keydown', relay);
  target.addEventListener('keyup', relay);
  return {
    target: {
      addEventListener(type: string, listener: unknown): void {
        arrived = true;
        const set = listeners.get(type) ?? new Set();
        listeners.set(type, set.add(listener as (event: Event) => void));
      },
      removeEventListener(type: string, listener: unknown): void {
        listeners.get(type)?.delete(listener as (event: Event) => void);
      },
    },
    dispose() {
      target.removeEventListener('keydown', relay);
      target.removeEventListener('keyup', relay);
      listeners.clear();
    },
  };
}
