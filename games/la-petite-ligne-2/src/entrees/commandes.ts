/**
 * Du clavier vers la simulation: les commandes tenues du pas (`StepInput`, déplacement déjà
 * tourné par la caméra, dans le repère du monde) et les intentions ponctuelles. Les touches sont
 * des actions du manifeste, lues par position (`KeyboardEvent.code`) par le SDK: Z, Q, S, D d'un
 * clavier AZERTY sont `KeyW`, `KeyA`, `KeyS`, `KeyD`. Le déplacement est au clavier seul.
 */
import type { Input } from '@duo/sdk';
import type { GameAction } from '../actions';
import type { CameraInput } from '../rendu/camera';
import type { PlayerIndex } from '../donnees/schemas/communs';
import type { ReadonlyWorld } from '../etat/monde';
import type { GameView } from '../session';
import type { StepInput } from '../simulation/noyau/entrees';
import { choiceTakesKeys, gestureAsked } from '../simulation/scenes/attente';
import { postOf, serviceOf } from '../simulation/service/lecture';
import { riddenBy } from '../simulation/vehicules/places';
import type { ShownTarget } from './cible-montree';
import type { PressJournal } from './journal-des-touches';
import { INPUT_TUNING, type InputTuning } from './reglages';
import {
  type Allowed,
  DarkPresses,
  handKeyOf,
  slotAfter,
  type HandKey,
  type HeldKey,
  type Played,
} from './retenue-au-noir';

/** Ce que les commandes demandent au rendu 3D: la caméra et le repère de l'écran. */
export interface ControlsCamera {
  pushCameraInput(input: CameraInput): void;
  /** Déplacement relatif à l'écran (`right`, `up` de -1 à 1) vers le repère de la carte. */
  moveToWorld(right: number, up: number): { x: number; y: number };
}

export interface ControlsOptions {
  readonly input: Pick<Input<GameAction>, 'isDown' | 'wasPressed' | 'pointer'>;
  readonly view: GameView;
  /**
   * Lacet affiché de la caméra, en radians (fourni par le rendu, lot L4). 0: le haut de l'écran
   * regarde le nord de la carte (y décroissant) et la droite l'est. Positif: la vue a tourné vers
   * l'est (sens horaire vu du dessus), donc à PI/2 le haut de l'écran regarde l'est.
   */
  readonly cameraYaw?: () => number;
  /** Rendu 3D: s'il est là, il reçoit les commandes de caméra et donne le repère de l'écran. */
  readonly camera?: ControlsCamera | null;
  /**
   * Un écran de l'interface (dialogue, carnet, rangement) a pris le clavier: ni déplacement, ni
   * action, ni caméra ne partent à la simulation tant que c'est vrai.
   */
  readonly captured?: () => boolean;
  /**
   * L'image de cette machine est au noir: rien ne part. L'action et les touches de la barre (1 à 5,
   * suivante, ranger) données au noir sont retenues dans l'ordre (`retenue-au-noir.ts`). Chacune ne
   * part qu'à pleine lumière (`lit`), si elle a moins de `veiledActMs` (et de `veiledRealMs`), si la partie en
   * est au même endroit, et jamais pour ce que le joueur n'a pas pu lire (`blindAct`). La première
   * touche d'après compte tout de suite (aucun écran ne vient de se fermer).
   */
  readonly veiled?: () => boolean;
  /** L'image est éclairée à plein (le fondu est fini); absent: dès qu'elle n'est plus au noir. */
  readonly lit?: () => boolean;
  /**
   * Ce que l'écran montre comme cible (`cible-montree.ts`), lu à chaque pas: l'appui la nomme, avec ce
   * que la bulle en proposait, ou dit qu'il n'y en avait pas (`target` nul).
   * Absent: l'hôte juge l'appui sur ce que le joueur vise chez lui.
   */
  readonly shownTarget?: ShownTarget;
  /** Les appuis dans l'ordre et à leur heure (`journal-des-touches.ts`); absent: ceux du pas. */
  readonly journal?: PressJournal;
  /** Un appui gardé pendant le verrou est perdu, parce que la bulle a changé: l'écran le montre. */
  readonly onLost?: () => void;
  /** Horloge en temps réel, en millisecondes (essais). */
  readonly now?: () => number;
  readonly tuning?: InputTuning;
}

export interface Controls {
  /** À appeler une fois par pas de simulation: envoie les intentions, renvoie les commandes tenues. */
  step(): StepInput;
  /** Pause, reprise, fenêtre quittée: l'appui retenu au noir est oublié. */
  readonly forget: () => void;
  /** Au noir: une touche retenue partirait si l'image revenait maintenant. À dire au joueur. */
  readonly kept: () => boolean;
}

/** Au-delà (ms), l'écart entre deux pas est une image figée, pas de l'attente. */
const FROZEN_IMAGE_MS = 250;

const SLOTS: readonly GameAction[] = ['slot-1', 'slot-2', 'slot-3', 'slot-4', 'slot-5'];

/**
 * Tourne la commande du joueur (avant ou arrière, droite ou gauche, à l'écran) dans le repère du
 * monde (x vers l'est, y vers le sud) selon le lacet de la caméra. Vecteur unitaire, ou nul.
 */
export function worldMove(
  forward: number,
  side: number,
  yaw: number,
  out: { moveX: number; moveY: number },
): void {
  const length = Math.hypot(forward, side);
  if (length === 0) {
    out.moveX = 0;
    out.moveY = 0;
    return;
  }
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  // Avant: (sin, -cos). Droite: (cos, sin).
  out.moveX = (forward * sin + side * cos) / length;
  out.moveY = (-forward * cos + side * sin) / length;
}

/** Ce joueur est-il à bord d'un tram ? */
function onTram(world: ReadonlyWorld, local: PlayerIndex): boolean {
  return (world.places[world.common.place]?.tramway?.rides[local] ?? null) !== null;
}

/** Où en est la partie: un appui retenu ne passe pas d'une phase, d'un lieu ou d'une scène à l'autre. */
function moment(world: ReadonlyWorld | null, local: PlayerIndex | null): string {
  if (world === null || local === null) return '';
  const run = world.common.story?.scene ?? null;
  const beat = run === null ? '' : `${run.id}:${String(run.beat)}`;
  return `${world.common.phase}|${world.common.place}|${String(onTram(world, local))}|${beat}`;
}

/** Un appui à l'aveugle vaudrait ici une réponse: vote du trajet, demande à bord du tram, réveil au lit, geste de scène. */
function blindAct(view: GameView, world: ReadonlyWorld | null, local: PlayerIndex | null): boolean {
  if (world === null || local === null) return false;
  return (
    world.common.phase === 'travel' ||
    onTram(world, local) ||
    view.aim(local)?.second !== undefined ||
    gestureAsked({ world, content: view.content }, local) !== null
  );
}

/** Ce joueur fait-il un geste de cuisine du service (le mini-jeu a la touche) ? */
function inServiceGesture(
  view: GameView,
  world: ReadonlyWorld | null,
  local: PlayerIndex | null,
): boolean {
  if (world === null || local === null) return false;
  return serviceOf({ content: view.content, world })?.state.work[local]?.kind === 'gesture';
}

/** Les touches de la barre enfoncées à ce pas; le SDK n'en dit ni l'ordre ni le nombre. */
function pressedHands(input: ControlsOptions['input']): HandKey[] {
  const hands: HandKey[] = SLOTS.flatMap((action, slot) =>
    input.wasPressed(action) ? [slot] : [],
  );
  if (input.wasPressed('slot-next')) hands.push('next');
  if (input.wasPressed('stow')) hands.push('stow');
  return hands;
}

export function createControls(options: ControlsOptions): Controls {
  const { input, view } = options;
  const camera = options.camera ?? null;
  let seq = 0;
  const move = { moveX: 0, moveY: 0 };
  const cameraInput = { turn: 0, zoom: 0, dragPixels: 0, wheel: 0 };
  /** Capture au pas précédent: l'appui qui referme un écran ne doit pas agir sur le monde. */
  let wasCaptured = false;
  const now = options.now ?? (() => performance.now());
  const tuning = options.tuning ?? INPUT_TUNING;
  // Après la fermeture d'un écran, l'action reste verrouillée jusqu'à ce que la touche soit
  // relâchée et que le délai en temps réel soit passé: un Espace tardif ne rouvre pas la conversation.
  let actLocked = false;
  let unlockAt = 0;
  // Après un geste de service, on enchaîne: un appui neuf pendant ce verrou attend sa fin. On garde où
  // en était la partie et ce que montrait la bulle: si l'un change, il s'oublie. Celui qui a fini le
  // geste, lui, n'agit jamais.
  let gestureSeenAt = -Infinity;
  let afterGesture = false;
  let waiting: string | null = null;
  /**
   * Le noir vécu (ms): l'âge d'un appui se compte dessus. Ni une image figée par le chargement, ni le
   * fondu qui suit ne le périment, tant que la lumière vient moins de `veiledRealMs` après l'appui.
   */
  let darkMs = 0;
  let livedMs = 0;
  let lastStep = now();
  /** Ce qui a été donné au noir, jusqu'à la pleine lumière. */
  const held = new DarkPresses({
    darkMs: tuning.veiledActMs ?? 0,
    realMs: tuning.veiledRealMs ?? Infinity,
    waitMs: tuning.veiledActMs ?? 0,
  });
  /** Les appuis pas encore lus ne comptent plus: pause, fenêtre quittée, écran de chargement. */
  let deaf = false;
  let kept = false;
  /** L'appui que la scène demandait au pas précédent (scène et temps), `null`: aucun. */
  let pressAsked: string | null = null;
  let wasDown = false;
  /** Le temps de scène que montrait le pas précédent; `null`: aucun, `undefined`: premier pas. */
  let beatShown: string | null | undefined;

  return {
    forget: () => {
      held.clear();
      waiting = null;
      deaf = true;
      kept = false;
    },
    kept: () => kept,
    step() {
      seq += 1;
      const world = view.world();
      const local = view.localIndex();
      const target = options.shownTarget?.step();
      const verb = options.shownTarget?.verb();
      const me = world === null || local === null ? null : world.players[local];

      const veiled = options.veiled?.() ?? false;
      const captured = wasCaptured || (options.captured?.() ?? false) || veiled;
      const nowCaptured = options.captured?.() ?? false;
      if (wasCaptured && !nowCaptured) {
        actLocked = true;
        unlockAt = now() + tuning.actReleaseGuardMs;
        afterGesture = now() - gestureSeenAt < tuning.actReleaseGuardMs;
      }
      if (nowCaptured) actLocked = false;
      if (nowCaptured && inServiceGesture(view, world, local)) gestureSeenAt = now();
      const screenHeld = wasCaptured;
      wasCaptured = nowCaptured;

      const forward = captured ? 0 : (input.isDown('up') ? 1 : 0) - (input.isDown('down') ? 1 : 0);
      const side = captured ? 0 : (input.isDown('right') ? 1 : 0) - (input.isDown('left') ? 1 : 0);
      if (camera === null) worldMove(forward, side, options.cameraYaw?.() ?? 0, move);
      else {
        const length = Math.hypot(forward, side);
        const world = length === 0 ? null : camera.moveToWorld(side / length, forward / length);
        move.moveX = world?.x ?? 0;
        move.moveY = world?.y ?? 0;
        // Caméra: A et E tournent (tenues), flèches haut et bas zooment, glissé au bouton droit,
        // molette. Le pointeur et la molette du SDK s'accumulent sur un pas.
        const pointer = input.pointer;
        cameraInput.turn = captured
          ? 0
          : (input.isDown('camera-right') ? 1 : 0) - (input.isDown('camera-left') ? 1 : 0);
        cameraInput.zoom = captured
          ? 0
          : (input.isDown('zoom-in') ? 1 : 0) - (input.isDown('zoom-out') ? 1 : 0);
        cameraInput.dragPixels = pointer.right && !captured ? pointer.movementX : 0;
        cameraInput.wheel = captured ? 0 : pointer.wheel;
        camera.pushCameraInput(cameraInput);
      }

      // Les appuis sont toujours lus (ils ne restent pas en attente), mais ignorés sous capture.
      const journal = options.journal?.take();
      const dropped = deaf || (seq === 1 && veiled);
      deaf = false;
      let act = input.wasPressed('act') && !dropped;
      const confirm = input.wasPressed('confirm') && !dropped;
      const read = pressedHands(input);
      /** Ce qui vient d'être tapé, dans l'ordre: le journal, sinon ce que le SDK dit du pas. */
      const typed = (journal ?? []).flatMap(({ action, at }) => {
        const key = handKeyOf(action);
        return key === null || dropped ? [] : [{ key, at }];
      });
      // Une action que le journal a écartée (le fondu d'une porte) ne compte pas non plus ici.
      if (journal !== undefined && !typed.some(({ key }) => key === 'act')) act = false;
      const ordered = typed.map(({ key }) => key).filter((key) => key !== 'act');
      const hands = dropped ? [] : ordered.length > 0 ? ordered : read;
      const lit = options.lit?.() ?? true;
      const here = moment(world, local);
      const time = now();
      const lived = Math.min(FROZEN_IMAGE_MS, time - lastStep);
      lastStep = time;
      livedMs += lived;
      if (veiled) darkMs += lived;
      // Les touches 1 à 4 répondent aussi à un choix de scène: jamais à l'aveugle.
      const choosing =
        world !== null &&
        local !== null &&
        choiceTakesKeys({ world, content: view.content }, local);
      /** Ce qui part à ce pas, dans l'ordre. */
      let played: readonly Played[] = [];
      /** La réponse donnée au choix d'une scène (0 à 3). */
      let choice: number | null = null;
      const holdTyped = (keep: (key: HeldKey) => boolean): void => {
        if (journal === undefined)
          for (const key of [...hands, ...(act ? (['act'] as const) : [])])
            if (keep(key)) held.add(key, time, darkMs, here, veiled);
        for (const { key, at } of typed) if (keep(key)) held.add(key, at, darkMs, here, veiled);
      };
      const fresh = act || hands.length > 0;
      // Une touche neuve suit celles du noir, dans la file: elle les complète. Seule une action qui ne
      // trouve qu'une action la remplace. De même, l'objet et l'action d'une seule image figée.
      const joins =
        fresh &&
        !choosing &&
        (held.has('hand') ||
          (held.has('act') && (lit || hands.length > 0)) ||
          (act && hands.length > 0));
      const bar = { selected: me?.selected ?? null, count: me?.toolbar.length ?? 0 };
      const may: Allowed = {
        hands: !choosing,
        act: () => !blindAct(view, world, local),
        target,
        tool: (slot) => {
          const item = slot === null ? undefined : me?.toolbar[slot]?.item;
          return item !== undefined && (view.content.items[item]?.tool ?? null) !== null;
        },
        busy: (me?.gesture ?? null) !== null,
      };
      kept = false;
      // Un écran qui a la touche, ou qui vient de la rendre, l'a déjà prise pour lui.
      if (nowCaptured || screenHeld) held.clear();
      else if (veiled) {
        holdTyped(() => true);
        act = false;
        kept = held.wouldPlay(time, livedMs, darkMs, here, bar, may);
      } else if (fresh && !joins) {
        held.replace(hands.length > 0);
        // En plein fondu, elle ne répond pas non plus à ce qui commence à peine à se voir.
        if (act && !lit && blindAct(view, world, local)) act = false;
        const last = hands.at(-1);
        if (choosing && typeof last === 'number') choice = lit ? last : null;
        else {
          const slot = slotAfter(hands, me?.selected ?? null, me?.toolbar.length ?? 0);
          if (slot !== undefined && (lit || !choosing)) played = [slot];
        }
      } else {
        const blind = act && !lit && blindAct(view, world, local);
        if (joins) holdTyped((key) => key !== 'act' || !blind);
        act = false;
        if (lit) {
          played = held.play(time, livedMs, darkMs, here, bar, may);
          act = played.includes('act');
        }
      }
      // Un geste demandé par une scène prend la touche: elle ne vise plus rien d'autre, le verrou
      // n'a plus de raison d'être. Tenue depuis la réplique, elle commence le maintien; un appui
      // demandé (`press`), lui, doit être neuf.
      const asked =
        captured || world === null || local === null
          ? null
          : gestureAsked({ world, content: view.content }, local);
      const run = world?.common.story?.scene ?? null;
      const press = asked === 'press' && run !== null ? `${run.id}:${String(run.beat)}` : null;
      // On arrive au rendez-vous touche déjà tenue, ou la fenêtre reprend la main sous une touche
      // restée enfoncée (elle se rabaisse sans appui): cet appui-là n'était pas pour la scène.
      const down = input.isDown('act');
      if (press !== null && down && !act && (press !== pressAsked || !wasDown)) actLocked = true;
      wasDown = down;
      // Une tape tombée au pas où le geste s'ouvre visait la réplique d'avant.
      const beatNow = run === null ? null : `${run.id}:${String(run.beat)}`;
      const early = press !== null && beatShown !== undefined && beatShown !== beatNow;
      if (early && (down || act)) actLocked = true;
      if (early) act = false;
      beatShown = beatNow;
      pressAsked = press;
      if (asked === 'hold' || (asked === 'press' && act)) actLocked = false;
      const onDuty =
        world !== null &&
        local !== null &&
        postOf({ content: view.content, world }, local) !== null;
      if (captured || asked !== null || !actLocked || !onDuty) waiting = null;
      const bubble = `${here}|${target ?? ''}|${verb ?? ''}`;
      if (actLocked) {
        const free = now() >= unlockAt;
        if (act && afterGesture && onDuty && !captured && asked === null) waiting = bubble;
        if (free && waiting !== null) {
          // Une image figée ne le joue pas en retard: il ne vaut qu'autour de la fin du verrou.
          act = waiting === bubble && now() - unlockAt < tuning.actReleaseGuardMs;
          if (waiting !== bubble) options.onLost?.();
          waiting = null;
          actLocked = false;
        } else if (free && !input.isDown('act')) actLocked = false;
        else act = false;
      }
      if (!captured) {
        // Daté du pas que l'écran montre: l'hôte juge un geste minuté (balancier) sur ce pas.
        // Prise par un geste de scène, la touche part avec les commandes du pas, sans intention.
        const sendAct = (): void => {
          if (!act || asked !== null) return;
          view.send(
            world === null
              ? { type: 'act' }
              : {
                  type: 'act',
                  tick: world.tick,
                  ...(target === undefined ? {} : { target }),
                  ...(verb === undefined ? {} : { verb }),
                },
          );
        };
        // Un choix de scène prend les touches 1 à 4, le temps de choisir.
        if (choice !== null) {
          const run = world?.common.story?.scene ?? null;
          const at = run === null ? {} : { at: { scene: run.id, beat: run.beat } };
          if (choice < 4) view.send({ type: 'scene_choose', option: choice, ...at });
        }
        // Dans l'ordre des touches: l'hôte change la main avant, ou après, l'action.
        if (!played.includes('act')) sendAct();
        for (const slot of played)
          if (slot === 'act') sendAct();
          else view.send({ type: 'select_slot', slot });
        // À bord d'un véhicule de voie, Entrée prépare ou annule une course (l'hôte décide).
        const place = world?.places[world.common.place];
        if (confirm && local !== null && place !== undefined && riddenBy(place, local) !== null)
          view.send({ type: 'race_toggle' });
      }

      return {
        seq,
        moveX: captured ? 0 : move.moveX,
        moveY: captured ? 0 : move.moveY,
        run: !captured && input.isDown('run'),
        // La touche ne part que pour un geste que l'écran demande: tenue en attendant la lecture de
        // l'autre, elle vaudrait pour un geste pas encore vu. Un appui bref dure un pas.
        act: !captured && !actLocked && (asked !== null || world === null) && (down || act),
      };
    },
  };
}
