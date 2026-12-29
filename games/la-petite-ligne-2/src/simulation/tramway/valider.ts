/**
 * Contrôles croisés du tramway, appelés par `donnees/valider.ts`: arrêts, lignes, voies, points,
 * objets et habitantes nommés existent; aucune course ne passe minuit; chaque quai laisse sa rame
 * repartir avant la suivante. Une faute nomme son fichier.
 */
import { TRAMWAY } from './reglages';
import type { Content } from '../../donnees/charger';
import type { Condition, Effect } from '../../donnees/schemas/regles';
import { trackOf } from '../monde/trains';
import { callTime, departures, visitsAt } from './horaires';
import { secondsPerMinute, visibleAround } from './rames';

export interface TramCheckers {
  condition(content: Content, c: Condition, at: string, problems: string[]): void;
  effect(content: Content, e: Effect, at: string, problems: string[]): void;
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
      }
    }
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
          if (trackOf(place, `${quay.track}+${quay.depot.track}`) === null)
            problems.push(`${where}: voie de dépôt inconnue « ${quay.depot.track} »`);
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
