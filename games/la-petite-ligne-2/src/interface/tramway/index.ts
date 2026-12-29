/**
 * Écran du tramway: le panneau d'un arrêt (`tram_board_read`), le bandeau du voyageur (où l'on
 * est, l'heure dite, ce qui se dit à bord, la touche utile) et les avis. Tout se lit dans l'état
 * par `simulation/tramway/lecture.ts`; l'invité voit la même chose que l'hôte.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld } from '../../etat/monde';
import type { GameEvent } from '../../simulation/noyau/evenements';
import { boardOf, rideLine, rideNow, stopOpen } from '../../simulation/tramway/lecture';
import { el } from '../dom';
import { fill } from '../textes';
import { createKeyReader, type KeysOf } from '../touches';
import { lineBadge, timetable } from './horaire';
import { clock, TRAM_TEXTS as T } from './textes';
import './tramway.css';

export interface TramScreen {
  isOpen(): boolean;
  /** Ce joueur est en tram: le bandeau occupe le bas de l'écran. */
  riding(): boolean;
  /** Avis à montrer dans le HUD, `null`: rien. */
  onEvent(event: GameEvent, me: PlayerIndex, now: number): string | null;
  frame(world: ReadonlyWorld, me: PlayerIndex, hidden: boolean): void;
  key(code: string, now: number): boolean;
  dispose(): void;
}

export interface TramScreenOptions {
  readonly root: HTMLElement;
  readonly content: Content;
  readonly keyLabel: (code: string) => string;
  readonly keysOf?: KeysOf;
  readonly openGuardMs: number;
  readonly nameOf: (player: PlayerIndex) => string;
  readonly world: () => ReadonlyWorld | null;
}

export function createTramScreen(options: TramScreenOptions): TramScreen {
  const { root, content, nameOf } = options;
  const pad = createKeyReader(options.keysOf, options.keyLabel);
  const layer = el('div', { class: 'lpl-tram-layer' });
  const strip = el('div', { class: 'lpl-tram-strip', role: 'status' });
  strip.hidden = true;
  root.append(layer, strip);
  let board: string | null = null;
  let openedAt = 0;
  let drawnBoard = '';
  let drawnStrip = '';
  let aboard = false;

  const chip = (action: 'act' | 'back'): HTMLElement =>
    el('span', { class: 'key', text: pad.label(action) });

  function close(): void {
    board = null;
    drawnBoard = '';
    layer.replaceChildren();
  }

  function drawBoard(world: ReadonlyWorld, stop: string): void {
    const signature = `${stop} ${String(Math.floor(world.minutes))}`;
    if (signature === drawnBoard) return;
    drawnBoard = signature;
    const sheet = content.time.trams[world.common.place]?.stops[stop];
    const title = fill(T.board.title, { nom: sheet?.name ?? stop });
    layer.replaceChildren(
      el('article', { class: 'lpl-tram-card', role: 'dialog', 'aria-label': title }, [
        el('header', {}, [el('h2', { text: title }), el('time', { text: clock(world.minutes) })]),
        timetable(boardOf({ content, world }, stop), true),
        el('p', { class: 'lpl-tram-keys' }, [chip('back'), T.board.close]),
      ]),
    );
  }

  function drawStrip(world: ReadonlyWorld, me: PlayerIndex): void {
    const now = rideNow({ content, world }, me);
    aboard = now !== null;
    if (now === null) {
      drawnStrip = '';
      return;
    }
    const { ride, view } = now;
    const line = rideLine({ content, world }, ride, view);
    const other: PlayerIndex = me === 0 ? 1 : 0;
    const theirs = rideNow({ content, world }, other);
    const place = world.places[world.common.place];
    const waits = Object.values(place?.objects ?? {}).some(
      (o) => (o.wait?.[other] ?? null) !== null,
    );
    const ready = waits || theirs?.ride.hurry === true;
    const label =
      view.phase === 'waiting'
        ? fill(T.ride.waiting, { heure: clock(view.at) })
        : view.phase === 'terminus'
          ? T.ride.terminus
          : view.phase === 'stopped'
            ? T.ride.stopped
            : T.ride.next;
    const calls = view.service.calls;
    const step = view.phase === 'rolling' ? view.rank - 1 + view.progress : view.rank;
    const action =
      view.phase === 'rolling'
        ? ride.hurry
          ? T.ride.unhurry
          : T.ride.hurry
        : stopOpen(view.stop)
          ? T.ride.alight
          : null;
    const share = Math.round((step / (calls.length - 1)) * 100);
    const hint = !ride.hurry
      ? null
      : ready
        ? T.ride.hurrying
        : fill(T.ride.waitOther, { nom: nameOf(other) });
    const signature = JSON.stringify([label, view.stop.id, share, line, action, hint]);
    if (signature === drawnStrip) return;
    drawnStrip = signature;
    const speaker = line === null ? '' : (line.speaker ?? T.ride.rider);
    strip.replaceChildren(
      el('div', { class: 'lpl-tram-strip__where' }, [
        lineBadge(view.line.letter, view.line.color),
        el('span', {}, [
          el('small', { text: label }),
          el('b', { text: view.stop.name }),
          view.phase === 'waiting'
            ? null
            : el('small', { text: fill(T.ride.due, { heure: clock(view.at) }) }),
        ]),
      ]),
      el(
        'ol',
        { class: 'lpl-tram-strip__way', style: `--share:${String(share)}%` },
        calls.map((call, i) =>
          el('li', {
            class: i <= step ? 'is-done' : '',
            title: content.time.trams[world.common.place]?.stops[call.stop]?.name ?? call.stop,
          }),
        ),
      ),
      el('p', { class: 'lpl-tram-strip__says', 'aria-live': 'polite' }, [
        line === null ? null : el('b', { text: `${speaker}: ` }),
        line?.text ?? '',
      ]),
      el('p', { class: 'lpl-tram-strip__keys' }, [
        action === null ? null : chip('act'),
        action,
        hint === null ? null : el('small', { text: hint }),
      ]),
    );
  }

  return {
    isOpen: () => board !== null,
    riding: () => aboard,
    onEvent(event, me, now) {
      const other: PlayerIndex = me === 0 ? 1 : 0;
      const about = (text: string): string => fill(text, { nom: nameOf(other) });
      const mine = 'player' in event && event.player === me;
      if (event.type === 'tram_board_read') {
        if (!mine) return null;
        board = event.stop;
        openedAt = now;
        drawnBoard = '';
        return null;
      }
      if (event.type === 'tram_punched') return mine ? T.notices[event.paid] : null;
      if (event.type === 'tram_boarded') return mine ? null : about(T.notices.otherBoarded);
      if (event.type === 'tram_alighted') return mine ? null : about(T.notices.otherAlighted);
      if (event.type === 'tram_hurry')
        return !mine && event.on && aboard ? about(T.notices.otherHurry) : null;
      if (event.type === 'rendezvous_opened') return T.notices.meeting;
      if (event.type === 'rendezvous_met' || event.type === 'rendezvous_missed') {
        const place = options.world()?.common.place ?? '';
        const def = content.time.trams[place]?.meetings[event.id];
        return (event.type === 'rendezvous_met' ? def?.met : def?.missed) ?? null;
      }
      return null;
    },
    frame(world, me, hidden) {
      drawStrip(world, me);
      strip.hidden = !aboard || hidden;
      if (board !== null) drawBoard(world, board);
    },
    key(code, now) {
      if (board === null) return false;
      if (now - openedAt >= options.openGuardMs && (pad.is('back', code) || pad.is('act', code)))
        close();
      return true;
    },
    dispose() {
      layer.remove();
      strip.remove();
    },
  };
}
