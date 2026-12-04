/**
 * Atelier, outil A3: une place dite en relations (« contre le mur est », « à côté de la table,
 * côté est », « tourné vers le comptoir », « sur la table ») résolue en coordonnées, avec
 * l'aimantation à la demi-case, aux murs et aux bords des voisins. Le membre ne calcule plus:
 * il dit où, l'outil rend x, y, la rotation et l'explication de chaque étape.
 *
 * Logique pure (carte du lieu, en mètres), testée dans Node (`tests/atelier-relations.test.ts`).
 */
import type { PropDef } from '../donnees/schemas/meuble';
import { poseRuleOf } from '../simulation/logement/familles';
import { boxOf, decoOf, snap } from '../simulation/logement/pose';
import { HOUSING_TUNING } from '../simulation/logement/reglages';
import { footprintOf } from '../simulation/noyau/obstacles';
import { AtelierError } from './erreur';
import type { Corner, NeighbourSide, Placement, Point, Quarter, Side } from './types';

export interface RelationBox {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** Un meuble de l'espace, tel que les relations le voient (carte du lieu). */
export interface RelationObject {
  readonly id: string;
  readonly type: string;
  readonly x: number;
  readonly y: number;
  readonly rotation: Quarter;
  readonly def: PropDef | undefined;
  readonly on?: string | number | undefined;
}

/** L'espace où l'on pose: ses murs, ses pièces nommées, ses meubles. */
export interface RelationScene {
  /** L'intérieur (murs) ou le dehors (bord de la carte jouable). */
  readonly room: RelationBox;
  readonly indoor: boolean;
  readonly pieces: readonly { readonly nom: string; readonly box: RelationBox }[];
  readonly objects: readonly RelationObject[];
  /** Origine du repère ouvert: les explications parlent dans ce repère. */
  readonly origin: Point;
}

/** Ce que l'on place: son type, sa place de départ (actuelle ou donnée), sa rotation imposée. */
export interface RelationSubject {
  readonly id: string;
  readonly def: PropDef;
  /** Rotation demandée explicitement: elle l'emporte sur toute relation. */
  readonly rotation?: Quarter;
  /** Place de départ (carte du lieu): la position actuelle, ou x et y donnés. */
  readonly start?: { readonly x: number; readonly y: number; readonly rotation: Quarter };
  /** Vrai si x et y ont été donnés: la base n'est alors ni le centre de la pièce ni le milieu du mur. */
  readonly given?: boolean;
}

export interface ResolvedPlacement {
  /** Centre (carte du lieu). */
  readonly x: number;
  readonly y: number;
  readonly rotation: Quarter;
  readonly sur?: string;
  readonly explication: readonly string[];
  readonly alertes: readonly string[];
}

const RELATIONS = {
  /** Distance sous laquelle un bord se colle au mur ou au voisin (m). */
  snapReach: 0.26,
  epsilon: 1e-6,
} as const;

const SIDE_VECTOR: Readonly<Record<Side, Point>> = {
  nord: { x: 0, y: -1 },
  est: { x: 1, y: 0 },
  sud: { x: 0, y: 1 },
  ouest: { x: -1, y: 0 },
};

/** Le dos au mur: la façade regarde à l'opposé (0 façade au sud, 1 à l'est, 2 au nord, 3 à l'ouest). */
const BACK_TO_WALL: Readonly<Record<Side, Quarter>> = { nord: 0, est: 3, sud: 2, ouest: 1 };

function front(rotation: Quarter): Point {
  return (
    [SIDE_VECTOR.sud, SIDE_VECTOR.est, SIDE_VECTOR.nord, SIDE_VECTOR.ouest][rotation] ??
    SIDE_VECTOR.sud
  );
}

function sideOf(v: Point): Side {
  if (Math.abs(v.x) >= Math.abs(v.y)) return v.x >= 0 ? 'est' : 'ouest';
  return v.y >= 0 ? 'sud' : 'nord';
}

/** Un côté relatif à la façade d'un voisin, ramené à un point cardinal. */
export function cardinalOf(side: NeighbourSide, neighbourRotation: Quarter): Side {
  const f = front(neighbourRotation);
  switch (side) {
    case 'devant':
      return sideOf(f);
    case 'derriere':
      return sideOf({ x: -f.x, y: -f.y });
    // Vu du voisin, qui regarde par sa façade: face au sud, sa gauche est à l'est.
    case 'gauche':
      return sideOf({ x: f.y, y: -f.x });
    case 'droite':
      return sideOf({ x: -f.y, y: f.x });
    case 'nord':
    case 'est':
    case 'sud':
    case 'ouest':
      return side;
  }
}

/** La rotation dont la façade regarde le plus droit vers ce point. */
export function rotationToward(from: Point, to: Point): Quarter {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 1 : 3;
  return dy >= 0 ? 0 : 2;
}

/**
 * La rotation qui regarde un meuble: vers le point de son emprise le plus proche (une chaise au
 * bout d'une longue table la regarde par le bout, pas vers son centre).
 */
export function rotationTowardBox(from: Point, box: RelationBox): Quarter {
  const x = Math.min(box.x1, Math.max(box.x0, from.x));
  const y = Math.min(box.y1, Math.max(box.y0, from.y));
  if (Math.abs(x - from.x) < 1e-9 && Math.abs(y - from.y) < 1e-9)
    return rotationToward(from, { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 });
  return rotationToward(from, { x, y });
}

/** L'emprise d'un meuble (carte du lieu). */
export function relationBoxOf(object: RelationObject): RelationBox {
  return boxOfObject(object);
}

function fmt(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

function boxOfObject(object: RelationObject): RelationBox {
  if (object.def === undefined)
    return { x0: object.x - 0.5, y0: object.y - 0.5, x1: object.x + 0.5, y1: object.y + 0.5 };
  if (!hung(object.def)) return boxOf(object.def, object);
  const size = sizeOf(object.def, object.rotation);
  return {
    x0: object.x - size.w / 2,
    y0: object.y - size.h / 2,
    x1: object.x + size.w / 2,
    y1: object.y + size.h / 2,
  };
}

/** Pendu au plafond (appui `ceiling` de sa famille de pose): ni mur, ni case, sa place au centimètre. */
function hung(def: PropDef | undefined): boolean {
  return def?.placement !== undefined && poseRuleOf(def).appui === 'ceiling';
}

function layerOfDef(def: PropDef | undefined): string {
  if (hung(def)) return 'ceiling';
  return def === undefined ? 'floor' : decoOf(def).layer;
}

/**
 * L'emprise d'un meuble pour les relations: ses cases, sauf pendu au plafond, où c'est son
 * encombrement réel (`extent` sur `depth`): une corde se pose à 0,3 m d'un bâti, pas à une case.
 */
function sizeOf(def: PropDef, rotation: Quarter): { w: number; h: number } {
  if (!hung(def)) return footprintOf(def, rotation);
  const rule = poseRuleOf(def);
  return rotation % 2 === 0
    ? { w: rule.encombrement, h: rule.profondeur }
    : { w: rule.profondeur, h: rule.encombrement };
}

function overlapsBox(a: RelationBox, b: RelationBox): boolean {
  const e = RELATIONS.epsilon;
  return a.x0 < b.x1 - e && b.x0 < a.x1 - e && a.y0 < b.y1 - e && b.y0 < a.y1 - e;
}

function cornerPoint(area: RelationBox, corner: Corner, size: { w: number; h: number }): Point {
  const west = area.x0 + size.w / 2;
  const east = area.x1 - size.w / 2;
  const north = area.y0 + size.h / 2;
  const south = area.y1 - size.h / 2;
  switch (corner) {
    case 'nord-ouest':
      return { x: west, y: north };
    case 'nord-est':
      return { x: east, y: north };
    case 'sud-ouest':
      return { x: west, y: south };
    case 'sud-est':
      return { x: east, y: south };
    case 'centre':
      return { x: (area.x0 + area.x1) / 2, y: (area.y0 + area.y1) / 2 };
  }
}

/**
 * Résout une place dite en relations. Lève `AtelierError` si une relation nomme un meuble ou une
 * pièce inconnus, ou s'il manque de quoi situer le meuble.
 */
export function resolvePlacement(
  scene: RelationScene,
  subject: RelationSubject,
  placement: Placement,
): ResolvedPlacement {
  const { origin } = scene;
  const lx = (x: number): string => fmt(x - origin.x);
  const ly = (y: number): string => fmt(y - origin.y);
  const others = scene.objects.filter((o) => o.id !== subject.id && o.on !== subject.id);
  const find = (id: string, what: string): RelationObject => {
    const found = others.find((o) => o.id === id);
    if (found === undefined)
      throw new AtelierError(`${what}: aucun meuble « ${id} » dans l'espace ouvert`);
    return found;
  };
  const piece =
    placement.piece === undefined
      ? null
      : (scene.pieces.find((p) => p.nom === placement.piece) ??
        (() => {
          const known = scene.pieces.map((p) => `« ${p.nom} »`).join(', ');
          throw new AtelierError(
            `pièce inconnue « ${placement.piece ?? ''} »${known === '' ? ' (cet espace n’a pas de pièces nommées)' : ` (connues: ${known})`}`,
          );
        })());
  const area = piece?.box ?? scene.room;
  if (placement.contreMur !== undefined && !scene.indoor && piece === null)
    throw new AtelierError('contre un mur: seulement dans un intérieur (ou avec --piece)');
  const carrier = placement.sur === undefined ? null : find(placement.sur, 'sur');
  const neighbour = placement.aCoteDe === undefined ? null : find(placement.aCoteDe, 'à côté de');
  const facing = placement.faceA === undefined ? null : find(placement.faceA, 'face à');

  const position = (rotation: Quarter, notes: string[]): Point => {
    const size = sizeOf(subject.def, rotation);
    let x: number;
    let y: number;
    // Le long du mur, la base vient d'une autre relation; sinon le milieu du mur ou `leLong`.
    let alongFixed = false;
    if (carrier !== null) {
      x = carrier.x;
      y = carrier.y;
      alongFixed = true;
      notes.push(`sur ${carrier.id}: au centre de son plateau (${lx(x)}, ${ly(y)})`);
    } else if (neighbour !== null) {
      const nb = boxOfObject(neighbour);
      const asked = placement.cote ?? 'est';
      const side = cardinalOf(asked, neighbour.rotation);
      const gap = placement.ecart ?? 0;
      x = neighbour.x;
      y = neighbour.y;
      if (side === 'est') x = nb.x1 + gap + size.w / 2;
      else if (side === 'ouest') x = nb.x0 - gap - size.w / 2;
      else if (side === 'nord') y = nb.y0 - gap - size.h / 2;
      else y = nb.y1 + gap + size.h / 2;
      alongFixed = true;
      const said = asked === side ? side : `${asked} (${side})`;
      notes.push(
        `à côté de ${neighbour.id}, côté ${said}, à ${fmt(gap)} m de son bord: (${lx(x)}, ${ly(y)})`,
      );
    } else if (piece !== null && (placement.coin !== undefined || subject.given !== true)) {
      const corner = placement.coin ?? 'centre';
      ({ x, y } = cornerPoint(piece.box, corner, size));
      notes.push(
        `pièce « ${piece.nom} », ${corner === 'centre' ? 'au centre' : `coin ${corner}`}: (${lx(x)}, ${ly(y)})`,
      );
    } else if (placement.coin !== undefined) {
      ({ x, y } = cornerPoint(scene.room, placement.coin, size));
      notes.push(`coin ${placement.coin} de l'espace: (${lx(x)}, ${ly(y)})`);
    } else if (subject.start !== undefined) {
      // La place actuelle (ou donnée) garde sa position le long du mur, sauf `leLong`.
      ({ x, y } = subject.start);
      alongFixed = true;
    } else if (placement.contreMur !== undefined) {
      x = (area.x0 + area.x1) / 2;
      y = (area.y0 + area.y1) / 2;
    } else
      throw new AtelierError(
        'où ? donne x et y, ou une relation: --contre-mur, --a-cote-de, --sur, --piece, --coin',
      );
    if (placement.contreMur !== undefined) {
      const wall = placement.contreMur;
      const along =
        placement.leLong !== undefined || !alongFixed ? (placement.leLong ?? 'milieu') : null;
      if (wall === 'nord' || wall === 'sud') {
        y = wall === 'nord' ? area.y0 + size.h / 2 : area.y1 - size.h / 2;
        if (along !== null) x = along === 'milieu' ? (area.x0 + area.x1) / 2 : area.x0 + along;
      } else {
        x = wall === 'ouest' ? area.x0 + size.w / 2 : area.x1 - size.w / 2;
        if (along !== null) y = along === 'milieu' ? (area.y0 + area.y1) / 2 : area.y0 + along;
      }
      const alongText =
        along === null
          ? ''
          : along === 'milieu'
            ? ', au milieu'
            : `, à ${fmt(along)} m du bout ${wall === 'nord' || wall === 'sud' ? 'ouest' : 'nord'}`;
      notes.push(`contre le mur ${wall}${alongText}: (${lx(x)}, ${ly(y)})`);
    }
    if (placement.decaler !== undefined) {
      const v = SIDE_VECTOR[placement.decaler.vers];
      x += v.x * placement.decaler.m;
      y += v.y * placement.decaler.m;
      notes.push(
        `décalé de ${fmt(placement.decaler.m)} m vers ${placement.decaler.vers}: (${lx(x)}, ${ly(y)})`,
      );
    }
    return { x, y };
  };

  // Rotation: imposée, sinon tournée vers un meuble, sinon dos au mur, sinon celle du porteur ou l'actuelle.
  let rotation: Quarter =
    subject.rotation ??
    (placement.contreMur === undefined ? undefined : BACK_TO_WALL[placement.contreMur]) ??
    carrier?.rotation ??
    subject.start?.rotation ??
    0;
  let notes: string[] = [];
  let at = position(rotation, notes);
  if (facing !== null && subject.rotation === undefined) {
    const toward = rotationTowardBox(at, boxOfObject(facing));
    if (toward !== rotation) {
      rotation = toward;
      notes = [];
      at = position(rotation, notes);
    }
    notes.push(`tourné vers ${facing.id}: rotation ${String(rotation)}`);
  } else if (subject.rotation === undefined && placement.contreMur !== undefined)
    notes.push(`dos au mur ${placement.contreMur}: rotation ${String(rotation)}`);

  const size = sizeOf(subject.def, rotation);
  let { x, y } = at;
  const alerts: string[] = [];
  const layer = layerOfDef(subject.def);
  // Un objet pendu ne s'aimante à rien: le mur le décrocherait de sa place (défaut N8, la corde
  // de cloche collée au mur), la demi-case l'éloignerait de ce qu'il sert.
  if (layer === 'ceiling') notes.push('pendu au plafond: ni aimanté au mur ni à la demi-case');
  if (carrier === null && placement.aimanter !== false && layer !== 'ceiling') {
    const step = HOUSING_TUNING.gridStep;
    const gx = snap(x, size.w, step);
    const gy = snap(y, size.h, step);
    if (Math.abs(gx - x) > RELATIONS.epsilon || Math.abs(gy - y) > RELATIONS.epsilon)
      notes.push(`aimanté à la demi-case: (${lx(gx)}, ${ly(gy)})`);
    x = gx;
    y = gy;
    // Les murs: un bord à moins d'un quart de mètre s'y colle; ce qui dépasse rentre.
    const room = scene.room;
    const box = (): RelationBox => ({
      x0: x - size.w / 2,
      y0: y - size.h / 2,
      x1: x + size.w / 2,
      y1: y + size.h / 2,
    });
    if (scene.indoor) {
      const b = box();
      const reach = RELATIONS.snapReach;
      const shifts: [number, number, string][] = [];
      if (b.x0 - room.x0 < reach) shifts.push([room.x0 - b.x0, 0, 'ouest']);
      else if (room.x1 - b.x1 < reach) shifts.push([room.x1 - b.x1, 0, 'est']);
      if (b.y0 - room.y0 < reach) shifts.push([0, room.y0 - b.y0, 'nord']);
      else if (room.y1 - b.y1 < reach) shifts.push([0, room.y1 - b.y1, 'sud']);
      for (const [dx, dy, wall] of shifts) {
        if (Math.abs(dx) + Math.abs(dy) < RELATIONS.epsilon) continue;
        x += dx;
        y += dy;
        notes.push(`collé au mur ${wall}: (${lx(x)}, ${ly(y)})`);
      }
    }
    // Les voisins de la même couche: un bord proche se colle au leur, un chevauchement léger se défait.
    let snappedX = false;
    let snappedY = false;
    for (const other of others) {
      if (other.on !== undefined || layerOfDef(other.def) !== layer) continue;
      const nb = boxOfObject(other);
      const b = box();
      const reach = RELATIONS.snapReach;
      if (!snappedX && b.y0 < nb.y1 - RELATIONS.epsilon && nb.y0 < b.y1 - RELATIONS.epsilon) {
        const east = nb.x0 - b.x1;
        const west = b.x0 - nb.x1;
        const dx =
          Math.abs(east) < reach && Math.abs(east) > RELATIONS.epsilon
            ? east
            : Math.abs(west) < reach && Math.abs(west) > RELATIONS.epsilon
              ? -west
              : 0;
        if (dx !== 0) {
          x += dx;
          snappedX = true;
          notes.push(`aimanté au bord de ${other.id}: (${lx(x)}, ${ly(y)})`);
        }
      }
      if (!snappedY && b.x0 < nb.x1 - RELATIONS.epsilon && nb.x0 < b.x1 - RELATIONS.epsilon) {
        const south = nb.y0 - b.y1;
        const north = b.y0 - nb.y1;
        const dy =
          Math.abs(south) < reach && Math.abs(south) > RELATIONS.epsilon
            ? south
            : Math.abs(north) < reach && Math.abs(north) > RELATIONS.epsilon
              ? -north
              : 0;
        if (dy !== 0) {
          y += dy;
          snappedY = true;
          notes.push(`aimanté au bord de ${other.id}: (${lx(x)}, ${ly(y)})`);
        }
      }
    }
  }

  const final = { x0: x - size.w / 2, y0: y - size.h / 2, x1: x + size.w / 2, y1: y + size.h / 2 };
  const e = RELATIONS.epsilon;
  if (
    final.x0 < scene.room.x0 - e ||
    final.y0 < scene.room.y0 - e ||
    final.x1 > scene.room.x1 + e ||
    final.y1 > scene.room.y1 + e
  )
    alerts.push(`${subject.id} dépasse des murs de l'espace`);
  if (
    piece !== null &&
    !(
      final.x0 >= piece.box.x0 - e &&
      final.x1 <= piece.box.x1 + e &&
      final.y0 >= piece.box.y0 - e &&
      final.y1 <= piece.box.y1 + e
    )
  )
    alerts.push(`${subject.id} déborde de la pièce « ${piece.nom} »`);
  if (carrier !== null) {
    const cb = boxOfObject(carrier);
    if (carrier.def !== undefined && !decoOf(carrier.def).surface)
      alerts.push(`${carrier.id} n'est pas une surface où poser`);
    if (
      final.x0 < cb.x0 - e ||
      final.x1 > cb.x1 + e ||
      final.y0 < cb.y0 - e ||
      final.y1 > cb.y1 + e
    )
      alerts.push(`${subject.id} déborde du plateau de ${carrier.id}`);
  } else
    for (const other of others) {
      const otherLayer = layerOfDef(other.def);
      // Pendu: son emprise au sol reste libre de tout meuble au sol, et d'un autre objet pendu.
      const clash =
        layer === 'ceiling'
          ? otherLayer === 'ceiling' || otherLayer === 'floor'
          : otherLayer === layer;
      if (other.on === undefined && clash && overlapsBox(final, boxOfObject(other)))
        alerts.push(
          layer === 'ceiling' && otherLayer === 'floor'
            ? `${subject.id} pend au-dessus de ${other.id}`
            : `${subject.id} chevauche ${other.id}`,
        );
    }
  const round3 = (v: number): number => Math.round(v * 1000) / 1000;
  return {
    x: round3(x),
    y: round3(y),
    rotation,
    ...(carrier === null ? {} : { sur: carrier.id }),
    explication: notes,
    alertes: alerts,
  };
}

/** Le côté d'un mur que touche une boîte (à `margin` près), dans l'ordre nord, est, sud, ouest. */
export function wallsTouched(box: RelationBox, room: RelationBox, margin = 1e-6): Side[] {
  const out: Side[] = [];
  if (Math.abs(box.y0 - room.y0) <= margin) out.push('nord');
  if (Math.abs(box.x1 - room.x1) <= margin) out.push('est');
  if (Math.abs(box.y1 - room.y1) <= margin) out.push('sud');
  if (Math.abs(box.x0 - room.x0) <= margin) out.push('ouest');
  return out;
}

/** Le mur que touche le dos d'un meuble ainsi tourné, `null` s'il ne touche pas le mur derrière lui. */
export function backWall(box: RelationBox, room: RelationBox, rotation: Quarter): Side | null {
  const back = sideOf({ x: -front(rotation).x, y: -front(rotation).y });
  return wallsTouched(box, room).includes(back) ? back : null;
}
