/**
 * Ligne « Étape franchie » (cahier 4.10, CA-32): une étape franchie par l'un l'est pour les deux,
 * et l'autre en reçoit une ligne; s'il a manqué la conversation, la même ligne dit où la relire.
 * Née du seul événement `quest_step_done`: rien au chargement d'une partie, rien dans l'état.
 *
 * Elle se lit en jouant: jamais la consigne de l'étape, qui est longue et parle de ce qui reste à
 * faire. Elle dit la suite, et le `doneText` de l'étape s'il tient sous `stepLine.maxChars`.
 */
import type { Content } from '../donnees/charger';
import type { PlayerIndex } from '../donnees/schemas/communs';
import type { ReadonlyWorld } from '../etat/monde';
import type { GameEvent } from '../simulation/noyau/evenements';
import { doneText } from '../simulation/quetes/lecture';
import { findQuest } from '../simulation/quetes/moteur';
import {
  deliveredTogether,
  missedBy,
  readBy,
  toldStories,
  type ToldStory,
} from '../simulation/quetes/recits';
import { announceStory } from './carnet/recits';
import { readingExtraMs, UI_TUNING } from './reglages';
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
  return { text, extraMs: readingExtraMs(text.length), quest, stories };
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
  if (quest === undefined || step === undefined) return null;
  if (step.together || step.decision !== undefined) return null;
  if (step.done.some((c) => c.type === 'scene_seen')) return null;
  const shared =
    deliveredTogether(world, event.quest, event.step) ||
    (event.by === null && step.done.some((c) => 'who' in c && c.who === 'both'));
  const story =
    (shared ? [] : toldStories(world, content, event.quest)).find(
      (s) => s.step === event.step && s.kind === 'talk' && missedBy(s, me) && !readBy(world, s, me),
    ) ?? null;
  const fact = doneText(world, content, me, event.quest, event.step);
  const words = { suite: quest.title, touche: notebookKey, fait: fact ?? '' };
  const T = TEXTS.notices.step;
  const [plain, withFact] = shared
    ? [T.together, T.togetherFact]
    : story === null
      ? [T.done, T.doneFact]
      : [T.missed, T.missedFact];
  const short = fill(plain, words);
  const full = fill(withFact, words);
  const fits = fact !== null && full.length <= UI_TUNING.stepLine.maxChars;
  return line(fits ? full : short, quest.title, story === null ? [] : [story]);
}

/**
 * Une ligne pour plusieurs étapes. S'il y a des conversations manquées, elle nomme leurs suites et
 * dit où les relire; sinon, les suites des étapes. Autant de noms que le plafond en laisse. Elle ne
 * promet rien d'autre: le carnet ne liste pas les étapes passées.
 */
export function stepsLine(lines: readonly StepLine[], notebookKey: string): StepLine | null {
  const [first] = lines;
  if (first === undefined || lines.length === 1) return first ?? null;
  const { several, severalMissed, others } = TEXTS.notices.step;
  const { maxNamed, maxChars } = UI_TUNING.stepLine;
  // Une par suite, la première: celle que D ouvrira.
  const stories = new Map<string, ToldStory>();
  for (const s of lines.flatMap((l) => l.stories))
    if (!stories.has(s.quest)) stories.set(s.quest, s);
  const told = stories.size > 0;
  const quests = [
    ...new Set(lines.filter((l) => !told || l.stories.length > 0).map((l) => l.quest)),
  ];
  const write = (named: number): string =>
    fill(told ? severalMissed : several, {
      n: lines.length,
      touche: notebookKey,
      suites: quests.slice(0, named).join(', ') + (quests.length > named ? others : ''),
    });
  let named = Math.min(maxNamed, quests.length);
  while (named > 1 && write(named).length > maxChars) named -= 1;
  return line(write(named), quests.join(', '), [...stories.values()]);
}

export { announceStory };
