/**
 * Un système qui ne sert que dans certains lieux (ADR 0031). Le démarrage du jeu n'en connaît que
 * sa porte: un nom, de quoi le charger, et son moteur une fois là. Le moteur arrive avec le lieu
 * qui le déclare (`systems` de `lieu.json`), avant que ce lieu entre dans le contenu: dans un lieu
 * ouvert, il est donc toujours là; ailleurs `now()` rend `null` et il n'y a rien à faire.
 */
import type { GameSystem } from './systemes';

/** Ce que le jeu attend du module d'un moteur; le reste est à lui. */
export interface PlaceEngine {
  /** Ce qu'il fait à chaque pas; `undefined` s'il ne fait que répondre (la foule). */
  readonly system: GameSystem | undefined;
}

export interface PlaceSystem<T extends PlaceEngine = PlaceEngine> {
  readonly id: string;
  /** Son moteur, `null` tant qu'aucun lieu qui s'en sert n'a été chargé. */
  now(): T | null;
  /** Charge son moteur, une fois. Un échec laisse la porte fermée: on peut redemander. */
  load(): Promise<void>;
  /** Donne le moteur sans attendre (Atelier, démonstrations, tests: `systemes-de-lieu-tous.ts`). */
  provide(engine: T): void;
  /** Ce qu'il fait à chaque pas: rien tant que son moteur n'est pas là, ni s'il n'a pas de `system`. */
  readonly system: GameSystem;
  /** Les fiches du lieu qui sont à lui (chemin dans le dossier du lieu); `null`: il n'en a pas. */
  readonly sheets: RegExp | null;
}

export function placeSystem<T extends PlaceEngine>(
  id: string,
  read: () => Promise<T>,
  sheets: RegExp | null = null,
): PlaceSystem<T> {
  let engine: T | null = null;
  return {
    id,
    sheets,
    now: () => engine,
    async load() {
      engine ??= await read();
    },
    provide(given) {
      engine = given;
    },
    system: {
      id,
      step(sim) {
        engine?.system?.step?.(sim);
      },
      intent(sim, player, intent) {
        return engine?.system?.intent?.(sim, player, intent);
      },
      interrupt(sim, player, why) {
        engine?.system?.interrupt?.(sim, player, why);
      },
      leave(sim, place) {
        engine?.system?.leave?.(sim, place);
      },
    },
  };
}

/** Pourquoi les fiches d'un système ne se lisent pas: son moteur n'est pas là. */
export function closedDoor(
  door: Pick<PlaceSystem, 'id'>,
  files: Readonly<Record<string, unknown>>,
  path: string,
): string {
  const place = /^lieux\/[^/]+/.exec(path)?.[0] ?? '';
  const { systems } = (files[`${place}/lieu.json`] ?? {}) as { readonly systems?: unknown };
  return Array.isArray(systems) && systems.includes(door.id)
    ? `${path}: système « ${door.id} » déclaré, mais pas chargé avant la lecture (ADR 0031)`
    : `${path}: le lieu doit déclarer \`"systems": ["${door.id}"]\` (lieu.json)`;
}
