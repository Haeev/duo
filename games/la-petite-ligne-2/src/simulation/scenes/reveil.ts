/**
 * Le réveil des scènes de nuit: quand une scène à heure fixe attend le duo quelque part avant
 * l'aube (5 h 12 à la barrière), le coucher à deux ne la fait pas manquer. Il sonne
 * `STORY.wakeBeforeMinutes` avant elle, le temps d'y aller. Veiller reste possible. Aucune scène
 * nommée: tout se lit dans les déclencheurs du lieu. Une étape peut laisser le réveil au choix du
 * duo (`alarm: "asked"`): il ne sonne alors que mis au coucher, une nuit à la fois.
 */
import type { Content, PlaceContent } from '../../donnees/charger';
import type { StepCondition } from '../../donnees/schemas/quete';
import type { ReadonlyWorld } from '../../etat/monde';
import { evaluateStepAll } from '../quetes/conditions';
import { sceneSeenOn } from '../quetes/faits';
import { activeSteps } from '../quetes/moteur';
import { STORY } from '../quetes/reglages';
import { recall } from '../regles/memoire';

/** Ce qui dit où et quand se tenir: faux au lit, c'est au duo de le rendre vrai une fois debout. */
const PRESENCE: ReadonlySet<StepCondition['type']> = new Set(['reach', 'together', 'time_is']);

/** Fait du duo: le réveil est mis pour la prochaine nuit (`brick: "alarm"`). Une nuit passée l'éteint. */
export const ALARM_KEY = 'sommeil.reveil-choisi';

export interface WakeLook {
  readonly content: Content;
  readonly world: ReadonlyWorld;
}

/** Une étape ouverte attend cette scène et laisse le réveil au choix du duo. */
function isAsked({ world }: WakeLook, place: PlaceContent, scene: string): boolean {
  return Object.values(place.quests).some((line) => {
    const state = world.progress.quests[line.id];
    if (state === undefined || state.done) return false;
    return activeSteps(line, state.passed ?? []).some(
      (step) =>
        step.alarm === 'asked' &&
        step.done.some((c) => c.type === 'scene_seen' && c.scene === scene),
    );
  });
}

/** Heure (minutes) du premier réveil d'office, ou du premier au choix; `null`: aucun. */
function nextWake(look: WakeLook, asked: boolean): number | null {
  const { world, content } = look;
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
    if (isAsked(look, place, scene.id) !== asked) continue;
    if (wake === null || at < wake) wake = at;
  }
  return wake;
}

/** Le réveil que le duo peut mettre ou couper ce soir (minutes), `null`: rien à choisir. */
export function offeredAlarm(look: WakeLook): number | null {
  return nextWake(look, true);
}

/** Le duo a-t-il mis le réveil ? */
export function alarmIsSet(look: WakeLook): boolean {
  return recall(look.world, ALARM_KEY)?.v === true;
}

/** Heure du réveil (minutes) si le duo se couche maintenant, `null`: rien ne le lève avant l'aube. */
export function earlyWake(look: WakeLook): number | null {
  const due = nextWake(look, false);
  const chosen = alarmIsSet(look) ? offeredAlarm(look) : null;
  if (due === null || chosen === null) return due ?? chosen;
  return Math.min(due, chosen);
}
