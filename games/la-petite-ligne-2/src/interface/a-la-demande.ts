/**
 * Écrans à la demande: le mécanisme commun des écrans dont le code n'est pas au démarrage.
 *
 * Un lot (`createLot`) se charge après la première image. D'ici là, chaque écran a un remplaçant
 * (`Late`) qui retient, dans l'ordre et avec leur heure, les événements et les touches reçus, puis
 * les rejoue à l'écran neuf comme s'il avait été là: un écran demandé trop tôt s'ouvre dès que son
 * code arrive, et se dit déjà ouvert pour que le personnage ne parte pas entre-temps. Un chargement
 * raté est retenté vite, un nombre borné de fois; au-delà le lot est dit perdu: ce qui attendait est
 * lâché, le joueur l'apprend, et plus rien ne se charge tant que personne n'a besoin d'un écran. Une
 * demande relance aussitôt une série rapide; un événement gardé, lui, attend au rythme lent.
 */

import { losesKeys, LOSS_EVENTS } from './clavier-perdu';

/** Attente avant chaque nouvel essai rapide (ms); un essai de plus que d'attentes. */
export const RETRY_DELAYS_MS: readonly number[] = [1000, 3000];
/** Attente entre deux essais, lot perdu (ms). */
export const SLOW_RETRY_MS = 8000;
/** Un essai sans réponse au bout de ce temps compte comme raté (ms); il peut encore aboutir. */
export const TRY_TIMEOUT_MS = 10_000;

export interface Lot<T> {
  get(): T | null;
  /**
   * À chaque image: charge le lot s'il le faut; sans effet pendant un essai ou une attente.
   * `needed`: un écran manque vraiment. Sans cela, un lot perdu ne se retente pas.
   */
  want(needed?: boolean): void;
  /** Essais ratés de la série en cours. */
  failures(): number;
  /** Tous les essais rapides ont échoué: il ne reste que les essais lents. */
  lost(): boolean;
  /** Lot perdu: repart tout de suite pour une série d'essais rapides. */
  renew(): void;
  /** Résolu quand le lot est là; rejeté si l'essai échoue (préparation des tests). */
  load(): Promise<T>;
}

export function createLot<T>(
  read: () => Promise<T>,
  now: () => number = () => performance.now(),
): Lot<T> {
  let lot: T | null = null;
  let current: { readonly loading: Promise<T>; readonly since: number } | null = null;
  let failures = 0;
  let retryAt = Number.NEGATIVE_INFINITY;
  const lost = (): boolean => failures > RETRY_DELAYS_MS.length;

  function missed(): void {
    current = null;
    retryAt = now() + (RETRY_DELAYS_MS[failures] ?? SLOW_RETRY_MS);
    failures += 1;
  }

  function load(): Promise<T> {
    if (lot !== null) return Promise.resolve(lot);
    if (current !== null) return current.loading;
    const loading = read().then(
      (loaded) => {
        lot = loaded;
        current = null;
        return loaded;
      },
      (reason: unknown) => {
        // Un essai déjà compté comme raté (sans réponse) ne compte pas deux fois.
        if (current?.loading === loading) missed();
        throw reason;
      },
    );
    current = { loading, since: now() };
    return loading;
  }

  return {
    get: () => lot,
    load,
    want(needed = false) {
      if (lot !== null) return;
      if (current !== null) {
        if (now() - current.since > TRY_TIMEOUT_MS) missed();
        return;
      }
      if (now() < retryAt || (lost() && !needed)) return;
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

/** Nombre d'appels gardés, lot perdu, au-delà duquel ils ne valent plus d'être rejoués. */
const KEPT_WHEN_LOST = 300;

export interface LateSpec<T, S> {
  /** Ce que le joueur demande, tel qu'un avis le nomme (« la cuisine »). */
  readonly name: string;
  readonly create: (lot: T) => S;
  /** Fait passer le temps dans l'écran, entre deux appels rejoués: `at` est l'heure atteinte. */
  readonly advance: (screen: S, dtMs: number, at: number) => void;
  /** Ce qu'il faut défaire quand une ouverture en attente est lâchée (le joueur, ou l'échec). */
  readonly abandon?: () => void;
  /** Une ouverture se met à attendre; puis l'écran est là, tout est rejoué. */
  readonly onWait?: () => void;
  readonly onArrive?: () => void;
  /** Au-delà de cet âge (ms), un événement gardé ne vaut plus d'être rejoué. Absent: sans limite. */
  readonly staleMs?: number;
  /** Sans cet écran le joueur est pris au dépourvu, même s'il n'a rien demandé: l'échec se dit. */
  readonly loud?: () => boolean;
}

/** Un écran, là ou pas encore. */
export interface Late<S> {
  screen(): S | null;
  /** Donne un appel à l'écran, ou le garde pour son arrivée. */
  tell(call: (screen: S) => void): void;
  /** Le même appel, quand l'écran manquerait vraiment: il est gardé et relance un lot perdu. */
  need(call: (screen: S) => void): void;
  /** Le même appel, quand il ouvre l'écran: celui-ci se dit ouvert dès maintenant. */
  open(call: (screen: S) => void): void;
  /** Une touche reçue pendant l'attente: rejouée à l'écran, à son heure. */
  key(call: (screen: S) => void): void;
  /** Une ouverture attend le lot. */
  waiting(): boolean;
  /** La dernière ouverture a été lâchée sans que l'écran paraisse. */
  missed(): boolean;
  /** L'écran, attendu, vient de paraître: le joueur n'a pas encore pu le lire. */
  fresh(forMs: number): boolean;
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
  /** Depuis combien de temps un écran demandé attend, encore invisible (ms); `null`: aucun. */
  awaited(): number | null;
}

export interface LateGroupOptions<T> {
  readonly lot: Lot<T>;
  readonly layer: HTMLElement;
  /** Heure de l'interface (ms), celle donnée aux écrans. */
  readonly now: () => number;
  /** Un écran demandé tarde (`retry`: nouvel essai) ou ne viendra pas (`lost`). */
  readonly onTrouble: (kind: 'retry' | 'lost', name: string) => void;
}

interface Kept<S> {
  readonly kind: 'event' | 'need' | 'open' | 'key';
  readonly at: number;
  readonly call: (screen: S) => void;
}

interface Member {
  readonly name: string;
  created(): boolean;
  /** Heure de la plus ancienne ouverture en attente, `null`: aucune. */
  since(): number | null;
  /** L'écran est attendu, par une demande ou par un événement qui a besoin de lui. */
  wanted(): boolean;
  /** Son absence se dit au joueur. */
  told(): boolean;
  create(): void;
  giveUp(): void;
  /** Oublie ce qui a trop attendu. */
  expire(): void;
}

export function createLateGroup<T>(options: LateGroupOptions<T>): LateGroup<T> {
  const { lot, layer, now } = options;
  const members: Member[] = [];
  /** Dernier avis donné dans la série d'essais en cours. */
  let told: 'retry' | 'lost' | null = null;
  // Une séance neuve a droit à ses essais, même si la précédente les a épuisés.
  lot.renew();

  return {
    add<S extends { dispose(): void }>(spec: LateSpec<T, S>): Late<S> {
      let screen: S | null = null;
      let disposed = false;
      let kept: Kept<S>[] = [];
      let shownAt = Number.NEGATIVE_INFINITY;
      let missed = false;
      const has = (kind: Kept<S>['kind']): boolean => kept.some((k) => k.kind === kind);
      const isWaiting = (): boolean => has('open');
      /** Son absence se dit: le joueur l'a demandé, ou se trouve pris sans lui. */
      const isTold = (): boolean => isWaiting() || (spec.loud?.() === true && has('need'));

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
        const wasAwaited = isWaiting();
        if (wasAwaited || has('need')) shownAt = now();
        kept = [];
        let clock = calls[0]?.at ?? now();
        for (const { kind, call, at } of calls) {
          spec.advance(screen, at - clock, at);
          clock = at;
          call(screen);
          // L'écran constate son ouverture à son heure: ses propres gardes partent de là.
          if (kind === 'open') spec.advance(screen, 0, at);
        }
        if (wasAwaited) spec.onArrive?.();
      }

      /** Lot perdu: une demande n'attend pas l'essai lent. */
      function hurry(): void {
        if (screen !== null || !lot.lost()) return;
        lot.renew();
        told = null;
      }

      const keep = (kind: Kept<S>['kind'], call: (screen: S) => void): void => {
        // Lot arrivé, écran pas encore créé: ce qui demande l'écran le crée tout de suite.
        if (kind !== 'event') create();
        if (screen !== null) {
          call(screen);
          return;
        }
        // Lot perdu: ce dont aucun écran n'a besoin ne se garde pas.
        if (disposed || (kind === 'event' && lot.lost() && !has('need'))) return;
        const first = kind === 'open' && !isWaiting();
        kept.push({ kind, call, at: now() });
        if (lot.lost() && kept.length > KEPT_WHEN_LOST) {
          const told = isTold();
          kept = [];
          if (told) options.onTrouble('lost', spec.name);
        }
        if (first) spec.onWait?.();
      };

      function cancel(): void {
        if (!isWaiting()) return;
        kept = kept.filter((k) => k.kind !== 'open' && k.kind !== 'key');
        missed = true;
        spec.abandon?.();
      }

      members.push({
        // Lu au moment de l'avis: un même écran peut répondre à deux demandes (carnet, rangement).
        get name() {
          return spec.name;
        },
        created: () => screen !== null || disposed,
        since: () => kept.find((k) => k.kind === 'open')?.at ?? null,
        wanted: () => isWaiting() || has('need'),
        told: isTold,
        create,
        giveUp() {
          cancel();
          if (!has('need')) kept = [];
        },
        expire() {
          const { staleMs } = spec;
          if (staleMs !== undefined && !isWaiting())
            kept = kept.filter((k) => now() - k.at < staleMs);
        },
      });
      return {
        screen: () => screen,
        tell(call) {
          keep('event', call);
        },
        need(call) {
          hurry();
          keep('need', call);
        },
        open(call) {
          hurry();
          missed = false;
          keep('open', call);
        },
        key(call) {
          keep('key', call);
        },
        waiting: isWaiting,
        missed: () => missed,
        fresh: (forMs) => now() - shownAt < forMs,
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
    awaited() {
      const since = members.flatMap((m) => m.since() ?? []);
      return since.length === 0 ? null : now() - Math.min(...since);
    },
    frame() {
      const missing = members.filter((m) => !m.created());
      if (missing.length === 0) return;
      if (lot.get() !== null) {
        const asked = missing.filter((m) => m.wanted());
        for (const m of asked.length > 0 ? asked : missing.slice(0, 1)) m.create();
        return;
      }
      for (const m of missing) m.expire();
      lot.want(missing.some((m) => m.wanted()));
      const stage = lot.lost() ? 'lost' : lot.failures() > 0 ? 'retry' : null;
      const name = missing.find((m) => m.told())?.name;
      if (stage === 'lost') for (const m of missing) m.giveUp();
      if (stage === null || name === undefined || told === stage || told === 'lost') return;
      told = stage;
      options.onTrouble(stage, name);
    },
  };
}

type KeyTarget = Pick<Window, 'addEventListener' | 'removeEventListener'>;

/**
 * Le clavier d'un écran qui écoute ses touches lui-même. La place dans la file des écouteurs est
 * prise dès le départ (l'ordre compte: l'écran lit une touche avant le reste de l'interface);
 * tant que l'écran manque, ses touches passent par `early`. `held`: l'écran vient de paraître et
 * cette touche ne doit pas encore l'atteindre. Le départ du clavier (`LOSS_EVENTS`) passe aussi: une
 * touche tenue avant l'arrivée de l'écran est alors rejouée relâchée, sa levée ira ailleurs.
 */
export function createKeyRelay(
  target: KeyTarget,
  early: (event: KeyboardEvent, replay: () => void) => void,
  held: (event: KeyboardEvent) => boolean,
): { readonly target: KeyTarget; dispose(): void } {
  const listeners = new Map<string, Set<(event: Event) => void>>();
  let arrived = false;
  /** Touches enfoncées pendant l'attente. */
  const down = new Set<string>();
  const give = (event: Event): void => {
    for (const listener of [...(listeners.get(event.type) ?? [])]) listener(event);
  };
  const relay = (event: Event): void => {
    if (arrived) {
      if (event instanceof KeyboardEvent && event.type === 'keydown' && held(event)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      } else give(event);
    } else if (event instanceof KeyboardEvent) {
      if (event.type === 'keydown') down.add(event.code);
      else down.delete(event.code);
      early(event, () => {
        give(event);
      });
    } else if (losesKeys(event))
      for (const code of [...down]) relay(new KeyboardEvent('keyup', { code }));
  };
  target.addEventListener('keydown', relay);
  target.addEventListener('keyup', relay);
  for (const type of LOSS_EVENTS) target.addEventListener(type, relay);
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
      for (const type of LOSS_EVENTS) target.removeEventListener(type, relay);
      listeners.clear();
    },
  };
}
