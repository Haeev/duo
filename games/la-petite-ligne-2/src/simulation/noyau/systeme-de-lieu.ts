/**
 * Un système qui ne sert que dans certains lieux (ADR 0031). Le démarrage du jeu n'en connaît que
 * sa porte: un nom, de quoi le charger, et son moteur une fois là. Le moteur arrive avec le lieu
 * qui le déclare (`systems` de `lieu.json`), avant que ce lieu entre dans le contenu: dans un lieu
 * ouvert, il est donc toujours là; ailleurs `now()` rend `null` et il n'y a rien à faire.
 */
import type { GameSystem } from './systemes';

/** Ce que le module d'un moteur montre au moins; le reste est à lui. */
export interface PlaceEngine {
  readonly system: GameSystem;
}

export interface PlaceSystem<T extends PlaceEngine = PlaceEngine> {
  readonly id: string;
  /** Son moteur, `null` tant qu'aucun lieu qui s'en sert n'a été chargé. */
  now(): T | null;
  /** Charge son moteur, une fois. Un échec laisse la porte fermée: on peut redemander. */
  load(): Promise<void>;
  /** Donne le moteur sans attendre (Atelier, démonstrations, tests: `systemes-de-lieu-tous.ts`). */
  provide(engine: T): void;
  /** Sa place dans `SYSTEMS`: il s'y exécute à son rang dès que son moteur est là. */
  readonly system: GameSystem;
}

export function placeSystem<T extends PlaceEngine>(
  id: string,
  read: () => Promise<T>,
): PlaceSystem<T> {
  let engine: T | null = null;
  return {
    id,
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
        engine?.system.step?.(sim);
      },
      intent(sim, player, intent) {
        engine?.system.intent?.(sim, player, intent);
      },
      interrupt(sim, player, why) {
        engine?.system.interrupt?.(sim, player, why);
      },
    },
  };
}
