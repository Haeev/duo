/**
 * L'horaire d'une ligne, en pur calcul: départs, passages à chaque arrêt, et séjours des rames à
 * un quai (qui arrive, qui repart, d'où sort et où rentre celle qui n'est pas en ligne). Panneau,
 * Indicateur, coup d'œil, abri, foule et rames visibles lisent tous ces fonctions: il n'y a
 * qu'un horaire. Minutes du jour; aucune course ne passe minuit (contrôlé au chargement).
 */
import type { TramLineDef, TramServiceDef } from '../../donnees/schemas/tramway';

/** Une course: son service, son départ du premier arrêt, et le rang d'un arrêt de son parcours. */
export interface TripCall {
  readonly service: TramServiceDef;
  readonly departure: number;
  readonly rank: number;
}

/** Le séjour d'une rame à un quai. */
export interface Visit {
  /** Portes devant le quai de `arrive` à `depart`. */
  readonly arrive: number;
  readonly depart: number;
  /** La course qui finit ou passe ici, et celle qu'elle y continue ou commence; `null`: hors service. */
  readonly arriving: TripCall | null;
  readonly leaving: TripCall | null;
  /** D'où elle vient et où elle va: en ligne, ou du dépôt et vers lui. */
  readonly from: 'line' | 'depot';
  readonly to: 'line' | 'depot';
}

const departuresOf = new WeakMap<TramServiceDef, readonly number[]>();

/** Départs du premier arrêt, dans l'ordre, sans les rames supprimées. */
export function departures(service: TramServiceDef): readonly number[] {
  let list = departuresOf.get(service);
  if (list === undefined) {
    const out: number[] = [];
    for (let at = service.from; at <= service.to; at += service.every) out.push(at);
    const cancelled = new Set(service.cancelled.map((c) => c.at));
    list = [...new Set([...out, ...service.extra])]
      .filter((at) => !cancelled.has(at))
      .sort((a, b) => a - b);
    departuresOf.set(service, list);
  }
  return list;
}

const offsetsOf = new WeakMap<TramServiceDef, readonly number[]>();

/** Minutes depuis le départ, arrêt par arrêt (0 au premier). */
export function offsets(service: TramServiceDef): readonly number[] {
  let list = offsetsOf.get(service);
  if (list === undefined) {
    let sum = 0;
    list = service.calls.map((call) => (sum += call.leg?.minutes ?? 0));
    offsetsOf.set(service, list);
  }
  return list;
}

/** Heure dite à l'arrêt de rang `rank` de la course partie à `departure`. */
export function callTime(service: TramServiceDef, departure: number, rank: number): number {
  return departure + (offsets(service)[rank] ?? 0);
}

/** Une heure de l'Indicateur: on peut monter à cet arrêt à cette heure. */
export interface Passage {
  readonly at: number;
  readonly call: TripCall;
}

const passagesOf = new WeakMap<TramLineDef, Map<string, readonly Passage[]>>();

/** Tous les départs de cette ligne à cet arrêt dans la journée (jamais un terminus). */
export function passagesAt(line: TramLineDef, stop: string): readonly Passage[] {
  let byStop = passagesOf.get(line);
  if (byStop === undefined) passagesOf.set(line, (byStop = new Map<string, readonly Passage[]>()));
  let list = byStop.get(stop);
  if (list === undefined) {
    const out: Passage[] = [];
    for (const service of line.services)
      service.calls.forEach((call, rank) => {
        if (call.stop !== stop || rank === service.calls.length - 1) return;
        for (const departure of departures(service))
          out.push({
            at: callTime(service, departure, rank),
            call: { service, departure, rank },
          });
      });
    list = out.sort((a, b) => a.at - b.at);
    byStop.set(stop, list);
  }
  return list;
}

/** Le prochain départ après `minutes`, `null` quand le service du jour est fini. */
export function nextPassageAt(line: TramLineDef, stop: string, minutes: number): Passage | null {
  return passagesAt(line, stop).find((p) => p.at > minutes) ?? null;
}

/** Quelle rame fait cette course: son rang parmi les `cycle` qui tournent sur la ligne. */
export function rameRank(
  line: TramLineDef,
  call: { readonly service: TramServiceDef; readonly departure: number },
): number {
  const { from, every } = call.service;
  return Math.max(0, Math.round((call.departure - from) / every)) % (line.numbered?.cycle ?? 1);
}

/** Est-ce la rame qui porte son numéro (la 7, Gisèle) ? */
export function isNumbered(
  line: TramLineDef,
  call: { readonly service: TramServiceDef; readonly departure: number },
): boolean {
  return rameRank(line, call) === line.numbered?.rank;
}

const visitsOf = new WeakMap<TramLineDef, Map<string, readonly Visit[]>>();

/**
 * Les séjours des rames à cet arrêt. Une rame arrivée au terminus fait le premier départ qui suit
 * dans les `layover` minutes; sans départ pour elle, elle laisse descendre (`rest`) et rentre; un
 * départ sans rame arrivée en fait sortir une, `lead` minutes avant.
 */
export function visitsAt(line: TramLineDef, stop: string): readonly Visit[] {
  let byStop = visitsOf.get(line);
  if (byStop === undefined) visitsOf.set(line, (byStop = new Map<string, readonly Visit[]>()));
  let list = byStop.get(stop);
  if (list === undefined) {
    const out: Visit[] = [];
    const ends: { at: number; call: TripCall }[] = [];
    const starts: { at: number; call: TripCall }[] = [];
    for (const service of line.services)
      service.calls.forEach((_, rank) => {
        if (service.calls[rank]?.stop !== stop) return;
        const last = rank === service.calls.length - 1;
        for (const departure of departures(service)) {
          const at = callTime(service, departure, rank);
          const call = { service, departure, rank };
          if (rank === 0) starts.push({ at, call });
          else if (last) ends.push({ at, call });
          else
            out.push({
              arrive: at - line.dwell,
              depart: at,
              arriving: call,
              leaving: call,
              from: 'line',
              to: 'line',
            });
        }
      });
    ends.sort((a, b) => a.at - b.at);
    starts.sort((a, b) => a.at - b.at);
    const used = new Set<number>();
    for (const start of starts) {
      const k = ends.findIndex(
        (end, i) => !used.has(i) && end.at < start.at && start.at - end.at <= line.layover,
      );
      const end = ends[k];
      if (end !== undefined) used.add(k);
      out.push({
        arrive: end?.at ?? start.at - line.lead,
        depart: start.at,
        arriving: end?.call ?? null,
        leaving: start.call,
        from: end === undefined ? 'depot' : 'line',
        to: 'line',
      });
    }
    ends.forEach((end, i) => {
      if (used.has(i)) return;
      out.push({
        arrive: end.at,
        depart: end.at + line.rest,
        arriving: end.call,
        leaving: null,
        from: 'line',
        to: 'depot',
      });
    });
    list = out.sort((a, b) => a.arrive - b.arrive);
    byStop.set(stop, list);
  }
  return list;
}

/** La prochaine rame où l'on pourra monter à cet arrêt: l'heure où elle se présente à quai. */
export function nextBoarding(line: TramLineDef, stop: string, minutes: number): number | null {
  const visits = visitsAt(line, stop).filter((v) => v.leaving !== null);
  return (visits.find((v) => v.arrive > minutes) ?? visits[0])?.arrive ?? null;
}

/** Une plage d'heures aux mêmes minutes: « de 6 h à 21 h: 00, 12, 24, 36, 48 ». */
export interface HourBand {
  readonly from: number;
  readonly to: number;
  readonly minutes: readonly number[];
}

/** Les départs d'une journée, heures semblables réunies. */
export function hourBands(times: readonly number[]): HourBand[] {
  const byHour = new Map<number, number[]>();
  for (const at of times) {
    const hour = Math.floor(at / 60);
    byHour.set(hour, [...(byHour.get(hour) ?? []), at % 60]);
  }
  const out: { from: number; to: number; minutes: number[] }[] = [];
  for (const [hour, minutes] of [...byHour].sort((a, b) => a[0] - b[0])) {
    const last = out.at(-1);
    if (last?.to === hour - 1 && last.minutes.join() === minutes.join()) last.to = hour;
    else out.push({ from: hour, to: hour, minutes });
  }
  return out;
}
