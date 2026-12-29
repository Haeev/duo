/**
 * Les lieux chargés à la demande (ADR 0029). La séance demande un lieu dès qu'un départ vers lui se
 * prépare (`foreseenPlaces`), la reprise et l'invité dès qu'ils savent où la partie se joue. Ses
 * lots se lisent, puis se contrôlent par petites tranches entre deux images: le jeu ne se fige pas
 * pendant qu'on joue encore ailleurs. Le lieu n'apparaît dans `content` qu'entier: portraits compris,
 * et moteurs des systèmes que sa fiche déclare (`systems`, ADR 0031).
 */
import { placeSteps, type Content } from './charger';
import { loadPlaceSystems } from '../simulation/noyau/systemes-de-lieu';
import { awaitedAmong } from './lieux';

/** Travail d'affilée au plus (ms): une fraction d'image à 60 images par seconde. */
const SLICE_MS = 5;

type Files = Readonly<Record<string, unknown>>;

export interface PlaceLoader {
  /** Demande des lieux; ceux déjà là, déjà demandés ou inconnus sont ignorés. */
  request(places: Iterable<string>): void;
  /** Demande des lieux et attend qu'ils soient là. */
  load(places: Iterable<string>): Promise<void>;
  /** Un lieu est en cours de chargement. */
  busy(): boolean;
  /** Relance la faute d'un chargement raté: une donnée fausse arrête le jeu, comme au démarrage. */
  check(): void;
}

export interface PlaceLoaderOptions {
  readonly content: Content;
  /** Lit les lots d'un lieu: rend ses fiches, une fois ses portraits en place. */
  readonly read: (place: string) => Promise<Files>;
  /** Charge les systèmes que déclare un lieu (ceux du jeu par défaut). */
  readonly systems?: (ids: readonly string[]) => Promise<void>;
  /** Le lieu vient d'entrer dans `content`. */
  readonly onLoaded?: (place: string, files: Files) => void;
}

/**
 * Laisse passer une image. Par message et non par minuterie: une fenêtre au second plan ralentit
 * ses minuteries à une par seconde.
 */
function breathe(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = (): void => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

export function createPlaceLoader(options: PlaceLoaderOptions): PlaceLoader {
  const { content, read, onLoaded, systems = loadPlaceSystems } = options;
  const asked = new Map<string, Promise<void>>();
  /** Un lieu à la fois: chacun se contrôle contre tout ce qui est déjà là. */
  let queue: Promise<void> = Promise.resolve();
  let pending = 0;
  let failure: { readonly error: unknown } | null = null;

  async function bring(place: string): Promise<void> {
    // Les moteurs d'abord: ils contrôlent les fiches du lieu, et l'hôte y joue dès qu'il est là.
    const [files] = await Promise.all([
      read(place),
      systems(content.awaited[place]?.systems ?? []),
    ]).catch((cause: unknown) => {
      const why = cause instanceof Error ? `: ${cause.message}` : '';
      throw new Error(`le lieu « ${place} » ne peut pas s'ouvrir${why}`, { cause });
    });
    const steps = placeSteps(content, place, files);
    for (;;) {
      const until = performance.now() + SLICE_MS;
      let next = steps.next();
      while (next.done !== true && performance.now() < until) next = steps.next();
      if (next.done === true) {
        next.value();
        onLoaded?.(place, files);
        return;
      }
      await breathe();
    }
  }

  function ask(place: string): Promise<void> {
    const known = asked.get(place);
    if (known !== undefined) return known;
    pending += 1;
    const done = queue.then(() => bring(place));
    // La file continue après une faute, retenue pour `check()`.
    queue = done
      .catch((error: unknown) => {
        failure ??= { error };
      })
      .finally(() => {
        pending -= 1;
      });
    asked.set(place, done);
    return done;
  }

  return {
    request(places) {
      for (const place of awaitedAmong(content, places)) void ask(place).catch(() => undefined);
    },
    async load(places) {
      await Promise.all(awaitedAmong(content, places).map(ask));
    },
    busy: () => pending > 0,
    check() {
      if (failure !== null) throw failure.error;
    },
  };
}
