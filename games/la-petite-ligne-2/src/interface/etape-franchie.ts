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
import {
  deliveredTogether,
  missedBy,
  readBy,
  toldStories,
  type ToldStory,
} from '../simulation/quetes/recits';
import { announceStory } from './carnet/recits';
import { UI_TUNING } from './reglages';
import { fill, TEXTS } from './textes';
import { manifestKeys } from './touches';

export type StepDone = Extract<GameEvent, { type: 'quest_step_done' }>;

/** Touche du carnet au manifeste: repli quand l'appelant ne lit pas le clavier (tests). */
const DECLARED_KEY = (manifestKeys('notebook')[0] ?? '').replace(/^Key/, '');

export interface StepLine {
  readonly text: string;
  /** Durée à ajouter à celle d'un avis ordinaire (`UI_TUNING.noticeMs`). */
  readonly extraMs: number;
  /** Titre de la suite dont l'étape est franchie. */
  readonly quest: string;
  /** Les conversations que la ligne dit de relire, une par suite; vide: aucune, ou déjà relues. */
  readonly stories: readonly ToldStory[];
}

function line(text: string, quest: string, stories: readonly ToldStory[]): StepLine {
  const { baseMs, perCharMs, maxMs } = UI_TUNING.stepLine;
  const ms = Math.min(maxMs, baseMs + text.length * perCharMs);
  return { text, extraMs: Math.max(0, ms - UI_TUNING.noticeMs), quest, stories };
}

/**
 * La ligne pour ce joueur, `null`: il a franchi l'étape lui-même, ou chacun l'a vue passer (étape à
 * deux, scène, décision). Des objets remis ensemble, ou un geste fait à deux que rien d'autre
 * n'annonce: les deux lisent le même avis, et rien n'est à relire.
 */
export function stepLine(
  world: ReadonlyWorld,
  content: Content,
  me: PlayerIndex,
  event: StepDone,
  notebookKey: string = DECLARED_KEY,
): StepLine | null {
  if (event.by === me) return null;
  const quest = findQuest(content, event.quest)?.line;
  const step = quest?.chapters.flatMap((c) => c.steps).find((s) => s.id === event.step);
  const objective = stepText(world, content, me, event.quest, event.step);
  if (quest === undefined || step === undefined || objective === null) return null;
  if (step.together || step.decision !== undefined) return null;
  if (step.done.some((c) => c.type === 'scene_seen')) return null;
  const shared =
    deliveredTogether(world, event.quest, event.step) ||
    (event.by === null && step.done.some((c) => 'who' in c && c.who === 'both'));
  if (shared) return line(fill(TEXTS.notices.step.together, { etape: objective }), quest.title, []);
  const story =
    toldStories(world, content, event.quest).find(
      (s) => s.step === event.step && s.kind === 'talk' && missedBy(s, me) && !readBy(world, s, me),
    ) ?? null;
  const { done, doneMissed } = TEXTS.notices.step;
  const words = { etape: objective, suite: quest.title, touche: notebookKey };
  return line(fill(story !== null ? doneMissed : done, words), quest.title, story ? [story] : []);
}

/**
 * Une ligne pour plusieurs étapes, avec leurs suites; elle dit de relire si l'une d'elles a une
 * conversation manquée. Elle ne promet rien d'autre: le carnet ne liste pas les étapes passées.
 */
export function stepsLine(lines: readonly StepLine[], notebookKey: string): StepLine | null {
  const [first] = lines;
  if (first === undefined || lines.length === 1) return first ?? null;
  const quests = [...new Set(lines.map((l) => l.quest))];
  const { maxNamed } = UI_TUNING.stepLine;
  const { several, severalMissed, others } = TEXTS.notices.step;
  const named = quests.slice(0, maxNamed).join(', ') + (quests.length > maxNamed ? others : '');
  const stories = new Map(lines.flatMap((l) => l.stories.map((s) => [s.quest, s] as const)));
  const words = { n: lines.length, suites: named, touche: notebookKey };
  return line(fill(stories.size > 0 ? severalMissed : several, words), named, [
    ...stories.values(),
  ]);
}

export { announceStory };
