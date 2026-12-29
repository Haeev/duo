/**
 * Atelier: les données en mémoire. Les fichiers de `donnees/` sont copiés, les opérations (poser,
 * déplacer, tourner, retirer) les modifient dans la copie, puis tout le contenu est relu et
 * contrôlé par le chargeur du jeu (`loadContent`): une opération que les données refusent ne
 * passe pas. Logique pure, sans DOM ni rendu: testée dans Node (`tests/atelier-donnees.test.ts`).
 *
 * Frontière avec l'enregistrement (outil A3): `resolveOperation` rend chaque opération sous sa
 * forme « source » (fichier, liste, valeurs dans le repère de ce fichier), sérialisable en JSON.
 */
import { type Content, ContentError, loadContent, type PlaceContent } from '../donnees/charger';
import type { InteriorDef, MapObject } from '../donnees/schemas/lieu';
import type { PropDef } from '../donnees/schemas/meuble';
import { poseRuleOf } from '../simulation/logement/familles';
import { decoOf } from '../simulation/logement/pose';
import { footprintOf } from '../simulation/noyau/obstacles';
import { AtelierError } from './erreur';
import { mergeMove, startRank } from './fusion';
import {
  type RelationBox,
  type RelationObject,
  type RelationScene,
  relationBoxOf,
  resolvePlacement,
  rotationTowardBox,
} from './relations';
import type {
  ObjectSheet,
  ObjectSource,
  Operation,
  PlacementReport,
  Point,
  Quarter,
  SourceOperation,
} from './types';

export type Files = Record<string, unknown>;

/** L'espace ouvert: un lieu (son dehors) ou l'un de ses intérieurs. */
export interface OpenSpace {
  readonly place: string;
  /** `null`: le dehors. */
  readonly interior: string | null;
  /** Origine du repère ouvert sur la carte du lieu. */
  readonly origin: Point;
  /** Rectangle de l'espace sur la carte du lieu (m), murs exclus. */
  readonly rect: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
}

export { AtelierError };

const QUARTERS: readonly Quarter[] = [0, 1, 2, 3];

export function asQuarter(value: number): Quarter {
  const turned = ((Math.round(value) % 4) + 4) % 4;
  return QUARTERS[turned] ?? 0;
}

function mapPath(place: string): string {
  return `lieux/${place}/carte.json`;
}

function interiorPath(place: string, interior: string): string {
  return `lieux/${place}/interieurs/${interior}.json`;
}

function housingPath(place: string, housing: string): string {
  return `lieux/${place}/logements/${housing}.json`;
}

/**
 * Trouve l'espace que nomme `id`: un lieu (`aubrune`), un intérieur (`maison-rdc`), ou les deux
 * (`aubrune/maison-rdc`). Une erreur liste ce qui existe.
 */
export function resolveSpace(content: Content, id: string): OpenSpace {
  const [first, second] = id.split('/');
  const outdoor = (place: PlaceContent): OpenSpace => {
    const o = place.map.outdoor ?? { x: 0, y: 0, w: place.map.width, h: place.map.height };
    return { place: place.def.id, interior: null, origin: { x: 0, y: 0 }, rect: o };
  };
  const indoor = (place: PlaceContent, room: InteriorDef): OpenSpace => ({
    place: place.def.id,
    interior: room.id,
    origin: { x: room.at.x, y: room.at.y },
    rect: { x: room.at.x, y: room.at.y, w: room.width, h: room.height },
  });
  if (first !== undefined && second !== undefined) {
    const place = content.places[first];
    const room = place?.interiors.find((r) => r.id === second);
    if (place !== undefined && room !== undefined) return indoor(place, room);
  } else if (first !== undefined) {
    const place = content.places[first];
    if (place !== undefined) return outdoor(place);
    for (const other of Object.values(content.places)) {
      const room = other.interiors.find((r) => r.id === first);
      if (room !== undefined) return indoor(other, room);
    }
  }
  const known = Object.values(content.places)
    .map((p) => `${p.def.id} (${p.interiors.map((r) => r.id).join(', ') || 'sans intérieur'})`)
    .join('; ');
  throw new AtelierError(`lieu ou intérieur inconnu: « ${id} ». Connus: ${known}`);
}

/**
 * L'espace à ouvrir. Un lieu dont la copie entière manque ou est périmée (`incomplete`: ce qu'il faut
 * lancer, par lieu) ne s'ouvre pas: sans ses pièces nommées ni ses « pourquoi », l'Atelier
 * répondrait faux.
 */
export function openSpace(
  content: Content,
  id: string,
  incomplete: Readonly<Record<string, string>>,
): OpenSpace {
  // Mis de côté, il n'est pas dans le contenu: sa raison vaut mieux que « lieu inconnu ».
  const asked = id.split('/')[0] ?? id;
  if (content.awaited[asked] !== undefined && incomplete[asked] !== undefined)
    throw new AtelierError(incomplete[asked]);
  const space = resolveSpace(content, id);
  const refusal = incomplete[space.place];
  if (refusal !== undefined) throw new AtelierError(refusal);
  return space;
}

export interface OpenableContent {
  /** Les données telles qu'ouvertes: sans la foule d'un lieu où elle est fausse. */
  readonly files: Readonly<Files>;
  readonly content: Content;
  /** Lieux mis de côté, et pourquoi. */
  readonly refus: Readonly<Record<string, string>>;
  /** Lieux ouverts en partie, et ce qui manque. */
  readonly avis: Readonly<Record<string, string>>;
}

/**
 * Le contenu à ouvrir. La dernière fabrication d'un lieu périmé (`stale`) peut ne plus passer le
 * contrôle du jeu, une fiche de meuble ayant changé depuis: on l'ouvre sans sa foule si elle seule
 * est fausse, sinon on le met de côté. Il ne ferme jamais les autres. Une faute d'ailleurs se lève.
 */
export function openableContent(
  files: Readonly<Files>,
  stale: Readonly<Record<string, string>>,
): OpenableContent {
  const attempt = (given: Readonly<Files>, apart: Iterable<string>): Content | ContentError => {
    try {
      return loadContent(given, new Set(apart));
    } catch (error) {
      if (error instanceof ContentError) return error;
      throw error;
    }
  };
  const first = attempt(files, []);
  if (!(first instanceof ContentError)) return { files, content: first, refus: {}, avis: {} };
  const said = (error: ContentError): string => error.problems.slice(0, 3).join('; ');
  const refus: Record<string, string> = {};
  const avis: Record<string, string> = {};
  let kept: Readonly<Files> = files;
  const apart = new Set(Object.keys(stale));
  let content = attempt(files, apart);
  if (content instanceof ContentError) throw first;
  for (const [place, note] of Object.entries(stale)) {
    apart.delete(place);
    const whole = attempt(kept, apart);
    if (!(whole instanceof ContentError)) {
      content = whole;
      continue;
    }
    const crowd = `lieux/${place}/foule.json`;
    const quiet = Object.fromEntries(Object.entries(kept).filter(([file]) => file !== crowd));
    const without = attempt(quiet, apart);
    if (without instanceof ContentError) {
      apart.add(place);
      refus[place] =
        `${note}; en attendant, sa dernière fabrication ne se lit plus: ${said(without)}`;
      continue;
    }
    content = without;
    kept = quiet;
    avis[place] = `ouvert sans sa foule, qui ne passe plus le contrôle: ${said(whole)}`;
  }
  return { files: kept, content, refus, avis };
}

/** L'intérieur qui contient ce point de la carte (murs compris, à `margin` près), `null`: dehors. */
export function interiorAt(
  place: PlaceContent,
  x: number,
  y: number,
  margin = 1.01,
): string | null {
  for (const room of place.interiors) {
    if (
      x >= room.at.x - margin &&
      y >= room.at.y - margin &&
      x <= room.at.x + room.width + margin &&
      y <= room.at.y + room.height + margin
    )
      return room.id;
  }
  return null;
}

interface RawObject {
  id: string;
  type: string;
  x: number;
  y: number;
  rotation: Quarter;
  pourquoi?: string;
  on?: string | number;
  group?: string;
}

interface RawFurnished {
  prop: string;
  x: number;
  y: number;
  rotation: Quarter;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** La liste `objects` ou `furnished` d'un fichier de la copie (jamais celle du dépôt). */
function listOf(files: Files, path: string, list: 'objects' | 'furnished'): unknown[] {
  const file = files[path];
  if (!isRecord(file)) throw new AtelierError(`fichier de données absent: ${path}`);
  const items = file[list];
  if (items === undefined) {
    const created: unknown[] = [];
    file[list] = created;
    return created;
  }
  if (!Array.isArray(items)) throw new AtelierError(`${path}: « ${list} » n'est pas une liste`);
  return items;
}

/** Origine du repère d'un fichier sur la carte du lieu: `at` d'un intérieur, sinon (0, 0). */
function fileOrigin(files: Files, path: string): Point {
  const file = files[path];
  const at = isRecord(file) ? file.at : undefined;
  if (isRecord(at) && typeof at.x === 'number' && typeof at.y === 'number')
    return { x: at.x, y: at.y };
  return { x: 0, y: 0 };
}

/**
 * D'où vient chaque objet d'un lieu: les objets de `carte.json` et des intérieurs par leur
 * identifiant, les meubles de départ des logements (`furnished`) sous l'identifiant que la
 * simulation leur donne à la création (`pose-<n>`, dans l'ordre des fiches).
 */
export function objectSources(
  files: Files,
  content: Content,
  place: string,
): Map<string, ObjectSource> {
  const out = new Map<string, ObjectSource>();
  const scan = (path: string): void => {
    const file = files[path];
    if (!isRecord(file) || !Array.isArray(file.objects)) return;
    file.objects.forEach((object: unknown, index) => {
      if (isRecord(object) && typeof object.id === 'string')
        out.set(object.id, { fichier: path, liste: 'objects', index });
    });
  };
  scan(mapPath(place));
  const placeContent = content.places[place];
  for (const room of placeContent?.interiors ?? []) scan(interiorPath(place, room.id));
  let next = 0;
  for (const housing of Object.values(placeContent?.housings ?? {})) {
    (housing.furnished ?? []).forEach((piece, index) => {
      if (content.props[piece.prop] === undefined) return;
      out.set(`pose-${String(next)}`, {
        fichier: housingPath(place, housing.id),
        liste: 'furnished',
        index,
      });
      next += 1;
    });
  }
  return out;
}

const LAYER_NAMES = { floor: 'sol', rug: 'tapis', top: 'dessus', wall: 'mur' } as const;

/** Un meuble en place: de la carte, ou posé (meubles de départ d'un logement). */
export interface PlacedObject {
  readonly id: string;
  readonly type: string;
  readonly x: number;
  readonly y: number;
  readonly rotation: Quarter;
  readonly on?: string | number | undefined;
  readonly group?: string | undefined;
  readonly pourquoi?: string | undefined;
  readonly when?: MapObject['when'];
}

/** La fiche d'un objet dans le repère ouvert. */
export function sheetOf(
  content: Content,
  place: PlaceContent,
  space: OpenSpace,
  object: PlacedObject,
  source: ObjectSource | null,
  present: boolean,
): ObjectSheet {
  const def: PropDef | undefined = content.props[object.type];
  const size = def === undefined ? { w: 1, h: 1 } : footprintOf(def, object.rotation);
  return {
    id: object.id,
    type: object.type,
    nom: def?.name ?? object.type,
    modele: def?.model ?? '',
    x: round(object.x - space.origin.x),
    y: round(object.y - space.origin.y),
    rotation: object.rotation,
    emprise: { l: size.w, p: size.h },
    solide: def?.solid ?? false,
    couche:
      def === undefined
        ? 'sol'
        : def.placement !== undefined && poseRuleOf(def).appui === 'ceiling'
          ? 'plafond'
          : LAYER_NAMES[decoOf(def).layer],
    briques: def?.bricks.map((b) => b.brick) ?? [],
    ...(object.on === undefined ? {} : { sur: object.on }),
    ...(object.group === undefined ? {} : { groupe: object.group }),
    present,
    espace: interiorAt(place, object.x, object.y),
    ...(object.pourquoi === undefined ? {} : { pourquoi: object.pourquoi }),
    source,
  };
}

export function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function requirePlace(content: Content, id: string): PlaceContent {
  const place = content.places[id];
  if (place === undefined) throw new AtelierError(`lieu inconnu: ${id}`);
  return place;
}

/**
 * Refuse une position hors de l'espace que décrit le fichier (la pièce d'un intérieur, la carte du
 * lieu): le chargeur du jeu ne le contrôle pas, et le meuble disparaîtrait sans un mot.
 */
function requireInside(
  place: PlaceContent,
  file: string,
  x: number,
  y: number,
  what: string,
): void {
  const room = place.interiors.find((r) => interiorPath(place.def.id, r.id) === file);
  const width = room?.width ?? place.map.width;
  const height = room?.height ?? place.map.height;
  if (x >= 0 && y >= 0 && x <= width && y <= height) return;
  const where = room === undefined ? `la carte de ${place.def.id}` : `la pièce ${room.id}`;
  throw new AtelierError(
    `${what}: (${String(round(x))}, ${String(round(y))}) est hors de ${where} (${String(width)} m sur ${String(height)} m)`,
  );
}

/**
 * Résout une opération contre la source, sans rien modifier: le fichier visé et les valeurs dans
 * son repère. `space` est l'espace ouvert (son repère est celui des coordonnées de `op`).
 */
export function resolveOperation(
  files: Files,
  content: Content,
  space: OpenSpace,
  op: Operation,
): SourceOperation {
  const placeId = op.lieu ?? space.place;
  const place = requirePlace(content, placeId);
  if (op.op === 'poser') {
    if (content.props[op.type] === undefined)
      throw new AtelierError(`poser ${op.id}: type de meuble inconnu « ${op.type} »`);
    if (place.map.objects.some((o) => o.id === op.id))
      throw new AtelierError(`poser ${op.id}: cet identifiant est déjà pris dans ${placeId}`);
    const interior =
      op.interieur ?? (op.lieu === undefined || op.lieu === space.place ? space.interior : null);
    const room = interior === null ? null : place.interiors.find((r) => r.id === interior);
    if (room === undefined)
      throw new AtelierError(`poser ${op.id}: intérieur inconnu « ${String(interior)} »`);
    // Coordonnées données dans le repère ouvert, sauf si l'opération nomme un autre intérieur:
    // elles sont alors déjà dans le sien.
    const given = op.interieur !== undefined && op.interieur !== space.interior;
    const origin = room === null ? { x: 0, y: 0 } : room.at;
    const from = given ? origin : space.origin;
    const file = room === null ? mapPath(placeId) : interiorPath(placeId, room.id);
    if (op.x === undefined || op.y === undefined)
      throw new AtelierError(`poser ${op.id}: x et y, ou une place dite en relations`);
    const x = round(op.x + from.x - origin.x);
    const y = round(op.y + from.y - origin.y);
    requireInside(place, file, x, y, `poser ${op.id}`);
    return {
      op: 'poser',
      fichier: file,
      liste: 'objects',
      objet: {
        id: op.id,
        type: op.type,
        x,
        y,
        rotation: op.rotation ?? 0,
        ...(op.pourquoi === undefined ? {} : { pourquoi: op.pourquoi }),
        ...(op.sur === undefined ? {} : { on: op.sur }),
        ...(op.groupe === undefined ? {} : { group: op.groupe }),
        ...(op.quand === undefined ? {} : { quand: op.quand }),
      },
    };
  }
  const source = objectSources(files, content, placeId).get(op.id);
  if (source === undefined) {
    const known = place.map.objects.some((o) => o.id === op.id);
    throw new AtelierError(
      known
        ? `${op.op} ${op.id}: objet déduit des données (porte posée à un seuil), il ne se modifie pas`
        : `${op.op} ${op.id}: objet inconnu dans ${placeId}`,
    );
  }
  const raw = listOf(files, source.fichier, source.liste)[source.index];
  if (!isRecord(raw) || typeof raw.x !== 'number' || typeof raw.y !== 'number')
    throw new AtelierError(`${op.op} ${op.id}: entrée illisible dans ${source.fichier}`);
  const current = { x: raw.x, y: raw.y, rotation: asQuarter(Number(raw.rotation ?? 0)) };
  // Sans identifiant dans son fichier, un meuble de départ se reconnaît à son type et à sa place.
  const twins = listOf(files, source.fichier, source.liste).filter(
    (item) => isRecord(item) && item.prop === raw.prop,
  );
  const depart =
    source.liste === 'furnished' && typeof raw.prop === 'string'
      ? { prop: raw.prop, ...(twins.length > 1 ? { jumeaux: true as const } : {}) }
      : {};
  if (op.op === 'retirer')
    return {
      op: 'retirer',
      fichier: source.fichier,
      liste: source.liste,
      id: op.id,
      index: source.index,
      ...(source.liste === 'furnished' ? { ...depart, avant: current } : {}),
    };
  const origin = fileOrigin(files, source.fichier);
  // Du repère ouvert au repère du fichier (un autre lieu que celui ouvert: repère de sa carte).
  const from = placeId === space.place ? space.origin : { x: 0, y: 0 };
  if (op.op === 'tourner') {
    const rotation = op.rotation ?? asQuarter(current.rotation + (op.quarts ?? 1));
    return {
      op: 'deplacer',
      ...source,
      id: op.id,
      ...depart,
      ...current,
      rotation,
      avant: current,
    };
  }
  const x = op.x === undefined ? current.x + (op.dx ?? 0) : op.x + from.x - origin.x + (op.dx ?? 0);
  const y = op.y === undefined ? current.y + (op.dy ?? 0) : op.y + from.y - origin.y + (op.dy ?? 0);
  requireInside(place, source.fichier, x, y, `deplacer ${op.id}`);
  if (op.pourquoi !== undefined && source.liste !== 'objects')
    throw new AtelierError(
      `deplacer ${op.id}: un meuble de départ d'un logement (${source.fichier}) n'a pas de « pourquoi »`,
    );
  if (op.quand !== undefined && source.fichier !== mapPath(placeId))
    throw new AtelierError(`deplacer ${op.id}: --quand seulement pour un meuble du dehors`);
  return {
    op: 'deplacer',
    ...source,
    id: op.id,
    x: round(x),
    y: round(y),
    rotation: op.rotation ?? current.rotation,
    ...depart,
    avant: current,
    ...(op.pourquoi === undefined ? {} : { pourquoi: op.pourquoi }),
    ...(op.quand === undefined ? {} : { quand: op.quand }),
  };
}

/** Copie d'un fichier avant de l'écrire: la table du dépôt n'est jamais touchée. */
function own(files: Files, base: Readonly<Files>, path: string): void {
  if (files[path] === base[path]) files[path] = structuredClone(base[path]);
}

/** Écrit une opération résolue dans la copie des fichiers. */
export function writeOperation(files: Files, base: Readonly<Files>, op: SourceOperation): void {
  own(files, base, op.fichier);
  const list = listOf(files, op.fichier, op.liste);
  if (op.op === 'poser') {
    // La condition nommée ne vit que dans le plan: la carte en mémoire montre l'objet.
    const object: RawObject & { quand?: string } = { ...op.objet };
    delete object.quand;
    if (list.some((item) => isRecord(item) && item.id === object.id))
      throw new AtelierError(
        `poser ${object.id}: cet identifiant est déjà pris dans ${op.fichier}`,
      );
    list.push(object);
    return;
  }
  const at =
    op.liste === 'objects'
      ? list.findIndex((item) => isRecord(item) && item.id === op.id)
      : startRank(list, op);
  const entry = list[at];
  if (op.liste === 'furnished' && op.prop !== undefined && at < 0)
    throw new AtelierError(
      `${op.op} ${op.id}: le meuble de départ « ${op.prop} » n’est plus là où tu l’as vu dans ${op.fichier}`,
    );
  if (!isRecord(entry)) throw new AtelierError(`${op.op} ${op.id}: introuvable dans ${op.fichier}`);
  // Ce qui est posé sur ce meuble (même règle que le plan, `outils/lieu/operations.ts`).
  const carried =
    op.liste === 'objects' ? list.filter((item) => isRecord(item) && item.on === op.id) : [];
  if (op.op === 'retirer') {
    if (carried.length > 0)
      throw new AtelierError(
        `retirer ${op.id}: il porte encore ${carried.map((item) => `« ${(item as RawObject).id} »`).join(', ')}; retire d'abord ce qui est posé dessus`,
      );
    list.splice(at, 1);
    return;
  }
  const moved = entry as Partial<RawObject & RawFurnished>;
  const from = { x: Number(moved.x), y: Number(moved.y), rotation: moved.rotation ?? 0 };
  // Rejouée sur des données plus récentes, elle montre ce qui sera enregistré.
  const to = mergeMove(op, from);
  moved.x = to.x;
  moved.y = to.y;
  moved.rotation = asQuarter(to.rotation);
  if (op.pourquoi !== undefined && op.liste === 'objects') moved.pourquoi = op.pourquoi;
  // Un porteur déplacé ou tourné emmène ce qui est posé dessus, à sa place sur le plateau.
  const quarters = asQuarter(to.rotation - from.rotation);
  const [cos, sin] = QUARTER_TRIG[quarters];
  for (const item of carried) {
    const top = item as Partial<RawObject>;
    const dx = Number(top.x) - from.x;
    const dy = Number(top.y) - from.y;
    top.x = round(to.x + dx * cos + dy * sin);
    top.y = round(to.y - dx * sin + dy * cos);
    top.rotation = asQuarter((top.rotation ?? 0) + quarters);
  }
}

/** Cosinus et sinus exacts d'un quart de tour (convention du plan: (dx, dy) devient (dy, -dx)). */
const QUARTER_TRIG: Readonly<Record<Quarter, readonly [number, number]>> = {
  0: [1, 0],
  1: [0, 1],
  2: [-1, 0],
  3: [0, -1],
};

export interface AppliedOperations {
  readonly files: Files;
  readonly content: Content;
  readonly applied: readonly SourceOperation[];
  /** Les places dites en relations, résolues (repère ouvert). */
  readonly resolutions: readonly PlacementReport[];
}

/** Les pièces nommées d'un intérieur (carte du lieu), lues dans le plan composé (`plan.json`). */
export function piecesOf(
  files: Readonly<Files>,
  space: OpenSpace,
): { readonly nom: string; readonly box: RelationBox }[] {
  if (space.interior === null) return [];
  const plan = files[`lieux/${space.place}/plan.json`];
  const rooms = isRecord(plan) && Array.isArray(plan.interieurs) ? plan.interieurs : [];
  const room: unknown = rooms.find((r: unknown) => isRecord(r) && r.id === space.interior);
  const pieces = isRecord(room) && Array.isArray(room.pieces) ? room.pieces : [];
  const out: { nom: string; box: RelationBox }[] = [];
  for (const piece of pieces) {
    if (!Array.isArray(piece)) continue;
    const [nom, r] = piece as unknown[];
    if (typeof nom !== 'string' || !Array.isArray(r) || r.length !== 4) continue;
    const [x, y, w, h] = r.map(Number);
    if (x === undefined || y === undefined || w === undefined || h === undefined) continue;
    const ox = space.origin.x;
    const oy = space.origin.y;
    out.push({ nom, box: { x0: ox + x, y0: oy + y, x1: ox + x + w, y1: oy + y + h } });
  }
  return out;
}

/** Les meubles d'un espace pour les relations: ceux de la carte et les meubles de départ des logements. */
export function relationObjects(content: Content, space: OpenSpace): RelationObject[] {
  const place = requirePlace(content, space.place);
  const inSpace = (x: number, y: number): boolean => interiorAt(place, x, y) === space.interior;
  const out: RelationObject[] = [];
  for (const o of place.map.objects)
    if (inSpace(o.x, o.y))
      out.push({
        id: o.id,
        type: o.type,
        x: o.x,
        y: o.y,
        rotation: asQuarter(o.rotation),
        def: content.props[o.type],
        on: o.on,
      });
  let next = 0;
  for (const housing of Object.values(place.housings))
    for (const piece of housing.furnished ?? []) {
      const def = content.props[piece.prop];
      if (def === undefined) continue;
      const id = `pose-${String(next)}`;
      next += 1;
      if (inSpace(piece.x, piece.y))
        out.push({
          id,
          type: piece.prop,
          x: piece.x,
          y: piece.y,
          rotation: asQuarter(piece.rotation),
          def,
        });
    }
  return out;
}

export function relationScene(
  files: Readonly<Files>,
  content: Content,
  space: OpenSpace,
): RelationScene {
  const r = space.rect;
  return {
    room: { x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h },
    indoor: space.interior !== null,
    pieces: piecesOf(files, space),
    objects: relationObjects(content, space),
    origin: space.origin,
  };
}

/**
 * Une opération dont la place est dite en relations (ou un `tourner` vers un meuble) devient une
 * opération en coordonnées, avec le compte rendu de la résolution. Les autres passent telles quelles.
 */
export function placeOperation(
  files: Readonly<Files>,
  content: Content,
  space: OpenSpace,
  op: Operation,
): { readonly op: Operation; readonly report: PlacementReport | null } {
  const o = space.origin;
  const foreign = op.lieu !== undefined && op.lieu !== space.place;
  if (op.op === 'retirer') return { op, report: null };
  if (op.op === 'tourner') {
    if (op.faceA === undefined) return { op, report: null };
    if (foreign) throw new AtelierError(`tourner ${op.id}: face à, seulement dans l'espace ouvert`);
    const scene = relationScene(files, content, space);
    const self = scene.objects.find((m) => m.id === op.id);
    const target = scene.objects.find((m) => m.id === op.faceA);
    if (self === undefined || target === undefined)
      throw new AtelierError(
        `tourner ${op.id}: ${self === undefined ? op.id : op.faceA} n'est pas dans l'espace ouvert`,
      );
    const rotation = rotationTowardBox(self, relationBoxOf(target));
    return {
      op: { op: 'tourner', id: op.id, rotation },
      report: {
        id: op.id,
        x: round(self.x - o.x),
        y: round(self.y - o.y),
        rotation,
        explication: [`tourné vers ${target.id}: rotation ${String(rotation)}`],
        alertes: [],
      },
    };
  }
  const wantsPlace =
    op.place !== undefined || (op.op === 'poser' && (op.x === undefined || op.y === undefined));
  if (!wantsPlace) return { op, report: null };
  const elsewhere =
    op.op === 'poser' && op.interieur !== undefined && op.interieur !== space.interior;
  if (foreign || elsewhere)
    throw new AtelierError(`${op.op} ${op.id}: une place en relations se dit dans l'espace ouvert`);
  const scene = relationScene(files, content, space);
  const placement = op.place ?? {};
  if (op.op === 'poser') {
    const def = content.props[op.type];
    if (def === undefined)
      throw new AtelierError(`poser ${op.id}: type de meuble inconnu « ${op.type} »`);
    const given = op.x !== undefined && op.y !== undefined;
    const resolved = resolvePlacement(
      scene,
      {
        id: op.id,
        def,
        ...(op.rotation === undefined ? {} : { rotation: op.rotation }),
        ...(op.x === undefined || op.y === undefined
          ? {}
          : { start: { x: op.x + o.x, y: op.y + o.y, rotation: op.rotation ?? 0 } }),
        given,
      },
      placement,
    );
    const rest: { -readonly [K in keyof typeof op]: (typeof op)[K] } = { ...op };
    delete rest.place;
    const x = round(resolved.x - o.x);
    const y = round(resolved.y - o.y);
    return {
      op: {
        ...rest,
        x,
        y,
        rotation: resolved.rotation,
        ...(resolved.sur === undefined ? {} : { sur: resolved.sur }),
      },
      report: {
        id: op.id,
        x,
        y,
        rotation: resolved.rotation,
        ...(resolved.sur === undefined ? {} : { sur: resolved.sur }),
        explication: resolved.explication,
        alertes: resolved.alertes,
      },
    };
  }
  const self = scene.objects.find((m) => m.id === op.id);
  if (self === undefined) throw new AtelierError(`deplacer ${op.id}: pas dans l'espace ouvert`);
  if (placement.sur !== undefined && self.on !== placement.sur)
    throw new AtelierError(
      `deplacer ${op.id}: changer de porteur ne se fait pas (retire puis pose sur ${placement.sur})`,
    );
  const def = self.def;
  if (def === undefined)
    throw new AtelierError(`deplacer ${op.id}: type de meuble inconnu « ${self.type} »`);
  const given = op.x !== undefined || op.y !== undefined;
  const start = {
    x: (op.x === undefined ? self.x : op.x + o.x) + (op.dx ?? 0),
    y: (op.y === undefined ? self.y : op.y + o.y) + (op.dy ?? 0),
    rotation: self.rotation,
  };
  const resolved = resolvePlacement(
    scene,
    {
      id: op.id,
      def,
      ...(op.rotation === undefined ? {} : { rotation: op.rotation }),
      start,
      given,
    },
    placement,
  );
  const x = round(resolved.x - o.x);
  const y = round(resolved.y - o.y);
  return {
    op: {
      op: 'deplacer',
      id: op.id,
      x,
      y,
      rotation: resolved.rotation,
      ...(op.pourquoi === undefined ? {} : { pourquoi: op.pourquoi }),
      ...(op.quand === undefined ? {} : { quand: op.quand }),
    },
    report: {
      id: op.id,
      x,
      y,
      rotation: resolved.rotation,
      explication: resolved.explication,
      alertes: resolved.alertes,
    },
  };
}

/**
 * Applique une suite d'opérations, toutes ou aucune: chacune est résolue contre l'état laissé par
 * les précédentes, puis l'ensemble est relu par le chargeur du jeu. Si les données ne passent
 * plus le contrôle, rien ne change et l'erreur dit pourquoi.
 */
export function applyOperations(
  files: Readonly<Files>,
  base: Readonly<Files>,
  content: Content,
  space: OpenSpace,
  operations: readonly Operation[],
): AppliedOperations {
  const draft: Files = { ...files };
  let current = content;
  const applied: SourceOperation[] = [];
  const resolutions: PlacementReport[] = [];
  for (const asked of operations) {
    const placed = placeOperation(draft, current, space, asked);
    const op = placed.op;
    if (placed.report !== null) resolutions.push(placed.report);
    const resolved = resolveOperation(draft, current, space, op);
    writeOperation(draft, base, resolved);
    try {
      current = loadContent(draft, new Set(Object.keys(content.awaited)));
    } catch (error) {
      if (error instanceof ContentError)
        throw new AtelierError(
          `${op.op} ${op.id}: les données ne passent plus le contrôle, rien n'a été modifié:\n- ${error.problems.slice(0, 8).join('\n- ')}`,
        );
      throw error;
    }
    applied.push(resolved);
  }
  return { files: draft, content: current, applied, resolutions };
}

export interface ReplayedOperations {
  readonly files: Files;
  readonly content: Content;
  /** Celles qui tiennent encore, dans l'ordre. */
  readonly kept: readonly SourceOperation[];
  readonly dropped: readonly { readonly op: SourceOperation; readonly why: string }[];
}

/**
 * Rejoue des opérations déjà résolues (rechargement de la page après une retouche des sources).
 * Celle qui ne tient plus tombe seule, avec sa raison: les autres restent.
 */
export function replayOperations(
  base: Readonly<Files>,
  operations: readonly SourceOperation[],
  /** Le contenu ouvert: les lieux qu'il a mis de côté le restent. */
  opened?: Pick<Content, 'awaited'>,
): ReplayedOperations {
  const read = (files: Files): Content =>
    loadContent(files, new Set(Object.keys(opened?.awaited ?? {})));
  try {
    const files: Files = { ...base };
    for (const op of operations) writeOperation(files, base, op);
    return { files, content: read(files), kept: operations, dropped: [] };
  } catch {
    // Reprises une par une: celle qui a fait l'erreur, quelle qu'elle soit, n'emporte pas les autres.
  }
  let files: Files = { ...base };
  let content = read(files);
  const kept: SourceOperation[] = [];
  const dropped: { op: SourceOperation; why: string }[] = [];
  /** Poses tombées: leur nom est peut-être celui d'un autre meuble, que la suite ne doit pas toucher. */
  const fallen = new Set<string>();
  const key = (file: string, id: string | number): string => `${file}#${String(id)}`;
  for (const op of operations) {
    const named = op.op === 'poser' ? op.objet.on : op.id;
    if (named !== undefined && fallen.has(key(op.fichier, named))) {
      dropped.push({ op, why: `la pose en attente de « ${String(named)} » est tombée` });
      if (op.op === 'poser') fallen.add(key(op.fichier, op.objet.id));
      continue;
    }
    // Une copie par essai: une opération refusée ne laisse rien derrière elle.
    const draft: Files = { ...files, [op.fichier]: structuredClone(files[op.fichier]) };
    try {
      writeOperation(draft, base, op);
      content = read(draft);
      files = draft;
      kept.push(op);
      if (op.op === 'poser') fallen.delete(key(op.fichier, op.objet.id));
    } catch (error) {
      const why =
        error instanceof ContentError
          ? error.problems.slice(0, 3).join('; ')
          : error instanceof Error
            ? error.message
            : String(error);
      dropped.push({ op, why });
      if (op.op === 'poser') fallen.add(key(op.fichier, op.objet.id));
    }
  }
  return { files, content, kept, dropped };
}
