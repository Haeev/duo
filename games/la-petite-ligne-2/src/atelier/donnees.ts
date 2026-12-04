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
import { decoOf } from '../simulation/logement/pose';
import { footprintOf } from '../simulation/noyau/obstacles';
import type {
  ObjectSheet,
  ObjectSource,
  Operation,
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

export class AtelierError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AtelierError';
  }
}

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
    couche: def === undefined ? 'sol' : LAYER_NAMES[decoOf(def).layer],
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
  if (op.op === 'retirer')
    return {
      op: 'retirer',
      fichier: source.fichier,
      liste: source.liste,
      id: op.id,
      index: source.index,
    };
  const raw = listOf(files, source.fichier, source.liste)[source.index];
  if (!isRecord(raw) || typeof raw.x !== 'number' || typeof raw.y !== 'number')
    throw new AtelierError(`${op.op} ${op.id}: entrée illisible dans ${source.fichier}`);
  const current = { x: raw.x, y: raw.y, rotation: asQuarter(Number(raw.rotation ?? 0)) };
  const origin = fileOrigin(files, source.fichier);
  // Du repère ouvert au repère du fichier (un autre lieu que celui ouvert: repère de sa carte).
  const from = placeId === space.place ? space.origin : { x: 0, y: 0 };
  if (op.op === 'tourner') {
    const rotation = op.rotation ?? asQuarter(current.rotation + (op.quarts ?? 1));
    return { op: 'deplacer', ...source, id: op.id, x: current.x, y: current.y, rotation };
  }
  const x = op.x === undefined ? current.x + (op.dx ?? 0) : op.x + from.x - origin.x + (op.dx ?? 0);
  const y = op.y === undefined ? current.y + (op.dy ?? 0) : op.y + from.y - origin.y + (op.dy ?? 0);
  requireInside(place, source.fichier, x, y, `deplacer ${op.id}`);
  return {
    op: 'deplacer',
    ...source,
    id: op.id,
    x: round(x),
    y: round(y),
    rotation: op.rotation ?? current.rotation,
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
    const object: RawObject = { ...op.objet };
    list.push(object);
    return;
  }
  const at =
    op.liste === 'objects'
      ? list.findIndex((item) => isRecord(item) && item.id === op.id)
      : op.index;
  const entry = list[at];
  if (!isRecord(entry)) throw new AtelierError(`${op.op} ${op.id}: introuvable dans ${op.fichier}`);
  if (op.op === 'retirer') {
    list.splice(at, 1);
    return;
  }
  const moved = entry as Partial<RawObject & RawFurnished>;
  moved.x = op.x;
  moved.y = op.y;
  moved.rotation = op.rotation;
}

export interface AppliedOperations {
  readonly files: Files;
  readonly content: Content;
  readonly applied: readonly SourceOperation[];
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
  for (const op of operations) {
    const resolved = resolveOperation(draft, current, space, op);
    writeOperation(draft, base, resolved);
    try {
      current = loadContent(draft);
    } catch (error) {
      if (error instanceof ContentError)
        throw new AtelierError(
          `${op.op} ${op.id}: les données ne passent plus le contrôle, rien n'a été modifié:\n- ${error.problems.slice(0, 8).join('\n- ')}`,
        );
      throw error;
    }
    applied.push(resolved);
  }
  return { files: draft, content: current, applied };
}

/** Rejoue des opérations déjà résolues (rechargement de la page après une retouche des sources). */
export function replayOperations(
  base: Readonly<Files>,
  operations: readonly SourceOperation[],
): { files: Files; content: Content } {
  const files: Files = { ...base };
  for (const op of operations) writeOperation(files, base, op);
  return { files, content: loadContent(files) };
}
