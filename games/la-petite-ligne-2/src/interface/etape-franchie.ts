/**
 * Ligne « Étape franchie » (cahier 4.10, CA-32): une étape franchie par l'un l'est pour les deux,
 * et l'autre en reçoit une ligne; s'il a manqué la conversation, la même ligne dit où la lire.
 * Née du seul événement `quest_step_done`: rien au chargement d'une partie, rien dans l'état.
 *
 * Elle se lit en jouant: jamais la consigne de l'étape, qui est longue et parle de ce qui reste à
 * faire. Elle dit qui, et le `doneText` de l'étape. Faute de place (`stepLine.maxChars`), le nom de
 * la suite cède d'abord, puis le prénom, puis « Étape franchie »: jamais le fait.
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

/** `shared`: les gestes de l'étape viennent des deux joueurs, `by` est le dernier; sinon absent. */
export type StepDone = Extract<GameEvent, { type: 'quest_step_done' }> & {
  readonly shared?: true;
};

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
  /** Prénom de qui l'a franchie, si le fait ne le dit pas; `null` ou absent: voir `together`, ou inconnu. */
  readonly by?: string | null;
  /** Franchie à deux. */
  readonly together?: boolean;
  /** Les conversations que la ligne dit de lire, une par suite; vide: aucune, ou déjà lues. */
  readonly stories: readonly ToldStory[];
  /** Ligne groupée: les étapes que son texte dit, parmi celles qu'on lui a données. */
  readonly cited?: readonly StepLine[];
}

function line(text: string): { readonly text: string; readonly extraMs: number } {
  return { text, extraMs: readingExtraMs(text.length) };
}

/**
 * La ligne pour ce joueur, `null`: il a franchi l'étape seul, ou chacun l'a vue passer (étape à deux,
 * scène, décision). Des gestes venus des deux joueurs: les deux la lisent, le dernier à agir aussi.
 * Des objets remis ensemble, ou un geste fait à deux que rien d'autre n'annonce: les deux lisent le
 * même avis, et rien n'est à lire au carnet.
 */
export function stepLine(
  world: ReadonlyWorld,
  content: Content,
  me: PlayerIndex,
  event: StepDone,
  notebookKey: string = DECLARED_KEY,
): StepLine | null {
  if (event.by === me && event.shared !== true) return null;
  const quest = findQuest(content, event.quest)?.line;
  const step = quest?.chapters.flatMap((c) => c.steps).find((s) => s.id === event.step);
  if (quest === undefined || step === undefined) return null;
  if (step.together || step.decision !== undefined) return null;
  if (step.done.some((c) => c.type === 'scene_seen')) return null;
  const shared =
    deliveredTogether(world, event.quest, event.step) ||
    (event.by === null && step.done.some((c) => 'who' in c && c.who === 'both'));
  // `readHint: false`: le jeu veut qu'on se la raconte; le carnet la garde, l'avis n'y invite pas.
  const silent = shared || step.readHint === false;
  const missed = (silent ? [] : toldStories(world, content, event.quest)).filter(
    (s) => s.step === event.step && s.kind === 'talk' && missedBy(s, me) && !readBy(world, s, me),
  );
  const together = shared || event.shared === true;
  const story = concludingStory(world, content, step, missed);
  const written = doneText(world, content, me, event.quest, event.step);
  const spoke = together ? null : spokeText(world, content, event, step, story);
  const fact = written ?? spoke;
  // Son prénom, quand le fait écrit ne le dit pas; à deux ou sans personne, il n'y en a pas.
  const by =
    together || written === null || event.by === null ? null : world.players[event.by].name;
  const words = { suite: quest.title, touche: notebookKey, nom: by ?? '' };
  const T = TEXTS.notices.step;
  const told = story !== null;
  // Du plus complet au plus court; `''`: le fait seul, et où lire la conversation.
  const heads = together
    ? [T.togetherBare, T.doneBare]
    : by !== null
      ? [...(told ? [T.doneByIn] : []), T.doneBy, T.doneBare]
      : [...(told || written === null ? [T.done] : []), T.doneBare];
  const say = (head: string, said: string | null): string =>
    [fill(head, words), said ?? '', told ? fill(T.toRead, words) : '']
      .filter((part) => part !== '')
      .join(' ');
  const text =
    fact === null
      ? undefined
      : [...heads, ...(told ? [''] : [])].map((head) => say(head, fact)).find(fits);
  const { text: said, extraMs } = line(text ?? say(together ? T.together : T.done, null));
  const stories = told ? [story] : [];
  return {
    text: said,
    extraMs,
    quest: quest.title,
    fact,
    written: written !== null,
    by,
    together,
    stories,
  };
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
 * Une ligne pour plusieurs étapes: leur nombre, puis au premier de ces textes qui tient sous le
 * plafond, les faits de toutes, ou le dernier fait écrit pour son étape; sans fait, leurs suites. Le
 * nom de la suite à lire cède d'abord, puis le prénom (le même pour toutes) ou « à deux »: jamais le
 * fait. Un fait seul se dit « dont celle-ci », et une tête à deux-points n'en précède jamais un autre.
 *
 * S'il y a des conversations manquées, un fait ne se cite que si la touche du carnet mène à sa suite,
 * et c'est la conversation du fait cité qui s'ouvre la première.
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
  /** La ligne, et ses conversations dans l'ordre où la touche les ouvre: celle de `chosen` d'abord. */
  const done = (text: string, cited: readonly StepLine[], chosen?: StepLine): StepLine => {
    // Une conversation par suite, la première: celle que D ouvrira.
    const stories = new Map<string, ToldStory>();
    const order = [
      ...missed.filter((l) => l === chosen),
      ...missed.filter((l) => l.quest === chosen?.quest),
      ...missed,
    ];
    for (const s of order.flatMap((l) => l.stories))
      if (!stories.has(s.quest)) stories.set(s.quest, s);
    return {
      ...line(text),
      quest: opened.join(', '),
      fact: null,
      written: false,
      stories: [...stories.values()],
      cited,
    };
  };
  /** Des suites, leurs titres entre guillemets: `named` au plus. */
  const titles = (quests: readonly string[], named: number): string =>
    quests
      .slice(0, named)
      .map((suite) => fill(T.title, { suite }))
      .join(', ') + (quests.length > named ? T.others : '');
  const by = lines.every((l) => l.by === first.by) ? (first.by ?? null) : null;
  const together = lines.every((l) => l.together === true);
  const words = { n: lines.length, touche: notebookKey, nom: by ?? '' };
  /** `facts` au premier texte qui tient; `suites`: les conversations à lire, si on les nomme. */
  const say = (
    facts: string,
    suites: string | null,
    heads: Record<'by' | 'together' | 'count', string>,
    short: readonly string[],
  ): string | undefined => {
    const toRead = told ? fill(T.toRead, words) : '';
    const toReadIn = told && suites !== null ? fill(T.toReadIn, { ...words, suites }) : toRead;
    const full = by !== null ? heads.by : together ? heads.together : heads.count;
    const write = (head: string, tail: string): string =>
      [fill(head, words), facts, tail].filter((part) => part !== '').join(' ');
    return [
      write(full, toReadIn),
      ...[full, heads.count, ...short]
        .filter((head) => !(head.endsWith(':') && facts.includes(':')))
        .map((head) => write(head, toRead)),
    ].find(fits);
  };
  const facts = lines.flatMap((l) => l.fact ?? []);
  if (citable.length === lines.length && new Set(facts).size === lines.length) {
    const heads = { by: T.countBy, together: T.countTogether, count: T.count };
    const text = say(facts.join(' '), null, heads, [T.countShort]);
    if (text !== undefined) return done(text, lines);
  }
  // Une étape dont la conversation est à lire d'abord: c'est sa page que la touche ouvre.
  const said = (l: StepLine): boolean => l.written && l.fact !== null;
  const last = missed.findLast(said) ?? citable.findLast(said);
  if (last !== undefined) {
    // Une seule suite: le fait dit déjà laquelle. Sinon on la nomme, si elle tient.
    const suites = titles([last.quest, ...opened.filter((q) => q !== last.quest)], 1);
    const text = say(
      last.fact ?? '',
      titlesOf(lines).length > 1 ? suites : null,
      { by: T.oneBy, together: T.oneTogether, count: T.one },
      [T.oneShort, T.oneColon],
    );
    if (text !== undefined) return done(text, [last], last);
  }
  const write = (named: number): string => {
    const suites = titles(opened, named);
    return told
      ? `${fill(T.count, words)} ${fill(T.toReadIn, { ...words, suites })}`
      : fill(T.several, { ...words, suites });
  };
  let named = Math.min(UI_TUNING.stepLine.maxNamed, opened.length);
  while (named > 1 && !fits(write(named))) named -= 1;
  return done(write(named), told ? missed : lines);
}

export { announceStory };
