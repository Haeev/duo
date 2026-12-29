/**
 * Ligne « Étape franchie » (cahier 4.10, CA-32): une étape franchie par l'un l'est pour les deux,
 * et l'autre en reçoit une ligne; s'il a manqué la conversation, la même ligne dit où la relire.
 * Née du seul événement `quest_step_done`: rien au chargement d'une partie, rien dans l'état.
 *
 * Elle se lit en jouant: jamais la consigne de l'étape, qui est longue et parle de ce qui reste à
 * faire. Elle dit qui, et le `doneText` de l'étape; faute de place (`stepLine.maxChars`), le nom de
 * la suite puis le prénom se perdent avant le fait.
 */
import type { Content } from '../donnees/charger';
import type { PlayerIndex } from '../donnees/schemas/communs';
import type { QuestStepDef } from '../donnees/schemas/quete';
import type { ReadonlyWorld } from '../etat/monde';
import type { GameEvent } from '../simulation/noyau/evenements';
import { doneText } from '../simulation/quetes/lecture';
import { findQuest } from '../simulation/quetes/moteur';
import {
  deliveredTogether,
  concludingStory,
  concludingTalks,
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
  /** Ce qui s'est passé, en une phrase; `written`: le texte d'étape finie (`doneText`). */
  readonly fact: string | null;
  readonly written: boolean;
  /** Les conversations que la ligne dit de relire, une par suite; vide: aucune, ou déjà relues. */
  readonly stories: readonly ToldStory[];
}

function line(text: string): { readonly text: string; readonly extraMs: number } {
  return { text, extraMs: readingExtraMs(text.length) };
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
  const missed = (shared ? [] : toldStories(world, content, event.quest)).filter(
    (s) => s.step === event.step && s.kind === 'talk' && missedBy(s, me) && !readBy(world, s, me),
  );
  const story = concludingStory(world, content, step, missed);
  const written = doneText(world, content, me, event.quest, event.step);
  const spoke = shared ? null : spokeText(world, content, event, step, story);
  const fact = written ?? spoke;
  // Son prénom, quand le fait écrit ne le dit pas; à deux ou sans personne, il n'y en a pas.
  const by = shared || written === null || event.by === null ? null : world.players[event.by].name;
  const words = { suite: quest.title, touche: notebookKey, fait: fact ?? '', nom: by ?? '' };
  const T = TEXTS.notices.step;
  // Du plus complet au plus court: le fait passe avant le prénom, le prénom avant le nom de la suite.
  const [plain, ...full] = shared
    ? [T.together, T.togetherFact]
    : story === null
      ? [
          T.done,
          ...(by === null ? [] : [T.doneFactBy]),
          written === null ? T.doneSpoke : T.doneFact,
        ]
      : [
          T.missed,
          ...(by === null ? [] : [T.missedFactByIn, T.missedFactBy]),
          T.missedFact,
          T.missedFactShort,
        ];
  const text = fact === null ? undefined : full.map((f) => fill(f, words)).find(fits);
  const { text: said, extraMs } = line(text ?? fill(plain, words));
  const stories = story === null ? [] : [story];
  return { text: said, extraMs, quest: quest.title, fact, written: written !== null, stories };
}

/** « à Honorine Valade », « au Contrôleur », « à la cheffe de gare ». */
function toVillager(name: string): string {
  if (name.startsWith('Le ')) return `au ${name.slice(3)}`;
  if (name.startsWith('La ')) return `à la ${name.slice(3)}`;
  return `à ${name}`;
}

/** « Alix a parlé à Honorine Valade. »: ce qu'on sait dire d'une conversation, `null`: rien. */
function spokeText(
  world: ReadonlyWorld,
  content: Content,
  event: StepDone,
  step: QuestStepDef,
  story: ToldStory | null,
): string | null {
  if (event.by === null) return null;
  const place = content.places[findQuest(content, event.quest)?.place ?? ''];
  if (place === undefined) return null;
  // Seulement si c'est la conversation qui a franchi l'étape: sinon l'avis dirait autre chose que ce
  // qui vient d'être fait.
  const talks = concludingTalks(place, step);
  const dialogue = talks.find((d) => d.id === story?.id) ?? (story === null ? talks[0] : undefined);
  const villager = place.villagers.find((v) => v.id === dialogue?.villager)?.name;
  if (villager === undefined) return null;
  const words = { nom: world.players[event.by].name, habitant: toVillager(villager) };
  return fill(TEXTS.notices.step.spoke, words);
}

const fits = (text: string): boolean => text.length <= UI_TUNING.stepLine.maxChars;

/**
 * Une ligne pour plusieurs étapes, au premier de ces textes qui tient sous le plafond: les faits de
 * toutes; le dernier fait écrit pour son étape et le nombre des autres; leurs suites.
 *
 * S'il y a des conversations manquées, un fait ne se cite que si la touche du carnet mène à sa suite,
 * et la suite du fait cité s'ouvre la première. Faute de place, c'est le nom de la suite à relire qui
 * se perd, jamais le fait.
 */
export function stepsLine(lines: readonly StepLine[], notebookKey: string): StepLine | null {
  const [first] = lines;
  if (first === undefined || lines.length === 1) return first ?? null;
  const T = TEXTS.notices.step;
  const missed = lines.filter((l) => l.stories.length > 0);
  const told = missed.length > 0;
  const titlesOf = (from: readonly StepLine[]): string[] => [...new Set(from.map((l) => l.quest))];
  const opened = titlesOf(told ? missed : lines);
  const citable = lines.filter((l) => opened.includes(l.quest));
  /** La ligne, et ses suites dans l'ordre où la touche les ouvre: celle de `cited` d'abord. */
  const done = (text: string, cited?: StepLine): StepLine => {
    // Une conversation par suite, la première: celle que D ouvrira.
    const stories = new Map<string, ToldStory>();
    const isCited = (l: StepLine): boolean => l.quest === cited?.quest;
    for (const s of [...missed.filter(isCited), ...missed].flatMap((l) => l.stories))
      if (!stories.has(s.quest)) stories.set(s.quest, s);
    return {
      ...line(text),
      quest: opened.join(', '),
      fact: null,
      written: false,
      stories: [...stories.values()],
    };
  };
  /** Des suites, leurs titres entre guillemets: `named` au plus. */
  const titles = (quests: readonly string[], named: number): string =>
    quests
      .slice(0, named)
      .map((suite) => fill(T.title, { suite }))
      .join(', ') + (quests.length > named ? T.others : '');
  const words = { n: lines.length, touche: notebookKey };
  const reread = told ? fill(T.reread, words) : '';
  const facts = lines.flatMap((l) => l.fact ?? []);
  if (citable.length === lines.length && new Set(facts).size === lines.length) {
    const all = facts.join(' ');
    const joined = told ? all + reread : fill(T.severalFacts, { faits: all });
    if (fits(joined)) return done(joined);
  }
  const last = citable.findLast((l) => l.written && l.fact !== null);
  if (last !== undefined) {
    const others = lines.length - 1;
    const fact = fill(others === 1 ? T.lastFactOne : T.lastFact, {
      fait: last.fact ?? '',
      n: others,
    });
    // Une seule suite: le fait dit déjà laquelle. Sinon on la nomme, si elle tient.
    const suites = titles([last.quest, ...opened.filter((q) => q !== last.quest)], 1);
    const named =
      told && titlesOf(lines).length > 1 ? fill(T.rereadIn, { ...words, suites }) : reread;
    const short = fill(T.lastFactShort, { fait: last.fact ?? '', n: others }) + reread;
    const text = [fact + named, fact + reread, ...(told ? [short] : [])].find(fits);
    if (text !== undefined) return done(text, last);
  }
  const write = (named: number): string =>
    fill(told ? T.severalMissed : T.several, { ...words, suites: titles(opened, named) });
  let named = Math.min(UI_TUNING.stepLine.maxNamed, opened.length);
  while (named > 1 && !fits(write(named))) named -= 1;
  return done(write(named));
}

export { announceStory };
