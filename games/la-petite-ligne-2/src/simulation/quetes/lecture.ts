/**
 * Lecture de l'histoire pour l'interface (lot L7), chez l'hôte comme chez l'invité: carnet des
 * quêtes, scènes à relire, direction du coup d'œil. Fonctions pures sur l'état reçu.
 */
import type { Content, PlaceContent } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type {
  ChapterEndDef,
  QuestLineDef,
  QuestStepDef,
  StepEffect,
} from '../../donnees/schemas/quete';
import type { SceneDef } from '../../donnees/schemas/scene';
import type { CalendarEventDef } from '../../donnees/schemas/temps';
import type { ReadonlyWorld } from '../../etat/monde';
import { agreeFor } from '../dialogues/accords';
import { doorstepOf } from '../habitants/planning';
import { indoorsOf } from '../habitants/rentrer';
import { closedWays, doorChain } from '../lieux/traversee';
import { eventsOn } from '../monde/agenda';
import { eventDayKey, minutesSinceDawn } from '../monde/calendrier';
import { recall } from '../regles/memoire';
import { formatEuros } from '../sac/argent';
import { lastCallRuns } from '../scenes/attente';
import { evaluateStepAll } from './conditions';
import { choiceOf, decisionState } from './decisions';
import { sceneSeenOn } from './faits';
import { dateText, openingOf, returnOf, returnText } from './retour';
import { activeSteps, currentChapter, findQuest } from './moteur';
import { STORY } from './reglages';

/** Durée du coup d'œil (touche G), en secondes. */
export const GLANCE_SECONDS = STORY.glanceSeconds;

export interface JournalStep {
  readonly id: string;
  /** Texte accordé pour le joueur qui lit. */
  readonly objective: string;
  readonly together: boolean;
}

/** Une ligne de la liste à cocher de l'acte (un visa obtenu ou à obtenir). */
export interface ChecklistLine {
  readonly text: string;
  readonly done: boolean;
}

export interface JournalEntry {
  readonly quest: string;
  readonly place: string;
  readonly kind: QuestLineDef['kind'];
  readonly title: string;
  readonly done: boolean;
  /** Titre de l'acte en cours (`null`: suite finie). */
  readonly chapter: string | null;
  /** Ce qu'il faut faire maintenant (une étape ou plusieurs en parallèle). */
  readonly steps: readonly JournalStep[];
  readonly passed: number;
  readonly total: number;
  readonly tracked: boolean;
  /**
   * Suite d'une fête, un jour où la fête n'a pas lieu: ses étapes attendent la prochaine, `steps`
   * dit seulement quand elle revient, et rien n'est à suivre d'ici là. Absent: suite ordinaire.
   */
  readonly resting?: true;
  /**
   * Histoire dont cette suite est un acte (`saga` des données), pour regrouper les suites au
   * carnet; absent: suite seule.
   */
  readonly saga?: { readonly id: string; readonly title: string; readonly act: number };
  /** Liste à cocher de l'acte en cours (du dernier acte, une fois la suite finie); absente: aucune. */
  readonly checklist?: readonly ChecklistLine[];
}

const KIND_ORDER: Readonly<Record<QuestLineDef['kind'], number>> = { main: 0, side: 1, errand: 2 };

/** Un mot d'objectif: `{nom}` ou `{nom:argument}`. */
export interface ObjectiveToken {
  /** Le texte qui remplace le mot; `null`: argument inconnu (le mot reste tel quel). */
  readonly value: (
    content: Content,
    world: ReadonlyWorld,
    arg: string | null,
    placeId: string,
  ) => string | null;
  /** Contrôle au chargement: l'argument est-il valable dans ce lieu ? */
  readonly check: (place: PlaceContent, arg: string | null) => boolean;
}

/** Tous les mots d'un objectif, avec leur argument (`null` sans deux-points). */
export function objectiveTokens(
  objective: string,
): { readonly raw: string; readonly name: string; readonly arg: string | null }[] {
  return [...objective.matchAll(/\{([^}:]*)(?::([^}]*))?\}/g)].map((m) => ({
    raw: m[0],
    name: m[1] ?? '',
    arg: m[2] ?? null,
  }));
}

/** Prix total d'une pièce de logement (`<logement>.<pièce>`), `null` si elle n'existe pas. */
function roomCost(place: PlaceContent | undefined, arg: string | null): number | null {
  const [housing, room, extra] = (arg ?? '').split('.');
  if (place === undefined || housing === undefined || room === undefined || extra !== undefined)
    return null;
  const def = place.housings[housing]?.rooms.find((r) => r.id === room);
  return def === undefined ? null : def.stages.reduce((sum, s) => sum + s.cost, 0);
}

/**
 * Mots d'un objectif remplacés par une valeur des données ou de la partie, pour ne pas recopier
 * un chiffre qui peut changer:
 * - `{coucher}`: l'heure dès laquelle on peut se coucher (`clock.sleepFrom`);
 * - `{devis:<logement>.<pièce>}`: le prix d'une pièce du logement du lieu (fiche du logement);
 * - `{caisse}`: l'argent du duo, les deux bourses et le coffre commun (ce qui paie un chantier).
 */
export const OBJECTIVE_TOKENS: Readonly<Record<string, ObjectiveToken>> = {
  coucher: {
    value: (content) => hourText(content.settings.clock.sleepFrom),
    check: (_place, arg) => arg === null,
  },
  devis: {
    value: (content, _world, arg, placeId) => {
      const cents = roomCost(content.places[placeId], arg);
      return cents === null ? null : formatEuros(cents);
    },
    check: (place, arg) => roomCost(place, arg) !== null,
  },
  caisse: {
    value: (_content, world) =>
      formatEuros(world.players.reduce((sum, p) => sum + p.money, world.common.chest)),
    check: (_place, arg) => arg === null,
  },
};

/** « 15 h », « 15 h 30 » (espaces insécables). */
function hourText(minutes: number): string {
  const nbsp = String.fromCharCode(0xa0);
  const h = `${String(Math.floor(minutes / 60))}${nbsp}h`;
  const m = minutes % 60;
  return m === 0 ? h : `${h}${nbsp}${String(m).padStart(2, '0')}`;
}

/** L'objectif de l'étape là où elle en est (`objectives`), avant remplacement de ses mots. */
function currentObjective(
  world: ReadonlyWorld,
  content: Content,
  player: PlayerIndex,
  step: QuestStepDef,
): string {
  return currentLine(world, content, player, step)?.text ?? step.objective;
}

/** La ligne d'`objectives` en cours pour ce joueur, `undefined`: l'objectif de départ. */
function currentLine(
  world: ReadonlyWorld,
  content: Content,
  player: PlayerIndex,
  step: QuestStepDef,
) {
  const context = { world, content, actor: player };
  return step.objectives?.find((o) => evaluateStepAll(context, o.when));
}

/** Ce que vise l'étape pour ce joueur, là où elle en est: la cible de sa ligne, sinon la sienne. */
export function currentTarget(
  world: ReadonlyWorld,
  content: Content,
  player: PlayerIndex,
  step: QuestStepDef,
): QuestStepDef['target'] {
  const said = currentLine(world, content, player, step)?.target;
  return said === undefined ? step.target : said;
}

/**
 * Ce que dit une étape finie: son `doneText`, sinon l'objectif de départ. Jamais une ligne
 * d'`objectives`: elle parle de ce qui reste à faire, et sa condition reste vraie après coup.
 */
function doneTextOf(step: QuestStepDef): string {
  return step.doneText ?? step.objective;
}

/** Texte d'un objectif pour ce joueur: accordé, ses mots remplacés (`OBJECTIVE_TOKENS`). */
export function objectiveText(
  world: ReadonlyWorld,
  content: Content,
  player: PlayerIndex,
  objective: string,
  placeId: string = world.common.place,
): string {
  let text = agreeFor(world, player, objective);
  for (const { raw, name, arg } of objectiveTokens(text)) {
    const token = Object.hasOwn(OBJECTIVE_TOKENS, name) ? OBJECTIVE_TOKENS[name] : undefined;
    const value = token?.value(content, world, arg, placeId) ?? null;
    if (value !== null) text = text.replaceAll(raw, value);
  }
  return text;
}

function checklistOf(
  world: ReadonlyWorld,
  content: Content,
  line: QuestLineDef,
  passed: readonly string[],
): readonly ChecklistLine[] | null {
  const chapter = currentChapter(line, passed) ?? line.chapters.at(-1);
  if (chapter?.checklist === undefined) return null;
  return chapter.checklist.map(({ text, done }) => ({
    text,
    done: done !== null && evaluateStepAll({ world, content, actor: null }, done),
  }));
}

/** Texte d'une suite au repos; `{nom}`: le nom de la fête dans l'agenda. */
const RESTING_TEXT = '{nom}\u00a0: c’est fini pour cette fois. {retour}.';
/** Le matin de la fête, avant qu'elle commence. */
const TODAY_TEXT = '{nom}\u00a0: c’est aujourd’hui, {date}. {retour}.';
/** Le dernier appel de l'ouverture court: son heure limite est passée. */
const OVERTIME_TEXT =
  '«\u00a0{titre}\u00a0»\u00a0: l’heure est passée, finissez vite ce qui est commencé.';

/** L'événement daté qui ouvre cette suite (`requires`, `event_is`), `null`: suite ordinaire. */
function feastOf(content: Content, line: QuestLineDef, place: string): CalendarEventDef | null {
  for (const c of line.requires) {
    if (c.type !== 'event_is' || c.when !== 'begun') continue;
    const event = content.time.events[place]?.find((e) => c.events.includes(e.id));
    if (event?.when.type === 'date') return event;
  }
  return null;
}

/**
 * La fête se tient-elle à cette heure, dans son lieu à elle ? Le duo peut lire son carnet d'un
 * autre lieu, où `event_is` ne la verrait pas et où son fait du jour ne s'écrit pas.
 */
function feastIsOn(
  world: ReadonlyWorld,
  content: Content,
  event: CalendarEventDef,
  place: string,
): boolean {
  const { day } = world.common;
  const { from, to } = event.hours;
  const now = minutesSinceDawn(content, world.minutes);
  if (from !== to && now >= minutesSinceDawn(content, to)) return false;
  if (recall(world, eventDayKey(place, event.id))?.v === day) return true;
  return (
    now >= minutesSinceDawn(content, from) &&
    eventsOn({ world, content }, place, day).some((e) => e.id === event.id)
  );
}

/** La fête a lieu aujourd'hui et n'a pas encore commencé. */
function startsLater(
  world: ReadonlyWorld,
  content: Content,
  event: CalendarEventDef,
  place: string,
): boolean {
  const { from, to } = event.hours;
  return (
    from !== to &&
    minutesSinceDawn(content, world.minutes) < minutesSinceDawn(content, from) &&
    eventsOn({ world, content }, place, world.common.day).some((e) => e.id === event.id)
  );
}

/** Cette scène se joue en ce moment, ou attend, rangée derrière une autre. */
function openRun(world: ReadonlyWorld, scene: SceneDef) {
  const { story } = world.common;
  return [story?.scene, ...(story?.paused ?? [])].find((run) => run?.id === scene.id) ?? undefined;
}

export function sceneIsOpen(world: ReadonlyWorld, scene: SceneDef | undefined): boolean {
  return scene !== undefined && openRun(world, scene) !== undefined;
}

/** Une fête à ouverture a-t-elle commencé aujourd'hui au lieu courant ? */
export function feastBegun(world: ReadonlyWorld, content: Content): boolean {
  const { place, day } = world.common;
  return (content.time.events[place] ?? []).some(
    (e) =>
      recall(world, eventDayKey(place, e.id))?.v === day && openingOf(content, place, e) !== null,
  );
}

/**
 * Le duo a-t-il manqué la fête du jour ? Son ouverture n'est ni vue, ni commencée, et son heure est
 * passée: plus rien ne peut s'y faire avant la prochaine. Lu pareil sur les deux machines.
 */
export function feastMissed(
  world: ReadonlyWorld,
  content: Content,
  event: CalendarEventDef,
  place: string,
): boolean {
  const opening = openingOf(content, place, event);
  if (opening === null) return false;
  if (sceneSeenOn(world, place, opening.id) === world.common.day) return false;
  if (sceneStillToday(world, content, opening)) return false;
  return feastOpenToDuo(world, content, event, place);
}

/** Cette fête a lieu aujourd'hui, et l'histoire du duo la lui a ouverte. */
export function feastOpenToDuo(
  world: ReadonlyWorld,
  content: Content,
  event: CalendarEventDef,
  place: string,
): boolean {
  const { day } = world.common;
  return (
    recall(world, eventDayKey(place, event.id))?.v === day ||
    eventsOn({ world, content }, place, day).some((e) => e.id === event.id)
  );
}

/** La scène qu'attend cette étape peut encore se jouer aujourd'hui, ou se joue en ce moment. */
function sceneStillToday(world: ReadonlyWorld, content: Content, scene: SceneDef): boolean {
  return sceneIsOpen(world, scene) || !hoursOver(world, content, scene);
}

/** L'heure limite de cette scène est-elle passée pour aujourd'hui ? */
function hoursOver(world: ReadonlyWorld, content: Content, scene: SceneDef): boolean {
  const now = minutesSinceDawn(content, world.minutes);
  return (scene.trigger?.when ?? []).some(
    (c) => c.type === 'time_is' && now >= minutesSinceDawn(content, c.to),
  );
}

type FeastSteps =
  | { readonly kind: 'ordinary' }
  /** Rien à faire avant la prochaine fête. */
  | {
      readonly kind: 'resting';
      readonly event: CalendarEventDef;
      /** Sa scène d'ouverture, le rendez-vous de la prochaine fois. */
      readonly opening: string | null;
      /** Elle a lieu aujourd'hui et n'a pas commencé: la minute où elle ouvre. */
      readonly later: number | null;
    }
  | {
      readonly kind: 'open';
      readonly steps: readonly QuestStepDef[];
      /** Le dernier appel de son ouverture court: l'objectif écrit donne une limite déjà passée. */
      readonly overtime?: { readonly step: string; readonly scene: SceneDef };
    };

/**
 * Ce qu'une suite de fête demande en ce moment. Elle ne se joue que le jour dit; le vote attend la
 * scène d'ouverture du jour (règle des fêtes), qui se rejoue chaque année et a son heure limite:
 * tant qu'elle n'est pas vue, le carnet donne ce rendez-vous à la place du vote.
 */
function feastSteps(
  world: ReadonlyWorld,
  content: Content,
  line: QuestLineDef,
  place: string,
): FeastSteps {
  const event = feastOf(content, line, place);
  if (event === null) return { kind: 'ordinary' };
  const scenes = content.places[place]?.scenes ?? {};
  const seenStep = (step: QuestStepDef) => {
    const c = step.done.find((x) => x.type === 'scene_seen');
    return c?.type === 'scene_seen' ? c : undefined;
  };
  const awaited = (step: QuestStepDef): SceneDef | undefined => scenes[seenStep(step)?.scene ?? ''];
  const passed = world.progress.quests[line.id]?.passed ?? [];
  const opening = line.chapters[0]?.steps[0];
  const scene = opening === undefined ? undefined : awaited(opening);
  const resting = {
    kind: 'resting',
    event,
    opening: scene?.id ?? null,
    later: startsLater(world, content, event, place) ? event.hours.from : null,
  } as const;
  const run = scene === undefined ? undefined : openRun(world, scene);
  const overtime =
    opening !== undefined &&
    scene !== undefined &&
    run !== undefined &&
    lastCallRuns({ world, content }, scene, run)
      ? { overtime: { step: opening.id, scene } }
      : {};
  // Les scènes lancées qui attendent encore, même si une étape d'avant elles manque.
  const waiting = line.chapters
    .flatMap((c) => c.steps)
    .filter((step) => !passed.includes(step.id) && sceneIsOpen(world, awaited(step)));
  if (!feastIsOn(world, content, event, place)) {
    // La fête est finie, mais une scène lancée à temps attend encore: revenir suffit.
    return waiting.length === 0 ? resting : { kind: 'open', steps: waiting, ...overtime };
  }
  // Une clôture veut l'ouverture du même jour: manquée, elle ne se lancera plus cette année.
  const lost = (step: QuestStepDef): boolean => {
    const first = scenes[seenStep(step)?.since ?? ''];
    if (first === undefined || sceneSeenOn(world, place, first.id) === world.common.day)
      return false;
    return !sceneStillToday(world, content, first);
  };
  const seen = scene === undefined || sceneSeenOn(world, place, scene.id) === world.common.day;
  const steps = activeSteps(line, passed).filter((step) => {
    const mine = awaited(step);
    if ((step.decision !== undefined && !seen) || lost(step)) return false;
    return mine === undefined || sceneStillToday(world, content, mine);
  });
  const again =
    !seen &&
    opening !== undefined &&
    !steps.includes(opening) &&
    sceneStillToday(world, content, scene);
  const list = again ? [opening, ...steps] : steps;
  // La clôture se joue ou attend, même si une étape d'avant elle manque: elle se finit d'abord ou après.
  for (const step of waiting) if (!list.includes(step)) list.push(step);
  return list.length === 0 ? resting : { kind: 'open', steps: list, ...overtime };
}

/** Ce qu'une suite en cours demande aujourd'hui; une suite de fête au repos ne demande rien. */
export function stepsToday(
  world: ReadonlyWorld,
  content: Content,
  quest: string,
): readonly QuestStepDef[] {
  const state = world.progress.quests[quest];
  const found = state === undefined || state.done ? null : findQuest(content, quest);
  if (found === null) return [];
  const feast = feastSteps(world, content, found.line, found.place);
  if (feast.kind === 'resting') return [];
  return feast.kind === 'open' ? feast.steps : activeSteps(found.line, state?.passed ?? []);
}

function restingText(
  world: ReadonlyWorld,
  content: Content,
  { event, opening, later }: Extract<FeastSteps, { kind: 'resting' }>,
  place: string,
): string {
  if (later !== null)
    return TODAY_TEXT.replace('{nom}', event.name)
      .replace('{date}', dateText(content, world.common.day))
      .replace('{retour}', capital(returnText({ date: null, minute: later, opens: true })));
  const back = opening === null ? null : returnOf(content, place, opening, world.common.day, world);
  if (back === null) return event.name;
  return RESTING_TEXT.replace('{nom}', event.name).replace('{retour}', capital(returnText(back)));
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Le carnet du joueur: suites ouvertes, la principale d'abord, les finies à la fin. */
export function journal(
  world: ReadonlyWorld,
  content: Content,
  player: PlayerIndex,
): JournalEntry[] {
  const tracked = world.common.story?.tracked[player] ?? null;
  const out: JournalEntry[] = [];
  for (const [quest, state] of Object.entries(world.progress.quests)) {
    const found = findQuest(content, quest);
    if (found === null) continue;
    const { line, place } = found;
    const passed = state.passed ?? [];
    const checklist = checklistOf(world, content, line, passed);
    const feast = state.done
      ? ({ kind: 'ordinary' } as const)
      : feastSteps(world, content, line, place);
    out.push({
      quest,
      place,
      kind: line.kind,
      title: line.title,
      done: state.done,
      chapter: state.done ? null : (currentChapter(line, passed)?.title ?? null),
      steps: state.done
        ? []
        : feast.kind === 'resting'
          ? [
              {
                id: state.step,
                objective: restingText(world, content, feast, place),
                together: false,
              },
            ]
          : (feast.kind === 'open' ? feast.steps : activeSteps(line, passed)).map((s) => ({
              id: s.id,
              objective:
                feast.kind === 'open' && feast.overtime?.step === s.id
                  ? OVERTIME_TEXT.replace('{titre}', feast.overtime.scene.title)
                  : objectiveText(
                      world,
                      content,
                      player,
                      currentObjective(world, content, player, s),
                      place,
                    ),
              together: s.together,
            })),
      passed: passed.length,
      total: line.chapters.reduce((n, c) => n + c.steps.length, 0),
      tracked: tracked === quest,
      ...(feast.kind === 'resting' ? { resting: true as const } : {}),
      ...(line.saga === undefined ? {} : { saga: line.saga }),
      ...(checklist === null ? {} : { checklist }),
    });
  }
  return out.sort(
    (a, b) =>
      Number(a.done) - Number(b.done) ||
      Number(a.resting ?? false) - Number(b.resting ?? false) ||
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      a.quest.localeCompare(b.quest),
  );
}

/** Le `doneText` d'une étape pour ce joueur (avis « Étape franchie »), `null`: elle n'en a pas. */
export function doneText(
  world: ReadonlyWorld,
  content: Content,
  player: PlayerIndex,
  quest: string,
  step: string,
): string | null {
  const found = findQuest(content, quest);
  const def = found?.line.chapters.flatMap((c) => c.steps).find((s) => s.id === step);
  return found === null || def?.doneText === undefined
    ? null
    : objectiveText(world, content, player, def.doneText, found.place);
}

/** Ce que disait une étape finie, en intitulé de ses récits au carnet. */
export function stepText(
  world: ReadonlyWorld,
  content: Content,
  player: PlayerIndex,
  quest: string,
  step: string,
): string | null {
  const found = findQuest(content, quest);
  const def = found?.line.chapters.flatMap((c) => c.steps).find((s) => s.id === step);
  return found === null || def === undefined
    ? null
    : objectiveText(world, content, player, doneTextOf(def), found.place);
}

/** Scènes vues, à relire au carnet. */
export function seenScenes(
  world: ReadonlyWorld,
  content: Content,
): { readonly place: string; readonly scene: string; readonly title: string }[] {
  const out: { place: string; scene: string; title: string }[] = [];
  for (const [place, data] of Object.entries(content.places))
    for (const scene of Object.values(data.scenes))
      if (sceneSeenOn(world, place, scene.id) !== null)
        out.push({ place, scene: scene.id, title: scene.title });
  return out;
}

export interface GlanceTarget {
  readonly quest: string;
  readonly step: string;
  readonly objective: string;
  /** Ce qui est visé: un point de la carte ou un habitant, avec sa position actuelle (m). */
  readonly target:
    | { readonly kind: 'point'; readonly id: string; readonly x: number; readonly y: number }
    | { readonly kind: 'villager'; readonly id: string; readonly x: number; readonly y: number };
  /** Où est vraiment le but, sans passer par une porte: ce que montre une carte. */
  readonly goal: { readonly x: number; readonly y: number };
}

/**
 * Où pointe le coup d'œil de ce joueur: l'étape ouverte de sa suite suivie qui a un repère, dans
 * le lieu où l'on joue. `null`: rien à montrer (aucune suite suivie, autre lieu, pas de repère).
 */
export function glanceTarget(
  world: ReadonlyWorld,
  content: Content,
  player: PlayerIndex,
): GlanceTarget | null {
  const quest = world.common.story?.tracked[player] ?? null;
  if (quest === null) return null;
  const state = world.progress.quests[quest];
  const found = findQuest(content, quest);
  if (state === undefined || state.done || found === null) return null;
  if (found.place !== world.common.place) return null;
  const feast = feastSteps(world, content, found.line, found.place);
  if (feast.kind === 'resting') return null;
  const place = content.places[found.place];
  if (place === undefined) return null;
  const steps = feast.kind === 'open' ? feast.steps : activeSteps(found.line, state.passed ?? []);
  for (const step of steps) {
    const t = currentTarget(world, content, player, step);
    if (t === null) continue;
    const head = {
      quest,
      step: step.id,
      objective: objectiveText(
        world,
        content,
        player,
        currentObjective(world, content, player, step),
        found.place,
      ),
    };
    // Le but est dans une autre pièce (un commerçant derrière son comptoir): le repère mène à la
    // porte à prendre, pas à travers les murs.
    const me = world.players[player].body;
    const via = (x: number, y: number): { x: number; y: number } => {
      // Par une porte qui s'ouvre; à défaut, devant celle qui est fermée.
      const shut = closedWays({ world, content }, place);
      const hop = (doorChain(place, me.x, me.y, x, y, shut) ??
        doorChain(place, me.x, me.y, x, y))?.[0];
      return hop === undefined ? { x, y } : { x: hop.fromX, y: hop.fromY };
    };
    if ('point' in t) {
      const point = place.map.points[t.point];
      if (point !== undefined)
        return {
          ...head,
          target: { kind: 'point', id: t.point, ...via(point.x, point.y) },
          goal: { x: point.x, y: point.y },
        };
    } else {
      const state = world.places[found.place]?.villagers[t.villager];
      // Rentré chez lui (la nuit): le repère montre sa porte, pas le corps rangé hors de la carte.
      const life = place.villagers.find((v) => v.id === t.villager)?.life;
      const home =
        state?.life?.presence === 'inside' && life !== undefined
          ? indoorsOf(life, state.life.entry)
          : null;
      const step = home === null ? null : doorstepOf(place, home);
      const body = step ?? state?.body;
      if (body !== undefined)
        return {
          ...head,
          target: { kind: 'villager', id: t.villager, ...via(body.x, body.y) },
          goal: { x: body.x, y: body.y },
        };
    }
  }
  return null;
}

/**
 * Rappel d'une décision à deux encore ouverte (HUD et carnet), pour ce joueur. Tout se lit dans les
 * données: le titre de la suite nomme la décision; l'habitant et les mots du choix sont ceux du
 * dialogue qui l'offre (option qui porte l'effet `choose`).
 */
export interface DecisionReminder {
  readonly quest: string;
  readonly decision: string;
  /** Titre de la suite (la décision nommée). */
  readonly title: string;
  /** `waiting`: un seul a choisi; `split`: deux avis différents. */
  readonly state: 'waiting' | 'split';
  /** À qui le dire (identifiant et nom), `null`: aucun dialogue du lieu ne l'offre. */
  readonly villager: { readonly id: string; readonly name: string } | null;
  /** Les mots du choix de ce joueur et de l'autre, accordés; `null`: pas encore choisi. */
  readonly mine: string | null;
  readonly theirs: string | null;
}

/** Les mots d'une option, à citer: sans les guillemets qui l'entourent toute, ni point final. */
function choiceWords(text: string): string {
  const whole = /^«\s*([^«»]*?)\s*»$/u.exec(text)?.[1] ?? text;
  return whole.replace(/[.!]+$/u, '');
}

/** Le dialogue qui offre cette option de la décision, et les mots de l'option (sans point final). */
export function decisionOffer(
  place: PlaceContent,
  decision: string,
  option: string | null,
): { villager: string; text: string | null } | null {
  let first: { villager: string; text: string | null } | null = null;
  for (const dialogue of place.dialogues)
    for (const node of Object.values(dialogue.nodes)) {
      if (node.kind !== 'choice') continue;
      for (const o of node.options)
        for (const effect of o.effects) {
          if (effect.type !== 'choose' || effect.decision !== decision) continue;
          if (effect.option === option)
            return { villager: dialogue.villager, text: choiceWords(o.text) };
          first ??= { villager: dialogue.villager, text: null };
        }
    }
  return first;
}

/** Les décisions à deux ouvertes (étape en cours, pas encore prise) où l'un au moins a choisi. */
export function decisionReminders(
  world: ReadonlyWorld,
  content: Content,
  player: PlayerIndex,
): DecisionReminder[] {
  const out: DecisionReminder[] = [];
  const other: PlayerIndex = player === 0 ? 1 : 0;
  for (const [quest, progress] of Object.entries(world.progress.quests)) {
    if (progress.done) continue;
    const found = findQuest(content, quest);
    const place = found === null ? undefined : content.places[found.place];
    if (found === null || place === undefined) continue;
    // La fête est passée: l'habitant n'écoute plus ce choix avant la prochaine.
    const feast = feastSteps(world, content, found.line, found.place);
    if (feast.kind === 'resting') continue;
    const steps =
      feast.kind === 'open' ? feast.steps : activeSteps(found.line, progress.passed ?? []);
    for (const step of steps) {
      const decision = step.decision?.id;
      if (decision === undefined) continue;
      const state = decisionState(world, decision);
      if (state !== 'waiting' && state !== 'split') continue;
      const words = (who: PlayerIndex): string | null => {
        const choice = choiceOf(world, decision, who);
        const text = choice === null ? null : decisionOffer(place, decision, choice)?.text;
        return text === null || text === undefined ? choice : agreeFor(world, player, text);
      };
      const offer = decisionOffer(place, decision, null);
      const def = offer === null ? undefined : place.villagers.find((v) => v.id === offer.villager);
      out.push({
        quest,
        decision,
        title: found.line.title,
        state,
        villager: def === undefined ? null : { id: def.id, name: def.name },
        mine: words(player),
        theirs: words(other),
      });
    }
  }
  return out;
}

export interface ChapterEndView {
  readonly id: string;
  readonly title: string;
  /** Lignes accordées pour le joueur qui lit. */
  readonly lines: readonly string[];
  /** Ce joueur l'a déjà fermé (il attend l'autre). */
  readonly closed: boolean;
}

/** L'écran de fin de chapitre décrit par un effet `travel_to` du lieu, ou `null`. */
export function findChapterEnd(content: Content, place: string, id: string): ChapterEndDef | null {
  const data = content.places[place];
  if (data === undefined) return null;
  const effects: StepEffect[] = [];
  for (const line of Object.values(data.quests))
    for (const chapter of line.chapters)
      for (const step of chapter.steps) effects.push(...step.onStart, ...step.onDone);
  for (const scene of Object.values(data.scenes))
    for (const beat of scene.beats) if (beat.do === 'effects') effects.push(...beat.effects);
  for (const effect of effects)
    if (effect.type === 'travel_to' && effect.ending?.id === id) return effect.ending;
  return null;
}

/** Ce que l'écran de fin de chapitre affiche à ce joueur, `null`: aucun (ou déjà fermé par les deux). */
export function chapterEndView(
  world: ReadonlyWorld,
  content: Content,
  player: PlayerIndex,
): ChapterEndView | null {
  const ending = world.common.story?.ending;
  if (ending === undefined) return null;
  const def = findChapterEnd(content, ending.place, ending.id);
  if (def === null) return null;
  return {
    id: def.id,
    title: def.title,
    lines: def.lines.map((line) => agreeFor(world, player, line)),
    closed: ending.closed[player],
  };
}
