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
import { EARLY_WAKE_KEY } from '../noyau/horloge';
import { evaluateStepAll } from '../quetes/conditions';
import { sceneSeenOn } from '../quetes/faits';
import { activeSteps } from '../quetes/moteur';
import { STORY } from '../quetes/reglages';
import { playerFactKey, recall } from '../regles/memoire';

/** Ce qui dit où et quand se tenir: faux au lit, c'est au duo de le rendre vrai une fois debout. */
const PRESENCE: ReadonlySet<StepCondition['type']> = new Set(['reach', 'together', 'time_is']);

/**
 * Fait du duo: la réponse donnée au lit (`brick: "alarm"`). Elle vaut pour un coucher: dès que plus
 * personne n'est au lit, la question se reposera (`briques/reveil.ts`). Le jour change à l'aube, et
 * la réponse d'une veille ne vaut plus rien.
 */
export const ALARM_KEY = 'sommeil.reveil-choisi';
export const ALARM_ANSWERS = { set: 'mis', sleep: 'sans', none: 'aucune' } as const;

/** Le réveil de cette nuit a déjà sonné, pour les deux ou pour un seul dormeur. */
function hasRung({ world }: WakeLook): boolean {
  const today = world.common.day;
  return [EARLY_WAKE_KEY, playerFactKey(EARLY_WAKE_KEY, 0), playerFactKey(EARLY_WAKE_KEY, 1)].some(
    (key) => recall(world, key)?.day === today,
  );
}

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

/**
 * Heure (minutes) du premier réveil d'office, ou du premier au choix; `null`: aucun. `rung`: aussi
 * celui dont l'heure vient de passer (pour le faire sonner).
 */
function nextWake(look: WakeLook, asked: boolean, rung = false): number | null {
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
    // Au choix, la question tient jusqu'à la scène même: qui répond à 5 h 05 se lève sur-le-champ.
    const until = asked && !hasRung(look) ? start : at;
    if (at < 0 || (!rung && world.minutes >= until && world.minutes < dayStart)) continue;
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

/** La réponse de ce soir: le réveil est mis (vrai), on dort jusqu'au matin (faux), `null`: aucune. */
export function alarmAnswer(look: WakeLook): boolean | null {
  const fact = recall(look.world, ALARM_KEY);
  if (fact?.day !== look.world.common.day || fact.v === ALARM_ANSWERS.none) return null;
  return fact.v === ALARM_ANSWERS.set;
}

/** Le duo a-t-il mis le réveil pour cette nuit ? */
export function alarmIsSet(look: WakeLook): boolean {
  return alarmAnswer(look) === true;
}

/** Un réveil est à proposer et personne n'a répondu: la nuit attend la réponse. */
export function alarmPending(look: WakeLook): boolean {
  return alarmAnswer(look) === null && offeredAlarm(look) !== null;
}

/**
 * L'heure du réveil, une fois atteinte sans que la nuit ait sauté; `null`: rien ne sonne. Sans réponse,
 * il sonne aussi: seul « Dormir sans réveil » laisse passer un train qu'une étape attend.
 */
export function alarmDue(look: WakeLook): number | null {
  const { minutes } = look.world;
  const chosen = alarmAnswer(look);
  if (chosen === false || minutes >= look.content.settings.clock.dayStart) return null;
  const at = chosen === true ? nextWake(look, true, true) : offeredAlarm(look);
  return at !== null && minutes >= at ? at : null;
}

/** Heure du réveil (minutes) si le duo se couche maintenant, `null`: rien ne le lève avant l'aube. */
export function earlyWake(look: WakeLook): number | null {
  const due = nextWake(look, false);
  const chosen = alarmIsSet(look) ? offeredAlarm(look) : null;
  const wake = due === null || chosen === null ? (due ?? chosen) : Math.min(due, chosen);
  // Répondu après l'heure du réveil: tout de suite, jamais en arrière.
  const { minutes } = look.world;
  return wake !== null && minutes < look.content.settings.clock.dayStart
    ? Math.max(wake, minutes)
    : wake;
}
