/**
 * Ligne « Étape franchie » (cahier 4.10, CA-32): une étape franchie par l'un l'est pour les deux,
 * et l'autre en reçoit une ligne; s'il a manqué la conversation, la même ligne dit où la relire.
 * Née du seul événement `quest_step_done`: rien au chargement d'une partie, rien dans l'état.
 */
import type { Content } from '../donnees/charger';
import type { PlayerIndex } from '../donnees/schemas/communs';
import type { ReadonlyWorld } from '../etat/monde';
import type { GameEvent } from '../simulation/noyau/evenements';
import { stepText } from '../simulation/quetes/lecture';
import { findQuest } from '../simulation/quetes/moteur';
import { missedBy, toldStories } from '../simulation/quetes/recits';
import { announceStory } from './carnet/recits';
import { UI_TUNING } from './reglages';
import { fill, TEXTS } from './textes';

type StepDone = Extract<GameEvent, { type: 'quest_step_done' }>;

/** Temps de lecture (ms): un objectif est une phrase entière, plus longue qu'un avis ordinaire. */
const READING = { baseMs: 2000, perCharMs: 60, maxMs: 9000 } as const;

export interface StepLine {
  readonly text: string;
  /** Durée à ajouter à celle d'un avis ordinaire (`UI_TUNING.noticeMs`). */
  readonly extraMs: number;
}

/**
 * La ligne pour ce joueur, `null`: il a franchi l'étape lui-même, ou avec l'autre (étape à deux,
 * scène, décision: chacun y était et l'a vue passer).
 */
export function stepLine(
  world: ReadonlyWorld,
  content: Content,
  me: PlayerIndex,
  event: StepDone,
): StepLine | null {
  if (event.by === me) return null;
  const step = findQuest(content, event.quest)
    ?.line.chapters.flatMap((c) => c.steps)
    .find((s) => s.id === event.step);
  const objective = stepText(world, content, me, event.quest, event.step);
  if (step === undefined || objective === null) return null;
  if (step.together || step.decision !== undefined) return null;
  if (step.done.some((c) => c.type === 'scene_seen')) return null;
  const missed = toldStories(world, content, event.quest).find(
    (s) => s.step === event.step && s.kind === 'talk' && missedBy(s, me),
  );
  if (missed !== undefined) announceStory(missed);
  const { done, doneMissed } = TEXTS.notices.step;
  const text = fill(missed !== undefined ? doneMissed : done, { etape: objective });
  const ms = Math.min(READING.maxMs, READING.baseMs + text.length * READING.perCharMs);
  return { text, extraMs: Math.max(0, ms - UI_TUNING.noticeMs) };
}
