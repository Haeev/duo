/**
 * Devantures des boutiques de ville: les genres de commerce (un fichier de données chacun,
 * `devantures/<genre>.json`, gabarit commenté `donnees-src/_gabarits/devanture.jsonc`) et leur
 * répartition, travée par travée, le long des rez-de-chaussée `commerces` d'un lieu. La peinture
 * est dans `devantures-peintes.ts`.
 *
 * Le genre d'une travée, dans l'ordre: ce que le plan déclare (`commerces` du gabarit de
 * l'immeuble), ce que le mobilier du trottoir annonce (`indices` du genre: une terrasse devant le
 * café, des cagettes devant le primeur), sinon un tirage par hachage de la place, sans voisins
 * identiques. Aucun aléa non semé: l'hôte et l'invité voient la même rue.
 */
import * as v from 'valibot';
import type { MapDef } from '../../donnees/schemas/lieu';
import { SHOP_ID, SIGN_TEXT } from '../../donnees/schemas/immeubles';
import { FACADE_ORDER, FACADE_ROW_COUNT, FACADE_ROWS, SHOP_SETTINGS } from './reglages-immeubles';

/** Motifs d'étalage que le studio sait peindre (`devantures-peintes.ts`). */
export const SHOP_MOTIFS = [
  'miche',
  'baguettes',
  'gateau',
  'tasse',
  'bouteille',
  'chapeau',
  'livre',
  'bocal',
  'flacon',
  'croix',
  'cagette',
  'bobine',
  'etoffe',
  'horloge',
  'lampe',
  'lampe-a-pied',
  'valise',
  'vase',
  'boite',
  'fromage',
  'jambon',
  'bouquet',
  'pipe',
  'bidon',
  'journal',
] as const;
export type ShopMotif = (typeof SHOP_MOTIFS)[number];

const ColorSchema = v.pipe(v.string(), v.regex(/^#[0-9A-Fa-f]{6}$/u));
const ShelfSchema = v.strictObject({
  motif: v.picklist(SHOP_MOTIFS),
  nombre: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(14)),
  couleurs: v.pipe(v.array(ColorSchema), v.minLength(1), v.maxLength(8)),
});
export type ShopShelf = v.InferOutput<typeof ShelfSchema>;

export const ShopKindSchema = v.strictObject({
  id: v.pipe(v.string(), v.regex(SHOP_ID)),
  nom: v.pipe(v.string(), v.minLength(1), v.maxLength(60)),
  enseigne: v.pipe(v.string(), v.regex(SIGN_TEXT.pattern), v.maxLength(14)),
  frequence: v.pipe(v.number(), v.minValue(0), v.maxValue(5)),
  indices: v.pipe(v.array(v.pipe(v.string(), v.minLength(1))), v.maxLength(8)),
  couleurs: v.strictObject({ bois: ColorSchema, lettres: ColorSchema, fond: ColorSchema }),
  store: v.nullable(v.tuple([ColorSchema, ColorSchema])),
  porte: v.picklist(['gauche', 'droite']),
  etageres: v.pipe(v.array(ShelfSchema), v.minLength(1), v.maxLength(3)),
  pendus: v.exactOptional(ShelfSchema),
  pourquoi: v.pipe(v.string(), v.minLength(1)),
});
export type ShopKind = v.InferOutput<typeof ShopKindSchema>;

/** Code d'une travée qui n'est pas une boutique: porte d'immeuble. */
export const ENTRY_CODE = 0;
/** Travées d'un lot et genres au plus: quatre bits par travée dans un flottant exact (24 bits). */
export const SHOP_LIMITS = { bays: 6, kinds: 15 } as const;

/** Lit et range les genres (par identifiant): la même liste sur les deux machines. */
export function readShopKinds(files: Readonly<Record<string, unknown>>): readonly ShopKind[] {
  const kinds = Object.entries(files).map(([file, value]) => {
    const parsed = v.safeParse(ShopKindSchema, value);
    if (!parsed.success)
      throw new Error(`devanture ${file}: ${parsed.issues.map((i) => i.message).join('; ')}`);
    return parsed.output;
  });
  kinds.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (new Set(kinds.map((k) => k.id)).size !== kinds.length)
    throw new Error('devantures: deux genres portent le même identifiant');
  if (kinds.length > SHOP_LIMITS.kinds)
    throw new Error(`devantures: ${String(SHOP_LIMITS.kinds)} genres au plus`);
  return kinds;
}

const FILES = import.meta.glob<unknown>('./devantures/*.json', { eager: true, import: 'default' });
/** Les genres livrés. */
export const SHOP_KINDS: readonly ShopKind[] = readShopKinds(FILES);

/** Rangées de l'atlas pour `kinds` genres: la rangée des vitrines, puis d'autres au bout. */
export function atlasRows(kinds: number): number {
  return FACADE_ROW_COUNT + Math.max(0, Math.ceil(kinds / FACADE_ORDER.length) - 1);
}

/** Case d'un genre (rang `index`) dans l'atlas. */
export function shopCellAt(index: number): { readonly column: number; readonly row: number } {
  const columns = FACADE_ORDER.length;
  const line = Math.floor(index / columns);
  return {
    column: index % columns,
    row: line === 0 ? FACADE_ROWS.shop : FACADE_ROW_COUNT + line - 1,
  };
}

/** Range les codes des travées d'un lot dans un nombre (4 bits chacun, la première en bas). */
export function packBays(codes: readonly number[]): number {
  let packed = 0;
  const last = codes[codes.length - 1] ?? ENTRY_CODE;
  // Les places libres répètent la dernière travée: un point au bord du lot lit la bonne case.
  for (let i = SHOP_LIMITS.bays - 1; i >= 0; i--) packed = packed * 16 + (codes[i] ?? last);
  return packed;
}

/** Indice de commerce posé sur le trottoir: une place, et le genre qu'il annonce. */
export interface ShopHint {
  readonly x: number;
  readonly y: number;
  readonly kind: string;
  /** Un ensemble de meubles (une table et sa chaise): il garde sa boutique derrière lui. */
  readonly paired: boolean;
}

/**
 * Indices lus du mobilier de la carte. Un indice est un type de meuble (`caisse-de-legumes`) ou
 * un meuble entouré d'un autre (`table-a-manger+chaise`: une table qui a sa chaise à moins de
 * `pairReach` m, donc une terrasse et pas un étal).
 */
export function shopHints(
  map: Pick<MapDef, 'objects'>,
  kinds: readonly ShopKind[] = SHOP_KINDS,
): ShopHint[] {
  const out: ShopHint[] = [];
  for (const kind of kinds)
    for (const clue of kind.indices) {
      const [type, mate] = clue.split('+');
      for (const object of map.objects) {
        if (object.type !== type || object.when !== undefined) continue;
        const paired =
          mate === undefined ||
          map.objects.some(
            (o) =>
              o.type === mate &&
              Math.hypot(o.x - object.x, o.y - object.y) <= SHOP_SETTINGS.pairReach,
          );
        if (paired)
          out.push({ x: object.x, y: object.y, kind: kind.id, paired: mate !== undefined });
      }
    }
  return out;
}

/** Une boutique posée: milieu de sa travée, code de son genre. */
export interface PlacedShop {
  readonly x: number;
  readonly y: number;
  readonly code: number;
}

function textHash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Tirage de 0 à 1 (1 exclu) d'une place et d'un sel: entiers sur 32 bits, exact partout. */
function draw(x: number, y: number, salt: number): number {
  let h = Math.imul(Math.round(x * 4), 374761393) ^ Math.imul(Math.round(y * 4), 668265263) ^ salt;
  h = Math.imul(h ^ (h >>> 15), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 13), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Une face de rez-de-chaussée à garnir: ses lots, du bout gauche au bout droit vus du dehors. */
export interface ShopFace {
  readonly x: number;
  readonly y: number;
  /** Direction de la face (vers la droite, vue du dehors) et normale. */
  readonly ux: number;
  readonly uy: number;
  readonly nx: number;
  readonly ny: number;
  /** Travées de chaque lot, largeur d'une travée (m), ou celle de chacune si elles diffèrent. */
  readonly lots: readonly {
    readonly bays: number;
    readonly bay: number;
    readonly widths?: readonly number[];
  }[];
  /** Place de la porte de l'immeuble le long de la face (m), négative si elle est ailleurs. */
  readonly door: number;
}

/**
 * Les codes de chaque travée d'une face, lot par lot: 0 une porte d'immeuble, sinon le rang du
 * genre plus un. `declared`: les genres du plan, donnés dans l'ordre aux travées marchandes.
 */
export function assignShops(
  face: ShopFace,
  declared: readonly string[] = [],
  hints: readonly ShopHint[] = [],
  kinds: readonly ShopKind[] = SHOP_KINDS,
  /** Boutiques déjà posées (autres faces, immeubles voisins); celles de cette face s'y ajoutent. */
  placed: PlacedShop[] = [],
): number[][] {
  const s = SHOP_SETTINGS;
  const spots: { x: number; y: number; from: number; to: number }[] = [];
  let at = 0;
  for (const lot of face.lots)
    for (let b = 0; b < lot.bays; b++) {
      const wide = lot.widths?.[b] ?? lot.bay;
      const mid = at + wide / 2;
      spots.push({
        x: face.x + face.ux * mid,
        y: face.y + face.uy * mid,
        from: at,
        to: at + wide,
      });
      at += wide;
    }
  const rank = new Map(kinds.map((k, i) => [k.id, i] as const));
  const codes: (number | null)[] = spots.map((p) =>
    face.door >= p.from && face.door < p.to ? ENTRY_CODE : null,
  );
  // Ce que le trottoir annonce: la travée marchande la plus proche du meuble, sur sa face.
  if (declared.length === 0)
    for (const hint of hints) {
      const out = (hint.x - face.x) * face.nx + (hint.y - face.y) * face.ny;
      const along = (hint.x - face.x) * face.ux + (hint.y - face.y) * face.uy;
      const index = rank.get(hint.kind);
      if (index === undefined || out < 0 || out > s.hintReach) continue;
      if (along < 0 || along >= at) continue;
      let best = -1;
      // Au plus à une travée et demie: la travée d'à côté si le meuble est devant une porte.
      let gap = 1.5 * spots.reduce((w, p) => Math.max(w, p.to - p.from), 0);
      spots.forEach((p, i) => {
        if (codes[i] === ENTRY_CODE) return;
        const d = Math.abs((p.from + p.to) / 2 - along);
        if (d < gap) {
          gap = d;
          best = i;
        }
      });
      const spot = spots[best];
      if (spot === undefined) continue;
      // Deux cagettes côte à côte sont le même magasin: la travée voisine l'a déjà. Une terrasse,
      // elle, s'étend devant toute la devanture de son café.
      const same =
        !hint.paired &&
        ([best - 1, best + 1].some((i) => codes[i] === index + 1) ||
          placed.some(
            (o) => o.code === index + 1 && Math.hypot(o.x - spot.x, o.y - spot.y) < s.shop,
          ));
      if (!same) codes[best] = index + 1;
    }
  // Portes d'immeuble de plus: jamais deux de suite, jamais dans un lot sans autre boutique.
  let first = 0;
  for (const lot of face.lots) {
    for (let i = first; i < first + lot.bays; i++) {
      const p = spots[i];
      if (p === undefined || codes[i] !== null || lot.bays < 3) continue;
      if (codes[i - 1] === ENTRY_CODE || codes[i + 1] === ENTRY_CODE) continue;
      if (codes.slice(first, first + lot.bays).includes(ENTRY_CODE)) continue;
      if (draw(p.x, p.y, 0x51ed) < s.entryShare) codes[i] = ENTRY_CODE;
    }
    first += lot.bays;
  }
  let next = 0;
  spots.forEach((p, i) => {
    if (codes[i] !== null) return;
    if (declared.length > 0) {
      const index = rank.get(declared[next++ % declared.length] ?? '');
      codes[i] = index === undefined ? ENTRY_CODE : index + 1;
      return;
    }
    // Tirage pondéré, puis on écarte les genres déjà vus tout près de part et d'autre.
    let best = Infinity;
    const near = placed.filter((o) => Math.hypot(o.x - p.x, o.y - p.y) < s.again);
    kinds.forEach((kind, index) => {
      if (kind.frequence <= 0) return;
      let score = draw(p.x, p.y, textHash(kind.id)) / kind.frequence;
      for (let d = 1; d <= s.apart; d++)
        if (codes[i - d] === index + 1 || codes[i + d] === index + 1) score += 100 / d;
      for (const o of near)
        if (o.code === index + 1) score += 100 / (1 + Math.hypot(o.x - p.x, o.y - p.y));
      if (score < best) {
        best = score;
        codes[i] = index + 1;
      }
    });
    codes[i] ??= ENTRY_CODE;
  });
  spots.forEach((p, i) => {
    const code = codes[i] ?? ENTRY_CODE;
    if (code !== ENTRY_CODE) placed.push({ x: p.x, y: p.y, code });
  });
  first = 0;
  return face.lots.map((lot) => {
    const own = codes.slice(first, first + lot.bays).map((code) => code ?? ENTRY_CODE);
    first += lot.bays;
    return own;
  });
}
