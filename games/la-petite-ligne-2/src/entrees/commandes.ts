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
import { serviceOf } from '../simulation/service/lecture';
import { riddenBy } from '../simulation/vehicules/places';
import type { ShownTarget } from './cible-montree';
import { INPUT_TUNING, type InputTuning } from './reglages';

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
   * L'image de cette machine est au noir: rien ne part. Le dernier appui d'action et la dernière
   * touche de la barre (1 à 5, suivante, ranger) donnés au noir sont retenus; chacun ne part qu'à pleine lumière (`lit`), s'il a moins de `veiledActMs`, si la partie en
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
  /** Horloge en temps réel, en millisecondes (essais). */
  readonly now?: () => number;
  readonly tuning?: InputTuning;
}

export interface Controls {
  /** À appeler une fois par pas de simulation: envoie les intentions, renvoie les commandes tenues. */
  step(): StepInput;
  /** Pause, reprise, fenêtre quittée: l'appui retenu au noir est oublié. */
  readonly forget: () => void;
}

/** Une touche de la barre: une place (0 à 4), la suivante, ou ranger. */
type HandKey = number | 'next' | 'stow';
type Player = ReadonlyWorld['players'][number];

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

/** La touche de la barre enfoncée à ce pas; `null`: aucune. Toutes sont lues, une seule compte. */
function pressedHand(input: ControlsOptions['input']): HandKey | null {
  const slots = SLOTS.map((action) => input.wasPressed(action));
  const next = input.wasPressed('slot-next');
  if (input.wasPressed('stow')) return 'stow';
  if (next) return 'next';
  const slot = slots.lastIndexOf(true);
  return slot < 0 ? null : slot;
}

/** La place que demande cette touche (`null`: rien en main); `undefined`: aucune barre à parcourir. */
function slotOf(key: HandKey, me: Player | null | undefined): number | null | undefined {
  if (key === 'stow') return null;
  if (key !== 'next') return key;
  const count = me?.toolbar.length ?? 0;
  return count === 0 ? undefined : ((me?.selected ?? -1) + 1) % count;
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
  // Après un geste de service, on enchaîne: un appui neuf pendant ce verrou attend sa fin (l'endroit
  // de la partie où il est donné). Celui qui a fini le geste, lui, n'agit jamais.
  let gestureSeenAt = -Infinity;
  let afterGesture = false;
  let waiting: string | null = null;
  /**
   * Le noir vécu (ms): l'âge d'un appui se compte dessus. Une image figée par le chargement ne le
   * périme pas, ni le fondu qui suit (le joueur voit l'image venir, et attend sa touche).
   */
  let darkMs = 0;
  let darkSeen = now();
  /** Dernier appui d'action donné au noir: quand (`darkMs`) et où en était la partie. */
  let held: { readonly at: number; readonly where: string } | null = null;
  /** De même pour la barre: la dernière touche donnée au noir (1 à 5, suivante, ranger). */
  let heldHand: { readonly at: number; readonly where: string; readonly key: HandKey } | null =
    null;
  /** La place demandée à la sortie du noir: l'action retenue attend que la main l'ait prise. */
  let handWanted: number | null | undefined;
  /** L'appui que la scène demandait au pas précédent (scène et temps), `null`: aucun. */
  let pressAsked: string | null = null;
  let wasDown = false;
  /** Le temps de scène que montrait le pas précédent; `null`: aucun, `undefined`: premier pas. */
  let beatShown: string | null | undefined;

  return {
    forget: () => {
      held = null;
      heldHand = null;
      handWanted = undefined;
      waiting = null;
    },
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
      let act = input.wasPressed('act');
      const confirm = input.wasPressed('confirm');
      const lit = options.lit?.() ?? true;
      const here = moment(world, local);
      const time = now();
      if (veiled) darkMs += Math.min(FROZEN_IMAGE_MS, time - darkSeen);
      darkSeen = time;
      const kept = (press: { readonly at: number; readonly where: string }): boolean =>
        darkMs - press.at < (tuning.veiledActMs ?? 0) && press.where === here;
      // Les touches 1 à 4 répondent aussi à un choix de scène: jamais à l'aveugle.
      const choosing =
        world !== null &&
        local !== null &&
        choiceTakesKeys({ world, content: view.content }, local);
      let hand = pressedHand(input);
      if (nowCaptured || screenHeld) {
        heldHand = null;
        handWanted = undefined;
      } else if (veiled) {
        if (hand !== null) heldHand = { at: darkMs, where: here, key: hand };
      } else if (hand !== null) {
        heldHand = null;
        if (choosing && !lit) hand = null;
      } else if (heldHand !== null && lit) {
        if (kept(heldHand) && !choosing) hand = heldHand.key;
        heldHand = null;
        if (hand !== null) handWanted = slotOf(hand, me);
      }
      if (handWanted !== undefined && (held === null || (me?.selected ?? null) === handWanted))
        handWanted = undefined;
      // Un écran qui a la touche, ou qui vient de la rendre, l'a déjà prise pour lui.
      if (nowCaptured || screenHeld) held = null;
      else if (veiled) {
        if (act) held = { at: darkMs, where: here };
      } else if (act) {
        // Un appui neuf remplace celui du noir: un seul des deux agit. En plein fondu, il ne répond
        // pas non plus à ce qui commence à peine à se voir.
        held = null;
        if (!lit && blindAct(view, world, local)) act = false;
      } else if (held !== null && lit && (handWanted === undefined || !kept(held))) {
        act = kept(held) && !blindAct(view, world, local);
        held = null;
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
      if (captured || asked !== null || !actLocked) waiting = null;
      if (actLocked) {
        const free = now() >= unlockAt;
        if (act && afterGesture && !captured && asked === null) waiting = here;
        if (free && waiting !== null) {
          // Une image figée ne le joue pas en retard: il ne vaut qu'autour de la fin du verrou.
          act = waiting === here && now() - unlockAt < tuning.actReleaseGuardMs;
          waiting = null;
          actLocked = false;
        } else if (free && !input.isDown('act')) actLocked = false;
        else act = false;
      }
      if (!captured) {
        // Daté du pas que l'écran montre: l'hôte juge un geste minuté (balancier) sur ce pas.
        // Prise par un geste de scène, la touche part avec les commandes du pas, sans intention.
        if (act && asked === null)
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
        // Un choix de scène prend les touches 1 à 4, le temps de choisir.
        if (choosing && typeof hand === 'number') {
          if (hand < 4) {
            const run = world.common.story?.scene ?? null;
            const at = run === null ? {} : { at: { scene: run.id, beat: run.beat } };
            view.send({ type: 'scene_choose', option: hand, ...at });
          }
        } else if (hand !== null) {
          const slot = slotOf(hand, me);
          if (slot !== undefined) view.send({ type: 'select_slot', slot });
        }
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
