/**
 * Les douze écrans d'activité, chargés après la première image dans un seul lot (`ecrans-lot.ts`).
 * L'interface les tient comme s'ils étaient là: chacun a ici son remplaçant, qui garde ce qu'il
 * reçoit jusqu'à l'arrivée du lot (`a-la-demande.ts`).
 *
 * Touches reçues pendant l'attente. Celle qui ferme renonce tout de suite. Celle qui valide répète
 * la demande et ne va pas plus loin: rejouée, elle achèterait ou lancerait ce que le joueur n'a
 * pas encore vu. Toutes les autres sont rejouées, à leur heure, à l'écran qui arrive.
 */
import type { PlayerIndex } from '../donnees/schemas/communs';
import type { ReadonlyWorld } from '../etat/monde';
import type { GameEvent } from '../simulation/noyau/evenements';
import { pairRole } from '../simulation/peche/a-deux';
import { canStartFishing } from '../simulation/peche/lecture';
import type { SkittlesTable } from '../simulation/quilles/table';
import { createKeyRelay, createLateGroup, createLot, type Lot } from './a-la-demande';
import type { DecoMode } from './deco/deco';
import type * as Screens from './ecrans-lot';
import type { CharacterEditor } from './editeur/editeur';
import type { FishingOverlay, FishingOverlayOptions } from './peche/index';
import type { SkittlesOverlay } from './quilles/index';
import type { KeyReader } from './touches';

export type ScreenLot = typeof Screens;

/** Un seul lot pour la séance: la partie suivante le trouve déjà là. */
export const screenLot: Lot<ScreenLot> = createLot(() => import('./ecrans-lot'));

type KeyTarget = Pick<Window, 'addEventListener' | 'removeEventListener'>;
type Opening = GameEvent['type'];

/** Écran de comptoir: l'interface lui donne le monde, l'heure et ses touches. */
export interface Counter<R> {
  isOpen(): boolean;
  onEvent(event: GameEvent, me: PlayerIndex, now: number): R;
  frame(world: ReadonlyWorld, me: PlayerIndex, now: number): void;
  key(code: string, now: number): boolean;
  dispose(): void;
}

/** Écran qui lit le clavier lui-même. */
export interface Station {
  isOpen(): boolean;
  onEvent(event: GameEvent): void;
  frame(dtMs: number): void;
  dispose(): void;
}

export interface LateScreensOptions {
  readonly lot: Lot<ScreenLot>;
  readonly layer: HTMLElement;
  readonly now: () => number;
  readonly world: () => ReadonlyWorld | null;
  readonly local: () => PlayerIndex | null;
  readonly pad: KeyReader;
  readonly onTrouble: (kind: 'retry' | 'lost') => void;
}

export interface CounterSpec<R> {
  readonly create: (lot: ScreenLot) => Counter<R>;
  /** Les événements qui ouvrent l'écran chez le joueur qu'ils nomment. */
  readonly opening: readonly Opening[];
  /** Réponse à un événement gardé, selon qu'une ouverture attend ou non. */
  readonly early: (waiting: boolean) => R;
  /** La vraie réponse, connue à l'arrivée de l'écran. */
  readonly onLate?: (result: R) => void;
}

export interface StationSpec {
  readonly create: (lot: ScreenLot, keyTarget: KeyTarget) => Station;
  readonly keyTarget: KeyTarget;
  readonly opening: Opening;
  readonly abandon?: () => void;
}

export interface LateScreens {
  counter<R>(spec: CounterSpec<R>): Counter<R>;
  station(spec: StationSpec): Station;
  editor(create: (lot: ScreenLot) => CharacterEditor): Omit<CharacterEditor, 'draft'>;
  deco(create: (lot: ScreenLot) => DecoMode): Omit<DecoMode, 'close'>;
  fishing(options: FishingOverlayOptions): FishingOverlay;
  skittles(table: SkittlesTable, create: (lot: ScreenLot) => SkittlesOverlay): SkittlesOverlay;
  /** Une image du jeu, le monde étant là. */
  frame(): void;
  /** Un écran demandé attend le lot: ouvert pour le clavier, encore invisible. */
  waiting(): boolean;
}

export function createLateScreens(options: LateScreensOptions): LateScreens {
  const { world, local, pad } = options;
  const group = createLateGroup<ScreenLot>(options);
  let drawn = false;

  const opens = (event: GameEvent, types: readonly Opening[]): boolean =>
    types.includes(event.type) && 'player' in event && event.player === local();
  const validates = (code: string): boolean =>
    code === 'Space' || code === 'Enter' || pad.is('act', code) || pad.is('confirm', code);

  return {
    counter<R>(spec: CounterSpec<R>): Counter<R> {
      const late = group.add<Counter<R>>({
        create: spec.create,
        advance(screen, _dtMs, at) {
          const w = world();
          const me = local();
          if (w !== null && me !== null) screen.frame(w, me, at);
        },
      });
      return {
        isOpen: () => late.screen()?.isOpen() ?? late.waiting(),
        onEvent(event, me, at) {
          const screen = late.screen();
          if (screen !== null) return screen.onEvent(event, me, at);
          const waiting = late.waiting();
          const give = (s: Counter<R>): void => {
            const result = s.onEvent(event, me, at);
            spec.onLate?.(result);
          };
          if (opens(event, spec.opening)) late.open(give);
          else late.tell(give);
          return spec.early(waiting);
        },
        frame(w, me, at) {
          late.screen()?.frame(w, me, at);
        },
        key(code, at) {
          const screen = late.screen();
          if (screen !== null) return screen.key(code, at);
          if (!late.waiting()) return false;
          if (pad.is('back', code)) late.cancel();
          else if (!validates(code)) late.key((s) => s.key(code, at));
          return true;
        },
        dispose() {
          late.dispose();
        },
      };
    },

    station(spec) {
      const relay = createKeyRelay(spec.keyTarget, (event, replay) => {
        if (!late.waiting()) return;
        event.preventDefault();
        // Personne d'autre ne lit la touche d'un écran ouvert, même en attente.
        event.stopImmediatePropagation();
        if (event.type === 'keydown' && pad.is('back', event.code)) late.cancel();
        else if (!validates(event.code)) late.key(replay);
      });
      const late = group.add<Station>({
        create: (lot) => spec.create(lot, relay.target),
        advance(screen, dtMs) {
          screen.frame(dtMs);
        },
        ...(spec.abandon === undefined ? {} : { abandon: spec.abandon }),
      });
      return {
        isOpen: () => late.screen()?.isOpen() ?? late.waiting(),
        onEvent(event) {
          const give = (s: Station): void => {
            s.onEvent(event);
          };
          if (opens(event, [spec.opening])) late.open(give);
          else late.tell(give);
        },
        frame(dtMs) {
          late.screen()?.frame(dtMs);
        },
        dispose() {
          late.dispose();
          relay.dispose();
        },
      };
    },

    editor(create) {
      const late = group.add<CharacterEditor>({ create, advance: () => undefined });
      return {
        open(mode, w, me) {
          // À l'arrivée du lot, l'éditeur part du monde du moment.
          late.open((s) => {
            s.open(mode, world() ?? w, me);
          });
        },
        isOpen: () => late.screen()?.isOpen() ?? late.waiting(),
        key(event) {
          const screen = late.screen();
          if (screen !== null) return screen.key(event);
          if (!late.waiting()) return false;
          // Pas de renoncement: composer son personnage fait partie de l'histoire.
          if (!validates(event.code) && !pad.is('back', event.code)) late.key((s) => s.key(event));
          return true;
        },
        frame(dt, w, me) {
          late.screen()?.frame(dt, w, me);
        },
        dispose() {
          late.dispose();
        },
      };
    },

    deco(create) {
      const late = group.add<DecoMode>({
        create,
        advance(screen) {
          screen.frame();
        },
      });
      return {
        open(housing) {
          late.open((s) => {
            s.open(housing);
          });
        },
        isOpen: () => late.screen()?.isOpen() ?? late.waiting(),
        key(event) {
          const screen = late.screen();
          if (screen !== null) return screen.key(event);
          if (!late.waiting()) return false;
          if (event.repeat === true) return true;
          if (pad.is('back', event.code) || pad.is('deco', event.code)) late.cancel();
          else if (!validates(event.code)) late.key((s) => s.key(event));
          return true;
        },
        onEvent(event, me) {
          const screen = late.screen();
          if (screen !== null) return screen.onEvent(event, me);
          late.tell((s) => s.onEvent(event, me));
          return false;
        },
        frame() {
          late.screen()?.frame();
        },
        dispose() {
          late.dispose();
        },
      };
    },

    fishing(fishing) {
      const relay = createKeyRelay(fishing.keyTarget, (event, replay) => {
        if (late.waiting()) {
          if (event.type === 'keydown' && pad.is('back', event.code)) late.cancel();
          else if (event.type === 'keyup' || !validates(event.code)) late.key(replay);
          event.preventDefault();
          return;
        }
        const w = world();
        const me = local();
        if (event.type !== 'keydown' || event.repeat || w === null || me === null) return;
        if (!pad.is('act', event.code) || fishing.blocked?.() === true) return;
        // Le même geste que l'écran: canne en main face à l'eau, Espace sort la ligne.
        if (fishing.aim(me) !== null || !canStartFishing(fishing.content, w, me)) return;
        event.preventDefault();
        late.open(replay);
      });
      const late = group.add<FishingOverlay>({
        create: (lot) => lot.createFishingOverlay({ ...fishing, keyTarget: relay.target }),
        advance(screen, dtMs) {
          screen.frame(dtMs / 1000);
        },
      });
      return {
        frame(dt) {
          late.screen()?.frame(dt);
        },
        capturing() {
          const screen = late.screen();
          if (screen !== null) return screen.capturing();
          if (late.waiting()) return true;
          // Partie reprise à l'épuisette: le personnage tient son poste.
          const w = world();
          const me = local();
          const lines = w?.places[w.common.place]?.fishing?.lines;
          return lines !== undefined && me !== null && pairRole(lines, me)?.role === 'net';
        },
        onEvent(event) {
          late.tell((s) => {
            s.onEvent(event);
          });
        },
        dispose() {
          late.dispose();
          relay.dispose();
        },
      };
    },

    skittles(table, create) {
      const late = group.add<SkittlesOverlay>({ create, advance: () => undefined });
      return {
        frame(dt) {
          const screen = late.screen();
          // Sans l'écran, la partie avance quand même: la table ne dépend pas de lui.
          if (screen === null) table.frame(dt);
          else screen.frame(dt);
        },
        capturing: () => late.screen()?.capturing() ?? false,
        onEvent(event) {
          // Partie finie avant l'écran: seule sa fin compte. Rejouer son début effacerait la fin
          // que la table porte déjà, et la carte de fin ne se fermerait plus.
          if (event.type === 'skittles_ended') late.forget();
          if (late.screen() !== null || event.type.startsWith('skittles_'))
            late.tell((s) => {
              s.onEvent(event);
            });
        },
        dispose() {
          late.dispose();
        },
      };
    },

    waiting: () => group.waiting(),

    frame() {
      // Rien avant la première image: le lot ne doit pas la retarder.
      if (drawn) group.frame();
      drawn = true;
    },
  };
}
