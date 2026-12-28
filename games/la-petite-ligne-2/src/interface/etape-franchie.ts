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
import { missedBy, readBy, toldStories, type ToldStory } from '../simulation/quetes/recits';
import { announceStory } from './carnet/recits';
import { UI_TUNING } from './reglages';
import { fill, TEXTS } from './textes';

export type StepDone = Extract<GameEvent, { type: 'quest_step_done' }>;

export interface StepLine {
  readonly text: string;
  /** Durée à ajouter à celle d'un avis ordinaire (`UI_TUNING.noticeMs`). */
  readonly extraMs: number;
  /** La conversation que la ligne dit de relire, `null`: aucune, ou déjà relue. */
  readonly story: ToldStory | null;
}

function line(text: string, story: ToldStory | null): StepLine {
  const { baseMs, perCharMs, maxMs } = UI_TUNING.stepLine;
  const ms = Math.min(maxMs, baseMs + text.length * perCharMs);
  return { text, extraMs: Math.max(0, ms - UI_TUNING.noticeMs), story };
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
  const story =
    toldStories(world, content, event.quest).find(
      (s) => s.step === event.step && s.kind === 'talk' && missedBy(s, me) && !readBy(world, s, me),
    ) ?? null;
  const { done, doneMissed } = TEXTS.notices.step;
  return line(fill(story !== null ? doneMissed : done, { etape: objective }), story);
}

/** Une ligne pour plusieurs étapes; elle dit de relire si l'une d'elles a une conversation manquée. */
export function stepsLine(lines: readonly StepLine[]): StepLine | null {
  const [first] = lines;
  if (first === undefined || lines.length === 1) return first ?? null;
  const story = lines.find((l) => l.story !== null)?.story ?? null;
  const { several, severalMissed } = TEXTS.notices.step;
  return line(fill(story !== null ? severalMissed : several, { n: lines.length }), story);
}

export { announceStory };
