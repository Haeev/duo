/**
 * Les formes de ville (ADR 0027): immeubles à lots peints, gares, commerces tenus, tours, kiosques et
 * quais, tirés des gabarits de la carte. Un lot de code à part (`loadCityCode`, `atlas-facades.ts`):
 * un lieu sans immeuble n'en a pas besoin, le démarrage ne le porte pas. Sans Three.js.
 */
import type { LayerName } from '../encre/couches';
import {
  type CityForm,
  isLandmark,
  type LandmarkForm,
  type MapDef,
} from '../../donnees/schemas/lieu';
import { type FacadeStyle, SIGN_TEXT } from '../../donnees/schemas/immeubles';
import { ENTRY_CODE } from './codes-de-travee';
import { assignShops, type PlacedShop, SHOP_KINDS, type ShopHint, shopHints } from './devantures';
import type { TradingHouse } from './eclairage';
import {
  CITY_SETTINGS,
  type CitySettings,
  FACADE_LOOKS,
  FACADE_ORDER,
  LANDMARK_SETTINGS,
  SHOP_SETTINGS,
} from './reglages-immeubles';
import { TILE_SETTINGS, type TileSettings } from './reglages-tuiles';
import {
  type BoxItem,
  type BuildingShape,
  doorSideOf,
  type FacadeQuad,
  hash01,
  type PaintedSign,
  type Side,
  useCityForms,
} from './terrain-rendu';
import { type BayRun, fitBays } from './travees';

function pick<T>(list: readonly T[], t: number): T {
  return list[Math.min(list.length - 1, Math.floor(t * list.length))] as T;
}

/** Nom d'un repère sur sa plaque: sans l'article, en capitales; vide s'il ne se peint pas. */
function plateName(name = ''): string {
  const text = name.replace(/^(l[ae]s? |l')/u, '').toUpperCase();
  return SIGN_TEXT.pattern.test(text) ? text : '';
}

function signColumn(signs: readonly PaintedSign[], text: string): number {
  return signs.findIndex((sign) => typeof sign !== 'string' && sign.text === text);
}

/**
 * Noms peints d'un lieu, dans l'ordre de l'atlas, autant que de colonnes: les gares (`sign` des
 * immeubles), puis les commerces tenus (`houses`), puis les tours.
 */
export function placeSigns(
  map: Pick<MapDef, 'buildings'>,
  houses: ReadonlyMap<string, TradingHouse> = new Map(),
): PaintedSign[] {
  const names = new Set<string>();
  const plates = new Map<string, PaintedSign>();
  const towers = new Map<string, PaintedSign>();
  const { tenant } = SHOP_SETTINGS;
  const { plaque } = LANDMARK_SETTINGS.tower.foot;
  for (const [id, building] of Object.entries(map.buildings ?? {})) {
    const form = building.form;
    if (form === undefined) continue;
    if ('sign' in form) names.add(form.sign);
    const house = houses.get(id);
    if (house !== undefined && house.name !== '' && !isLandmark(form) && form.ground === undefined)
      plates.set(house.name, {
        text: house.name,
        aspect: tenant.name / tenant.height,
        ...bandOf(form),
      });
    const text = plateName(building.name);
    if (isLandmark(form) && form.kind === 'tour' && text !== '')
      towers.set(text, {
        text,
        aspect: plaque.width / plaque.height,
        band: plaque.band,
        letters: plaque.letters,
      });
  }
  const sorted = (of: Map<string, PaintedSign>): PaintedSign[] =>
    [...of.keys()].sort().flatMap((key) => of.get(key) ?? []);
  return [...[...names].sort(), ...sorted(plates), ...sorted(towers)].slice(0, FACADE_ORDER.length);
}

/** Teintes du bandeau d'un commerce tenu: celles du genre que le plan déclare. */
function shopLook(form: CityForm): (typeof SHOP_KINDS)[number] | undefined {
  return SHOP_KINDS.find((kind) => kind.id === form.shops?.[0]) ?? SHOP_KINDS[0];
}

function bandOf(form: CityForm): { band: string; letters: string } {
  const look = shopLook(form)?.couleurs;
  return { band: look?.bois ?? '#5E3F2C', letters: look?.lettres ?? '#F2E4C4' };
}

/** Pose des volumes et des plaques le long d'une face: `u` m de son bout gauche, `out` en avant. */
function frontPen(
  face: { readonly left: [number, number]; readonly n: [number, number] },
  walls: BoxItem[],
  plates: FacadeQuad[],
): {
  point: (u: number, out: number) => [number, number];
  box: (
    u: number,
    out: number,
    w: number,
    d: number,
    base: number,
    h: number,
    color: string,
    layer?: LayerName,
  ) => void;
  quad: (
    u: number,
    out: number,
    w: number,
    base: number,
    h: number,
    color: string,
    more: Partial<FacadeQuad>,
  ) => void;
} {
  const [nx, nz] = face.n;
  const point = (u: number, out: number): [number, number] => [
    face.left[0] + nz * u + nx * out,
    face.left[1] - nx * u + nz * out,
  ];
  return {
    point,
    box: (u, out, w, d, base, h, color, layer = 'plain') => {
      const [x, z] = point(u, out);
      const along = nx === 0;
      walls.push({ x, z, base, w: along ? w : d, h, d: along ? d : w, yaw: 0, color, layer });
    },
    quad: (u, out, w, base, h, color, more) => {
      const [x0, z0] = point(u - w / 2, out);
      const [x1, z1] = point(u + w / 2, out);
      plates.push({
        x0,
        z0,
        x1,
        z1,
        top: base + h,
        bottom: base,
        nx,
        nz,
        variant: 0,
        ground: h,
        floor: 0,
        bay: w,
        door: -1,
        seed: 0,
        color,
        ...more,
      });
    },
  };
}

/**
 * Devanture d'un commerce tenu, sur une face de boutiques: un seul bandeau, le nom peint au droit
 * de la porte (ou au milieu), et dans la travée de porte une entrée en volume: piédroits, panneau
 * de bois, deux vantaux vitrés et leur imposte. Les vitres s'éteignent avec le commerce.
 */
function tenantFront(
  pen: ReturnType<typeof frontPen>,
  length: number,
  doorway: { readonly u: number; readonly width: number } | null,
  form: CityForm,
  sign: number,
  slot: number,
): void {
  const t = SHOP_SETTINGS.tenant;
  const { band, letters } = bandOf(form);
  const name = Math.min(t.name, length - 0.4);
  const mid = Math.min(length - name / 2 - 0.2, Math.max(name / 2 + 0.2, doorway?.u ?? length / 2));
  pen.box(length / 2, t.proud / 2, length - 0.1, t.proud, t.base, t.height, band);
  if (sign >= 0)
    pen.quad(mid, t.proud + 0.015, name, t.base, t.height, band, { plaque: { sign }, slot });
  if (doorway === null) return;
  const { u, width } = doorway;
  const frame = '#4A2620';
  pen.box(u, 0.03, width, 0.06, 0, t.base, band);
  for (const side of [-1, 1]) {
    // Piédroits sur socle: les lanternes s'y accrochent.
    pen.box(u + side * (width / 2 + 0.1), 0.08, t.pier, 0.16, 0, t.base, band);
    pen.box(u + side * (width / 2 + 0.1), 0.1, t.pier + 0.06, 0.2, 0, 0.34, frame);
    // Un vantail: cadre, vitre, panneau du bas, poignée de laiton.
    const leaf = t.door / 2;
    const at = u + (side * leaf) / 2;
    pen.box(at, 0.05, leaf - 0.02, 0.1, 0, 2.3, frame);
    pen.quad(at, 0.112, leaf - 0.26, 0.72, 1.44, t.glass, { plaque: { sign: -1 }, slot });
    pen.box(at, 0.06, leaf - 0.26, 0.12, 0.14, 0.44, band);
    pen.box(u + side * 0.08, 0.08, 0.05, 0.14, 1.05, 0.34, letters);
  }
  pen.box(u, 0.05, t.door + 0.02, 0.1, 2.3, t.base - 2.3, frame);
  pen.quad(u, 0.112, t.door - 0.22, 2.42, t.base - 2.54, t.glass, { plaque: { sign: -1 }, slot });
}

/**
 * Le devant d'une gare, sur la face de sa porte: la marquise de fer et de verre en saillie
 * devant le porche (deux colonnes de fonte, longerons, côtes, verre), et, si le gabarit nomme la
 * gare, le fronton posé sur la corniche au droit de la porte (attique au nom peint, fronton à
 * horloge, épaisseur de pierre). Tout dans les murs du bâtiment: effacé avec lui.
 */
function stationFront(
  at: {
    readonly face: { readonly left: [number, number]; readonly n: [number, number] };
    readonly length: number;
    readonly doorU: number;
    readonly top: number;
    readonly ground: number;
    readonly form: CityForm;
    readonly signs: readonly PaintedSign[];
    readonly city: CitySettings;
  },
  facades: FacadeQuad[],
  walls: BoxItem[],
): void {
  const { face, length, doorU, top, ground, form, signs, city } = at;
  const [nx, nz] = face.n;
  const look = FACADE_LOOKS[form.facades[0] ?? 'pierre-grise'];
  const { point, box } = frontPen(face, walls, facades);
  // Marquise: centrée sur la porte, bornée à la face.
  const m = city.station.marquise;
  const width = Math.min(length - 0.6, look.bay * m.bays);
  const mid = Math.min(length - width / 2 - 0.3, Math.max(width / 2 + 0.3, doorU));
  const under = Math.min(m.under, ground - 0.4);
  // Verre posé sur les fers, longerons sur les trois côtés libres, côtes en travers.
  box(mid, m.depth / 2, width, m.depth, under + m.beam, m.thickness, m.glass, 'plain');
  box(mid, m.depth - 0.06, width + 0.1, 0.12, under, m.beam + m.thickness + 0.04, m.iron, 'plain');
  for (const side of [-1, 1]) {
    box(mid + (side * width) / 2, m.depth / 2, 0.1, m.depth, under, m.beam, m.iron, 'plain');
    // Colonne de fonte sous l'angle avant, socle et chapiteau.
    box(
      mid + side * (width / 2 - 0.15),
      m.depth - 0.2,
      m.column,
      m.column,
      0,
      under,
      m.iron,
      'plain',
    );
    box(
      mid + side * (width / 2 - 0.15),
      m.depth - 0.2,
      m.column * 2.2,
      m.column * 2.2,
      0,
      0.35,
      m.iron,
      'plain',
    );
  }
  // Fers à vitrage posés sur le verre (on les voit d'en haut), et lambrequin festonné de tôle
  // peinte qui pend devant et sur les côtés: ce qui fait lire une marquise et non une table.
  const ribs = Math.max(2, Math.round(width / m.rib));
  for (let k = 1; k < ribs; k++)
    box(
      mid - width / 2 + (width * k) / ribs,
      m.depth / 2,
      0.05,
      m.depth,
      under + m.beam,
      m.thickness + 0.04,
      m.iron,
      'plain',
    );
  box(
    mid,
    m.depth + 0.02,
    width + 0.14,
    0.04,
    under - m.valance,
    m.valance,
    m.valanceColor,
    'plain',
  );
  for (const side of [-1, 1])
    box(
      mid + side * (width / 2 + 0.07),
      m.depth / 2,
      0.04,
      m.depth,
      under - m.valance,
      m.valance,
      m.valanceColor,
      'plain',
    );
  // Fronton: seulement pour une gare nommée.
  const sign = form.sign === undefined ? -1 : signs.indexOf(form.sign);
  if (sign < 0) return;
  const f = city.station.fronton;
  const fw = Math.min(f.width, length - 1);
  const fc = Math.min(length - fw / 2 - 0.5, Math.max(fw / 2 + 0.5, doorU));
  const [x0, z0] = point(fc - fw / 2, 0);
  const [x1, z1] = point(fc + fw / 2, 0);
  facades.push({
    x0,
    z0,
    x1,
    z1,
    top: top + f.attic,
    bottom: top,
    nx,
    nz,
    variant: 0,
    ground,
    floor: 0,
    bay: fw,
    door: -1,
    seed: 0,
    color: f.trim,
    fronton: { attic: f.attic, peak: f.pediment, depth: f.depth, sign },
  });
}

/**
 * Un immeuble de ville (ADR 0027): chaque face coupée en lots peints (un quadrilatère chacun),
 * corniche et bandeau du rez-de-chaussée en saillie, toit de tuiles, de zinc ou en terrasse. Ni
 * lampe ni fenêtre éclairante: la nuit, les fenêtres s'allument dans la texture.
 */
export function cityShape(
  id: string,
  rect: { x: number; y: number; w: number; h: number },
  door: { x: number; y: number } | null,
  form: CityForm,
  city: CitySettings = CITY_SETTINGS,
  settings: TileSettings = TILE_SETTINGS,
  signs: readonly PaintedSign[] = [],
  hints: readonly ShopHint[] = [],
  placed: PlacedShop[] = [],
  /** Le commerce tenu dans l'immeuble: son nom en façade et ses heures. */
  house?: TradingHouse,
  /** Un joueur entre par la porte. */
  entered = false,
): BuildingShape {
  const top = form.cornice;
  // Un cinquième commerce du lieu n'a pas de rang: des vitrines anonymes, à son nom quand même.
  const slot = house === undefined || house.slot < 0 ? undefined : house.slot;
  // Un édifice (une gare aussi) est un seul bâtiment: une seule variante sur toutes ses faces,
  // pas des lots de rapport qui alternent.
  const station = form.ground === 'gare';
  const edifice = form.ground === 'edifice' || station;
  const alongX = rect.w >= rect.h;
  /** Limites de lots le long du faîtage (murs mitoyens): on y pose les souches. */
  const party: number[] = [];
  const ground = form.levels === 1 ? top : Math.min(city.groundFloor, top * 0.6);
  const [lowest, highest] = city.floorRange;
  const floor =
    form.levels === 1
      ? top
      : Math.min(highest, Math.max(lowest, (top - ground) / (form.levels - 1)));
  const salt = Math.floor(hash01(rect.x, rect.y, 11) * 1000);
  const doorSide = door === null ? null : doorSideOf(rect, door);
  const walls: BoxItem[] = [];
  const facades: FacadeQuad[] = [];
  const plates: FacadeQuad[] = [];
  const faces: readonly {
    side: Side;
    left: [number, number];
    right: [number, number];
    n: [number, number];
  }[] = [
    {
      side: 'south',
      left: [rect.x, rect.y + rect.h],
      right: [rect.x + rect.w, rect.y + rect.h],
      n: [0, 1],
    },
    { side: 'north', left: [rect.x + rect.w, rect.y], right: [rect.x, rect.y], n: [0, -1] },
    {
      side: 'east',
      left: [rect.x + rect.w, rect.y + rect.h],
      right: [rect.x + rect.w, rect.y],
      n: [1, 0],
    },
    { side: 'west', left: [rect.x, rect.y], right: [rect.x, rect.y + rect.h], n: [-1, 0] },
  ];
  const cornice = city.cornice;
  const lotsOf = (length: number): number =>
    // Lots: des immeubles de rapport côte à côte, de largeur égale, aucun sous le minimum.
    // Un édifice: un seul lot par face (aucun trait de mitoyenneté au milieu de sa façade).
    edifice
      ? 1
      : Math.max(
          1,
          Math.min(Math.round(length / city.lot.target), Math.floor(length / city.lot.min)),
        );
  const doorOn = (face: (typeof faces)[number]): number =>
    door !== null && doorSide === face.side
      ? (door.x - face.left[0]) * face.n[1] - (door.y - face.left[1]) * face.n[0]
      : -1;
  /**
   * Limites des lots d'une face. Celle qui tomberait dans la travée de porte passe à son bord; un
   * mur mitoyen traverse l'immeuble, donc la face d'en face a les mêmes limites, et la souche posée
   * dessus reste au droit du joint.
   */
  const lotCuts = (face: (typeof faces)[number], length: number, lots: number): number[] => {
    const cuts = Array.from({ length: lots + 1 }, (_, k) => (k * length) / lots);
    const across = faces.find((f) => f.n[0] === -face.n[0] && f.n[1] === -face.n[1]);
    const own = doorOn(face);
    const other = across === undefined ? -1 : doorOn(across);
    const doorU = own >= 0 ? own : other >= 0 ? length - other : -1;
    if (doorU < 0) return cuts;
    const wide = FACADE_LOOKS[form.facades[0] ?? 'pierre-blonde'].bay;
    for (let k = 1; k < lots; k++) {
      const gap = (k * length) / lots - doorU;
      if (Math.abs(gap) >= wide) continue;
      // Du même côté sur les deux faces: vers l'est ou le sud quand la porte est à cheval.
      const forward = face.n[1] - face.n[0] > 0 ? 1 : -1;
      const side = Math.abs(gap) < 1e-6 ? forward : Math.sign(gap);
      cuts[k] = doorU + (side * wide) / 2;
    }
    return cuts;
  };
  faces.forEach((face, f) => {
    const length = Math.hypot(face.right[0] - face.left[0], face.right[1] - face.left[1]);
    const ux = (face.right[0] - face.left[0]) / length;
    const uz = (face.right[1] - face.left[1]) / length;
    const lots = lotsOf(length);
    const start = Math.floor(hash01(salt, f, 21) * form.facades.length);
    const doorU = doorOn(face);
    const long = (face.side === 'north' || face.side === 'south') === alongX;
    const styleOf = (k: number): FacadeStyle =>
      form.facades[edifice ? 0 : (start + k) % form.facades.length] ?? 'pierre-blonde';
    const cuts = lotCuts(face, length, lots);
    /** Travées du lot `k`, d'un bout à l'autre: égales, ou calées sur la porte. */
    const runsOf = (k: number): readonly BayRun[] => {
      const [u0, u1] = [cuts[k] ?? 0, cuts[k + 1] ?? length];
      const { bay } = FACADE_LOOKS[styleOf(k)];
      if (doorU > u0 && doorU < u1) return fitBays(doorU - u0, u1 - doorU, bay);
      const bays = Math.max(1, Math.round((u1 - u0) / bay));
      return [{ bays, bay: (u1 - u0) / bays, door: false }];
    };
    const runs = Array.from({ length: lots }, (_, k) => runsOf(k));
    // Boutiques: toute la face d'un coup, pour qu'un genre ne revienne pas d'un lot au suivant.
    const plain = edifice || form.yard?.includes(face.side) === true;
    const shops = plain
      ? null
      : assignShops(
          {
            x: face.left[0],
            y: face.left[1],
            ux,
            uy: uz,
            nx: face.n[0],
            ny: face.n[1],
            lots: runs.map((list) => ({
              bays: list.reduce((sum, run) => sum + run.bays, 0),
              bay: 0,
              widths: list.flatMap((run) => Array.from({ length: run.bays }, () => run.bay)),
            })),
            door: doorU,
          },
          form.shops,
          hints,
          SHOP_KINDS,
          placed,
        );
    for (let k = 0; k < lots; k++) {
      const style = styleOf(k);
      if (long && k > 0 && !edifice) {
        const cut = cuts[k] ?? 0;
        const at = alongX ? face.left[0] + ux * cut : face.left[1] + uz * cut;
        if (!party.some((p) => Math.abs(p - at) < 0.5)) party.push(at);
      }
      const look = FACADE_LOOKS[style];
      const list = runs[k] ?? [];
      const bays = list.reduce((sum, run) => sum + run.bays, 0);
      // La travée de porte d'un commerce tenu est de son bois: son entrée en volume est devant.
      const own = shops?.[k];
      const shop = own?.find((code) => code !== ENTRY_CODE);
      const codes =
        slot === undefined || shop === undefined
          ? own
          : own?.map((code) => (code === ENTRY_CODE ? shop : code));
      const u0 = cuts[k] ?? 0;
      const wide = (cuts[k + 1] ?? length) - u0;
      const local = doorU >= u0 && doorU < u0 + wide ? doorU - u0 : -1;
      facades.push({
        x0: face.left[0] + ux * u0,
        z0: face.left[1] + uz * u0,
        x1: face.left[0] + ux * (u0 + wide),
        z1: face.left[1] + uz * (u0 + wide),
        top,
        nx: face.n[0],
        nz: face.n[1],
        variant: Math.max(0, FACADE_ORDER.indexOf(style)),
        ground,
        floor,
        bay: wide / bays,
        door: local,
        seed: hash01(salt, f * 16 + k, 22),
        color: look.wall,
        ...(codes === undefined ? {} : { bays: codes }),
        ...(plain ? { edifice: true } : {}),
        ...(station ? { station: true } : {}),
        ...(local < 0 ? {} : { runs: list }),
        ...(slot === undefined ? {} : { slot }),
      });
    }
    if (slot !== undefined && house !== undefined && !edifice) {
      const doorway = runs.flat().find((run) => run.door);
      tenantFront(
        frontPen(face, walls, plates),
        length,
        doorway === undefined ? null : { u: doorU, width: doorway.bay },
        form,
        signColumn(signs, house.name),
        slot,
      );
    }
    if (station && doorU >= 0)
      stationFront({ face, length, doorU, top, ground, form, signs, city }, facades, walls);
    // Saillies: la corniche au sommet, le bandeau au-dessus du rez-de-chaussée. Les faces nord
    // et sud débordent aux deux bouts pour fermer les angles.
    const along = face.side === 'north' || face.side === 'south';
    const reach = along ? length + cornice.depth * 2 : length;
    const mx = (face.left[0] + face.right[0]) / 2 + (face.n[0] * cornice.depth) / 2;
    const mz = (face.left[1] + face.right[1]) / 2 + (face.n[1] * cornice.depth) / 2;
    walls.push({
      x: mx,
      z: mz,
      base: top - cornice.height,
      w: along ? reach : cornice.depth,
      h: cornice.height,
      d: along ? cornice.depth : reach,
      yaw: 0,
      color: cornice.color,
      layer: 'face',
    });
    if (form.levels > 1) {
      const band = city.band;
      const bx = (face.left[0] + face.right[0]) / 2 + (face.n[0] * band.depth) / 2;
      const bz = (face.left[1] + face.right[1]) / 2 + (face.n[1] * band.depth) / 2;
      const bandReach = along ? length + band.depth * 2 : length;
      walls.push({
        x: bx,
        z: bz,
        base: ground - band.height / 2,
        w: along ? bandReach : band.depth,
        h: band.height,
        d: along ? band.depth : bandReach,
        yaw: 0,
        color: cornice.color,
        layer: 'face',
      });
    }
  });
  const short = Math.min(rect.w, rect.h);
  let roof: BuildingShape['roof'];
  const glass: BoxItem[] = [];
  /** Ce qui est posé sur le toit (souches, faîtage, édicule): effacé avec lui, pas avec les murs. */
  const roofBoxes: BoxItem[] = [];
  if (form.roof === 'terrasse') {
    const t = city.terrace;
    // Acrotère: un muret posé sur le nu des façades, tout autour de la dalle.
    const parapet = (x: number, z: number, w: number, d: number): void => {
      walls.push({
        x,
        z,
        base: top,
        w,
        h: t.parapet,
        d,
        yaw: 0,
        color: t.parapetColor,
        layer: 'face',
      });
    };
    parapet(rect.x + rect.w / 2, rect.y + t.thickness / 2, rect.w, t.thickness);
    parapet(rect.x + rect.w / 2, rect.y + rect.h - t.thickness / 2, rect.w, t.thickness);
    parapet(rect.x + t.thickness / 2, rect.y + rect.h / 2, t.thickness, rect.h - t.thickness * 2);
    parapet(
      rect.x + rect.w - t.thickness / 2,
      rect.y + rect.h / 2,
      t.thickness,
      rect.h - t.thickness * 2,
    );
    const seed = hash01(salt, 5, 31);
    roof = {
      cx: rect.x + rect.w / 2,
      cz: rect.y + rect.h / 2,
      w: rect.w,
      d: rect.h,
      base: top + 0.02,
      ridge: 0,
      alongX,
      color: t.color,
      layer: 'slab',
      form: 'flat',
      paint: 'gravel',
      seed,
    };
    // L'édicule de l'escalier (par où l'on sort sur le toit) au tiers du grand côté, et un
    // lanterneau vitré au-dessus de la cage, à l'autre tiers. Posés sur la dalle (pas sur
    // l'acrotère), tournés selon le grand côté.
    const side = seed < 0.5 ? -1 : 1;
    const along = alongX ? rect.w : rect.h;
    const k = t.kiosk;
    const l = t.lantern;
    const at = (share: number): { x: number; z: number } => {
      const a = (alongX ? rect.x : rect.y) + along / 2 + side * share * along;
      const b = alongX ? rect.y + rect.h / 2 : rect.x + rect.w / 2;
      return alongX ? { x: a, z: b } : { x: b, z: a };
    };
    if (along > k.d + l.d + 4 && short > k.w + 2) {
      const ek = at(0.22);
      roofBoxes.push(
        {
          ...ek,
          base: top + 0.02,
          w: alongX ? k.d : k.w,
          h: k.h,
          d: alongX ? k.w : k.d,
          yaw: 0,
          color: k.color,
          layer: 'face',
        },
        {
          ...ek,
          base: top + 0.02 + k.h,
          w: (alongX ? k.d : k.w) + 0.3,
          h: 0.18,
          d: (alongX ? k.w : k.d) + 0.3,
          yaw: 0,
          color: k.slab,
          layer: 'slab',
        },
      );
      const el = at(-0.18);
      roofBoxes.push({
        ...el,
        base: top + 0.02,
        w: (alongX ? l.d : l.w) + 0.2,
        h: 0.3,
        d: (alongX ? l.w : l.d) + 0.2,
        yaw: 0,
        color: l.frame,
        layer: 'face',
      });
      glass.push({
        ...el,
        base: top + 0.32,
        w: alongX ? l.d : l.w,
        h: l.h - 0.3,
        d: alongX ? l.w : l.d,
        yaw: 0,
        color: CITY_SETTINGS.zinc.skylight.glass,
        glow: 'window',
      });
    }
  } else if (form.roof === 'zinc') {
    const z = city.zinc;
    const ridge = Math.min(z.ridgeMax, short * z.ridgeShare);
    const cx = rect.x + rect.w / 2;
    const cz = rect.y + rect.h / 2;
    const w = rect.w + z.overhang * 2;
    const d = rect.h + z.overhang * 2;
    roof = {
      cx,
      cz,
      w,
      d,
      base: top,
      ridge,
      alongX,
      color: z.color,
      layer: 'plain',
      across: true,
      form: 'hip',
      paint: 'zinc',
      seed: hash01(salt, 6, 32),
    };
    // Faîtage: un boudin de zinc le long de la ligne de faîte (croupe: elle s'arrête à une
    // demi-profondeur des bouts).
    const half = (alongX ? w : d) / 2;
    const run = (alongX ? d : w) / 2;
    const ridgeHalf = Math.max(0, half - run);
    const roll = z.ridgeRoll;
    if (ridgeHalf > 0.2)
      roofBoxes.push({
        x: cx,
        z: cz,
        base: top + ridge - roll.height * 0.5,
        w: alongX ? ridgeHalf * 2 + roll.width : roll.width,
        h: roll.height,
        d: alongX ? roll.width : ridgeHalf * 2 + roll.width,
        yaw: 0,
        color: roll.color,
        layer: 'face',
      });
    // Souches de cheminée à cheval sur le faîtage, au droit des murs mitoyens; un corps d'un seul
    // lot en a une à chaque bout du faîtage (ou une au milieu s'il est presque carré).
    const centre = alongX ? cx : cz;
    const stacks =
      party.length > 0
        ? party
        : ridgeHalf > 1.5
          ? [centre - ridgeHalf + 0.8, centre + ridgeHalf - 0.8]
          : [centre];
    const c = city.chimney;
    for (const a of stacks) {
      // Hauteur du toit sous le bout le plus bas de la souche: elle y entre, sans jour dessous.
      const fromRidge = Math.max(0, Math.abs(a - centre) - ridgeHalf) + c.along / 2;
      const low = top + ridge * Math.max(0, 1 - Math.max(fromRidge, c.across / 2) / run) - 0.08;
      const peak = top + ridge + c.above;
      const x = alongX ? a : cx;
      const zz = alongX ? cz : a;
      const sw = alongX ? c.along : c.across;
      const sd = alongX ? c.across : c.along;
      roofBoxes.push(
        { x, z: zz, base: low, w: sw, h: peak - low, d: sd, yaw: 0, color: c.color, layer: 'wall' },
        {
          x,
          z: zz,
          base: peak,
          w: sw + c.cap.grow * 2,
          h: c.cap.height,
          d: sd + c.cap.grow * 2,
          yaw: 0,
          color: c.cap.color,
          layer: 'face',
        },
      );
      const pots = Math.max(1, Math.floor((c.across - 0.2) / c.pot.step));
      for (let p = 0; p < pots; p++) {
        const off = (p - (pots - 1) / 2) * c.pot.step;
        roofBoxes.push({
          x: alongX ? x : x + off,
          z: alongX ? zz + off : zz,
          base: peak + c.cap.height,
          w: c.pot.size,
          h: c.pot.height * (0.85 + 0.3 * hash01(a, p, 33)),
          d: c.pot.size,
          yaw: 0,
          color: c.pot.color,
          layer: 'face',
        });
      }
    }
  } else {
    const b = settings.building;
    roof = {
      cx: rect.x + rect.w / 2,
      cz: rect.y + rect.h / 2,
      w: rect.w + b.overhang * 2 + cornice.depth * 2,
      d: rect.h + b.overhang * 2 + cornice.depth * 2,
      base: top,
      ridge: Math.min(b.ridgeMax, short * b.ridgeShare),
      alongX,
      color: pick(b.roofColors, hash01(salt, 2, 13)),
    };
  }
  return {
    id,
    walls,
    glass,
    roof,
    roofBoxes,
    facades,
    ...(plates.length > 0 ? { plates } : {}),
    wallHeight: top,
    doorSide,
    rect,
    ...(entered && door !== null ? { entrance: door } : {}),
    lamps: [],
    windows: [],
  };
}

/**
 * Un repère de ville (gabarit `tour`, `kiosque`, `quai`): forme de prototype à la hauteur dite,
 * en attendant son modèle.
 */
export function landmarkShape(
  id: string,
  rect: { x: number; y: number; w: number; h: number },
  door: { x: number; y: number } | null,
  form: LandmarkForm,
  look: typeof LANDMARK_SETTINGS = LANDMARK_SETTINGS,
  /** Colonne de l'atlas où son nom est peint (-1: aucune plaque). */
  sign = -1,
): BuildingShape {
  const walls: BoxItem[] = [];
  const facades: FacadeQuad[] = [];
  const plates: FacadeQuad[] = [];
  const cx = rect.x + rect.w / 2;
  const cz = rect.y + rect.h / 2;
  const doorSide = door === null ? null : doorSideOf(rect, door);
  const salt = Math.floor(hash01(rect.x, rect.y, 11) * 1000);
  const box = (
    w: number,
    d: number,
    base: number,
    h: number,
    color: string,
    layer: LayerName,
  ): void => {
    walls.push({ x: cx, z: cz, base, w, h, d, yaw: 0, color, layer });
  };
  const shape = (roof: BuildingShape['roof'], wallHeight: number): BuildingShape => ({
    id,
    walls,
    glass: [],
    roof,
    landmark: form.kind,
    ...(facades.length > 0 ? { facades } : {}),
    ...(plates.length > 0 ? { plates } : {}),
    wallHeight,
    doorSide,
    rect,
    lamps: [],
    windows: [],
  });

  if (form.kind === 'quai') {
    // Plate-forme pleine, bordure de pierre claire sur les deux grands côtés (le bord des voies,
    // où l'on monte en voiture), légèrement en saillie au-dessus du dallage.
    const p = look.platform;
    box(rect.w, rect.h, 0, form.height, p.color, 'slab');
    const alongX = rect.w >= rect.h;
    for (const s of [-1, 1]) {
      const off = s * ((alongX ? rect.h : rect.w) / 2 - p.coping.width / 2);
      walls.push({
        x: alongX ? cx : cx + off,
        z: alongX ? cz + off : cz,
        base: form.height - 0.12,
        w: alongX ? rect.w : p.coping.width,
        h: 0.12 + p.coping.proud,
        d: alongX ? p.coping.width : rect.h,
        yaw: 0,
        color: p.coping.color,
        layer: 'face',
      });
    }
    return shape(null, form.height);
  }

  if (form.kind === 'kiosque') {
    // Caisse vert sombre, affiches sur les faces, frise d'enseigne, toit en pavillon débordant.
    const k = look.kiosk;
    const w = Math.max(1.5, rect.w - k.body.inset * 2);
    const d = Math.max(1.5, rect.h - k.body.inset * 2);
    const eave = Math.min(k.body.height + k.frieze.height, form.height * 0.72);
    box(w, d, 0, eave - k.frieze.height, k.body.color, 'wood');
    box(w + 0.08, d + 0.08, eave - k.frieze.height, k.frieze.height, k.frieze.color, 'face');
    // Affiches: deux par face, au-dessus du comptoir, collées sur la caisse.
    const faces: readonly [number, number, number, number][] = [
      [0, d / 2, 1, 0],
      [0, -d / 2, 1, 0],
      [w / 2, 0, 0, 1],
      [-w / 2, 0, 0, 1],
    ];
    faces.forEach(([fx, fz, ax, az], f) => {
      const span = ax !== 0 ? w : d;
      for (let i = 0; i < 2; i++) {
        const off = (i - 0.5) * span * 0.45;
        walls.push({
          x: cx + fx + ax * off + (fx === 0 ? 0 : Math.sign(fx) * 0.02),
          z: cz + fz + az * off + (fz === 0 ? 0 : Math.sign(fz) * 0.02),
          base: 1.0,
          w: ax !== 0 ? span * 0.36 : 0.04,
          h: 0.95,
          d: az !== 0 ? span * 0.36 : 0.04,
          yaw: 0,
          color: pick(k.posters, hash01(salt, f * 2 + i, 34)),
          layer: 'plain',
        });
      }
    });
    const o = k.roof.overhang;
    const ridgeTop = form.height - k.finial.height;
    box(
      k.finial.width,
      k.finial.width,
      ridgeTop - 0.1,
      k.finial.height + 0.1,
      k.finial.color,
      'face',
    );
    return shape(
      {
        cx,
        cz,
        w: rect.w + o * 2 - k.body.inset * 2,
        d: rect.h + o * 2 - k.body.inset * 2,
        base: eave,
        ridge: Math.max(0.3, ridgeTop - eave),
        alongX: rect.w >= rect.h,
        color: k.roof.color,
        layer: 'roof',
        form: 'hip',
        // Tôle à joints debout, sans tabatière.
        paint: 'zinc',
        seed: -1,
      },
      eave,
    );
  }

  // Tour d'horloge: fût carré, socle d'un niveau si l'emprise déborde du fût, cadrans peints sur
  // les quatre faces sous la corniche, toit en pavillon et épi.
  const t = look.tower;
  const side = Math.min(t.side.max, Math.max(t.side.min, Math.min(rect.w, rect.h) - 1));
  if (Math.max(rect.w, rect.h) > side + 2)
    box(rect.w, rect.h, 0, t.plinth.height, t.plinth.color, 'wall');
  const roofHeight = form.height * t.roofShare;
  const shaftTop = form.height - roofHeight;
  const dialY = shaftTop - t.dial.below;
  const radius = side * t.dial.radius;
  const h = side / 2;
  const corners: readonly [number, number, number, number, number, number][] = [
    [cx - h, cz + h, cx + h, cz + h, 0, 1],
    [cx + h, cz - h, cx - h, cz - h, 0, -1],
    [cx + h, cz + h, cx + h, cz - h, 1, 0],
    [cx - h, cz - h, cx - h, cz + h, -1, 0],
  ];
  corners.forEach(([x0, z0, x1, z1, nx, nz], f) => {
    facades.push({
      x0,
      z0,
      x1,
      z1,
      top: shaftTop,
      nx,
      nz,
      variant: 0,
      ground: shaftTop,
      floor: shaftTop,
      bay: side,
      door: -1,
      seed: hash01(salt, f, 35),
      color: t.wall,
      dial: { y: dialY, radius },
    });
  });
  if (door !== null && doorSide !== null)
    towerFoot(rect, side, door, doorSide, sign, look, walls, plates);
  // Corniche sous le toit, bandeau sous l'étage des cadrans.
  box(
    side + t.cornice.depth * 2,
    side + t.cornice.depth * 2,
    shaftTop - t.cornice.height,
    t.cornice.height,
    t.trim,
    'face',
  );
  box(side + 0.24, side + 0.24, dialY - radius - 0.75, 0.3, t.trim, 'face');
  const ridgeTop = form.height - t.finial.height;
  box(
    t.finial.width,
    t.finial.width,
    ridgeTop - 0.2,
    t.finial.height + 0.2,
    t.finial.color,
    'face',
  );
  return shape(
    {
      cx,
      cz,
      w: side + t.cornice.depth * 2,
      d: side + t.cornice.depth * 2,
      base: shaftTop,
      ridge: Math.max(1, ridgeTop - shaftTop),
      alongX: true,
      color: t.roofColor,
      layer: 'plain',
      form: 'hip',
      paint: 'zinc',
      // Pavillon d'une tour: ni tabatière ni lucarne.
      seed: -1,
    },
    shaftTop,
  );
}

/**
 * Pied d'une tour (`LANDMARK_SETTINGS.tower.foot`): c'est tout ce que la caméra du jeu en voit.
 * Soubassement sur le pourtour, et sur la face de la porte un petit avant-corps: porte de service
 * encadrée et sa marche, plaque au nom, horloge basse. Meurtrières de l'escalier sur le fût.
 */
function towerFoot(
  rect: { x: number; y: number; w: number; h: number },
  side: number,
  door: { x: number; y: number },
  doorSide: Side,
  sign: number,
  look: typeof LANDMARK_SETTINGS,
  walls: BoxItem[],
  plates: FacadeQuad[],
): void {
  const { foot, trim, plinth, wall } = look.tower;
  const { base, front, step, door: leaf, plaque, dial, slit } = foot;
  const cx = rect.x + rect.w / 2;
  const cz = rect.y + rect.h / 2;
  walls.push({
    x: cx,
    z: cz,
    base: 0,
    w: rect.w + base.proud * 2,
    h: base.height,
    d: rect.h + base.proud * 2,
    yaw: 0,
    color: base.color,
    layer: 'wall',
  });
  const normals = { south: [0, 1], north: [0, -1], east: [1, 0], west: [-1, 0] } as const;
  for (const [name, [nx, nz]] of Object.entries(normals)) {
    const long = nx === 0 ? rect.w : rect.h;
    const deep = nx === 0 ? rect.h : rect.w;
    // Meurtrières: l'escalier monte dans le fût, une par volée; la première éclaire le socle.
    const middle: [number, number] = [cx - (nz * long) / 2, cz + (nx * long) / 2];
    const pen = frontPen(
      { left: [middle[0] + (nx * deep) / 2, middle[1] + (nz * deep) / 2], n: [nx, nz] },
      walls,
      plates,
    );
    for (const y of slit.rows) {
      const low = y + slit.height < plinth.height;
      const out = low ? 0 : (side - deep) / 2;
      const spots = low ? [long * 0.16, long * 0.84] : [long / 2];
      for (const u of spots) {
        pen.box(u, out + 0.02, slit.width + 0.24, 0.04, y - 0.12, slit.height + 0.24, trim);
        pen.box(u, out + 0.03, slit.width, 0.06, y, slit.height, slit.color);
      }
    }
    if (name !== doorSide) continue;
    const at = nx === 0 ? (door.x - middle[0]) * nz : (middle[1] - door.y) * nx;
    const p = front.proud;
    pen.box(at, p / 2, front.width, p, 0, front.height, wall, 'wall');
    pen.box(at, p / 2 + 0.05, front.width + 0.1, p + 0.1, 0, base.height, base.color, 'wall');
    // Couronnement de l'avant-corps, et sa deuxième assise en retrait.
    pen.box(at, p / 2 + 0.08, front.width + 0.3, p + 0.16, front.height, 0.26, trim, 'face');
    pen.box(at, p / 2, front.width - 0.5, p, front.height + 0.26, 0.2, trim, 'face');
    pen.quad(at, p + 0.012, front.width, base.height, front.height - base.height, wall, {
      dial: { y: dial.y, radius: dial.radius },
    });
    // Porte de service: marche, encadrement de pierre, vantail de bois à deux pentures de fer.
    pen.box(at, p + step.depth / 2, step.width, step.depth, 0, step.height, trim, 'face');
    const sill = step.height;
    const w = leaf.width + leaf.frame * 2;
    pen.box(at, p + 0.07, w, 0.14, 0, sill + leaf.height + leaf.frame, trim, 'face');
    pen.box(at, p + 0.08, leaf.width, 0.16, sill, leaf.height, leaf.color, 'wood');
    for (const y of [0.4, 1.7])
      pen.box(at - 0.1, p + 0.09, leaf.width - 0.3, 0.18, sill + y, 0.08, leaf.iron);
    pen.box(at + leaf.width / 2 - 0.16, p + 0.1, 0.07, 0.2, sill + 1.0, 0.2, '#D4A33E');
    pen.box(at, p + 0.03, plaque.width + 0.14, 0.06, plaque.y - 0.07, plaque.height + 0.14, trim);
    if (sign >= 0)
      pen.quad(at, p + 0.075, plaque.width, plaque.y, plaque.height, plaque.band, {
        plaque: { sign },
        slot: -1,
      });
  }
}

useCityForms({
  shape: (id, building, settings, { signs = [], hints, placed, house, entered }) => {
    const { rect, door, form } = building;
    return isLandmark(form)
      ? landmarkShape(
          id,
          rect,
          door,
          form,
          LANDMARK_SETTINGS,
          signColumn(signs, plateName(building.name)),
        )
      : cityShape(
          id,
          rect,
          door,
          form,
          CITY_SETTINGS,
          settings,
          signs,
          hints,
          placed,
          house,
          entered,
        );
  },
  signs: placeSigns,
  hints: (map) => shopHints(map),
});
