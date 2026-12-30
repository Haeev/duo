/**
 * Indicateur de rythme d'un véhicule de voie (la draisine), montré à qui est à bord seulement:
 * un balancier dont le repère va de mon jeton à celui de l'autre au battement de la fiche (il
 * arrive chez qui doit donner le prochain coup), un trait de vitesse, l'arrêt d'ici et le
 * prochain, les touches. Les coups viennent des événements (`vehicle_stroke`): le repère part au
 * pas même du coup, chez l'hôte comme chez l'invité.
 */
import type { GameAction } from '../actions';
import type { Content } from '../donnees/charger';
import type { PlayerIndex } from '../donnees/schemas/communs';
import type { RailVehicleDef } from '../donnees/schemas/vehicule';
import type { ReadonlyWorld } from '../etat/monde';
import type { GameEvent } from '../simulation/noyau/evenements';
import {
  formatRaceTime,
  raceOffered,
  raceRecord,
  raceView,
  type RaceView,
} from '../simulation/courses/lecture';
import { riddenBy, ridersAboard, seatOf } from '../simulation/vehicules/places';
import { RAIL_VEHICLES } from '../simulation/vehicules/reglages';
import { createKeyReader, type KeysOf } from './touches';
import { lineOf } from '../simulation/vehicules/voie';
import { el, setText, show, toggle } from './dom';
import { fill, TEXTS } from './textes';
import { createScreenVoice, type SpokenLine } from './voix-ecran';
import { closed } from './zone-dite';
import './vehicule.css';

/** Réglages de l'indicateur. */
export const VEHICLE_UI = {
  /** Largeur de course du repère (rem): la piste moins le repère. */
  travelRem: 6.25,
  /** Justesse à partir de laquelle l'indicateur dit « en rythme ». */
  inRhythm: 0.6,
  /** Délai entre deux rappels « il manque quelqu'un » (ms). */
  aloneEveryMs: 5000,
} as const;

/** Ce que montre l'indicateur. Logique pure. */
export interface VehicleView {
  readonly vehicle: string;
  /** Ma place (0 ou 1) et si l'autre est à bord. */
  readonly seat: 0 | 1;
  readonly full: boolean;
  readonly moving: boolean;
  /** Vitesse rapportée à la vitesse de pointe (0 à 1), et justesse du rythme (0 à 1). */
  readonly speed: number;
  readonly rhythm: number;
  /** La place qui a donné le dernier coup (`null`: aucun), et le battement de la fiche (s). */
  readonly last: 0 | 1 | null;
  readonly beat: number;
  readonly tolerance: number;
  /** Nom de l'arrêt où l'on se tient, `null` en pleine voie ou en route. */
  readonly here: string | null;
  /** Prochain arrêt dans le sens de marche et sa distance (m), `null`: le bout de la voie. */
  readonly next: { readonly name: string; readonly meters: number } | null;
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** L'indicateur du véhicule où ce joueur a pris place, `null` s'il est à pied. */
export function vehicleView(
  content: Content,
  world: ReadonlyWorld,
  local: PlayerIndex,
): VehicleView | null {
  const placeState = world.places[world.common.place];
  const place = content.places[world.common.place];
  const id = placeState === undefined ? null : riddenBy(placeState, local);
  const state = id === null ? undefined : placeState?.vehicles?.[id];
  const def: RailVehicleDef | undefined = id === null ? undefined : place?.vehicles[id];
  const line = def === undefined || place === undefined ? null : lineOf(place, def);
  if (id === null || state === undefined || def === undefined || line === null) return null;
  const seat = seatOf(state, local);
  if (seat === -1) return null;
  let next: VehicleView['next'] = null;
  for (const stop of line.stops) {
    const ahead = (stop.s - state.s) * state.dir;
    if (ahead <= def.stopReach) continue;
    if (next === null || ahead < next.meters) next = { name: stop.name, meters: ahead };
  }
  return {
    vehicle: id,
    seat,
    full: ridersAboard(state) === 2,
    moving: state.speed > RAIL_VEHICLES.rest,
    speed: Math.min(1, state.speed / def.speed.max),
    rhythm: state.lever.rhythm,
    last: state.lever.seat,
    beat: def.drive.beat,
    tolerance: def.drive.tolerance,
    here: line.stops.find((stop) => stop.id === state.stop)?.name ?? null,
    next,
  };
}

/** La ligne de l'indicateur: où l'on est, puis le prochain arrêt dans le sens de marche. */
export function vehicleLine(view: VehicleView): string {
  const next =
    view.next === null
      ? TEXTS.vehicle.end
      : fill(TEXTS.vehicle.nextAt, {
          nom: view.next.name,
          metres: String(Math.max(5, Math.round(view.next.meters / 5) * 5)),
        });
  return capital(
    view.here === null ? next : fill(TEXTS.vehicle.then, { ici: view.here, suite: next }),
  );
}

/**
 * Place du repère sur le balancier, de 0 (chez moi) à 1 (chez l'autre), `since` secondes après le
 * dernier coup: il quitte le jeton de qui vient de pomper et arrive chez l'autre au battement.
 */
export function leverMark(view: VehicleView, since: number): number {
  if (view.last === null) return 0.5;
  const along = Math.max(0, Math.min(1, since / view.beat));
  return view.last === view.seat ? along : 1 - along;
}

export interface VehicleGauge {
  frame(now: number, world: ReadonlyWorld, local: PlayerIndex, hidden: boolean): void;
  /** Rend un avis à montrer (texte de la fiche), ou `null`. */
  onEvent(event: GameEvent, local: PlayerIndex, now: number): string | null;
  dispose(): void;
}

/**
 * La ligne de la course: prochain passage (ou arrivée) en course, « Prêts » avant le départ; et
 * celle des temps: le temps à battre, puis le record du duo.
 */
export function raceLines(view: RaceView): { now: string; times: string } {
  const now =
    view.phase === 'ready'
      ? TEXTS.race.set
      : fill(view.finish ? TEXTS.race.finish : TEXTS.race.next, { nom: view.next });
  const target = fill(TEXTS.race.target, {
    nom: capital(view.race.target.name),
    temps: formatRaceTime(view.race.target.seconds * 100),
  });
  const best =
    view.best === null
      ? TEXTS.race.noRecord
      : fill(TEXTS.race.record, { temps: formatRaceTime(view.best) });
  return { now, times: `${target} · ${best}` };
}

export function createVehicleGauge(
  root: HTMLElement,
  content: Content,
  keyLabel: (code: string) => string,
  placeOf: () => string | null,
  /** Le bouton de la course (préparer, annuler): l'intention `race_toggle`. */
  onRace: () => void = () => undefined,
  /** Touches des actions du manifeste (`duo.input.keysOf`); absent: celles du manifeste livré. */
  keysOf?: KeysOf,
): VehicleGauge {
  const pad = createKeyReader(keysOf, keyLabel);
  const mark = el('i', { class: 'rail__mark' });
  const speed = el('i', { class: 'rail__speed' });
  const track = el('div', { class: 'rail__track' }, [speed, mark]);
  const mine = el('span', { class: 'token rail__me' });
  const theirs = el('span', { class: 'token token--other rail__other' });
  const lever = el('div', { class: 'rail__lever', 'aria-hidden': 'true' }, [mine, track, theirs]);
  const line = el('div', { class: 'rail__line' });
  /** Libellés de touches à rafraîchir: la touche d'une action peut changer pendant la partie. */
  const labelled: { node: HTMLElement; text: () => string }[] = [];
  const keyCap = (text: () => string): HTMLElement => {
    const node = el('span', { class: 'key', text: text() });
    labelled.push({ node, text });
    return node;
  };
  const key = (action: GameAction, label: string): HTMLElement[] => [
    keyCap(() => pad.label(action)),
    el('span', { class: 'rail__do', text: label }),
  ];
  const pump = el('span', { class: 'rail__hint' }, key('act', TEXTS.vehicle.pump));
  const brake = el('span', { class: 'rail__hint' }, key('run', TEXTS.vehicle.brake));
  const turn = el('span', { class: 'rail__hint' }, key('run', TEXTS.vehicle.turn));
  const leave = el('span', { class: 'rail__hint' }, [
    keyCap(() => (['up', 'left', 'down', 'right'] as const).map((a) => pad.label(a)).join(' ')),
    el('span', { class: 'rail__do', text: TEXTS.vehicle.leave }),
  ]);
  // Course: la règle en une phrase avant le départ, puis le chrono et les temps.
  const clock = el('div', { class: 'rail__clock' });
  const raceNow = el('div', { class: 'rail__race-now' });
  const rule = el('div', { class: 'rail__rule' });
  const times = el('div', { class: 'rail__times' });
  const raceKey = keyCap(() => pad.label('confirm'));
  const raceDo = el('span', { class: 'rail__do' });
  const raceButton = el('button', { class: 'rail__hint rail__race-button', type: 'button' }, [
    raceKey,
    raceDo,
  ]);
  raceButton.addEventListener('click', () => {
    onRace();
  });
  const race = el('div', { class: 'rail__race' }, [clock, raceNow, rule, times]);
  const keys = el('div', { class: 'rail__keys' }, [pump, brake, turn, leave, raceButton]);
  const node = el('div', { class: 'rail', role: 'group' }, [race, lever, line, keys]);
  node.hidden = true;
  const said = createScreenVoice('draisine-dite');
  root.append(node, said.node);
  /** Dernier coup vu (événement), en temps de l'interface. */
  let strokeAt = Number.NEGATIVE_INFINITY;
  let aloneAt = Number.NEGATIVE_INFINITY;
  let drawn = '';

  const sheet = (id: string): RailVehicleDef | undefined =>
    content.places[placeOf() ?? '']?.vehicles[id];
  const raceSheet = (id: string) => content.places[placeOf() ?? '']?.races[id];
  /** Nom de l'arrêt d'un point de passage, lu dans la fiche du véhicule de la course. */
  const legName = (id: string, leg: number): string => {
    const def = raceSheet(id);
    const stop = def?.via[leg] ?? '';
    return capital(
      (def === undefined ? undefined : sheet(def.vehicle))?.stops.find((s) => s.id === stop)
        ?.name ?? stop,
    );
  };
  let raceDrawn = '';
  /** Ce que la course a à dire, à ce dessin. */
  let raceSaid = '';
  /** Ce que la voix a dit la dernière fois (`speak`); vide: à redire. */
  let spoken = '';

  /** La partie « course » du panneau: proposée, préparée, en cours, ou rien. */
  function drawRace(world: ReadonlyWorld, local: PlayerIndex): void {
    const running = raceView(content, world, local);
    // Une course préparée ou en cours exclut l'offre (`raceOffered` rend `null` si `state.race`).
    const offered = running === null ? raceOffered(content, world, local) : null;
    const view: RaceView | null =
      running ??
      (offered === null
        ? null
        : {
            race: offered,
            phase: 'ready',
            time: 0,
            next: '',
            finish: false,
            best: raceRecord(world, offered.id),
          });
    const proposed = offered !== null;
    // Clé bon marché de ce qui fait changer les phrases: les chaînes ne se refont qu'à son changement.
    const key =
      view === null
        ? ''
        : `${proposed ? 'offre' : view.phase}|${String(Math.floor(view.time / 10))}|${view.race.id}|${view.next}|${view.finish ? 1 : 0}|${String(view.best)}`;
    if (key === raceDrawn) return;
    raceDrawn = key;
    raceSaid =
      view === null
        ? ''
        : proposed
          ? `${closed(capital(view.race.name))} ${closed(view.race.lines.rule)} ${raceKey.textContent}\u00a0: ${closed(view.race.lines.ready)}`
          : view.phase === 'ready'
            ? closed(view.race.lines.set)
            : closed(raceLines(view).now);
    const lines = view === null ? null : raceLines(view);
    show(race, view !== null);
    show(raceButton, view !== null && view.phase === 'ready');
    toggle(node, 'rail--racing', view !== null && view.phase === 'running');
    if (view === null || lines === null) return;
    setText(clock, proposed ? capital(view.race.name) : formatRaceTime(view.time));
    setText(raceNow, proposed ? '' : lines.now);
    show(raceNow, !proposed);
    const ruleText = proposed
      ? view.race.lines.rule
      : view.phase === 'ready'
        ? view.race.lines.set
        : '';
    setText(rule, ruleText);
    show(rule, ruleText !== '');
    setText(times, lines.times);
    setText(raceDo, proposed ? view.race.lines.ready : TEXTS.race.cancel);
  }

  /**
   * Pour un lecteur d'écran, chaque chose une fois, quand elle change: la course, l'autre qui manque,
   * l'arrêt suivant, les touches. Le chrono et les mètres défilent sans un mot.
   */
  function speak(view: VehicleView): void {
    // Les phrases ne se refont que si ce qu'elles disent a changé.
    const key = `${String(view.moving)}|${String(view.full)}|${view.next?.name ?? ''}|${raceSaid}`;
    if (key === spoken) return;
    spoken = key;
    const keySaid = (action: GameAction, verbe: string): string =>
      fill(TEXTS.vehicle.keySaid, { touche: pad.label(action), verbe });
    const keysSaid = view.moving
      ? [keySaid('act', TEXTS.vehicle.pump), keySaid('run', TEXTS.vehicle.brake)]
      : [
          keySaid('act', TEXTS.vehicle.pump),
          keySaid('run', TEXTS.vehicle.turn),
          fill(TEXTS.vehicle.keySaid, {
            touche: (['up', 'left', 'down', 'right'] as const).map((a) => pad.label(a)).join(' '),
            verbe: TEXTS.vehicle.leave,
          }),
        ];
    const next = view.next === null ? TEXTS.vehicle.end : view.next.name;
    said.say([
      ['course', raceSaid],
      ['seul', view.full ? '' : TEXTS.vehicle.alone],
      ['arret', view.full ? fill(TEXTS.vehicle.nextSaid, { nom: next }) : ''],
      ...keysSaid.map((text): SpokenLine => ['touches', text]),
    ]);
  }

  return {
    frame(now, world, local, hidden) {
      const view = hidden ? null : vehicleView(content, world, local);
      show(node, view !== null);
      if (view === null) {
        // Un menu passe devant: rien ne se redit en le fermant. À terre, tout s'oublie.
        spoken = '';
        if (vehicleView(content, world, local) === null) said.clear();
        else said.pause();
        return;
      }
      said.tick();
      for (const cap of labelled) setText(cap.node, cap.text());
      drawRace(world, local);
      const since = (now - strokeAt) / 1000;
      const at = leverMark(view, since);
      // Le repère et le trait de vitesse ne bougent que par `transform` (PC de référence).
      mark.style.transform = `translateX(${(at * VEHICLE_UI.travelRem).toFixed(3)}rem)`;
      speed.style.transform = `scaleX(${view.speed.toFixed(3)})`;
      const due = view.last !== null && Math.abs(since - view.beat) <= view.tolerance;
      toggle(node, 'rail--mine', view.full && due && view.last !== view.seat);
      toggle(node, 'rail--theirs', view.full && due && view.last === view.seat);
      toggle(node, 'rail--swing', view.rhythm >= VEHICLE_UI.inRhythm);
      toggle(node, 'rail--alone', !view.full);
      speak(view);
      const text = view.full ? vehicleLine(view) : TEXTS.vehicle.alone;
      const signature = `${text}|${view.moving ? 1 : 0}`;
      if (signature === drawn) return;
      drawn = signature;
      setText(line, text);
      show(brake, view.moving);
      show(turn, !view.moving);
      show(leave, !view.moving);
    },
    onEvent(event, local, now) {
      // Course préparée: le panneau le dit déjà (« Prêts » et la phrase du départ), sans avis en plus.
      if (event.type === 'race_checkpoint')
        return fill(TEXTS.race.checkpoint, {
          nom: legName(event.race, event.leg),
          temps: formatRaceTime(event.time),
        });
      if (event.type === 'race_finished') {
        const temps = formatRaceTime(event.time);
        const beaten = raceSheet(event.race)?.lines.beaten;
        if (event.beaten && beaten !== undefined) return fill(beaten, { temps });
        if (event.best === null) return fill(TEXTS.race.firstTime, { temps });
        if (event.record) return fill(TEXTS.race.newRecord, { temps });
        return fill(TEXTS.race.arrived, { temps, record: formatRaceTime(event.best) });
      }
      if (event.type === 'race_abandoned') {
        if (event.reason === 'cancel') return TEXTS.race.cancelled;
        if (event.reason === 'left') return TEXTS.race.left;
        const limit = raceSheet(event.race)?.limit;
        // Rangée par un train: l'avis du véhicule (`putAway`) suffit.
        if (event.reason === 'train' || limit === undefined) return null;
        return fill(TEXTS.race.limit, { temps: formatRaceTime(limit * 100) });
      }
      if (event.type === 'vehicle_stroke') {
        if (event.kind === 'push' || event.kind === 'jam') strokeAt = now;
        if (event.kind !== 'alone' || event.player !== local) return null;
        if (now - aloneAt < VEHICLE_UI.aloneEveryMs) return null;
        aloneAt = now;
        return sheet(event.vehicle)?.lines.needsTwo ?? null;
      }
      if (event.type === 'vehicle_warning') return sheet(event.vehicle)?.lines.trainWarning ?? null;
      if (event.type === 'vehicle_in')
        return event.reason === 'train' ? (sheet(event.vehicle)?.lines.putAway ?? null) : null;
      if (event.type === 'vehicle_stopped')
        return event.end ? (sheet(event.vehicle)?.lines.endOfLine ?? null) : null;
      if (event.type === 'vehicle_seat' && event.player === local && event.seat !== null)
        return sheet(event.vehicle)?.seats[event.seat].name ?? null;
      return null;
    },
    dispose() {
      node.remove();
      said.node.remove();
    },
  };
}
