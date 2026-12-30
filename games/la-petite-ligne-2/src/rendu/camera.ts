/**
 * Caméra libre (technique 3.5): orthographique, proche du personnage, lacet continu sur 360
 * degrés, zoom continu, suivi avec un léger retard, limites douces. Logique pure, sans WebGL:
 * le moteur pose la caméra Three.js d'après `pose()`, les tests donnent des pas fabriqués.
 *
 * Repères: la carte a x vers l'est et y vers le sud (1 m par case). Lacet 0: l'écran regarde vers
 * le nord (le haut de l'écran est au nord); le lacet croît dans le sens horaire vu du dessus
 * (PI/2: le haut de l'écran est à l'est).
 */
import { currentShot, filmedPerson, focusFor, SCENE_LOOK, type FocusPoint } from './regard';
import { RENDER_SETTINGS } from './reglages';

export type CameraSettings = { readonly [K in keyof typeof RENDER_SETTINGS.camera]: number } & {
  /** Largeur à partir de laquelle la plongée est entière (m); absente: au zoom le plus large. */
  readonly pitchFullWidth?: number;
};

/** Commandes de caméra d'une image. Tout est facultatif: une commande absente vaut zéro. */
export interface CameraInput {
  /** Rotation tenue (touches A et E): -1 vers la gauche, 1 vers la droite. */
  readonly turn?: number;
  /** Glissé au bouton droit depuis la dernière image, en points CSS (positif vers la droite). */
  readonly dragPixels?: number;
  /** Crans de molette depuis la dernière image (positif: on s'éloigne). */
  readonly wheel?: number;
  /** Zoom tenu (flèches haut et bas): 1 rapproche, -1 éloigne. */
  readonly zoom?: number;
}

/** Ce que la caméra suit: le personnage local, dans le repère de la carte. */
export interface CameraTarget {
  readonly x: number;
  readonly y: number;
  /** Vitesse au sol (m/s) et cap (radians, 0 vers l'est, PI/2 vers le sud), pour l'anticipation. */
  readonly speed: number;
  readonly facing: number;
}

/** Rectangle où la vue reste: la carte, le dehors d'un lieu, ou la pièce où est le joueur. */
export interface MapBounds {
  /** Coin nord-ouest (m); absent: l'origine de la carte. */
  readonly x?: number;
  readonly y?: number;
  readonly width: number;
  readonly height: number;
}

/** Où poser la caméra: point visé au sol, lacet, inclinaison, largeur de vue. */
export interface CameraPose {
  readonly x: number;
  readonly y: number;
  /** Lacet affiché (radians), dans [0, 2 PI[. */
  readonly yaw: number;
  /** Inclinaison au-dessus de l'horizon (radians). */
  readonly pitch: number;
  /** Largeur de vue au sol (m). */
  readonly width: number;
}

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

/** Vibration d'écran des gros coups (cahier 5, CA-14 à 16), réglable sans toucher à la logique. */
export interface CameraShakeSettings {
  /** Durée par défaut (s). */
  readonly seconds: number;
  /** Écart au plus fort, en part de la largeur de vue (même ressenti à tout zoom). */
  readonly share: number;
  /** Fréquence des secousses (Hz). */
  readonly hertz: number;
}

export const CAMERA_SHAKE: CameraShakeSettings = { seconds: 0.15, share: 0.008, hertz: 26 };

/**
 * Demandes de vibration: un compteur que chaque `CameraRig` compare au sien à son `update`. Le
 * jeu décide quand vibrer (réglage du joueur, mouvement réduit): le rendu ne fait que l'appliquer.
 */
const shakeRequests = { serial: 0, seconds: CAMERA_SHAKE.seconds };

/** Fait vibrer la vue `seconds` secondes (la dernière demande l'emporte). */
export function requestCameraShake(seconds: number = CAMERA_SHAKE.seconds): void {
  shakeRequests.serial += 1;
  shakeRequests.seconds = Math.max(0, seconds);
}

/** Part du chemin faite en `dt` secondes pour un demi-rattrapage en `halfLife` secondes. */
export function approach(dt: number, halfLife: number): number {
  if (halfLife <= 0) return 1;
  return 1 - Math.pow(0.5, dt / halfLife);
}

/**
 * Borne douce: identité loin des bords, puis freinage progressif sur `softness` au lieu d'un arrêt
 * net. La sortie ne dépasse jamais [min, max] et reste continue et monotone.
 */
export function softClamp(value: number, min: number, max: number, softness: number): number {
  if (max <= min) return (min + max) / 2;
  const soft = Math.min(softness, (max - min) / 2);
  if (soft <= 0) return Math.min(max, Math.max(min, value));
  const low = min + soft;
  const high = max - soft;
  if (value < low) return min + soft * Math.exp((value - low) / soft);
  if (value > high) return max - soft * Math.exp((high - value) / soft);
  return value;
}

/** Ramène un angle dans [0, 2 PI[. */
export function wrapAngle(angle: number): number {
  const wrapped = angle % TAU;
  return wrapped < 0 ? wrapped + TAU : wrapped;
}

/**
 * Direction du monde d'une commande de déplacement relative à l'écran: `right` et `up` de -1 à 1
 * (droite et haut de l'écran). Rend le vecteur dans le repère de la carte (x est, y sud), de même
 * longueur: c'est ce que `StepInput.moveX` et `moveY` attendent.
 */
export function screenToWorld(yaw: number, right: number, up: number): { x: number; y: number } {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return { x: right * cos + up * sin, y: right * sin - up * cos };
}

/** Plus court tour d'un lacet à l'autre (radians, de -pi à pi). */
function turnBetween(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** Format d'écran supposé pour borner le regard d'une scène (l'anneau, lui, lit le vrai). */
const SCENE_ASPECT = 16 / 9;

const NO_INPUT: CameraInput = {};

export class CameraRig {
  private yaw: number;
  private yawRate = 0;
  /** Largeur visée (commandes) et largeur affichée (qui la rattrape). */
  private wantedWidth: number;
  private width: number;
  private x = 0;
  private y = 0;
  private placed = false;
  /** Regard d'une scène: part du chemin faite vers son point (0: le joueur), et ce point. */
  private look = 0;
  private lookAt: FocusPoint = { x: 0, y: 0 };
  /** La vue suit un plan. */
  private watching = false;
  /**
   * Cadrage d'un plan: ce que l'image a de plus que la vue du joueur (lacet en radians, largeur en
   * m). Un écart, et non un mélange de deux lacets: le joueur peut tourner sa vue pendant qu'il
   * fond, l'image ne change jamais de côté d'un coup (JL01).
   */
  private readonly extra = { yaw: 0, width: 0 };
  /** Un plan cadré est à l'écran: la vue du joueur attend, ses commandes de caméra aussi. */
  private framing = false;
  /** Touches de marche au pas précédent (droite, haut), et lacet qui oriente ce pas. */
  private pushed = { right: 0, up: 0, yaw: 0 };
  /** Le joueur quitte un plan en marchant: le cadrage lui revient vite. */
  private leaving = false;
  /** Vibration: dernière demande vue, temps restant, durée totale, horloge des secousses. */
  private shakeSeen = shakeRequests.serial;
  private shakeLeft = 0;
  private shakeTotal = 0;
  private shakeClock = 0;

  constructor(
    private readonly settings: CameraSettings = RENDER_SETTINGS.camera,
    /** Mouvement réduit: un plan cadré se pose et se quitte d'un coup, la vue ne tourne pas. */
    private readonly reduced = false,
  ) {
    this.yaw = wrapAngle(settings.defaultYawDeg * DEG);
    this.wantedWidth = settings.defaultWidth;
    this.width = settings.defaultWidth;
  }

  /** Pose la vue d'un coup sur la cible (arrivée dans un lieu): aucun glissement depuis l'ancien lieu. */
  snapTo(target: CameraTarget, bounds: MapBounds): void {
    const goal = this.goal(target, bounds);
    this.x = goal.x;
    this.y = goal.y;
    this.placed = true;
  }

  /** Départ d'un lieu: la prochaine image pose la vue d'un coup sur la cible. */
  detach(): void {
    this.placed = false;
  }

  /** Impose le lacet (degrés) et la largeur (m): démonstration, captures, cadrages imposés. */
  set(yawDeg: number, width: number): void {
    this.yaw = wrapAngle(yawDeg * DEG);
    this.yawRate = 0;
    this.wantedWidth = Math.min(this.settings.maxWidth, Math.max(this.settings.minWidth, width));
    this.width = this.wantedWidth;
  }

  update(dt: number, given: CameraInput, target: CameraTarget, bounds: MapBounds): void {
    const s = this.settings;
    // Pendant un plan cadré, tourner ou zoomer changerait une vue qu'on ne voit pas (JL02).
    const input = this.framing ? NO_INPUT : given;
    if (!this.placed) this.snapTo(target, bounds);
    if (this.shakeSeen !== shakeRequests.serial) {
      this.shakeSeen = shakeRequests.serial;
      this.shakeLeft = shakeRequests.seconds;
      this.shakeTotal = shakeRequests.seconds;
      this.shakeClock = 0;
    }
    if (this.shakeLeft > 0) {
      this.shakeLeft = Math.max(0, this.shakeLeft - dt);
      this.shakeClock += dt;
    }

    // Rotation: la vitesse monte et retombe en douceur (inertie courte), le glissé est direct.
    const wantedRate = Math.max(-1, Math.min(1, input.turn ?? 0)) * s.yawSpeedDeg * DEG;
    this.yawRate += (wantedRate - this.yawRate) * approach(dt, s.yawEaseSeconds / 2);
    this.yaw = wrapAngle(
      this.yaw + this.yawRate * dt + (input.dragPixels ?? 0) * s.dragDegPerPixel * DEG,
    );

    // Zoom: en facteur, pour que chaque cran pèse autant de près que de loin. La commande peut
    // dépasser un peu les bornes, la largeur visée y revient d'elle-même (limite douce).
    const wheel = input.wheel ?? 0;
    const hold = Math.max(-1, Math.min(1, input.zoom ?? 0));
    let wanted =
      this.wantedWidth *
      Math.pow(s.wheelFactor, wheel) *
      Math.pow(s.holdFactorPerSecond, -hold * dt);
    const over = 1 + s.zoomOvershoot;
    wanted = Math.min(s.maxWidth * over, Math.max(s.minWidth / over, wanted));
    if (wheel === 0 && hold === 0) {
      const inside = Math.min(s.maxWidth, Math.max(s.minWidth, wanted));
      wanted += (inside - wanted) * approach(dt, s.zoomHalfLife * 2);
    }
    this.wantedWidth = wanted;
    this.width += (wanted - this.width) * approach(dt, s.zoomHalfLife);

    // Regard d'une scène: la vue glisse du joueur au point proposé, et revient de même.
    const focus = focusFor(target, viewRadius(this.pose(), SCENE_ASPECT));
    this.watching = focus !== null;
    if (focus !== null) this.lookAt = { x: focus.x, y: focus.y };
    this.frame(
      dt,
      focus === null ? null : (currentShot()?.view ?? null),
      target.speed > SCENE_LOOK.walkingSpeed,
    );
    this.look += ((focus === null ? 0 : 1) - this.look) * approach(dt, SCENE_LOOK.halfLife);

    // Suivi: léger retard, anticipation dans le sens de la marche.
    const goal = this.goal(target, bounds);
    const k = approach(dt, s.followHalfLife);
    this.x += (goal.x - this.x) * k;
    this.y += (goal.y - this.y) * k;
  }

  /**
   * L'habitant qu'une scène fait regarder, `null` hors de ce regard: ce qui le cache s'efface aussi,
   * tant que la vue est plus près de lui que du joueur. Un lieu montré n'efface rien (`regard.ts`).
   */
  gaze(): FocusPoint | null {
    return this.look > 0.5 ? filmedPerson() : null;
  }

  /**
   * L'objet que la scène montre en ce moment, `null`: aucun. Il reste plein, même devant le joueur
   * (debout derrière la maison en ruine, il l'effaçait); tout le reste s'efface comme d'habitude.
   */
  shows(): string | null {
    return this.watching ? (currentShot()?.shows ?? null) : null;
  }

  /** Glisse vers le cadrage demandé par le plan, ou revient à celui du joueur (`null`). */
  private frame(
    dt: number,
    wanted: { readonly yaw: number; readonly width: number } | null,
    walking: boolean,
  ): void {
    const { extra } = this;
    this.framing = wanted !== null;
    const away = extra.yaw !== 0 || extra.width !== 0;
    this.leaving = wanted === null && away && (walking || this.leaving);
    if (wanted === null && !away) return;
    const yaw = wanted === null ? -extra.yaw : turnBetween(this.yaw + extra.yaw, wanted.yaw * DEG);
    const width = wanted === null ? -extra.width : wanted.width - this.width - extra.width;
    let k = approach(dt, this.leaving ? SCENE_LOOK.leaveHalfLife : SCENE_LOOK.halfLife);
    if (this.reduced) k = 1;
    else if (Math.abs(yaw) * k > SCENE_LOOK.leaveMaxTurnDeg * DEG)
      k = (SCENE_LOOK.leaveMaxTurnDeg * DEG) / Math.abs(yaw);
    extra.yaw += yaw * k;
    extra.width += width * k;
    if (wanted === null && Math.abs(extra.yaw) < 1e-4 && Math.abs(extra.width) < 1e-3)
      extra.yaw = extra.width = 0;
  }

  private goal(target: CameraTarget, bounds: MapBounds): { x: number; y: number } {
    const s = this.settings;
    const ahead = Math.min(s.lookAheadMax, target.speed * s.lookAheadSeconds);
    const x0 = bounds.x ?? 0;
    const y0 = bounds.y ?? 0;
    return {
      x: softClamp(
        target.x + Math.cos(target.facing) * ahead + (this.lookAt.x - target.x) * this.look,
        x0 + s.edgeMargin,
        x0 + bounds.width - s.edgeMargin,
        s.edgeSoftness,
      ),
      y: softClamp(
        target.y + Math.sin(target.facing) * ahead + (this.lookAt.y - target.y) * this.look,
        y0 + s.edgeMargin,
        y0 + bounds.height - s.edgeMargin,
        s.edgeSoftness,
      ),
    };
  }

  /** Lacet affiché (radians): le déplacement, l'audio et les panneaux le lisent. */
  yawAngle(): number {
    return this.extra.yaw === 0 ? this.yaw : wrapAngle(this.yaw + this.extra.yaw);
  }

  /**
   * Lacet qui oriente la marche (radians): celui de l'image, même pendant un plan: « haut » monte
   * toujours à l'écran (JH06). Le plan quitté, l'image revient en un instant (`leaveHalfLife`).
   */
  walkYaw(): number {
    return this.yawAngle();
  }

  /**
   * Direction du monde d'un pas demandé à l'écran (droite, haut). Une touche déjà tenue quand un
   * plan commence garde son cap tant que la vue tourne: qui poussait un mur partirait de côté, et
   * quitterait le plan sans avoir rien changé (JL05).
   */
  steer(right: number, up: number): { x: number; y: number } {
    const { pushed } = this;
    const same = pushed.right === right && pushed.up === up && (right !== 0 || up !== 0);
    if (!same || !this.framing) pushed.yaw = this.walkYaw();
    pushed.right = right;
    pushed.up = up;
    return screenToWorld(pushed.yaw, right, up);
  }

  /** Largeur affichée (m): celle du joueur, ou celle du plan d'une scène. */
  private shownWidth(): number {
    return this.width + this.extra.width;
  }

  pose(): CameraPose {
    const s = this.settings;
    const full = s.pitchFullWidth ?? s.maxWidth;
    const width = this.shownWidth();
    const t = Math.min(1, Math.max(0, (width - s.minWidth) / (full - s.minWidth)));
    // Adouci surtout tout près: l'inclinaison retrouve vite sa plongée entière en s'éloignant.
    const eased = 1 - (1 - t) * (1 - t);
    // Vibration: deux sinus désaccordés, amortis au carré jusqu'à zéro.
    const fade = this.shakeTotal > 0 ? (this.shakeLeft / this.shakeTotal) ** 2 : 0;
    const amp = fade * CAMERA_SHAKE.share * width;
    const phase = this.shakeClock * CAMERA_SHAKE.hertz * TAU;
    return {
      x: this.x + amp * Math.sin(phase),
      y: this.y + amp * Math.sin(phase * 1.37 + 1),
      yaw: this.yawAngle(),
      pitch: (s.pitchNearDeg + (s.pitchFarDeg - s.pitchNearDeg) * eased) * DEG,
      width,
    };
  }
}

/**
 * Direction du sol vers la caméra pour une pose, dans le repère Three.js (X est, Y haut, Z sud),
 * normalisée. En orthographique, elle est la même pour tous les points de la scène.
 */
export function towardCamera(pose: Pick<CameraPose, 'yaw' | 'pitch'>): {
  x: number;
  y: number;
  z: number;
} {
  const flat = Math.cos(pose.pitch);
  return {
    x: -Math.sin(pose.yaw) * flat,
    y: Math.sin(pose.pitch),
    z: Math.cos(pose.yaw) * flat,
  };
}

/** Rayon du cercle de sol vu (m), pour le cadre d'ombre: il ne change pas quand on tourne. */
export function viewRadius(pose: CameraPose, aspect: number): number {
  const depth = pose.width / Math.max(0.1, aspect) / Math.sin(pose.pitch);
  return Math.hypot(pose.width, depth) / 2;
}
