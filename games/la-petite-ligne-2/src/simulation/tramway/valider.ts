/**
 * Contrôles croisés du tramway, appelés par `donnees/valider.ts`: arrêts, lignes, voies, points,
 * objets et habitantes nommés existent; aucune course ne passe minuit; chaque quai laisse sa rame
 * repartir avant la suivante. Une faute nomme son fichier.
 */
import { TRAMWAY } from './reglages';
import type { Content } from '../../donnees/charger';
import type { TramNetwork } from '../../donnees/charger-temps';
import type { Said, TramLineDef, TramQuay } from '../../donnees/schemas/tramway';
import type { Condition, Effect } from '../../donnees/schemas/regles';
import { trackOf } from '../monde/trains';
import { callTime, departures, visitsAt } from './horaires';
import { sightWindow } from './parcours';
import { crewOf, openings, sayable, stretchOf } from './paroles';
import { secondsPerMinute, visibleAround } from './rames';

export interface TramCheckers {
  condition(content: Content, c: Condition, at: string, problems: string[]): void;
  effect(content: Content, e: Effect, at: string, problems: string[]): void;
}

/** Les phrases liées à un décor ou à des heures qu'aucune course ne fait entendre. */
function neverSaid(content: Content, network: TramNetwork, line: TramLineDef): string[] {
  const all = new Set<Said>();
  const heard = new Set<Said>();
  const spm = secondsPerMinute(content);
  for (const service of line.services)
    service.calls.forEach((call, rank) => {
      if (call.leg === null) return;
      const { riders } = call.leg;
      for (const said of riders) all.add(said);
      const last = rank === service.calls.length - 1;
      const minutes = call.leg.minutes - (last ? 0 : line.dwell);
      const leg = stretchOf(network, service, rank, minutes * spm);
      for (const departure of departures(service)) {
        const own = crewOf(line, { service, departure })?.towards[call.stop] ?? [];
        const left = callTime(service, departure, rank) - call.leg.minutes;
        for (const beat of TRAMWAY.talk.until.keys())
          for (const { said } of sayable(beat, own, riders, { leg, minutes: left, rain: true }))
            heard.add(said);
      }
    });
  for (const crew of line.crew)
    for (const list of Object.values(crew.towards)) for (const said of list) all.add(said);
  return [...all].flatMap((said) =>
    heard.has(said) || typeof said === 'string' ? [] : [said.text],
  );
}

/** À toute heure de son service, l'annonce d'arrivée peut être une autre phrase que celle du départ. */
function repeated(content: Content, network: TramNetwork, line: TramLineDef): string[] {
  const out = new Set<string>();
  const spm = secondsPerMinute(content);
  for (const service of line.services)
    service.calls.forEach((call, rank) => {
      if (call.leg === null) return;
      const last = rank === service.calls.length - 1;
      const minutes = call.leg.minutes - (last ? 0 : line.dwell);
      const leg = stretchOf(network, service, rank, minutes * spm);
      const { riders } = call.leg;
      for (const departure of departures(service))
        for (const rain of [false, true]) {
          const crew = crewOf(line, { service, departure });
          const own = crew?.towards[call.stop] ?? [];
          const left = callTime(service, departure, rank) - call.leg.minutes;
          const say = (beat: number): ReturnType<typeof sayable> =>
            sayable(beat, own, riders, { leg, minutes: left, rain });
          if (openings(say(0), say(2)).length > 0) continue;
          out.add(`« ${crew?.name ?? ''} » se répète vers « ${call.stop} » à ${String(left)}`);
        }
    });
  return [...out].slice(0, 4);
}

/** Un détail à voir passe vraiment sur son tronçon. */
function lostSights(content: Content, network: TramNetwork, line: TramLineDef): string[] {
  const spm = secondsPerMinute(content);
  return line.services.flatMap((service) =>
    service.calls.flatMap(({ leg, stop }, rank) => {
      if (leg?.sight === undefined) return [];
      const last = rank === service.calls.length - 1;
      const seconds = (leg.minutes - (last ? 0 : line.dwell)) * spm;
      const stretch = stretchOf(network, service, rank, seconds);
      return sightWindow(stretch, leg.sight.scenery) === null
        ? [`vers « ${stop} », le détail à voir n'est pas dans un décor du tronçon`]
        : [];
    }),
  );
}

/** Deux conducteurs sans fiche ne sont pas la même personne: un nom par rame qui tourne. */
function sharedNames(line: TramLineDef): string[] {
  const cycle = line.numbered?.cycle ?? 1;
  return line.crew.flatMap((crew) => {
    if (crew.villager !== null || crew.names === undefined) return [];
    const { names } = crew;
    return names.length >= cycle && new Set(names).size === names.length
      ? []
      : [`« ${crew.name} »: ${String(cycle)} noms différents attendus, un par rame (\`names\`)`];
  });
}

/** Une ligne qui s'arrête à un quai ouvert y a sa voie: sinon le panneau l'annonce et rien ne vient. */
function missingQuays(network: TramNetwork, line: TramLineDef): string[] {
  const stops = new Set(line.services.flatMap((s) => s.calls.map((call) => call.stop)));
  return [...stops].flatMap((id) => {
    const quays = network.stops[id]?.platform?.quays;
    return quays === undefined || quays.some((quay) => quay.line === line.id)
      ? []
      : [`passe à l'arrêt « ${id} », qui n'a pas de quai pour elle (\`quays\` de ${id}.json)`];
  });
}

/** Deux lignes sur la même voie: jamais deux rames au même quai. */
function sharedTracks(
  lines: Readonly<Record<string, TramLineDef>>,
  stop: string,
  quays: readonly TramQuay[],
  at: string,
): string[] {
  const problems: string[] = [];
  quays.forEach((quay, i) => {
    for (const other of quays.slice(i + 1)) {
      const [a, b] = [lines[quay.line], lines[other.line]];
      if (other.track !== quay.track || a === undefined || b === undefined) continue;
      const clash = visitsAt(a, stop).find((mine) =>
        visitsAt(b, stop).some((its) => its.arrive <= mine.depart && mine.arrive <= its.depart),
      );
      if (clash !== undefined)
        problems.push(
          `${at}: « ${quay.line} » et « ${other.line} » au même quai à ${String(clash.arrive)}, sur la voie « ${quay.track} »`,
        );
    }
  });
  return problems;
}

/** Une habitante ne conduit pas deux rames à la fois. */
function twoAtOnce(lines: readonly TramLineDef[], file: (id: string) => string): string[] {
  const trips = lines
    .flatMap((line) =>
      line.services.flatMap((service) =>
        departures(service).map((departure) => ({
          line,
          who: crewOf(line, { service, departure })?.villager ?? null,
          from: departure,
          to: callTime(service, departure, service.calls.length - 1),
        })),
      ),
    )
    .sort((a, b) => a.from - b.from);
  const until = new Map<string, number>();
  const problems = new Map<string, string>();
  for (const { line, who, from, to } of trips) {
    if (who === null) continue;
    if (from < (until.get(who) ?? 0) && !problems.has(who))
      problems.set(
        who,
        `${file(line.id)}: « ${who} » conduit deux rames à la fois à ${String(from)} (\`numbered\`)`,
      );
    until.set(who, Math.max(to, until.get(who) ?? 0));
  }
  return [...problems.values()];
}

export function validateTrams(content: Content, check: TramCheckers): string[] {
  const problems: string[] = [];
  for (const [placeId, network] of Object.entries(content.time.trams)) {
    const place = content.places[placeId];
    if (place === undefined) continue;
    const { map } = place;
    const file = (id: string): string => `lieux/${placeId}/tramway/${id}.json`;
    const point = (id: string, at: string): void => {
      if (!(id in map.points)) problems.push(`${at}: point inconnu « ${id} »`);
    };
    const object = (id: string, at: string): boolean => {
      const known = map.objects.some((o) => o.id === id);
      if (!known) problems.push(`${at}: objet de carte inconnu « ${id} »`);
      return known;
    };
    for (const [id, corridor] of Object.entries(place.crowd?.corridors ?? {}))
      for (const { tram } of corridor.stops ?? []) {
        if (tram === undefined) continue;
        const quays = network.stops[tram.stop]?.platform?.quays ?? [];
        if (!quays.some((quay) => quay.line === tram.line))
          problems.push(
            `lieux/${placeId}/foule.json, corridors.${id}: pas de quai « ${tram.line} » à l'arrêt « ${tram.stop} »`,
          );
      }
    for (const line of Object.values(network.lines)) {
      const at = file(line.id);
      for (const c of [...line.open, ...(line.fare.free ?? [])])
        check.condition(content, c, at, problems);
      if (line.fare.ticket !== null && !(line.fare.ticket in content.items))
        problems.push(`${at}: objet inconnu « ${line.fare.ticket} »`);
      if (new Set(line.services.map((s) => s.id)).size !== line.services.length)
        problems.push(`${at}: deux services du même nom`);
      for (const service of line.services) {
        const where = `${at}, service ${service.id}`;
        service.calls.forEach((call, rank) => {
          if (!(call.stop in network.stops))
            problems.push(`${where}: arrêt inconnu « ${call.stop} »`);
          if ((call.leg === null) !== (rank === 0))
            problems.push(`${where}: \`leg\` est absent du premier arrêt, et de lui seul`);
        });
        const all = departures(service);
        const last = all.at(-1);
        if (last === undefined) problems.push(`${where}: aucun départ`);
        else if (callTime(service, last, service.calls.length - 1) + line.rest >= 1440)
          problems.push(`${where}: la dernière course passe minuit`);
        for (const c of service.cancelled)
          if (
            (c.at - service.from) % service.every !== 0 ||
            c.at < service.from ||
            c.at > service.to
          )
            problems.push(`${where}: la rame supprimée de ${String(c.at)} n'est pas du rythme`);
      }
      for (const crew of line.crew) {
        if (crew.villager !== null && !place.villagers.some((v) => v.id === crew.villager))
          problems.push(`${at}: habitant inconnu « ${crew.villager} »`);
        for (const id of Object.keys(crew.towards))
          if (!(id in network.stops)) problems.push(`${at}: annonce vers « ${id} », arrêt inconnu`);
        if (crew.numbered === true && line.numbered === undefined)
          problems.push(`${at}: « ${crew.name} » conduit la rame numérotée, la ligne n'en a pas`);
      }
      for (const text of neverSaid(content, network, line))
        problems.push(`${at}: phrase jamais dite « ${text} »`);
      for (const fault of [
        ...sharedNames(line),
        ...missingQuays(network, line),
        ...repeated(content, network, line),
        ...lostSights(content, network, line),
      ])
        problems.push(`${at}: ${fault}`);
    }
    problems.push(...twoAtOnce(Object.values(network.lines), file));
    for (const stop of Object.values(network.stops)) {
      const at = file(stop.id);
      const { platform } = stop;
      if (stop.works !== undefined) point(stop.works.origin, `${at}, ouvrages`);
      if (platform === null) {
        if (stop.closed === null)
          problems.push(`${at}: sans quai sur la carte, l'arrêt doit dire pourquoi (\`closed\`)`);
        continue;
      }
      point(platform.point, at);
      for (const id of platform.boards) object(id, at);
      if (platform.shelter !== null) {
        if (!(platform.shelter.line in network.lines))
          problems.push(`${at}: abri, ligne inconnue « ${platform.shelter.line} »`);
        const id = platform.shelter.object;
        if (object(id, at)) {
          const type = map.objects.find((o) => o.id === id)?.type ?? '';
          if (content.props[type]?.bricks.some((b) => b.brick === 'wait') !== true)
            problems.push(`${at}: on n'attend pas à « ${id} » (brique \`wait\`)`);
        }
      }
      problems.push(...sharedTracks(network.lines, stop.id, platform.quays, at));
      for (const quay of platform.quays) {
        const where = `${at}, quai ${quay.line}`;
        const line = network.lines[quay.line];
        if (line === undefined) {
          problems.push(`${where}: ligne inconnue`);
          continue;
        }
        point(quay.align.point, where);
        if (quay.align.vehicle >= line.consist.length)
          problems.push(`${where}: caisse ${String(quay.align.vehicle)} hors de la rame`);
        if (trackOf(place, quay.track) === null)
          problems.push(`${where}: voie inconnue « ${quay.track} »`);
        if (quay.depot !== null) {
          for (const hall of quay.depot)
            if (trackOf(place, `${quay.track}+${hall.track}`) === null)
              problems.push(`${where}: voie de dépôt inconnue « ${hall.track} »`);
          for (let rank = 0; rank < (line.numbered?.cycle ?? 1); rank++) {
            const halls = quay.depot.filter((hall) => hall.rames?.includes(rank) ?? true);
            if (halls.length !== 1)
              problems.push(
                `${where}: la rame de rang ${String(rank)} a ${String(halls.length)} halles, il lui en faut une`,
              );
          }
          if (quay.comesFrom !== 'start')
            problems.push(`${where}: le dépôt demande une arrivée par le début de la voie`);
        }
        // En route, les portes s'ouvrent puis se referment pendant l'arrêt: trop court, on ne descend pas.
        const passing = line.services.some((service) =>
          service.calls.slice(1, -1).some((call) => call.stop === stop.id),
        );
        if (passing && stop.closed === null && line.dwell < TRAMWAY.doors.leastDwell)
          problems.push(
            `${where}: ${String(line.dwell)} min d'arrêt en route, ${String(TRAMWAY.doors.leastDwell)} au moins pour descendre (\`dwell\`)`,
          );
        const visits = visitsAt(line, stop.id);
        if (visits.length === 0) problems.push(`${where}: la ligne ne passe pas ici`);
        // Deux rames ne sont jamais au même quai: la suivante se présente après le départ.
        visits.forEach((visit, i) => {
          const next = visits[i + 1];
          if (next !== undefined && next.arrive <= visit.depart)
            problems.push(`${where}: deux rames à quai à ${String(next.arrive)}`);
        });
        const first = visits[0];
        if (first !== undefined) {
          const { before } = visibleAround(line, quay, first, secondsPerMinute(content));
          if (first.arrive - before < 0) problems.push(`${where}: la première rame part la veille`);
        }
      }
    }
    for (const def of Object.values(network.meetings)) {
      const at = file(def.id);
      for (const c of def.when) check.condition(content, c, at, problems);
      for (const e of def.effects) check.effect(content, e, at, problems);
      for (const spot of def.spots) {
        if (spot.type === 'point') {
          point(spot.point, at);
          continue;
        }
        const line = network.lines[spot.line];
        if (line === undefined) problems.push(`${at}: ligne inconnue « ${spot.line} »`);
        else if (
          spot.departure !== undefined &&
          !line.services.some((s) => departures(s).includes(spot.departure ?? -1))
        )
          problems.push(`${at}: aucune course ne part à ${String(spot.departure)}`);
      }
    }
  }
  return problems;
}
