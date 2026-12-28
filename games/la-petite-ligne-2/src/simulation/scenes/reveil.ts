/**
 * Le réveil des scènes de nuit: quand une scène à heure fixe attend le duo quelque part avant
 * l'aube (5 h 12 à la barrière), le coucher à deux ne la fait pas manquer. Il sonne
 * `STORY.wakeBeforeMinutes` avant elle, le temps d'y aller. Veiller reste possible. Aucune scène
 * nommée: tout se lit dans les déclencheurs du lieu.
 */
import type { StepCondition } from '../../donnees/schemas/quete';
import type { SimContext } from '../noyau/systemes';
import { evaluateStepAll } from '../quetes/conditions';
import { sceneSeenOn } from '../quetes/faits';
import { STORY } from '../quetes/reglages';

/** Ce qui dit où et quand se tenir: faux au lit, c'est au duo de le rendre vrai une fois debout. */
const PRESENCE: ReadonlySet<StepCondition['type']> = new Set(['reach', 'together', 'time_is']);

/** Heure du réveil (minutes) si le duo se couche maintenant, `null`: rien ne l'attend avant l'aube. */
export function earlyWake(sim: SimContext): number | null {
  const { world, content } = sim;
  const place = content.places[world.common.place];
  if (place === undefined || world.common.phase !== 'day') return null;
  const { dayStart } = content.settings.clock;
  let wake: number | null = null;
  for (const scene of Object.values(place.scenes)) {
    const { trigger } = scene;
    const start = trigger?.at ?? null;
    if (trigger === null || start === null || start >= dayStart) continue;
    // Une scène sans lieu se joue où que l'on soit, au lit compris: elle réveille d'elle-même.
    if (!trigger.when.some((c) => c.type === 'reach')) continue;
    const seen = sceneSeenOn(world, place.def.id, scene.id);
    if (trigger.repeat === 'once' ? seen !== null : seen === world.common.day) continue;
    const at = start - STORY.wakeBeforeMinutes;
    // Couché après l'heure du réveil: la nuit passe comme d'habitude, la scène attend la suivante.
    if (at < 0 || (world.minutes >= at && world.minutes < dayStart)) continue;
    const rest = trigger.when.filter((c) => !PRESENCE.has(c.type));
    if (!evaluateStepAll({ world, content, actor: null }, rest)) continue;
    if (wake === null || at < wake) wake = at;
  }
  return wake;
}
