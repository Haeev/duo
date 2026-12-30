/**
 * Le carnet et les écrans d'activité, chargés après la première image dans un seul lot
 * (`ecrans-lot.ts`).
 * L'interface les tient comme s'ils étaient là: chacun a ici son remplaçant, qui garde ce qu'il
 * reçoit jusqu'à l'arrivée du lot (`a-la-demande.ts`).
 *
 * Touches reçues pendant l'attente. Celle qui ferme renonce tout de suite. Celle qui valide ou qui
 * engage répète la demande et ne va pas plus loin, jusqu'à un instant après l'arrivée de l'écran:
 * elle achèterait ou lancerait ce que le joueur n'a pas encore vu. Les autres appuis sont rejoués, à
 * leur heure, à l'écran qui arrive; les répétitions d'une touche tenue, non.
 */
import type { PlayerIndex } from '../donnees/schemas/communs';
import type { ReadonlyWorld } from '../etat/monde';
import type { GameEvent } from '../simulation/noyau/evenements';
import { pairRole } from '../simulation/peche/a-deux';
import { canStartFishing } from '../simulation/peche/lecture';
import type { SkittlesTable } from '../simulation/quilles/table';
import { createKeyRelay, createLateGroup, createLot, type Late, type Lot } from './a-la-demande';
import type { Notebook } from './carnet';
import { CLOSE_KEYS, swallowedAtOpening } from './carnet/onglet';
import type { DecoMode } from './deco/deco';
import type * as Screens from './ecrans-lot';
import type { CharacterEditor } from './editeur/editeur';
import type { FishingOverlay, FishingOverlayOptions } from './peche/index';
import type { SkittlesOverlay } from './quilles/index';
import type { KeyReader } from './touches';

export type ScreenLot = typeof Screens;

/** Un seul lot pour la séance: la partie suivante le trouve déjà là. */
export const screenLot: Lot<ScreenLot> = createLot(() => import('./ecrans-lot'));

/** Un avis de rue (« il a noté une envie ») ne se dit plus passé ce temps (ms). */
export const STALE_NOTICE_MS = 30_000;

/** Ce qu'apprend, par un avis, un joueur dont la partie de quilles se passe sans écran. */
export type SkittlesNews =
  /** Arrêtée avant la première boule: mise rendue, ou rien misé. */
  | { readonly kind: 'refunded' | 'stopped' }
  /** La même, parce que son écran à lui n'est pas venu. */
  | { readonly kind: 'refundedHere' | 'stoppedHere' }
  /** La même, l'écran de l'autre n'étant pas venu. */
  | { readonly kind: 'refundedThere' | 'stoppedThere'; readonly mate: PlayerIndex }
  /** L'autre l'invite, et l'écran qui le montrerait manque. */
  | { readonly kind: 'invited'; readonly mate: PlayerIndex }
  /** Sans écran, il sort après la première boule, l'autre finit: sa mise y reste, ou rien misé. */
  | { readonly kind: 'leftStaked' | 'left' }
  /** Finie: sa part du lot (centimes). */
  | { readonly kind: 'over'; readonly share: number };

/** Touches du Sac qui engagent: jeter, donner, coffre commun (dépôt, retrait). */
const NOTEBOOK_ENGAGES: readonly string[] = ['KeyP', 'KeyT', 'KeyV', 'KeyR'];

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
  /** Temps laissé au joueur pour voir un écran attendu avant qu'une touche y valide (ms). */
  readonly openGuardMs?: number;
  readonly onTrouble: (kind: 'retry' | 'lost', name: string) => void;
}

export interface CounterSpec<R> {
  /** Ce que le joueur demande, tel qu'un avis le nomme. */
  readonly name: string;
  readonly create: (lot: ScreenLot) => Counter<R>;
  /** Les événements qui ouvrent l'écran chez le joueur qu'ils nomment. */
  readonly opening: readonly Opening[];
  /** Les événements que l'écran annonce même fermé: ils relancent un lot perdu. */
  readonly announces?: readonly Opening[];
  /** Touches propres à l'écran qui engagent sans passer par « valider » (tout livrer). */
  readonly engages?: readonly string[];
  /** Réponse à un événement gardé. */
  readonly early: () => R;
  /** La vraie réponse, connue à l'arrivée de l'écran. */
  readonly onLate?: (result: R) => void;
}

export interface StationSpec {
  readonly name: string;
  readonly create: (lot: ScreenLot, keyTarget: KeyTarget) => Station;
  readonly keyTarget: KeyTarget;
  readonly opening: Opening;
  /** Les événements qui ont besoin de l'écran sans que ce joueur l'ait demandé. */
  readonly needs?: readonly Opening[];
  /** Ceux qui éteignent ce besoin. */
  readonly settles?: readonly Opening[];
  readonly abandon?: () => void;
  readonly onWait?: () => void;
  readonly onArrive?: () => void;
}

export interface LateScreens {
  /** Le carnet et le rangement, un seul écran: `names` dit ce que le joueur a demandé. */
  notebook(
    names: Readonly<Record<'notebook' | 'store', string>>,
    create: (lot: ScreenLot) => Notebook,
  ): Omit<Notebook, 'tabs'>;
  counter<R>(spec: CounterSpec<R>): Counter<R>;
  station(spec: StationSpec): Station;
  /** `onMissed`: l'éditeur demandé n'est pas venu, il faut pouvoir le redemander. */
  editor(
    name: string,
    create: (lot: ScreenLot) => CharacterEditor,
    onMissed: () => void,
  ): Omit<CharacterEditor, 'draft'> & {
    missed(): boolean;
    /** Il va falloir l'ouvrir de soi-même dès qu'il sera là: son lot se charge jusqu'au bout. */
    expect(): void;
  };
  deco(name: string, create: (lot: ScreenLot) => DecoMode): Omit<DecoMode, 'close'>;
  fishing(name: string, options: FishingOverlayOptions): FishingOverlay;
  /** `quit`: rend la partie (et la mise avant la première boule) faute d'écran pour la jouer. */
  skittles(
    table: SkittlesTable,
    create: (lot: ScreenLot, fresh: () => boolean) => SkittlesOverlay,
    without?: {
      readonly name: string;
      /** L'écran manque (`true`) puis il est là: la première boule l'attend. */
      readonly wait: (on: boolean) => void;
      readonly quit: () => void;
      readonly say: (news: SkittlesNews) => void;
    },
  ): SkittlesOverlay & {
    /** Le joueur attend l'écran d'une partie commencée et renonce; faux: rien à quitter. */
    giveUp(): boolean;
    /** Renoncer lui coûterait sa mise: une boule est déjà partie. */
    giveUpCosts(): boolean;
  };
  /** Une image du jeu, le monde étant là. */
  frame(): void;
  /** Le code des écrans est là: une ouverture n'attendra pas. */
  ready(): boolean;
  /** Depuis combien de temps un écran demandé attend, encore invisible (ms); `null`: aucun. */
  awaited(): number | null;
}

export function createLateScreens(options: LateScreensOptions): LateScreens {
  const { lot, world, local, pad, openGuardMs = 0 } = options;
  const group = createLateGroup<ScreenLot>(options);
  let drawn = false;
  /** Depuis quand ce joueur attend l'écran de sa partie de quilles; `null`: il ne l'attend pas. */
  let skittlesSince: number | null = null;

  const opens = (event: GameEvent, types: readonly Opening[]): boolean =>
    types.includes(event.type) && 'player' in event && event.player === local();
  const validates = (code: string): boolean =>
    code === 'Space' || code === 'Enter' || pad.is('act', code) || pad.is('confirm', code);

  /** L'écran attendu vient de paraître: une touche qui valide vise encore ce qu'il y avait avant. */
  const tooSoon = <S>(late: Late<S>, code: string, engages: readonly string[] = []): boolean =>
    (validates(code) || engages.includes(code)) && late.fresh(openGuardMs);

  return {
    notebook(names, create) {
      let asked: 'notebook' | 'store' = 'notebook';
      let askedAt = 0;
      const look = (screen: Notebook): void => {
        const w = world();
        const me = local();
        if (w !== null && me !== null) screen.frame(w, me);
      };
      const late = group.add<Notebook>({
        get name() {
          return names[asked];
        },
        // Il connaît le monde avant de s'ouvrir: une annonce « À lire » choisit son onglet.
        create(loaded) {
          const screen = create(loaded);
          look(screen);
          return screen;
        },
        advance: look,
      });
      const ask = (kind: typeof asked, at: number, call: (screen: Notebook) => void): void => {
        asked = kind;
        askedAt = at;
        late.open(call);
      };
      return {
        isOpen: () => late.screen()?.isOpen() ?? late.waiting(),
        // Attendu, il ne se voit ni ne s'entend encore.
        opened: () => late.screen()?.opened() ?? 'closed',
        open(at, tab) {
          ask('notebook', at, (s) => {
            s.open(at, tab);
          });
        },
        openStore(target, at) {
          ask('store', at, (s) => {
            s.openStore(target, at);
          });
        },
        // Pas encore là, il n'a rien montré: l'avis reste au HUD.
        onEvent: (event, me) => late.screen()?.onEvent(event, me) ?? false,
        close() {
          const screen = late.screen();
          if (screen === null) late.cancel();
          else screen.close();
        },
        frame(w, me) {
          late.screen()?.frame(w, me);
        },
        key(code, shift, at) {
          const screen = late.screen();
          if (screen !== null)
            return (
              (screen.isOpen() &&
                (tooSoon(late, code, NOTEBOOK_ENGAGES) ||
                  // Il vient de paraître: la touche qui l'appelait encore ne le referme pas.
                  (pad.is('notebook', code) && late.fresh(openGuardMs)))) ||
              screen.key(code, shift, at)
            );
          if (!late.waiting()) return false;
          // Insister sur la touche du carnet répète la demande, elle ne la retire pas; Retour et Échap,
          // eux, y renoncent (passé la garde d'ouverture).
          if (code === 'KeyC' || pad.is('notebook', code)) return true;
          if (swallowedAtOpening(asked, code, at - askedAt, openGuardMs, false)) return true;
          if (CLOSE_KEYS.includes(code) || pad.is('back', code)) late.cancel();
          else if (!validates(code) && !NOTEBOOK_ENGAGES.includes(code))
            late.key((s) => s.key(code, shift, at));
          return true;
        },
        dispose() {
          late.dispose();
        },
      };
    },

    counter<R>(spec: CounterSpec<R>): Counter<R> {
      const late = group.add<Counter<R>>({
        name: spec.name,
        create: spec.create,
        ...(spec.announces === undefined ? {} : { staleMs: STALE_NOTICE_MS }),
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
          const give = (s: Counter<R>): void => {
            const result = s.onEvent(event, me, at);
            spec.onLate?.(result);
          };
          if (opens(event, spec.opening)) late.open(give);
          else if (spec.announces?.includes(event.type) === true) late.need(give);
          else late.tell(give);
          return spec.early();
        },
        frame(w, me, at) {
          late.screen()?.frame(w, me, at);
        },
        key(code, at) {
          const screen = late.screen();
          if (screen !== null)
            return (screen.isOpen() && tooSoon(late, code, spec.engages)) || screen.key(code, at);
          if (!late.waiting()) return false;
          if (pad.is('back', code)) late.cancel();
          else if (!validates(code) && spec.engages?.includes(code) !== true)
            late.key((s) => s.key(code, at));
          return true;
        },
        dispose() {
          late.dispose();
        },
      };
    },

    station(spec) {
      const relay = createKeyRelay(
        spec.keyTarget,
        (event, replay) => {
          if (!late.waiting()) return;
          event.preventDefault();
          // Personne d'autre ne lit la touche d'un écran ouvert, même en attente.
          event.stopImmediatePropagation();
          if (event.repeat) return;
          if (event.type === 'keydown' && pad.is('back', event.code)) late.cancel();
          else if (!validates(event.code)) late.key(replay);
        },
        (event) => late.screen()?.isOpen() === true && tooSoon(late, event.code),
      );
      const late = group.add<Station>({
        name: spec.name,
        create: (lot) => spec.create(lot, relay.target),
        advance(screen, dtMs) {
          screen.frame(dtMs);
        },
        ...(spec.abandon === undefined ? {} : { abandon: spec.abandon }),
        ...(spec.onWait === undefined ? {} : { onWait: spec.onWait }),
        ...(spec.onArrive === undefined ? {} : { onArrive: spec.onArrive }),
      });
      /** Lieu où est né le besoin de l'écran: ailleurs, il n'a plus d'objet. */
      let neededAt: string | null = null;
      return {
        isOpen: () => late.screen()?.isOpen() ?? late.waiting(),
        onEvent(event) {
          const give = (s: Station): void => {
            s.onEvent(event);
          };
          if (opens(event, [spec.opening])) late.open(give);
          else if (spec.needs?.includes(event.type) === true) {
            neededAt = world()?.common.place ?? null;
            late.need(give);
          } else if (
            late.screen() === null &&
            !late.waiting() &&
            spec.settles?.includes(event.type) === true
          )
            late.forget();
          else late.tell(give);
        },
        frame(dtMs) {
          late.screen()?.frame(dtMs);
          if (neededAt === null || neededAt === world()?.common.place) return;
          neededAt = null;
          if (late.screen() === null && !late.waiting()) late.forget();
        },
        dispose() {
          late.dispose();
          relay.dispose();
        },
      };
    },

    editor(name, create, onMissed) {
      const late = group.add<CharacterEditor>({
        name,
        create,
        advance: () => undefined,
        abandon: onMissed,
      });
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
          if (screen !== null)
            return (screen.isOpen() && tooSoon(late, event.code)) || screen.key(event);
          if (!late.waiting()) return false;
          if (event.repeat) return true;
          // Renoncer ne saute rien: la réplique ou le miroir qui l'ouvrait le redemandera.
          if (pad.is('back', event.code)) late.cancel();
          else if (!validates(event.code)) late.key((s) => s.key(event));
          return true;
        },
        missed: () => late.missed(),
        expect() {
          late.need(() => undefined);
        },
        frame(dt, w, me) {
          late.screen()?.frame(dt, w, me);
        },
        dispose() {
          late.dispose();
        },
      };
    },

    deco(name, create) {
      const late = group.add<DecoMode>({
        name,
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
          if (screen !== null)
            return (screen.isOpen() && tooSoon(late, event.code)) || screen.key(event);
          if (!late.waiting()) return false;
          if (event.repeat === true) return true;
          if (pad.is('back', event.code)) late.cancel();
          // Un second appui sur la touche du mode répète la demande, il ne la retire pas.
          else if (!validates(event.code) && !pad.is('deco', event.code))
            late.key((s) => s.key(event));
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

    fishing(name, fishing) {
      const early = (event: KeyboardEvent, replay: () => void): void => {
        if (late.waiting()) {
          if (event.type === 'keydown' && pad.is('back', event.code)) late.cancel();
          else if (event.type === 'keyup' || (!event.repeat && !validates(event.code)))
            late.key(replay);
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
      };
      const relay = createKeyRelay(
        fishing.keyTarget,
        early,
        (event) => late.screen()?.capturing() === true && tooSoon(late, event.code),
      );
      /** L'épuisette est dans mes mains (l'hôte l'a donnée d'office), l'écran manque. */
      let netting = false;
      const late = group.add<FishingOverlay>({
        name,
        loud: () => true,
        create: (lot) => lot.createFishingOverlay({ ...fishing, keyTarget: relay.target }),
        advance(screen, dtMs) {
          screen.frame(dtMs / 1000);
        },
      });
      return {
        frame(dt) {
          const screen = late.screen();
          if (screen !== null) {
            screen.frame(dt);
            return;
          }
          const w = world();
          const me = local();
          const lines = w?.places[w.common.place]?.fishing?.lines;
          const net = lines !== undefined && me !== null && pairRole(lines, me)?.role === 'net';
          // L'écran lira son rôle dans l'état: rien à lui rejouer, il faut seulement qu'il vienne.
          if (net && !netting) late.need(() => undefined);
          else if (!net && netting) late.forget();
          netting = net;
        },
        // Sans écran, le joueur nommé à l'épuisette reste libre de s'éloigner.
        capturing: () => late.screen()?.capturing() ?? late.waiting(),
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

    skittles(table, create, without) {
      const late: Late<SkittlesOverlay> = group.add<SkittlesOverlay>({
        name: without?.name ?? '',
        // À peine arrivé, l'écran ne lit pas encore les touches: Espace visait autre chose.
        create: (loaded) => create(loaded, () => late.fresh(openGuardMs)),
        advance: () => undefined,
        // Seulement en jeu: à l'invité, l'avis d'invitation dit déjà quoi faire.
        loud: () => {
          const me = local();
          return without !== undefined && me !== null && table.present(me);
        },
      });
      /** Partie quittée, ou en passe de l'être, parce que l'écran manque. */
      let returned = false;
      /** Sorti ainsi pendant que l'autre finit: la fin se dira par un avis, écran venu ou non. */
      let out = false;
      /** Ce que ce joueur a misé (centimes). */
      let stake = 0;
      let waited = false;
      /** La partie attend l'écran de l'autre. */
      let mateAwaited: PlayerIndex | null = null;
      const tellWait = (on: boolean): void => {
        if (waited === on) return;
        waited = on;
        without?.wait(on);
      };
      const leave = (): void => {
        if (returned) return;
        returned = true;
        without?.quit();
      };

      /** Une fin de partie que nul écran ne montrera: dite par un avis, et la caméra rendue. */
      function conclude(event: Extract<GameEvent, { type: 'skittles_ended' }>): void {
        const me = local();
        table.dismissEnd();
        if (me === null || !event.players.includes(me)) return;
        if (!event.refund) without?.say({ kind: 'over', share: event.shares[me] });
        else if (returned) without?.say({ kind: stake > 0 ? 'refundedHere' : 'stoppedHere' });
        else if (mateAwaited !== null)
          without?.say({
            kind: stake > 0 ? 'refundedThere' : 'stoppedThere',
            mate: mateAwaited,
          });
        else without?.say({ kind: stake > 0 ? 'refunded' : 'stopped' });
      }

      return {
        frame(dt) {
          const screen = late.screen();
          // Sans l'écran, la partie avance quand même: la table ne dépend pas de lui.
          if (screen !== null) {
            skittlesSince = null;
            tellWait(false);
            screen.frame(dt);
            return;
          }
          table.frame(dt);
          const me = local();
          const playing = me !== null && table.present(me);
          const ended = table.ended();
          if (!playing) returned = false;
          skittlesSince = playing ? (skittlesSince ?? options.now()) : null;
          // Invitation tombée, partie de l'autre finie: plus rien à montrer.
          if (!table.active() && ended === null && table.invited() === null) late.forget();
          if (!lot.lost()) return;
          // Personne ne joue sans jauge ni touches: il quitte, et l'hôte rend la mise s'il peut.
          if (playing) leave();
          if (ended !== null) {
            late.forget();
            conclude(ended);
          }
        },
        capturing: () => late.screen()?.capturing() ?? false,
        giveUp() {
          if (late.screen() !== null || skittlesSince === null) return false;
          leave();
          return true;
        },
        giveUpCosts: () => skittlesSince !== null && stake > 0 && table.ball() > 0,
        onEvent(event) {
          const missing = late.screen() === null;
          if (missing && !event.type.startsWith('skittles_')) return;
          const me = local();
          if (event.type === 'skittles_started') {
            stake = me === null ? 0 : event.stakes[me];
            out = false;
            returned = false;
            mateAwaited = null;
          }
          if (event.type === 'skittles_waiting' && event.player !== me)
            mateAwaited = event.on ? event.player : null;
          if (event.type === 'skittles_left' && event.player === mateAwaited) mateAwaited = null;
          if (event.type === 'skittles_ended') {
            waited = false;
            // Partie finie avant l'écran: seule sa fin compte. Rejouer son début effacerait la fin
            // que la table porte déjà, et la carte de fin ne se fermerait plus.
            if (missing) late.forget();
            // Sorti ou renoncé faute d'écran, arrêtée avant la première boule, ou lot perdu: pas de carte.
            const absent = event.refund && mateAwaited !== null;
            if (out || absent || returned || (missing && (event.refund || lot.lost()))) {
              out = false;
              conclude(event);
              mateAwaited = null;
              return;
            }
          }
          // L'écran a pu arriver entre son renoncement et la réponse de l'hôte.
          if ((missing || returned) && event.type === 'skittles_left' && event.player === me) {
            out = true;
            late.forget();
            without?.say({ kind: stake > 0 ? 'leftStaked' : 'left' });
          }
          // Sorti: la suite de la partie ne le regarde plus.
          if (out) return;
          const give = (s: SkittlesOverlay): void => {
            s.onEvent(event);
          };
          const mine =
            event.type === 'skittles_started' && me !== null && event.players.includes(me);
          if (missing && event.type === 'skittles_invited' && event.by !== me)
            without?.say({ kind: 'invited', mate: event.by });
          // Invitation sans réponse: la partie que l'autre joue seul ne le regarde pas.
          if (missing && event.type === 'skittles_started' && !mine) late.forget();
          if (event.type === 'skittles_invited' || mine) late.need(give);
          else late.tell(give);
          if (mine && late.screen() === null) tellWait(true);
        },
        dispose() {
          late.dispose();
        },
      };
    },

    ready: () => lot.get() !== null,
    awaited: () =>
      group.awaited() ?? (skittlesSince === null ? null : options.now() - skittlesSince),

    frame() {
      // Rien avant la première image: le lot ne doit pas la retarder.
      if (drawn) group.frame();
      drawn = true;
    },
  };
}
