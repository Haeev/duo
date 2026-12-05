/**
 * Retour des gestes, logique pure (testée dans Node): quelle réaction et quelles particules pour
 * un geste sur une cible (fiche du clip, retouchée par le meuble puis par la ressource), où en est
 * la réaction de l'objet, où est chaque particule à un âge donné. Aucun hasard: tout se tire d'un
 * hachage du clip, de la cible et du joueur, donc l'hôte et l'invité dessinent la même chose.
 */
import type { Content } from '../../donnees/charger';
import type {
  GestureFeedbackDef,
  GestureFeedbackOverride,
  GestureParticles,
  GestureReaction,
} from '../../donnees/schemas/retour-geste';
import { allows, type Season } from '../../simulation/outils/saison';
import { GESTURE_FX, type GestureFxSettings } from './reglages';

export interface ResolvedFeedback {
  readonly moment: GestureFeedbackDef['moment'];
  readonly reaction: GestureReaction | null;
  readonly particles: GestureParticles | null;
}

/** Ce que le retour lit d'un lieu: ses objets de carte et les meubles posés par les joueurs. */
export interface FeedbackPlace {
  readonly objects: readonly {
    readonly id: string;
    readonly type: string;
    readonly resource?: string;
  }[];
  readonly placed: readonly { readonly id: string; readonly type: string }[];
}

/** Champs retouchés (schéma `v.partial`: un champ peut manquer). */
type Patch<T> = { readonly [K in keyof T]?: T[K] | undefined };

function overlay<T extends object>(base: T | null, patch: Patch<T> | null | undefined): T | null {
  if (patch === undefined) return base;
  if (patch === null || base === null) return null;
  const out = { ...base };
  for (const key of Object.keys(patch) as (keyof T)[]) {
    const value = patch[key];
    if (value !== undefined) out[key] = value;
  }
  return out;
}

function apply(
  feedback: ResolvedFeedback,
  patch: GestureFeedbackOverride | undefined,
  season: Season | null,
): ResolvedFeedback {
  if (patch === undefined) return feedback;
  // Retouche limitée à des saisons: hors saison, la fiche du clip (ou la retouche précédente).
  if (season !== null && !allows(patch.seasons ?? [], season)) return feedback;
  return {
    moment: feedback.moment,
    reaction: overlay(feedback.reaction, patch.reaction),
    particles: overlay(feedback.particles, patch.particles),
  };
}

/**
 * Le retour d'un geste: la fiche du clip, retouchée par la fiche du meuble visé puis par celle de
 * sa ressource (la plus précise l'emporte). Une retouche à `seasons` ne vaut que dans ces saisons
 * (`season` null: pas de filtre). `null` pour un clip sans fiche.
 */
export function feedbackFor(
  content: Pick<Content, 'gestureFeedback' | 'props' | 'resources'>,
  place: FeedbackPlace | null,
  clip: string,
  target: string | null,
  season: Season | null,
): ResolvedFeedback | null {
  const def = content.gestureFeedback[clip];
  if (def === undefined) return null;
  let feedback: ResolvedFeedback = {
    moment: def.moment,
    reaction: def.reaction,
    particles: def.particles,
  };
  if (target === null || place === null) return feedback;
  const fixed = place.objects.find((o) => o.id === target);
  const object = fixed ?? place.placed.find((p) => p.id === target);
  if (object === undefined) return feedback;
  const prop = content.props[object.type];
  feedback = apply(feedback, prop?.feedback, season);
  // La ressource propre au point de la carte, sinon celle de la brique du meuble (`resourceOf`).
  let resource = fixed?.resource;
  if (resource === undefined)
    for (const brick of prop?.bricks ?? [])
      if (brick.brick === 'harvest') resource = brick.resource;
  return apply(
    feedback,
    resource === undefined ? undefined : content.resources[resource]?.feedback,
    season,
  );
}

/** Hachage FNV-1a, de 0 à 2^32 - 1. */
export function hashText(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Valeur de 0 à 1 tirée d'une graine et de deux indices (sans état). */
export function unit(seed: number, i: number, k: number): number {
  let h = (seed ^ Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(k + 1, 0x85ebca77)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export interface ReactionPose {
  /** Penchée (radians), positive à l'opposé du joueur. */
  tilt: number;
  /** Enfoncement (m), positif vers le bas. */
  dip: number;
}

/** Pose de l'objet touché à `age` secondes du coup; tout à zéro une fois la réaction finie. */
export function reactionAt(
  reaction: GestureReaction,
  age: number,
  out: ReactionPose,
): ReactionPose {
  const u = age / reaction.seconds;
  if (u <= 0 || u >= 1) {
    out.tilt = 0;
    out.dip = 0;
    return out;
  }
  const fade = 1 - u;
  out.tilt = ((reaction.tilt * Math.PI) / 180) * Math.sin(2 * Math.PI * reaction.cycles * u) * fade;
  out.dip = reaction.dip * Math.sin(Math.PI * u);
  return out;
}

/** Départ d'une gerbe, repère de la scène (x, z au sol; `floor`: le sol sous elle). */
export interface BurstOrigin {
  readonly x: number;
  readonly z: number;
  readonly floor: number;
}

export interface ParticlePose {
  x: number;
  y: number;
  z: number;
  size: number;
  alpha: number;
  spin: number;
  /** Indice dans `colors`. */
  color: number;
}

/** Une particule `i` de la gerbe à `age` secondes; `alpha` 0 une fois éteinte. */
export function particleAt(
  particles: GestureParticles,
  seed: number,
  i: number,
  age: number,
  origin: BurstOrigin,
  out: ParticlePose,
  settings: GestureFxSettings = GESTURE_FX,
): ParticlePose {
  const n = particles.count;
  const angle = (2 * Math.PI * (i + unit(seed, i, 0) * 0.7)) / n + unit(seed, 0, 9) * 6.2832;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const start = particles.spread * Math.sqrt(unit(seed, i, 1));
  const [s0, s1] = particles.speed;
  const speed = s0 + (s1 - s0) * unit(seed, i, 2);
  const rise = particles.rise * (0.6 + 0.8 * unit(seed, i, 3));
  const t = Math.max(0, age);
  // Freinage de l'air: la distance tend vers vitesse / frein, sans dépasser.
  const drag = settings.drag;
  const run = start + (speed * (1 - Math.exp(-drag * t))) / drag;
  const sway = particles.flutter * Math.sin(t * 9 + unit(seed, i, 4) * 6.2832);
  out.x = origin.x + cos * run - sin * sway;
  out.z = origin.z + sin * run + cos * sway;
  const [z0, z1] = particles.size;
  out.size = z0 + (z1 - z0) * unit(seed, i, 5);
  const lift = particles.height + rise * t - 0.5 * particles.gravity * t * t;
  out.y = origin.floor + Math.max(out.size * 0.5, lift);
  const u = t / particles.seconds;
  const fadeIn = Math.min(1, t / settings.fadeInSeconds);
  const fadeOut = u <= settings.fadeFrom ? 1 : Math.max(0, (1 - u) / (1 - settings.fadeFrom));
  out.alpha = u >= 1 ? 0 : fadeIn * fadeOut;
  out.spin =
    unit(seed, i, 6) * 6.2832 + t * (2 + 6 * unit(seed, i, 7)) * (particles.flutter > 0 ? 1 : 0.4);
  out.color = Math.min(
    particles.colors.length - 1,
    Math.floor(unit(seed, i, 8) * particles.colors.length),
  );
  return out;
}
