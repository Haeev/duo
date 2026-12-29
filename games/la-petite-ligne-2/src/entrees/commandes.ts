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
   * L'image de cette machine est au noir: rien ne part. Le dernier appui d'action donné au noir est
   * retenu; il ne part qu'à pleine lumière (`lit`), s'il a moins de `veiledActMs`, si la partie en
   * est au même endroit, et jamais pour ce que le joueur n'a pas pu lire (`blindAct`). La première
   * touche d'après compte tout de suite (aucun écran ne vient de se fermer).
   */
  readonly veiled?: () => boolean;
  /** L'image est éclairée à plein (le fondu est fini); absent: dès qu'elle n'est plus au noir. */
  readonly lit?: () => boolean;
  /**
   * Ce que l'écran montre comme cible (`cible-montree.ts`), lu à chaque pas: l'appui la nomme.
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
  /** Dernier appui d'action donné au noir: son heure (ms) et où en était la partie. */
  let held: { readonly at: number; readonly where: string } | null = null;
  /** L'appui que la scène demandait au pas précédent (scène et temps), `null`: aucun. */
  let pressAsked: string | null = null;
  let wasDown = false;
  /** Le temps de scène que montrait le pas précédent; `null`: aucun, `undefined`: premier pas. */
  let beatShown: string | null | undefined;

  return {
    forget: () => {
      held = null;
    },
    step() {
      seq += 1;
      const world = view.world();
      const local = view.localIndex();
      const target = options.shownTarget?.step();
      const me = world === null || local === null ? null : world.players[local];

      const veiled = options.veiled?.() ?? false;
      const captured = wasCaptured || (options.captured?.() ?? false) || veiled;
      const nowCaptured = options.captured?.() ?? false;
      if (wasCaptured && !nowCaptured) {
        actLocked = true;
        unlockAt = now() + tuning.actReleaseGuardMs;
      }
      if (nowCaptured) actLocked = false;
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
      // Un écran qui a la touche, ou qui vient de la rendre, l'a déjà prise pour lui.
      if (nowCaptured || screenHeld) held = null;
      else if (veiled) {
        if (act) held = { at: now(), where: moment(world, local) };
      } else if (act) {
        // Un appui neuf remplace celui du noir: un seul des deux agit. En plein fondu, il ne répond
        // pas non plus à ce qui commence à peine à se voir.
        held = null;
        if (!(options.lit?.() ?? true) && blindAct(view, world, local)) act = false;
      } else if (held !== null && (options.lit?.() ?? true)) {
        const fresh = now() - held.at < (tuning.veiledActMs ?? 0);
        act ||= fresh && held.where === moment(world, local) && !blindAct(view, world, local);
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
      if (actLocked) {
        if (!input.isDown('act') && now() >= unlockAt) actLocked = false;
        else act = false;
      }
      const next = input.wasPressed('slot-next');
      const stow = input.wasPressed('stow');
      const confirm = input.wasPressed('confirm');
      const picked = SLOTS.map((action) => input.wasPressed(action));
      if (!captured) {
        // Daté du pas que l'écran montre: l'hôte juge un geste minuté (balancier) sur ce pas.
        // Prise par un geste de scène, la touche part avec les commandes du pas, sans intention.
        if (act && asked === null)
          view.send(
            world === null
              ? { type: 'act' }
              : { type: 'act', tick: world.tick, ...(target === undefined ? {} : { target }) },
          );
        // Un choix de scène prend les touches 1 à 4, le temps de choisir.
        const choosing =
          world !== null &&
          local !== null &&
          picked.some(Boolean) &&
          choiceTakesKeys({ world, content: view.content }, local);
        picked.forEach((pressed, slot) => {
          if (!pressed) return;
          if (!choosing) view.send({ type: 'select_slot', slot });
          else if (slot < 4) {
            const run = world.common.story?.scene ?? null;
            const at = run === null ? {} : { at: { scene: run.id, beat: run.beat } };
            view.send({ type: 'scene_choose', option: slot, ...at });
          }
        });
        if (next && me !== null && me.toolbar.length > 0)
          view.send({ type: 'select_slot', slot: ((me.selected ?? -1) + 1) % me.toolbar.length });
        if (stow) view.send({ type: 'select_slot', slot: null });
        // À bord d'un véhicule de voie, Entrée prépare ou annule une course (l'hôte décide).
        const here = world?.places[world.common.place];
        if (confirm && local !== null && here !== undefined && riddenBy(here, local) !== null)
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
