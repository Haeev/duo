/**
 * Modèles de vue purs de l'histoire à l'écran: fin de chapitre et consignes des scènes à deux.
 * Ils lisent `chapterEndView` et `sceneView` (une machine comme l'autre) et ne dessinent rien.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { BeatDef, GestureDef } from '../../donnees/schemas/scene';
import type { ReadonlyWorld } from '../../etat/monde';
import { chapterEndView } from '../../simulation/quetes/lecture';
import { doorChain } from '../../simulation/lieux/traversee';
import { STORY } from '../../simulation/quetes/reglages';
import { lookRevealed } from '../../simulation/regles/apparence';
import { gestureSpot, lastCall, type LastCall } from '../../simulation/scenes/attente';
import { sceneView } from '../../simulation/scenes/lecture';
import { moodOfEmote, type PortraitMood } from '../portrait';
import { fill } from '../textes';
import { returnOf, returnText, type SceneReturn } from '../../simulation/quetes/retour';
import { HISTOIRE_TEXTS } from './textes';

function otherOf(player: PlayerIndex): PlayerIndex {
  return player === 0 ? 1 : 0;
}

// ---------- Fin de chapitre ----------

export interface ChapterEndModel {
  readonly id: string;
  readonly title: string;
  readonly lines: readonly string[];
  /** Ce joueur a fermé l'écran: il attend l'autre. */
  readonly closed: boolean;
  /** L'autre joueur l'a déjà fermé: la suite n'attend que toi. */
  readonly otherClosed: boolean;
}

export function chapterEndModel(
  world: ReadonlyWorld,
  content: Content,
  player: PlayerIndex,
): ChapterEndModel | null {
  const view = chapterEndView(world, content, player);
  if (view === null) return null;
  return {
    id: view.id,
    title: view.title,
    lines: view.lines,
    closed: view.closed,
    otherClosed: world.common.story?.ending?.closed[otherOf(player)] ?? false,
  };
}

// ---------- Gestes des scènes à deux ----------

export type RowState = 'idle' | 'active' | 'done';

export interface GestureModel {
  readonly type: GestureDef['type'];
  /** Avancement lu dans l'état (0 à 1), sans l'écho local de la touche. */
  readonly progress: number;
  /** Touche tenue, ou joueur arrivé au point. */
  readonly down: boolean;
  /** Durée demandée (s) pour `hold` et `stand`, `null` pour `press`. */
  readonly seconds: number | null;
  /**
   * Le point où faire ce geste (ou la porte à prendre pour y aller), son rayon et la distance du
   * joueur (m); `null`: il se fait n'importe où.
   */
  readonly target: {
    readonly x: number;
    readonly y: number;
    readonly radius: number;
    readonly distance: number;
    /** La porte à prendre d'abord, quand le vrai but est dans une autre pièce: laquelle. */
    readonly door?: string;
  } | null;
  /** `choose`: les options, dans l'ordre des touches 1 à 4; vide chez l'autre joueur, une fois trouvé, et ailleurs. */
  readonly options: readonly string[];
}

export interface SceneRowModel {
  readonly who: 'me' | 'other';
  readonly player: PlayerIndex;
  readonly name: string;
  /** Consigne en une phrase (accordée au genre du joueur qui lit). */
  readonly text: string;
  readonly done: boolean;
  readonly state: RowState;
  readonly gesture: GestureModel | null;
  /** Où se rendre, geste ou simple rendez-vous; `null`: n'importe où. */
  readonly way: GestureModel['target'];
}

export interface SceneCardModel {
  readonly scene: string;
  /** Indice du temps en cours: change quand une nouvelle attente commence. */
  readonly beat: number;
  readonly roleName: string | null;
  /** Les consignes de ce joueur d'abord, puis celles de l'autre. */
  readonly rows: readonly SceneRowModel[];
  /** Délai de simultanéité (s) des gestes, `null`: chacun à son tour. */
  readonly together: number | null;
  readonly hasGesture: boolean;
  /** Gestes ensemble: tous sont tenus ou réussis en même temps, maintenant. */
  readonly ensemble: boolean;
  /** Toutes les consignes sont faites. */
  readonly allDone: boolean;
  /** Ce que ce joueur vient de voir après une mauvaise option, `null`: rien. */
  readonly note: string | null;
}

/** Où une consigne envoie son joueur. */
interface MeetingPoint {
  readonly point: string;
  readonly radius: number;
}

/** Devant une porte à prendre, on y est à moins de cela (m). */
const DOOR_RADIUS = 0.5;

/** Le chemin vers un rendez-vous: le point même, ou la porte à prendre s'il est dans une autre pièce. */
function wayTo(
  content: Content,
  placeId: string,
  meeting: MeetingPoint,
  body: { readonly x: number; readonly y: number },
): GestureModel['target'] {
  const place = content.places[placeId];
  const at = place?.map.points[meeting.point];
  if (place === undefined || at === undefined) return null;
  const hop = doorChain(place, body.x, body.y, at.x, at.y)?.[0];
  const x = hop?.fromX ?? at.x;
  const y = hop?.fromY ?? at.y;
  const radius = hop === undefined ? meeting.radius : DOOR_RADIUS;
  const distance = Math.hypot(body.x - x, body.y - y);
  return {
    x,
    y,
    radius,
    distance,
    ...(hop === undefined ? {} : { door: `${String(x)};${String(y)}` }),
  };
}

/** Les parties d'une attente qui visent ce joueur, dans l'ordre où `sceneView` les liste. */
function partsOf(
  world: ReadonlyWorld,
  content: Content,
  player: PlayerIndex,
): { readonly gesture: GestureDef | null; readonly reach: MeetingPoint | null }[] {
  const run = world.common.story?.scene ?? null;
  if (run === null) return [];
  const def = content.places[run.place]?.scenes[run.id];
  const beat = def?.beats[run.beat];
  if (def === undefined || beat?.do !== 'await') return [];
  const role = def.roles === null ? null : run.roleA === player ? 'a' : 'b';
  return beat.parts
    .filter((part) => part.role === 'any' || part.role === role)
    .map((part) => {
      const gesture = part.gesture ?? null;
      const reach = part.done.find((c) => c.type === 'reach');
      const at =
        gesture?.type === 'stand'
          ? gesture
          : (reach ??
            // Un geste sans lieu se fait là où se joue la scène: qui s'en éloigne voit où revenir.
            (gesture?.type === 'hold' || gesture?.type === 'press'
              ? (gestureSpot({ world, content }, run, part.role, player) ?? undefined)
              : undefined));
      return {
        gesture,
        reach:
          at === undefined ? null : { point: at.point, radius: at.radius ?? STORY.reachRadius },
      };
    });
}

function rowsFor(
  world: ReadonlyWorld,
  content: Content,
  player: PlayerIndex,
  who: 'me' | 'other',
): SceneRowModel[] {
  const view = sceneView(world, content, player);
  if (view?.beat.kind !== 'await') return [];
  const defs = partsOf(world, content, player);
  const run = world.common.story?.scene ?? null;
  const name = world.players[player].name;
  return view.beat.hints.map((hint, i) => {
    const def = defs[i]?.gesture ?? null;
    let gesture: GestureModel | null = null;
    const reach = defs[i]?.reach ?? null;
    const target =
      reach === null || run === null
        ? null
        : wayTo(content, run.place, reach, world.players[player].body);
    if (hint.gesture !== null) {
      gesture = {
        type: hint.gesture.type,
        progress: hint.gesture.progress,
        down: hint.gesture.down,
        seconds: def?.type === 'hold' || def?.type === 'stand' ? def.seconds : null,
        target,
        options:
          def?.type === 'choose' && who === 'me' && !hint.done
            ? def.options.map((option) => option.label)
            : [],
      };
    }
    const active = gesture !== null && (gesture.down || gesture.progress > 0);
    return {
      who,
      player,
      name,
      text: hint.text,
      done: hint.done,
      state: hint.done ? 'done' : active ? 'active' : 'idle',
      gesture,
      way: target,
    };
  });
}

/** Laquelle des fins d'un dernier appel vaut pour ce retour. */
export function againKey(back: SceneReturn | null): 'same' | 'opening' | 'none' {
  if (back === null) return 'none';
  return back.opens ? 'opening' : 'same';
}

/** La phrase du dernier appel; `marked`: un point est marqué au sol pour ce joueur. */
function callText({ ask, both }: LastCall, marked: boolean): string {
  const texts = HISTOIRE_TEXTS.scene.lastCall;
  const count = both ? 'both' : 'alone';
  if (ask === 'call' || ask === 'wait') return texts[ask];
  if (ask === 'finish') return texts.finish[count];
  if (ask === 'go') return texts.go[marked ? 'marked' : 'plain'];
  return (marked ? texts.back : texts.backPlain)[count];
}

/**
 * Ce qu'une attente de scène demande à ce joueur et à l'autre. `null`: pas d'attente en cours.
 * Une consigne commune aux deux rôles (`any`) n'apparaît qu'une fois.
 */
export function sceneCardModel(
  world: ReadonlyWorld,
  content: Content,
  me: PlayerIndex,
): SceneCardModel | null {
  const view = sceneView(world, content, me);
  const run = world.common.story?.scene ?? null;
  if (view === null || run === null || view.beat.kind !== 'await') return null;
  const mine = rowsFor(world, content, me, 'me');
  const theirs = rowsFor(world, content, otherOf(me), 'other').filter(
    (row) => !mine.some((m) => m.text === row.text && m.gesture === null && row.gesture === null),
  );
  const rows = [...mine, ...theirs];
  const gestures = rows.filter((row) => row.gesture !== null);
  const together = view.beat.together;
  const def = content.places[run.place]?.scenes[run.id];
  // Le repère au sol ne se dessine que pour un geste à faire quelque part.
  const marked = mine.some((row) => row.gesture !== null && row.gesture.target !== null);
  const late = def === undefined ? null : lastCall({ world, content }, def, run, me);
  const back = late === null ? null : returnOf(content, run.place, run.id, world.common.day, world);
  const texts = HISTOIRE_TEXTS.scene;
  return {
    scene: view.scene,
    beat: run.beat,
    roleName: view.roleName,
    rows,
    together,
    hasGesture: gestures.length > 0,
    ensemble:
      together !== null &&
      gestures.length >= 2 &&
      gestures.every((row) => row.done || row.gesture?.down === true),
    note:
      late === null
        ? view.beat.note
        : fill(callText(late, marked) + texts.again[againKey(back)], {
            nom: world.players[otherOf(me)].name,
            retour: back === null ? '' : returnText(back),
          }),
    allDone: rows.length > 0 && rows.every((row) => row.done),
  };
}

// ---------- Répliques des scènes ----------

/** Qui parle: un habitant (portrait et nom), le personnage d'un joueur, ou la voix du récit. */
export type SceneSpeakerModel =
  | { readonly kind: 'villager'; readonly id: string; readonly name: string }
  | {
      readonly kind: 'player';
      readonly player: PlayerIndex;
      readonly name: string;
      /** C'est le personnage de ce joueur. */
      readonly me: boolean;
      /** Son apparence n'est pas encore révélée: portrait en silhouette. */
      readonly hidden: boolean;
    }
  | { readonly kind: 'narrator' };

/** Pour qui est la réplique, vu de ce joueur: les deux, lui seul, ou l'autre seul. */
export type SceneAudience = 'both' | 'me' | 'other';

export interface SceneLineModel {
  readonly speaker: SceneSpeakerModel;
  /** Texte accordé au joueur qui lit (vide quand la réplique ne s'adresse qu'à l'autre). */
  readonly text: string;
  /** Expression du portrait, d'après l'émotion de la réplique. */
  readonly mood: PortraitMood;
  /** Signe au-dessus du portrait (surprise, question), `null`: aucun. */
  readonly mark: '!' | '?' | null;
  /** Onomatopée affichée en bulle, `null`: aucune. */
  readonly sound: string | null;
  readonly audience: SceneAudience;
  readonly readByMe: boolean;
  readonly readByOther: boolean;
}

export interface SceneScreenModel {
  readonly scene: string;
  readonly title: string;
  /** Indice du temps en cours: une nouvelle réplique repart de zéro (écriture, garde, envoi). */
  readonly beat: number;
  readonly kind: 'say' | 'await' | 'other';
  readonly line: SceneLineModel | null;
  readonly otherName: string;
  readonly fade: 'black' | 'clear';
  /** Durée du fondu en cours (s), `null`: le temps en cours n'est pas un fondu. */
  readonly fadeSeconds: number | null;
}

type Emote = Extract<BeatDef, { do: 'say' }>['emote'];

function markOf(emote: Emote): SceneLineModel['mark'] {
  if (emote === 'question') return '?';
  if (emote === 'surprise' || emote === 'idea' || emote === 'anger') return '!';
  return null;
}

/** Nom affiché d'un habitant: sa fiche, dans n'importe quel lieu (comme le dialogue). */
export function villagerName(content: Content, id: string): string {
  for (const place of Object.values(content.places)) {
    const def = place.villagers.find((v) => v.id === id);
    if (def !== undefined) return def.name;
  }
  return id;
}

/**
 * Ce qu'une scène en cours montre à ce joueur: la réplique (qui parle, pour qui, qui l'a lue),
 * le fondu et le titre. `null`: pas de scène. Lit `sceneView` pour les deux joueurs: la réplique
 * est accordée au lecteur, et l'on sait si elle s'adresse aussi à l'autre.
 */
export function sceneScreenModel(
  world: ReadonlyWorld,
  content: Content,
  me: PlayerIndex,
): SceneScreenModel | null {
  const view = sceneView(world, content, me);
  const run = world.common.story?.scene ?? null;
  if (view === null || run === null) return null;
  const other = otherOf(me);
  const theirs = sceneView(world, content, other);
  const def = content.places[run.place]?.scenes[run.id]?.beats[run.beat];
  let line: SceneLineModel | null = null;
  if (view.beat.kind === 'say') {
    const beat = view.beat;
    const otherToo = theirs?.beat.kind === 'say' && theirs.beat.mine;
    const audience: SceneAudience = beat.mine ? (otherToo ? 'both' : 'me') : 'other';
    let speaker: SceneSpeakerModel;
    if (beat.speaker === 'narrator') speaker = { kind: 'narrator' };
    else if (beat.speakerPlayer !== null)
      speaker = {
        kind: 'player',
        player: beat.speakerPlayer,
        name: world.players[beat.speakerPlayer].name,
        me: beat.speakerPlayer === me,
        hidden: !lookRevealed(world, beat.speakerPlayer),
      };
    else
      speaker = { kind: 'villager', id: beat.speaker, name: villagerName(content, beat.speaker) };
    line = {
      speaker,
      text: beat.mine ? beat.text : '',
      mood: moodOfEmote(beat.emote),
      mark: markOf(beat.emote),
      sound: beat.sound,
      audience,
      readByMe: run.read[me],
      readByOther: run.read[other],
    };
  }
  return {
    scene: view.scene,
    title: view.title,
    beat: run.beat,
    kind: view.beat.kind,
    line,
    otherName: world.players[other].name,
    fade: view.fade,
    fadeSeconds: def?.do === 'fade' ? def.seconds : null,
  };
}
