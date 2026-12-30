/**
 * Ce que chaque machine affiche d'une scène en cours (lot L7 pour la bulle et la consigne, L4
 * pour la caméra suggérée et le fondu). Fonction pure sur l'état reçu: l'invité la lit comme l'hôte.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type {
  BeatDef,
  Focus,
  GestureDef,
  GestureRun,
  SceneDef,
  Role,
  SceneRun,
} from '../../donnees/schemas/scene';
import { SIM_DT } from '../noyau/constantes';
import type { DeepReadonly, ReadonlyWorld } from '../../etat/monde';
import { agreeFor } from '../dialogues/accords';
import { audienceOf, playerOfRole } from './roles';

export type SceneBeatView =
  | {
      readonly kind: 'say';
      /** Habitant, `a`/`b` (personnage d'un joueur, voir `speakerPlayer`) ou `narrator`. */
      readonly speaker: string;
      readonly speakerPlayer: PlayerIndex | null;
      readonly text: string;
      readonly emote: Extract<BeatDef, { do: 'say' }>['emote'];
      readonly sound: string | null;
      /** La réplique s'adresse à ce joueur (sinon: il voit seulement que l'autre lit). */
      readonly mine: boolean;
      readonly read: boolean;
    }
  | {
      readonly kind: 'await';
      /**
       * Consignes de ce joueur (son rôle, ou `any`), et si elles sont faites. `gesture`: le geste
       * demandé, son avancement (0 à 1: maintien ou station écoulés, appui fait) et si la touche
       * est tenue ou le point atteint; `null`: pas de geste.
       */
      readonly hints: readonly {
        readonly text: string;
        readonly done: boolean;
        readonly gesture: {
          readonly type: GestureDef['type'];
          readonly progress: number;
          readonly down: boolean;
        } | null;
      }[];
      /** Les gestes doivent réussir ensemble, à ce délai près (s); `null`: chacun à son tour. */
      readonly together: number | null;
      /** Ce que ce joueur voit après une mauvaise option (`choose`), `null`: rien. */
      readonly note: string | null;
    }
  | { readonly kind: 'other' };

export interface SceneView {
  readonly scene: string;
  readonly title: string;
  readonly role: Role | null;
  readonly roleName: string | null;
  readonly beat: SceneBeatView;
  /** Caméra suggérée tant qu'elle dure, `null`: libre. */
  readonly camera: {
    readonly x: number;
    readonly y: number;
    readonly key: string;
    /** L'habitant filmé, là où il est; `null`: la scène montre un lieu ou un objet. */
    readonly person: { readonly x: number; readonly y: number } | null;
    /** L'objet montré, qui reste plein; `null`: aucun, ou un geste est demandé. */
    readonly shows: string | null;
    /** Cadrage du plan (lacet en degrés, largeur en m); `null`: celui du joueur. */
    readonly view: { readonly yaw: number; readonly width: number } | null;
  } | null;
  readonly fade: 'black' | 'clear';
}

function focusAt(
  world: ReadonlyWorld,
  content: Content,
  place: string,
  focus: Focus,
): { x: number; y: number } | null {
  if ('point' in focus) return content.places[place]?.map.points[focus.point] ?? null;
  const body = world.places[place]?.villagers[focus.villager]?.body;
  return body === undefined ? null : { x: body.x, y: body.y };
}

/** Le dernier temps `camera` joué: son cadrage se lit dans les données, pas dans l'état. */
function shotOf(
  def: SceneDef,
  beat: number,
): Extract<SceneDef['beats'][number], { do: 'camera' }> | null {
  for (let i = Math.min(beat, def.beats.length - 1); i >= 0; i--) {
    const at = def.beats[i];
    if (at?.do === 'camera') return at;
  }
  return null;
}

function gestureView(
  world: ReadonlyWorld,
  gesture: GestureDef | undefined,
  run: GestureRun | undefined,
): { type: GestureDef['type']; progress: number; down: boolean } | null {
  if (gesture === undefined) return null;
  if (gesture.type === 'choose') return { type: 'choose', progress: 0, down: false };
  const since = run?.since ?? null;
  const down = run?.down ?? false;
  if (since === null) return { type: gesture.type, progress: 0, down };
  if (gesture.type === 'press') return { type: gesture.type, progress: 1, down };
  const elapsed = (world.tick - since) * SIM_DT;
  const progress = gesture.seconds <= 0 ? 1 : Math.min(1, elapsed / gesture.seconds);
  return { type: gesture.type, progress, down };
}

/** Ce que la dernière erreur montre à ce rôle: la sienne d'abord, sinon ce qu'il voit de celle de l'autre. */
function noteOf(
  run: DeepReadonly<SceneRun>,
  beat: Extract<BeatDef, { do: 'await' }>,
  role: Role | null,
  agree: (text: string) => string,
): string | null {
  if (role === null) return null;
  const mine = [...beat.parts.entries()].filter(([, part]) => part.role === role);
  const others = [...beat.parts.entries()].filter(([, part]) => part.role !== role);
  for (const [i, { gesture }] of [...mine, ...others]) {
    const tried = run.gestures?.[i === 0 ? 0 : 1].tried;
    if (gesture?.type !== 'choose' || tried === undefined || tried === gesture.answer) continue;
    const says = gesture.options[tried]?.says;
    if (says !== undefined) return agree(says[role]);
  }
  return null;
}

export function sceneView(
  world: ReadonlyWorld,
  content: Content,
  player: PlayerIndex,
): SceneView | null {
  const run = world.common.story?.scene ?? null;
  if (run === null) return null;
  const def = content.places[run.place]?.scenes[run.id];
  const beat = def?.beats[run.beat];
  if (def === undefined || beat === undefined) return null;
  const role: Role | null = def.roles === null ? null : run.roleA === player ? 'a' : 'b';
  let view: SceneBeatView = { kind: 'other' };
  if (beat.do === 'say') {
    view = {
      kind: 'say',
      speaker: beat.who,
      speakerPlayer: beat.who === 'a' || beat.who === 'b' ? playerOfRole(run, beat.who) : null,
      text: agreeFor(world, player, beat.text),
      emote: beat.emote,
      sound: beat.sound,
      mine: audienceOf(run, beat.to).includes(player),
      read: run.read[player],
    };
  } else if (beat.do === 'await') {
    view = {
      kind: 'await',
      hints: beat.parts.flatMap((part, i) =>
        part.role === 'any' || part.role === role
          ? [
              {
                text: agreeFor(world, player, part.hint),
                done: run.parts[i] === true,
                gesture: gestureView(world, part.gesture, run.gestures?.[i === 0 ? 0 : 1]),
              },
            ]
          : [],
      ),
      together: beat.together ?? null,
      note: noteOf(run, beat, role, (text) => agreeFor(world, player, text)),
    };
  }
  const wanted =
    run.camera !== null && run.camera.until > (run.heldAt ?? world.tick) ? run.camera : null;
  const at = wanted === null ? null : focusAt(world, content, run.place, wanted.focus);
  // La clé est le temps `camera` lui-même: qui l'a refusé (il marche) accepte le suivant, et la
  // durée du plan peut se décaler (un joueur au noir) sans qu'il revienne.
  const shot = shotOf(def, run.beat);
  const camera =
    wanted === null || at === null
      ? null
      : {
          x: at.x + (shot?.offset?.x ?? 0),
          y: at.y + (shot?.offset?.y ?? 0),
          key: `${def.id}:${String(shot === null ? -1 : def.beats.indexOf(shot))}`,
          person: 'villager' in wanted.focus ? at : null,
          shows: beat.do === 'await' ? null : (shot?.shows ?? null),
          view: shot?.view ?? null,
        };
  return {
    scene: def.id,
    title: def.title,
    role,
    roleName: def.roles === null || role === null ? null : def.roles[role],
    beat: view,
    camera,
    fade: run.fade,
  };
}
