/**
 * Écran du tramway: le panneau d'un arrêt (`tram_board_read`), le bandeau du voyageur (où l'on
 * est, l'heure dite, ce qui se dit à bord, la touche utile) et les avis. Tout se lit dans l'état
 * par `simulation/tramway/lecture.ts`; l'invité voit la même chose que l'hôte.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld } from '../../etat/monde';
import type { GameEvent } from '../../simulation/noyau/evenements';
import { agreeFor } from '../../simulation/dialogues/accords';
import { ramesNow } from '../../simulation/monde/trains';
import { callTime } from '../../simulation/tramway/horaires';
import { fareOf, parseRameAim, rameAt } from '../../simulation/tramway/cible';
import {
  boardOf,
  hurryLeft,
  landingOf,
  rideLine,
  promenade,
  rideNow,
  sameRame,
  sceneKept,
  sightsOf,
  stopOpen,
  type RideView,
} from '../../simulation/tramway/lecture';
import { rideOf, sameRide } from '../../simulation/tramway/places';
import { rameOfTrip } from '../../simulation/tramway/rames';
import { el } from '../dom';
import { fill } from '../textes';
import { createKeyReader, type KeysOf } from '../touches';
import { createSpokenZone } from '../zone-dite';
import { lineBadge, timetable } from './horaire';
import { bound, clock, price, TRAM_TEXTS as T } from './textes';
import './tramway.css';

/** Un avis du tram; `key`: son sujet (le plus récent remplace celui qui attend encore). */
export interface TramNotice {
  readonly text: string;
  readonly key: string;
}

/** Un avis écrit au moment où il paraît, après les autres; vide: il n'a plus lieu d'être. */
export interface LateNotice {
  readonly text: () => string;
  readonly key: string;
}

export interface TramScreen {
  isOpen(): boolean;
  /** Ce joueur est en tram: le bandeau occupe le bas de l'écran. */
  riding(): boolean;
  /** Avis pour la file du HUD, `null`: rien. */
  onEvent(event: GameEvent, me: PlayerIndex, now: number): TramNotice | null;
  /** La bulle devant une portière: la ligne, où elle va, le prix; `null`: ce n'est pas une rame. */
  verb(aim: string, refusal: string | null, world: ReadonlyWorld, me: PlayerIndex): string | null;
  /** À chaque image; rend un avis pour la file du HUD, `null`: rien. */
  frame(world: ReadonlyWorld, me: PlayerIndex, hidden: boolean): LateNotice | null;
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
  const strip = el('div', { class: 'lpl-tram-strip' });
  strip.hidden = true;
  // Pour un lecteur d'écran, deux zones: l'arrêt quand il change, et la réplique. Jamais tout le bandeau.
  const stopSaid = createSpokenZone('tram-arret-dit');
  const lineSaid = createSpokenZone('tram-replique-dite');
  root.append(layer, strip, stopSaid.node, lineSaid.node);
  let board: string | null = null;
  let openedAt = 0;
  let drawnBoard = '';
  let drawnStrip = '';
  let aboard = false;
  /** Le dernier arrêt dit au lecteur d'écran. */
  let stopTold = '';
  /** Ce que ce joueur vient de demander (faire filer l'heure), avant que l'état ne le dise. */
  let asked: boolean | null = null;
  /** La ligne où ce joueur vient de monter: chez l'invité, l'événement arrive avant l'état. */
  let boardedLine = '';
  /** La scène dont on vient de dire qu'elle attend l'autre, et son retour: dite une fois par voyage. */
  let keptSaid = '';

  const chip = (action: 'act' | 'back'): HTMLElement =>
    el('span', { class: 'key', text: pad.label(action) });

  /** Ce joueur attend un passage (sous un abri, ou ailleurs). */
  function waits(world: ReadonlyWorld, player: PlayerIndex): boolean {
    const objects = world.places[world.common.place]?.objects ?? {};
    return Object.values(objects).some((o) => (o.wait?.[player] ?? null) !== null);
  }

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

  /** Où est l'autre, dit à celui qui est à bord. */
  function whereIs(
    world: ReadonlyWorld,
    me: PlayerIndex,
    other: PlayerIndex,
    phase: RideView['phase'],
  ): string | null {
    const place = world.places[world.common.place];
    const nom = nameOf(other);
    if (sameRame({ content, world }))
      return phase === 'waiting' ? fill(T.ride.together, { nom }) : null;
    if (phase === 'waiting') return fill(T.ride.alone, { nom });
    if (rideOf(place, other) !== null) return fill(T.ride.elsewhere, { nom });
    const back = landingOf({ content, world }, me);
    return back === null ? null : fill(T.ride.left, { nom, heure: clock(back.at) });
  }

  /** La rame part avec un seul des deux: chacun apprend où est l'autre. */
  function departure(world: ReadonlyWorld, line: string, me: PlayerIndex): TramNotice | null {
    const other: PlayerIndex = me === 0 ? 1 : 0;
    const place = world.places[world.common.place];
    if (sameRide(place)) return null;
    const look = { content, world };
    // Partie à l'instant: l'image de l'invité peut être un peu avant le départ, ou un peu après.
    const leaves = (player: PlayerIndex): boolean => {
      const ride = rideNow(look, player);
      return ride?.ride.line === line && Math.abs(ride.view.since) < 1;
    };
    const nom = nameOf(other);
    if (leaves(other) && rideOf(place, me) === null) {
      const back = landingOf(look, other);
      if (back === null) return null;
      const heure = clock(back.at);
      return {
        text: fill(agreeFor(world, other, T.notices.otherLeft), { nom, heure }),
        key: 'tram',
      };
    }
    if (leaves(me) && rideOf(place, other) === null)
      return { text: fill(agreeFor(world, other, T.notices.otherStayed), { nom }), key: 'tram' };
    return null;
  }

  /** Arrivé seul là où l'histoire attend les deux: l'autre est en tram, on dit quand il revient. */
  function sceneWaits(world: ReadonlyWorld, me: PlayerIndex): LateNotice | null {
    const kept = sceneKept({ content, world }, me);
    if (kept === null) return null;
    const said = `${kept.scene} ${String(world.common.day)} ${String(kept.at)}`;
    if (said === keptSaid) return null;
    keptSaid = said;
    const nom = nameOf(me === 0 ? 1 : 0);
    const text = (): string => {
      const latest = options.world();
      const now = latest === null ? null : sceneKept({ content, world: latest }, me);
      if (now?.scene !== kept.scene) return '';
      const words = { titre: now.title, nom, heure: clock(now.at), porte: now.shut ?? '' };
      return bound(fill(now.shut === null ? T.notices.sceneKept : T.notices.sceneKeptShut, words));
    };
    return { text, key: 'tram-scene' };
  }

  function drawStrip(world: ReadonlyWorld, me: PlayerIndex): void {
    const now = rideNow({ content, world }, me);
    aboard = now !== null;
    if (now === null) {
      drawnStrip = '';
      asked = null;
      stopTold = '';
      stopSaid.say('');
      lineSaid.say('');
      return;
    }
    const { ride, view } = now;
    const canHurry = view.phase === 'rolling' && hurryLeft({ content, world }, ride, view) > 0;
    if (asked === ride.hurry || !canHurry) asked = null;
    const hurry = asked ?? ride.hurry;
    const line = rideLine({ content, world }, ride, view);
    const other: PlayerIndex = me === 0 ? 1 : 0;
    const theirs = rideNow({ content, world }, other);
    const ready = waits(world, other) || theirs?.ride.hurry === true;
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
    // À quai, la touche ne descend que portes ouvertes: avant, on dit où elles en sont.
    const here = content.places[world.common.place];
    const rame = here === undefined ? null : rameOfTrip(ramesNow({ content, world }, here), ride);
    const doors =
      view.phase === 'rolling' || !stopOpen(view.stop) || (rame?.open ?? 0) > 0
        ? null
        : view.phase === 'waiting' && view.since > -1
          ? T.ride.closing
          : T.ride.opening;
    const action =
      view.phase === 'rolling'
        ? hurry
          ? T.ride.unhurry
          : canHurry
            ? T.ride.hurry
            : null
        : stopOpen(view.stop) && doors === null
          ? T.ride.alight
          : null;
    const share = Math.round((step / (calls.length - 1)) * 100);
    const hint = hurry
      ? ready
        ? T.ride.hurrying
        : fill(T.ride.waitOther, { nom: nameOf(other) })
      : whereIs(world, me, other, view.phase);
    const signature = JSON.stringify([label, view.stop.id, share, line, action, doors, hint]);
    if (signature === drawnStrip) return;
    drawnStrip = signature;
    const speaker = line === null ? '' : (line.speaker ?? T.ride.rider);
    if (stopTold !== view.stop.id) stopSaid.say(bound(`${label}: ${view.stop.name}`));
    stopTold = view.stop.id;
    // Un silence n'efface rien: la même réplique, reprise après lui, ne se redit pas.
    if (line !== null) lineSaid.say(bound(`${speaker}: ${line.text}`));
    strip.replaceChildren(
      el('div', { class: 'lpl-tram-strip__where' }, [
        lineBadge(view.line.letter, view.line.color),
        el('span', {}, [
          el('small', { text: label }),
          el('b', { text: bound(view.stop.name) }),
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
      el('p', { class: 'lpl-tram-strip__says', 'aria-hidden': 'true' }, [
        line === null ? null : el('b', { text: bound(`${speaker}: `) }),
        bound(line?.text ?? ''),
      ]),
      el('p', { class: 'lpl-tram-strip__keys' }, [
        action === null ? null : chip('act'),
        action ?? doors,
        hint === null ? null : el('small', { text: bound(hint) }),
      ]),
    );
  }

  return {
    isOpen: () => board !== null,
    riding: () => aboard,
    onEvent(event, me, now) {
      const other: PlayerIndex = me === 0 ? 1 : 0;
      const about = (text: string): TramNotice => ({
        text: bound(fill(text, { nom: nameOf(other) })),
        key: 'tram',
      });
      const world = options.world();
      const mine = 'player' in event && event.player === me;
      if (event.type === 'tram_board_read') {
        if (!mine) return null;
        board = event.stop;
        openedAt = now;
        drawnBoard = '';
        return null;
      }
      if (event.type === 'tram_punched') {
        if (!mine || world === null) return null;
        const fare = content.time.trams[world.common.place]?.lines[boardedLine]?.fare;
        const line = fill(T.notices[event.paid], { prix: price(fare?.cents ?? 0) });
        return { text: bound(line), key: 'tram-ticket' };
      }
      if (event.type === 'tram_moved') {
        if (event.what !== 'leaves' || world === null) return null;
        const said = departure(world, event.line, me);
        return said === null ? null : { ...said, text: bound(said.text) };
      }
      if (event.type === 'tram_boarded') {
        if (mine) boardedLine = event.line;
        return mine ? null : about(T.notices.otherBoarded);
      }
      if (event.type === 'tram_alighted') return mine ? null : about(T.notices.otherAlighted);
      if (event.type === 'tram_hurry') {
        if (mine) asked = event.on;
        if (mine || !event.on || world === null) return null;
        if (aboard) return about(T.notices.otherHurry);
        if (waits(world, me)) return null;
        // Là où une scène l'attend, on ne l'envoie pas ailleurs.
        const kept = sceneKept({ content, world }, me) !== null;
        return about(kept ? T.notices.otherHurry : T.notices.otherHurryAshore);
      }
      if (event.type === 'tram_sight') {
        if (!mine || world === null) return null;
        // L'événement précède l'état: celui qu'on vient de voir compte déjà.
        const all = sightsOf({ content, world });
        const seen = all.filter((s) => s.seen[me] || s.stop.id === event.stop).length;
        const text = fill(T.notices.sight, { vus: seen, n: all.length });
        return { text: bound(text), key: 'tram-sight' };
      }
      if (event.type === 'tram_gift') {
        const gift = content.time.trams[world?.common.place ?? '']?.lines[event.line]?.gift;
        if (!mine || gift === undefined) return null;
        const tickets = T.notices.giftTickets[event.tickets - 1] ?? '';
        const prix = price(event.cents);
        const cadeau =
          event.cents === 0
            ? tickets
            : fill(tickets === '' ? T.notices.giftCents : T.notices.giftBoth, { tickets, prix });
        return { text: bound(fill(gift.said, { cadeau })), key: 'tram-gift' };
      }
      if (event.type === 'rendezvous_opened')
        return { text: bound(T.notices.meeting), key: 'rendez-vous' };
      if (event.type === 'rendezvous_met' || event.type === 'rendezvous_missed') {
        const def = content.time.trams[world?.common.place ?? '']?.meetings[event.id];
        const text = event.type === 'rendezvous_met' ? def?.met : def?.missed;
        return text === undefined ? null : { text: bound(text), key: 'rendez-vous' };
      }
      return null;
    },
    verb(aim, refusal, world, me) {
      const look = { content, world };
      const line = parseRameAim(look, aim);
      const here = content.places[world.common.place];
      const call = here === undefined ? null : rameAt(look, here, aim)?.visit.leaving;
      if (line === null) return null;
      const ligne = line.name;
      if ((refusal !== null && refusal !== 'tram-no-fare') || call === null || call === undefined)
        return bound(fill(T.aim.closed, { ligne }));
      const stops = content.time.trams[world.common.place]?.stops;
      const { calls } = call.service;
      // Une boucle dit ses quartiers, pas le quai d'où l'on part.
      const names = calls
        .slice(call.rank + 1)
        .filter((next) => next.stop !== calls[call.rank]?.stop)
        .map((next) => stops?.[next.stop]?.name ?? next.stop);
      const paid = fareOf(look, me, line);
      const prix =
        paid === 'ticket'
          ? T.aim.ticket
          : paid === 'badge' || line.fare.cents === 0
            ? T.aim.free
            : price(line.fare.cents);
      const tour = promenade(
        content.time.trams[world.common.place] ?? null,
        call.service,
        call.rank,
      );
      if (tour !== null)
        return bound(
          fill(T.aim.tour, {
            ligne,
            minutes: tour.minutes,
            heure: clock(callTime(call.service, call.departure, call.rank) + tour.minutes),
            prix,
          }),
        );
      return bound(fill(T.aim.to, { ligne, arrets: names.join(', '), prix }));
    },
    frame(world, me, hidden) {
      drawStrip(world, me);
      strip.hidden = !aboard || hidden;
      if (board !== null) drawBoard(world, board);
      return sceneWaits(world, me);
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
      stopSaid.node.remove();
      lineSaid.node.remove();
    },
  };
}
