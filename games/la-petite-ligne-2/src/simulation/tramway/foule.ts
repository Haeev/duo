/** Ce que la foule sait du tramway: les portes ouvertes à un arrêt (`foule/passages.ts`). */
import type { Content } from '../../donnees/charger';
import type { PassagesOf, StopPassage } from '../foule/passages';
import { visitsAt } from './horaires';
import { eachDoor, poseRame, freshRame, secondsPerMinute } from './rames';
import { TRAMWAY } from './reglages';

export function crowdPassages(content: Content, placeId: string): PassagesOf {
  return (stopId, lineId) => {
    const network = content.time.trams[placeId];
    const place = content.places[placeId];
    const stop = network?.stops[stopId];
    const line = network?.lines[lineId];
    const quay = stop?.platform?.quays.find((q) => q.line === lineId);
    if (place === undefined || stop === undefined || line === undefined || quay === undefined)
      return [];
    const { openAfter, moveMinutes } = TRAMWAY.doors;
    const spm = secondsPerMinute(content);
    const out: StopPassage[] = [];
    let doors: { x: number; y: number }[] | null = null;
    for (const visit of visitsAt(line, stopId)) {
      if (doors === null) {
        // À quai, la rame est toujours à la même place: ses portières se relèvent une fois.
        const rame = freshRame(quay, visit);
        const found: { x: number; y: number }[] = [];
        if (poseRame(place, line, stop, quay, visit, visit.arrive, spm, rame))
          eachDoor(line, rame, TRAMWAY.crowd.doorSide, (door) => {
            found.push({ x: door.x, y: door.y });
          });
        doors = found;
      }
      out.push({
        opens: visit.arrive + openAfter + moveMinutes,
        closes: visit.depart - TRAMWAY.crowd.lastCall,
        doors,
        boards: visit.leaving !== null,
        alights: visit.arriving !== null,
      });
    }
    return out;
  };
}
