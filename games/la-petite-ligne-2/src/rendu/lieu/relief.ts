/**
 * Relief du sol d'un grand lieu: la hauteur affichée de chaque point, tirée des données du lieu
 * (nature de chaque case, emprises des bâtiments, portes, voies) et des profils de
 * `reglages-relief.ts`. Logique pure et déterministe, sans Three.js ni hasard: l'hôte et l'invité
 * voient le même sol. La simulation ne lit rien d'ici (elle reste en 2D): seuls le maillage du
 * sol et ce qui se pose dessus (pieds, objets, semis, ombres de contact) suivent cette hauteur.
 *
 * Principe. Un sol `rigide` est plan, à son niveau; son bord est une marche. Un sol `souple`
 * part de son niveau et de ses bosses, se raccorde en pente douce aux autres sols souples à
 * moins de `spread`, reçoit le bourrelet ou le fossé (`rim`) des natures voisines, remonte contre
 * les sols rigides qui le demandent (`apron`) et se met à niveau dans les emprises (`flats`).
 * Chaque terme est continu d'une case souple à l'autre: aucune fente dans le maillage.
 *
 * Limites adoucies (`lisieres.ts`): le sol souple affiché au point p est celui de la grille au
 * point p + décalage(p). Berges, talus de chemin et sillons suivent ainsi la même frontière
 * lissée que la teinte du sol; le décalage est nul dans et contre tout sol rigide.
 */
import { Hillsides } from './coteau';
import { type SmoothRoads, type Storeys, storeysOf } from './porte-etages';
import type { MapDef } from '../../donnees/schemas/lieu';
import { EdgeField } from './lisieres';
import {
  EDGE_SETTINGS,
  type EdgeSettings,
  GROUND_SHIFT_SPAN,
  PATH_EDGES,
  type PathEdges,
} from './reglages-lisieres';
import { ShoreField } from './rives';
import type { GroundLook } from './reglages-tuiles';
import {
  type KerbProfile,
  type PavingProfile,
  RELIEF_SETTINGS,
  type ReliefProfile,
  type ReliefSettings,
} from './reglages-relief';
import { type GroundField, hash01, railSegments } from './terrain-rendu';
import { CityGround } from './bords-de-ville';
import { drain } from './etapes';

export type ReliefMap = Pick<
  MapDef,
  'width' | 'height' | 'buildings' | 'doors' | 'rails' | 'graph'
> &
  Partial<Pick<MapDef, 'landmarks' | 'blocked' | 'altitude'>>;

/** Côté d'une case: nord (y moins), sud, ouest (x moins), est. */
export const SIDES = [
  { dx: 0, dy: -1 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
  { dx: 1, dy: 0 },
] as const;
export type SideIndex = 0 | 1 | 2 | 3;
const OPPOSITE: readonly SideIndex[] = [1, 0, 3, 2];

const RIGID = 0;
const PLAIN = 1;
const SHAPED = 2;

/** Emprise tenue à niveau: un segment (ou un point), plat jusqu'à `radius`, raccordé sur `fade`. */
interface Flat {
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
  readonly level: number;
  readonly radius: number;
  readonly fade: number;
}

/** Une dalle posée: son pied (rectangle), la hauteur de ses quatre coins, sa teinte (part). */
export interface Slab {
  readonly x0: number;
  readonly z0: number;
  readonly x1: number;
  readonly z1: number;
  /** Coins dans l'ordre (x0, z0), (x0, z1), (x1, z1), (x1, z0). */
  readonly tops: readonly [number, number, number, number];
  /**
   * Pierre brute (`rough`): le pied réel de ses quatre coins, dans le même ordre, en (x, z), dans
   * le rectangle. Absent: le rectangle.
   */
  readonly outline?: readonly [number, number, number, number, number, number, number, number];
  /** Pavé taillé par un bord lissé: son dessus seul, un polygone convexe (x, z). */
  readonly cut?: readonly (readonly [number, number])[];
  readonly bottom: number;
  readonly tone: number;
}

function smooth01(t: number): number {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
}

/** Bruit de valeurs lisse sur une grille de `span` m, de -1 à 1. */
export function valueNoise(x: number, y: number, span: number, salt: number): number {
  const gx = x / span;
  const gy = y / span;
  const fx = Math.floor(gx);
  const fy = Math.floor(gy);
  const sx = smooth01(gx - fx);
  const sy = smooth01(gy - fy);
  const a = hash01(fx, fy, salt);
  const b = hash01(fx + 1, fy, salt);
  const c = hash01(fx, fy + 1, salt);
  const d = hash01(fx + 1, fy + 1, salt);
  return (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy) * 2 - 1;
}

function check(name: string, profile: ReliefProfile): void {
  const fail = (what: string): never => {
    throw new Error(`profil de relief « ${name} »: ${what}`);
  };
  if (!Number.isFinite(profile.level) || Math.abs(profile.level) > 2) fail('niveau hors bornes');
  const within = (value: number | undefined, label: string): void => {
    if (value !== undefined && !(value > 0 && value <= 1)) fail(`${label} hors de ]0, 1]`);
  };
  within(profile.spread, 'spread');
  within(profile.rim?.width, 'rim.width');
  within(profile.apron, 'apron');
  if (profile.edge === 'souple' && (profile.paving !== undefined || profile.kerb !== undefined))
    fail('dalles et bordures demandent un sol rigide');
  const paving = profile.paving;
  if (paving !== undefined) {
    if (!Number.isInteger(paving.rows) || paving.rows < 1 || paving.rows > 8) fail('rows de 1 à 8');
    if (!(paving.length >= 0.2) || paving.jitter < 0 || paving.jitter > 0.4)
      fail('dalle hors bornes');
    if (!(paving.stroke > 0)) fail('taille de trait des dalles hors bornes');
    const scatter = paving.scatter;
    if (
      scatter !== undefined &&
      !(
        scatter.shrink >= 0 &&
        scatter.shrink <= 0.6 &&
        // 1: aucune planche, l'eau sous les poutres (sous l'obstacle d'un verrou, `passerelle-nue`).
        ((scatter.missing >= 0 && scatter.missing < 0.2) || scatter.missing === 1)
      )
    )
      fail('pierres éparses (`scatter`) hors bornes');
    if (paving.rough !== undefined && !(paving.rough >= 0 && paving.rough <= 0.25))
      fail('rough de 0 à 0,25');
    // Les rangs se partagent ce que les deux bordures laissent de la case.
    if (profile.kerb !== undefined && (1 - 2 * profile.kerb.width) / paving.rows < 0.08)
      fail('rangs de dalles trop étroits entre les bordures');
  }
  if (
    profile.breach !== undefined &&
    (paving === undefined ||
      !Number.isInteger(profile.breach) ||
      profile.breach < 1 ||
      profile.breach > 8)
  )
    fail('brèche (`breach`): de 1 à 8 rangs, sur un dallage');
  if (profile.kerb !== undefined && !(profile.kerb.width > 0 && profile.kerb.width < 0.5))
    fail('largeur de bordure hors bornes');
  const furrows = profile.furrows;
  if (furrows !== undefined) {
    if (profile.edge !== 'souple') fail('des sillons demandent un sol souple');
    if (!(furrows.pitch >= 0.5) || !(Math.abs(furrows.height) <= 0.2)) fail('sillons hors bornes');
  }
}

/**
 * Pied d'une pierre brute dans le rectangle de sa dalle: chaque coin rentre d'un tirage le long de
 * chaque axe (au plus un quart de la dalle: une pierre, pas un éclat), puis la pierre tourne un
 * peu sur elle-même (rangs moins alignés). Elle peut mordre sur sa moitié du joint (`gap`),
 * jamais sur celle de sa voisine: deux pierres ne se chevauchent pas.
 */
function roughOutline(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  rough: number,
  gap: number,
  key: number,
  row: number,
): NonNullable<Slab['outline']> {
  const r = Math.min(rough, (x1 - x0) / 4, (z1 - z0) / 4);
  const pull = (c: number, salt: number): number => hash01(key + c, row, salt) * r;
  const raw = [
    [x0 + pull(1, 105), z0 + pull(1, 106)],
    [x0 + pull(2, 105), z1 - pull(2, 106)],
    [x1 - pull(3, 105), z1 - pull(3, 106)],
    [x1 - pull(4, 105), z0 + pull(4, 106)],
  ] as const;
  const mx = (x0 + x1) / 2;
  const mz = (z0 + z1) / 2;
  const turn = (hash01(key, row, 107) - 0.5) * 2 * ROUGH_TURN;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const out: number[] = [];
  for (const [x, z] of raw) {
    const dx = x - mx;
    const dz = z - mz;
    out.push(
      Math.min(x1 + gap, Math.max(x0 - gap, mx + dx * cos - dz * sin)),
      Math.min(z1 + gap, Math.max(z0 - gap, mz + dx * sin + dz * cos)),
    );
  }
  const [a = mx, b = mz, c = mx, d = mz, e = mx, f = mz, g = mx, h = mz] = out;
  return [a, b, c, d, e, f, g, h];
}

/**
 * Cases de brèche d'un profil à brèche (`breach`): les rangs du milieu de l'ouvrage, en travers
 * de son grand axe (le gué se traverse dans sa longueur: la brèche le coupe d'un bord à l'autre).
 * L'ouvrage: cases voisines du même dallage (le gué entier, cases levées comprises), pour que
 * la brèche tombe au milieu du gué et pas seulement de l'emprise du verrou.
 */
function breachCells(
  kinds: Uint8Array,
  profiles: readonly ReliefProfile[],
  width: number,
  height: number,
): Uint8Array {
  const out = new Uint8Array(width * height);
  if (!profiles.some((p) => p.breach !== undefined)) return out;
  const seen = new Uint8Array(width * height);
  for (let start = 0; start < width * height; start++) {
    const rows = profiles[kinds[start] ?? 0]?.breach;
    if (rows === undefined || seen[start] === 1) continue;
    const paving = profiles[kinds[start] ?? 0]?.paving;
    const part = [start];
    seen[start] = 1;
    let x0 = width;
    let y0 = height;
    let x1 = -1;
    let y1 = -1;
    // Le tableau grandit pendant le parcours: l'itérateur suit sa longueur (parcours en largeur).
    for (const i of part) {
      const x = i % width;
      const y = (i - x) / width;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
      for (const j of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width])
        if (
          j >= 0 &&
          j < width * height &&
          seen[j] === 0 &&
          profiles[kinds[j] ?? 0]?.paving === paving
        ) {
          seen[j] = 1;
          part.push(j);
        }
    }
    const alongY = y1 - y0 >= x1 - x0;
    const length = alongY ? y1 - y0 + 1 : x1 - x0 + 1;
    const from = (alongY ? y0 : x0) + Math.floor((length - Math.min(rows, length)) / 2);
    for (const i of part) {
      const x = i % width;
      const at = alongY ? (i - x) / width : x;
      const own = profiles[kinds[i] ?? 0]?.breach !== undefined;
      if (own && at >= from && at < from + rows) out[i] = 1;
    }
  }
  return out;
}

/** Rotation la plus forte d'une pierre brute sur elle-même (radians, environ 14 degrés). */
const ROUGH_TURN = 0.25;

/** Sol d'une case rigide: son niveau, ou le fond des joints d'un dallage ouvert (le gué). */
function floorOf(profile: ReliefProfile): number {
  return profile.paving?.open === true ? profile.level - profile.paving.depth : profile.level;
}

/** Hauteur des sillons d'un profil au point (x, y): crêtes le long de `axis`, 0 sans sillons. */
function furrowAt(profile: ReliefProfile, x: number, y: number): number {
  const furrows = profile.furrows;
  if (furrows === undefined) return 0;
  const across = furrows.axis === 'y' ? x : y;
  return furrows.height * Math.cos((2 * Math.PI * (across - furrows.crest)) / furrows.pitch);
}

// Tampons du calcul d'un point (jusqu'à 8 natures voisines): aucune allocation par appel.
const nearId = new Int32Array(8);
const nearDist = new Float64Array(8);
const nearWeight = new Float64Array(8);

export class Relief {
  readonly width: number;
  readonly height: number;
  /** Profils distincts du lieu, et celui de chaque case. */
  readonly profiles: readonly ReliefProfile[];
  private readonly kinds: Uint8Array;
  /** Rendu de la nature de chaque profil nommé (teinte des dalles), par case. */
  private readonly looks: readonly GroundLook[];
  private readonly names: readonly string[];
  private readonly lookOf: Uint8Array;
  private readonly modes: Uint8Array;
  /** Limites de sol adoucies: le décalage du point lu, partagé avec la teinte du sol. */
  readonly edges: EdgeField;
  /** Rives arrondies: décalage de plus du point lu près de l'eau, pour le relief seul. */
  readonly shore: ShoreField;
  /** Chemins lissés: décalage de plus du point lu au bord d'un chemin, relief et teinte. */
  readonly paths: EdgeField;
  /** Bords lissés des routes en biais d'un lieu en étages; `null` ailleurs. */
  readonly roads: SmoothRoads | null;
  /** Le sol où se posent les pavés: celui-ci, ou ses routes élargies sous leurs bords lissés. */
  readonly laid: Relief;
  private readonly flats: Flat[] = [];
  private readonly flatCells = new Map<number, number[]>();
  private readonly spans: readonly { span: number; weight: number }[];
  /** `joins[a * n + b]`: le sol souple de profil a rejoint de plain-pied le sol rigide de profil b. */
  private joins = new Uint8Array(0);
  /**
   * Brèche d'un dallage (`breach` du profil, le gué emporté): 1 sur une case dont les pierres
   * manquent, 2 si la brèche est refermée (verrou levé, `openBreach`), 0 ailleurs.
   */
  private readonly breach: Uint8Array;
  /** Coteau des ouvrages (`coteau.ts`), `null` si le lieu n'en a pas. */
  readonly hills: Hillsides | null;
  /** Altitude de base d'un lieu en étages (ADR 0028); `null`: tout part du plan de la simulation. */
  readonly base: Storeys | null;
  /** Sol de ville (`bords-de-ville.ts`), `null` hors d'une ville. */
  readonly city: CityGround | null;

  constructor(
    field: GroundField,
    map: ReliefMap,
    readonly settings: ReliefSettings = RELIEF_SETTINGS,
    edges: EdgeSettings = EDGE_SETTINGS,
    pathEdges: PathEdges = PATH_EDGES,
  ) {
    this.width = field.width;
    this.height = field.height;
    this.spans = settings.noise;
    this.hills = Hillsides.of(field, map);
    this.base = storeysOf(map);
    const n = this.width * this.height;
    const names = [...field.names];
    const looks = [...field.looks];
    const lookOf = new Uint8Array(n);
    lookOf.set(field.cells.subarray(0, n));

    // Plateformes (bâtiments sans porte): leur emprise prend la nature du quai. Un quai déclaré
    // en repère de ville (forme `quai`, ADR 0027) monte à sa hauteur: une nature à lui par
    // hauteur (`quai-ville-<cm>`), même dalle et même nez de quai que le quai, autre niveau.
    const platforms = Object.values(map.buildings ?? {}).filter(
      (b) => b.door === null || b.form?.kind === 'quai',
    );
    const platformLevels = new Map<string, number>();
    const natureOf = (b: (typeof platforms)[number]): string => {
      if (b.form?.kind !== 'quai' || !('height' in b.form)) return settings.platformNature;
      const name = `${settings.platformNature}-ville-${String(Math.round(b.form.height * 100))}`;
      platformLevels.set(name, b.form.height);
      return name;
    };
    for (const b of platforms) {
      const nature = natureOf(b);
      let code = names.indexOf(nature);
      if (code < 0) {
        // Un quai de ville prend la teinte du quai s'il y en a un, sinon celle de la rue.
        const like =
          (nature === settings.platformNature
            ? undefined
            : looks[names.indexOf(settings.platformNature)]) ??
          looks[names.indexOf('rue')] ??
          looks[0];
        if (like !== undefined) {
          code = names.length;
          names.push(nature);
          looks.push(like);
        }
      }
      if (code >= 0) {
        const { rect } = b;
        for (
          let y = Math.max(0, Math.floor(rect.y));
          y < Math.min(this.height, rect.y + rect.h);
          y++
        )
          for (
            let x = Math.max(0, Math.floor(rect.x));
            x < Math.min(this.width, rect.x + rect.w);
            x++
          )
            lookOf[y * this.width + x] = code;
      }
    }
    const platformProfile = settings.profiles[settings.platformNature];
    const raised = new Map<string, ReliefProfile>();
    for (const [name, level] of platformLevels)
      if (platformProfile !== undefined) raised.set(name, { ...platformProfile, level });

    // Un profil par nature (son nom, sinon sa surface); les profils identiques n'en font qu'un.
    const distinct: ReliefProfile[] = [];
    const profileOfName = names.map((name, i) => {
      const look = looks[i];
      const profile =
        look?.hidden === true
          ? settings.hidden
          : (settings.profiles[name] ??
            raised.get(name) ??
            settings.bySurface[look?.surface ?? 'herbe']);
      let at = distinct.indexOf(profile);
      if (at < 0) {
        check(name, profile);
        at = distinct.length;
        distinct.push(profile);
      }
      return at;
    });
    this.profiles = distinct;
    this.looks = looks;
    this.names = names;
    this.lookOf = lookOf;
    this.kinds = new Uint8Array(n);
    for (let i = 0; i < n; i++) this.kinds[i] = profileOfName[lookOf[i] ?? 0] ?? 0;
    this.breach = breachCells(this.kinds, distinct, this.width, this.height);

    // Un bâtiment garde son assise: toute son emprise prend le profil des bâtiments, quelle que
    // soit la nature que la carte a peinte dessous.
    const seat = settings.profiles[settings.buildingNature];
    if (seat !== undefined) {
      let at = distinct.indexOf(seat);
      if (at < 0) {
        check(settings.buildingNature, seat);
        at = distinct.length;
        distinct.push(seat);
      }
      for (const b of Object.values(map.buildings ?? {})) {
        if (b.door === null || b.form?.kind === 'quai') continue;
        const { rect } = b;
        for (
          let y = Math.max(0, Math.floor(rect.y));
          y < Math.min(this.height, rect.y + rect.h);
          y++
        )
          for (
            let x = Math.max(0, Math.floor(rect.x));
            x < Math.min(this.width, rect.x + rect.w);
            x++
          )
            this.kinds[y * this.width + x] = at;
      }
    }

    // Raccords de plain-pied (`joins`): un chemin monte au niveau de la rue qu'il rejoint.
    const count = distinct.length;
    this.joins = new Uint8Array(count * count);
    for (const from of profileOfName)
      for (const target of distinct[from]?.joins ?? []) {
        const to = profileOfName[names.indexOf(target)];
        if (to !== undefined && distinct[to]?.edge === 'rigide') this.joins[from * count + to] = 1;
      }

    // Emprises à niveau: devant les portes, sous les voies.
    const { door, rail } = settings.flats;
    for (const d of Object.values(map.doors ?? {}))
      this.addFlat({ ax: d.x, ay: d.y, bx: d.x, by: d.y, ...door });
    for (const b of Object.values(map.buildings ?? {}))
      if (b.door !== null)
        this.addFlat({ ax: b.door.x, ay: b.door.y, bx: b.door.x, by: b.door.y, ...door });
    for (const [ax, ay, bx, by] of railSegments(map)) this.addFlat({ ax, ay, bx, by, ...rail });

    // Mode de chaque case: rigide, souple sans voisin qui la déforme, ou souple à modeler.
    this.modes = new Uint8Array(n);
    for (let y = 0; y < this.height; y++)
      for (let x = 0; x < this.width; x++) {
        const i = y * this.width + x;
        const own = this.kinds[i] ?? 0;
        if (distinct[own]?.edge !== 'souple') {
          this.modes[i] = RIGID;
          continue;
        }
        let shaped = this.flatCells.has(i);
        for (let dy = -1; dy <= 1 && !shaped; dy++)
          for (let dx = -1; dx <= 1 && !shaped; dx++) {
            const other = this.kindAt(x + dx, y + dy);
            if (other < 0 || other === own) continue;
            const q = distinct[other];
            shaped =
              q !== undefined &&
              (q.edge === 'souple' ||
                q.rim !== undefined ||
                q.apron !== undefined ||
                this.joins[own * count + other] === 1);
          }
        this.modes[i] = shaped ? SHAPED : PLAIN;
      }

    // Chemins lissés (`PATH_EDGES`): leur bord a son propre champ; les limites adoucies n'y
    // touchent pas (les deux champs ne bougent jamais le même noeud). Loin de l'eau seulement.
    const pathNames = new Set(pathEdges.natures);
    const onPath = (index: number): boolean => pathNames.has(names[lookOf[index] ?? 0] ?? '');
    const nearWater = new Uint8Array(n);
    const gap = pathEdges.waterGap;
    for (let y = 0; y < this.height; y++)
      for (let x = 0; x < this.width; x++) {
        if (looks[lookOf[y * this.width + x] ?? 0]?.water !== true) continue;
        for (let qy = Math.max(0, y - gap); qy <= Math.min(this.height - 1, y + gap); qy++)
          for (let qx = Math.max(0, x - gap); qx <= Math.min(this.width - 1, x + gap); qx++)
            nearWater[qy * this.width + qx] = 1;
      }
    const smoothedPath = (index: number): boolean => onPath(index) && nearWater[index] !== 1;

    // Limites adoucies: tout sol qui n'est pas souple garde ses bords droits.
    const kinds = this.kinds;
    const rigid = (index: number): boolean => distinct[kinds[index] ?? 0]?.edge !== 'souple';
    const source = {
      width: this.width,
      height: this.height,
      names,
      looks,
      cells: lookOf,
    };
    this.edges = new EdgeField(
      {
        ...source,
        straight: rigid,
        elsewhere: smoothedPath,
        kept: (index) => nearWater[index] === 1,
      },
      edges,
    );
    this.paths = new EdgeField(
      {
        ...source,
        straight: (index) =>
          rigid(index) || nearWater[index] === 1 || looks[lookOf[index] ?? 0]?.hidden === true,
        base: this.edges,
      },
      pathEdges.settings,
    );

    this.roads =
      this.base?.roads(
        {
          ...source,
          straight: (index) => rigid(index) || nearWater[index] === 1,
          base: this.edges,
        },
        (index) => distinct[kinds[index] ?? 0]?.paving !== undefined,
        (s, e) => new EdgeField(s, e),
      ) ?? null;
    this.laid = this.roads === null ? this : this.widened(this.roads.spread);

    // Rives arrondies: la berge se pose sur une rive lissée, pas sur les marches de la grille.
    this.shore = new ShoreField(
      {
        width: this.width,
        height: this.height,
        water: (index) => looks[lookOf[index] ?? 0]?.water === true,
        fixed: (index) => rigid(index) || looks[lookOf[index] ?? 0]?.hidden === true,
        shift: (x, y) => {
          this.edges.sample(x, y);
          return [this.edges.sx, this.edges.sy];
        },
      },
      settings.bank.round,
    );

    // Sol de ville (trottoirs, bordures, passages, marches des quais hauts): seulement dans un
    // lieu qui a des trottoirs.
    this.city = CityGround.present(this, settings.city.natures)
      ? new CityGround(this, map, settings.city, settings.platformSteps)
      : null;
  }

  /** Le même sol, ses routes débordant sur les cases de `spread`, sans la bordure qui les couvre. */
  private widened(spread: ReadonlyMap<number, number>): Relief {
    const kinds = this.kinds.slice();
    const lookOf = this.lookOf.slice();
    const profiles = [...this.profiles];
    for (const [to, from] of spread) {
      const kind = this.kinds[from] ?? 0;
      kinds[to] = kind;
      lookOf[to] = this.lookOf[from] ?? 0;
      const own = profiles[kind];
      if (own?.kerb === undefined) continue;
      const bare: { kerb?: KerbProfile } & ReliefProfile = { ...own };
      delete bare.kerb;
      profiles[kind] = bare;
    }
    const wide = Object.create(Relief.prototype) as Relief;
    return Object.assign(wide, this, { kinds, lookOf, profiles });
  }

  /**
   * Décalage total du point lu par la teinte du sol (limites adoucies et chemins lissés), noeud
   * par noeud du treillis, rangé sur deux octets à la pleine échelle de `GROUND_SHIFT_SPAN`: la
   * texture que le nuanceur lit (une seule lecture, comme avant).
   */
  groundShiftBytes(): Uint8Array {
    const { edges, paths } = this;
    const roads = this.roads?.field ?? null;
    const count = edges.columns * edges.rows;
    const out = new Uint8Array(count * 2);
    const same = paths.columns === edges.columns && paths.rows === edges.rows;
    const ke = edges.span / 127;
    const kp = paths.span / 127;
    const encode = (value: number): number =>
      Math.min(255, Math.max(1, Math.round((value / GROUND_SHIFT_SPAN) * 127) + 128));
    for (let vi = 0; vi < count * 2; vi++) {
      const own = ((edges.bytes[vi] ?? 128) - 128) * ke;
      const path = same ? ((paths.bytes[vi] ?? 128) - 128) * kp : 0;
      const road =
        roads === null ? 0 : (((roads.bytes[vi] ?? 128) - 128) * GROUND_SHIFT_SPAN) / 127;
      out[vi] = encode(own + path + road);
    }
    return out;
  }

  /**
   * Nature montrée au point (x, y) (numéro de rendu, `lookAt`): celle de la grille au point que
   * lit la teinte du sol. Un caillou ou une touffe tirés dans une case ne se posent que là où sa
   * nature se montre (pas d'herbe au milieu du chemin lissé).
   */
  shownLookAt(x: number, y: number): GroundLook | null {
    this.edges.sample(x, y);
    this.paths.sample(x, y);
    const road = this.roads?.field;
    road?.sample(x, y);
    return this.lookAt(
      Math.floor(x + this.edges.sx + this.paths.sx + (road?.sx ?? 0)),
      Math.floor(y + this.edges.sy + this.paths.sy + (road?.sy ?? 0)),
    );
  }

  private addFlat(flat: Flat): void {
    const at = this.flats.length;
    this.flats.push(flat);
    const reach = flat.radius + flat.fade;
    const x0 = Math.max(0, Math.floor(Math.min(flat.ax, flat.bx) - reach));
    const x1 = Math.min(this.width - 1, Math.floor(Math.max(flat.ax, flat.bx) + reach));
    const y0 = Math.max(0, Math.floor(Math.min(flat.ay, flat.by) - reach));
    const y1 = Math.min(this.height - 1, Math.floor(Math.max(flat.ay, flat.by) + reach));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        // Seules les cases que l'emprise peut atteindre (une voie en biais ne les prend pas toutes).
        if (flatDistance(flat, x + 0.5, y + 0.5) > reach + 0.71) continue;
        const i = y * this.width + x;
        const list = this.flatCells.get(i);
        if (list === undefined) this.flatCells.set(i, [at]);
        else list.push(at);
      }
  }

  /** Numéro du profil de la case, -1 hors de la carte. */
  kindAt(cx: number, cy: number): number {
    return cx < 0 || cy < 0 || cx >= this.width || cy >= this.height
      ? -1
      : (this.kinds[cy * this.width + cx] ?? 0);
  }

  /**
   * Referme (`open` vrai: le verrou est levé, les pierres sont remises) ou rouvre la brèche des
   * cases de `rects` (les emprises d'un verrou). Vrai si une case a changé: les tuiles qui les
   * couvrent sont à refaire.
   */
  openBreach(
    rects: readonly {
      readonly x: number;
      readonly y: number;
      readonly w: number;
      readonly h: number;
    }[],
    open: boolean,
  ): boolean {
    let changed = false;
    for (const r of rects)
      for (let y = Math.max(0, r.y); y < Math.min(this.height, r.y + r.h); y++)
        for (let x = Math.max(0, r.x); x < Math.min(this.width, r.x + r.w); x++) {
          const i = y * this.width + x;
          const was = this.breach[i] ?? 0;
          if (was === 0) continue;
          const now = open ? 2 : 1;
          if (was !== now) {
            this.breach[i] = now;
            changed = true;
          }
        }
    return changed;
  }

  profileAt(cx: number, cy: number): ReliefProfile | null {
    return this.profiles[this.kindAt(cx, cy)] ?? null;
  }

  /** Rendu (teinte, surface) de la nature de la case, plateformes comprises. */
  lookAt(cx: number, cy: number): GroundLook | null {
    if (cx < 0 || cy < 0 || cx >= this.width || cy >= this.height) return null;
    return this.looks[this.lookOf[cy * this.width + cx] ?? 0] ?? null;
  }

  /** Nom de la nature de la case (légende de la carte ou nature déduite), `null` hors de la carte. */
  nameAt(cx: number, cy: number): string | null {
    if (cx < 0 || cy < 0 || cx >= this.width || cy >= this.height) return null;
    return this.names[this.lookOf[cy * this.width + cx] ?? 0] ?? null;
  }

  /** La case est de l'eau ou en touche (coins compris): sa pente est une berge. */
  besideWater(cx: number, cy: number): boolean {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++)
        if (this.lookAt(cx + dx, cy + dy)?.water === true) return true;
    return false;
  }

  /**
   * Distance (m, bornée à 2) du point affiché (x, y) à l'eau, limites adoucies comprises: 0 dans
   * l'eau. La terre d'une berge paraît près de l'eau, l'ourlet d'herbe plus loin.
   */
  waterDistance(x: number, y: number): number {
    this.edges.sample(x, y);
    this.shore.sample(x, y);
    const wx = x + this.edges.sx + this.shore.ox;
    const wy = y + this.edges.sy + this.shore.oy;
    const cx = Math.floor(wx);
    const cy = Math.floor(wy);
    let least = 2;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (this.lookAt(cx + dx, cy + dy)?.water !== true) continue;
        const px = Math.max(cx + dx - wx, 0, wx - (cx + dx + 1));
        const py = Math.max(cy + dy - wy, 0, wy - (cy + dy + 1));
        least = Math.min(least, Math.hypot(px, py));
      }
    return least;
  }

  /**
   * Distance (m, de 0 à 2) d'un point de la surface de l'eau à la rive affichée, rive arrondie
   * comprise: la frange claire de l'eau la suit (sommets de la nappe, aucune lecture de texture).
   */
  shoreDistance(x: number, y: number): number {
    this.edges.sample(x, y);
    this.shore.sample(x, y);
    const s = this.shore.signedAt(
      x + this.edges.sx + this.shore.ox,
      y + this.edges.sy + this.shore.oy,
    );
    return Math.min(2, Math.max(0, -s));
  }

  isSoft(cx: number, cy: number): boolean {
    return this.profileAt(cx, cy)?.edge === 'souple';
  }

  /** Subdivision du maillage de la case: 1 (plane ou à bosses lentes) ou `mesh.fine`. */
  resolution(cx: number, cy: number): number {
    if (cx < 0 || cy < 0 || cx >= this.width || cy >= this.height) return 1;
    return this.modes[cy * this.width + cx] === SHAPED ? this.settings.mesh.fine : 1;
  }

  /**
   * Sens des sillons d'une case qui n'a pas d'autre relief (`x` ou `y`: l'axe que suivent les
   * crêtes), `null` ailleurs: son maillage n'est serré qu'en travers des sillons.
   */
  ridged(cx: number, cy: number): 'x' | 'y' | null {
    if (cx < 0 || cy < 0 || cx >= this.width || cy >= this.height) return null;
    const i = cy * this.width + cx;
    if (this.modes[i] !== PLAIN) return null;
    return this.profiles[this.kinds[i] ?? 0]?.furrows?.axis ?? null;
  }

  /** Subdivision qu'une case demande à l'un de ses côtés. */
  private sideResolution(cx: number, cy: number, side: SideIndex): number {
    const ridged = this.ridged(cx, cy);
    if (ridged === null) return this.resolution(cx, cy);
    // Côtés nord et sud (le long de x): serrés si les crêtes suivent y, et inversement.
    return side < 2 === (ridged === 'y') ? this.settings.mesh.fine : 1;
  }

  /** Subdivision du côté d'une case souple: la plus fine des deux cases qu'il sépare. */
  edgeResolution(cx: number, cy: number, side: SideIndex): number {
    const own = this.sideResolution(cx, cy, side);
    const s = SIDES[side];
    return this.isSoft(cx + s.dx, cy + s.dy)
      ? Math.max(own, this.sideResolution(cx + s.dx, cy + s.dy, OPPOSITE[side] ?? 0))
      : own;
  }

  /** Bosses communes à tout le sol souple, de -1 à 1 (chaque profil y met son amplitude). */
  private noise(x: number, y: number): number {
    let value = 0;
    for (let k = 0; k < this.spans.length; k++) {
      const octave = this.spans[k];
      if (octave !== undefined) value += valueNoise(x, y, octave.span, 91 + k) * octave.weight;
    }
    return value;
  }

  /**
   * Hauteur du sol souple de la case (cx, cy) au point (x, y). Le point peut déborder un peu de
   * la case: la formule de la case s'y prolonge (normales au bord d'un sol rigide).
   */
  private softAt(cx: number, cy: number, x: number, y: number): number {
    const i = cy * this.width + cx;
    const ownId = this.kinds[i] ?? 0;
    const own = this.profiles[ownId];
    if (own === undefined) return 0;
    const n = this.noise(x, y);
    const hill = this.hills?.heightAt(x, y) ?? 0;
    if (this.modes[i] === PLAIN)
      return own.level + (own.bumps ?? 0) * n + furrowAt(own, x, y) + hill;

    // Distance du point à chaque nature voisine (la plus proche de ses cases).
    let count = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const id = this.kindAt(cx + dx, cy + dy);
        if (id < 0 || id === ownId) continue;
        const px = Math.max(cx + dx - x, 0, x - (cx + dx + 1));
        const py = Math.max(cy + dy - y, 0, y - (cy + dy + 1));
        const d = Math.hypot(px, py);
        let slot = 0;
        while (slot < count && nearId[slot] !== id) slot++;
        if (slot === count) {
          nearId[slot] = id;
          nearDist[slot] = d;
          count++;
        } else if (d < (nearDist[slot] ?? 0)) nearDist[slot] = d;
      }

    let weight = 1;
    let level = own.level;
    let bumps = own.bumps ?? 0;
    let ridge = furrowAt(own, x, y);
    let lift = 0;
    for (let k = 0; k < count; k++) {
      const q = this.profiles[nearId[k] ?? 0];
      const d = nearDist[k] ?? 0;
      if (q === undefined) continue;
      if (q.edge === 'souple') {
        // Au bord, moitié de chaque niveau; la pente y est la plus forte et s'éteint à `spread`.
        const u = Math.min(1, d / (q.spread ?? 0.45));
        const v = q.curve === 1 ? 1 - u : (1 - u) * (1 - u);
        const w = v / (2 - v);
        nearWeight[k] = w;
        weight += w;
        level += w * q.level;
        bumps += w * (q.bumps ?? 0);
        ridge += w * furrowAt(q, x, y);
      } else nearWeight[k] = 0;
      if (q.rim !== undefined && d < q.rim.width) {
        const s = Math.sin((Math.PI * d) / q.rim.width);
        lift += q.rim.height * s * s;
      }
    }
    let h = (level + bumps * n + ridge) / weight + lift + hill;
    // Sols rigides voisins, dans l'ordre des profils (le même d'une case à l'autre: le résultat
    // ne dépend pas de la case d'où l'on calcule).
    const kinds = this.profiles.length;
    for (let id = 0; id < kinds; id++) {
      let k = 0;
      while (k < count && nearId[k] !== id) k++;
      const q = this.profiles[id];
      if (k === count || q === undefined || q.edge === 'souple') continue;
      const d = nearDist[k] ?? 0;
      if (q.apron !== undefined) {
        h = q.level + (h - q.level) * smooth01(d / q.apron);
        continue;
      }
      // Part du sol qui rejoint ce voisin de plain-pied (un chemin et la rue): 1 au milieu du
      // chemin, elle s'éteint avec lui dans l'herbe d'à côté.
      let joining = this.joins[ownId * kinds + id] ?? 0;
      for (let j = 0; j < count; j++)
        if (this.joins[(nearId[j] ?? 0) * kinds + id] === 1) joining += nearWeight[j] ?? 0;
      if (joining > 0 && d < this.settings.joinReach)
        h += (q.level - h) * (1 - smooth01(d / this.settings.joinReach)) * (joining / weight);
    }
    const flats = this.flatCells.get(i);
    if (flats !== undefined)
      for (const at of flats) {
        const flat = this.flats[at];
        if (flat === undefined) continue;
        const t = (flatDistance(flat, x, y) - flat.radius) / flat.fade;
        if (t < 1) h = flat.level + (h - flat.level) * smooth01(t);
      }
    return h;
  }

  /**
   * Hauteur du sol souple au point (x, y) vue depuis la case souple (cx, cy): la vraie hauteur si
   * le point est sur un sol souple, sinon le prolongement de la case (le sol souple ne saute pas
   * sur la marche d'un voisin rigide).
   */
  softSample(cx: number, cy: number, x: number, y: number): number {
    const px = Math.floor(x);
    const py = Math.floor(y);
    return this.isSoft(px, py) ? this.shiftedAt(px, py, x, y) : this.softAt(cx, cy, x, y);
  }

  /**
   * Hauteur du sol souple au point (x, y) de la case souple (cx, cy), limites adoucies et rive
   * arrondie comprises: la hauteur de la grille au point décalé. Les décalages s'annulent contre
   * un sol rigide: le point
   * décalé reste sur un sol souple.
   */
  private shiftedAt(cx: number, cy: number, x: number, y: number): number {
    const edges = this.edges;
    const shore = this.shore;
    // Près de l'eau, la rive arrondie déplace encore le point lu: la berge suit la rive lissée.
    const moved = edges.sample(x, y);
    const bent = shore.sample(x, y);
    // Au bord d'un chemin lissé, de même (immobile dans les cases qui touchent l'eau).
    const paths = this.paths;
    const walked = paths.sample(x, y);
    if (!bent && !moved && !walked) return this.softAt(cx, cy, x, y);
    const wx = x + edges.sx + shore.ox + paths.sx;
    const wy = y + edges.sy + shore.oy + paths.sy;
    const px = Math.floor(wx);
    const py = Math.floor(wy);
    const h = this.isSoft(px, py) ? this.softAt(px, py, wx, wy) : this.softAt(cx, cy, wx, wy);
    if (!bent) return h;
    // Relief et teinte (celle des limites adoucies) restent d'accord, sans marche: sous une
    // teinte de terre, le fond ne se creuse pas franchement (son plancher descend avec la
    // distance à la teinte d'eau); une teinte d'eau posée sur une case de terre reste sous la
    // surface (son plafond monte avec la distance à la terre). L'eau cache ces pentes.
    const round = this.settings.bank.round;
    const level = this.settings.water.level;
    const shown = this.shownSigned(x + edges.sx, y + edges.sy);
    const floor = level - round.floor - round.sink * Math.max(0, -shown);
    const ceiling =
      level -
      round.under +
      round.sink * (Math.max(0, shown) + Math.max(0, -this.shownSigned(x, y)));
    const held = Math.min(Math.max(h, floor), Math.max(ceiling, floor));
    // Les bornes ne valent que là où la rive a bougé: elles s'effacent avec le décalage (contre
    // un sol rigide, le sol rejoint sa marche comme avant).
    const weight = Math.min(1, Math.hypot(shore.ox, shore.oy) / round.blend);
    return h + (held - h) * weight;
  }

  /**
   * Distance signée (m, positive sur la terre) du point (x, y) au bord de l'eau des cases, bornée
   * à 2: exacte, sur les cases voisines.
   */
  private shownSigned(x: number, y: number): number {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    let wet = 2;
    let dry = 2;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const look = this.lookAt(cx + dx, cy + dy);
        if (look === null) continue;
        const d = Math.hypot(
          Math.max(cx + dx - x, 0, x - (cx + dx + 1)),
          Math.max(cy + dy - y, 0, y - (cy + dy + 1)),
        );
        if (look.water === true) wet = Math.min(wet, d);
        else dry = Math.min(dry, d);
      }
    return wet - dry;
  }

  /** Ce côté de la case porte-t-il une bordure de pierre ? */
  kerbOn(cx: number, cy: number, side: SideIndex): KerbProfile | null {
    const own = this.profileAt(cx, cy);
    if (own?.kerb === undefined) return null;
    const s = SIDES[side];
    const other = this.profileAt(cx + s.dx, cy + s.dy);
    if (other === null || other === own) return null;
    // Pas de bordure en travers d'un chemin qui rejoint ce sol de plain-pied.
    const s2 = this.profiles.length;
    if (this.joins[this.kindAt(cx + s.dx, cy + s.dy) * s2 + this.kindAt(cx, cy)] === 1) return null;
    const lower = other.edge === 'souple' || other.level < own.level - this.settings.mesh.flush;
    return lower ? own.kerb : null;
  }

  /**
   * Hauteur du sol affiché au point (x, y) de la carte (x est, y sud), en mètres au-dessus du plan
   * de la simulation; 0 hors de la carte. Altitude de base d'un lieu en étages comprise.
   */
  heightAt(x: number, y: number): number {
    return this.fineAt(x, y) + (this.base?.standAt(x, y) ?? 0);
  }

  /** Le relief fin seul: ce que le maillage du sol a de haut avant de se lever sur les étages. */
  fineAt(x: number, y: number): number {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    if (cx < 0 || cy < 0 || cx >= this.width || cy >= this.height) return 0;
    if (this.city !== null) {
      // Marches au pied d'un quai haut: les pieds montent marche par marche.
      const step = this.city.stepAt(x, y);
      if (step !== null) return step;
    }
    const i = cy * this.width + cx;
    if (this.modes[i] !== RIGID) return this.shiftedAt(cx, cy, x, y);
    const own = this.profiles[this.kinds[i] ?? 0];
    if (own === undefined) return 0;
    const kerb = own.kerb;
    if (kerb === undefined || kerb.height === 0) return own.level;
    const fx = x - cx;
    const fy = y - cy;
    const on =
      (fy < kerb.width && this.kerbOn(cx, cy, 0) !== null) ||
      (fy > 1 - kerb.width && this.kerbOn(cx, cy, 1) !== null) ||
      (fx < kerb.width && this.kerbOn(cx, cy, 2) !== null) ||
      (fx > 1 - kerb.width && this.kerbOn(cx, cy, 3) !== null);
    return own.level + (on ? kerb.height : 0);
  }

  /** Le plus haut du sol autour d'un point (une ombre de contact posée là ne s'enfonce nulle part). */
  highestAround(x: number, y: number, radius: number): number {
    return Math.max(
      this.heightAt(x, y),
      this.heightAt(x - radius, y),
      this.heightAt(x + radius, y),
      this.heightAt(x, y - radius),
      this.heightAt(x, y + radius),
    );
  }

  /**
   * Marche entre une case rigide et sa voisine, côté par côté: hauteurs de part et d'autre en
   * `count + 1` points le long du côté (`near` du côté de la case, `far` de l'autre), ou `null`
   * si rien n'est à dessiner (même niveau, bordure qui couvre la marche, voisine plus haute qui
   * la dessinera, bord de la carte).
   */
  riser(
    cx: number,
    cy: number,
    side: SideIndex,
  ): { near: number; far: number[]; count: number } | null {
    const own = this.profileAt(cx, cy);
    const s = SIDES[side];
    const nx = cx + s.dx;
    const ny = cy + s.dy;
    const other = this.profileAt(nx, ny);
    if (own === null || own.edge === 'souple' || other === null) return null;
    if (this.lookAt(nx, ny)?.hidden === true || this.kerbOn(cx, cy, side) !== null) return null;
    const flush = this.settings.mesh.flush;
    // Un dallage ouvert (le gué) part du fond de ses joints: ses dalles font elles-mêmes le bord.
    const near = floorOf(own);
    if (other.edge !== 'souple') {
      // Entre deux sols rigides: la plus haute dessine la marche (sauf sous la bordure de l'autre).
      const below = floorOf(other);
      if (below >= near - flush) return null;
      return { near, far: [below, below], count: 1 };
    }
    const count = this.edgeResolution(nx, ny, OPPOSITE[side] ?? 0);
    const far: number[] = [];
    let differs = false;
    for (let k = 0; k <= count; k++) {
      const [x, y] = sidePoint(cx, cy, side, k / count);
      const h = this.softAt(nx, ny, x, y);
      far.push(h);
      if (Math.abs(h - near) > flush) differs = true;
    }
    return differs ? { near, far, count } : null;
  }

  /**
   * Fin (exclue) du rang de cases de même dallage (même appareil au même niveau: la rue et la
   * place se pavent d'un seul tenant) et de mêmes bordures nord et sud, vers l'est ou l'ouest.
   */
  private runLimit(cx: number, cy: number, step: 1 | -1): number {
    const own = this.profileAt(cx, cy);
    const north = this.kerbOn(cx, cy, 0) !== null;
    const south = this.kerbOn(cx, cy, 1) !== null;
    const same = (x: number): boolean => {
      const other = this.profileAt(x, cy);
      return (
        other === own ||
        (other !== null &&
          own !== null &&
          other.paving !== undefined &&
          other.paving === own.paving &&
          other.level === own.level)
      );
    };
    let at = cx;
    while (
      same(at + step) &&
      (this.kerbOn(at + step, cy, 0) !== null) === north &&
      (this.kerbOn(at + step, cy, 1) !== null) === south
    )
      at += step;
    return step === 1 ? at + 1 : at;
  }

  /**
   * Dalles posées sur les cases rigides de `rect` (une tuile), rang par rang, entre les bordures.
   * Les joints ne dépendent que de la position: une dalle à cheval sur deux tuiles appartient à
   * celle où elle commence, et aucun joint ne suit le bord des tuiles.
   */
  slabs(rect: { x0: number; y0: number; x1: number; y1: number }): Slab[] {
    return drain(this.slabSteps(rect));
  }

  /** Les mêmes dalles, par étapes (`etapes.ts`): quatre lignes de cases à la fois. */
  *slabSteps(rect: { x0: number; y0: number; x1: number; y1: number }): Generator<void, Slab[]> {
    const out: Slab[] = [];
    for (let cy = rect.y0; cy < rect.y1; cy++) {
      if ((cy - rect.y0) % 4 === 3) yield;
      let cx = rect.x0;
      while (cx < rect.x1) {
        const profile = this.profileAt(cx, cy);
        const paving = profile?.paving;
        if (profile === null || paving === undefined) {
          cx++;
          continue;
        }
        const start = this.runLimit(cx, cy, -1);
        const end = this.runLimit(cx, cy, 1);
        const kerb = profile.kerb?.width ?? 0;
        const north = this.kerbOn(cx, cy, 0) !== null;
        const south = this.kerbOn(cx, cy, 1) !== null;
        const xa = start + (this.kerbOn(start, cy, 2) !== null ? kerb : 0);
        const xb = end - (this.kerbOn(end - 1, cy, 3) !== null ? kerb : 0);
        // Rangs égaux entre les bordures: aucun rang réduit à un liseré contre la pierre.
        const top = cy + (north ? kerb : 0);
        const pitch = (cy + 1 - (south ? kerb : 0) - top) / paving.rows;
        const laid = out.length;
        for (let r = 0; r < paving.rows; r++) {
          const za = top + r * pitch;
          const zb = top + (r + 1) * pitch;
          const span = { xa, xb, za, zb, from: rect.x0, to: rect.x1 };
          this.rowSlabs(profile.level, paving, cy * paving.rows + r, span, out);
        }
        // Brèche ouverte (le gué emporté): les pierres dont le milieu y tombe ne sont pas posées.
        // Les autres gardent leur place et leur forme: refermée, la brèche rend le gué entier.
        let kept = laid;
        for (let k = laid; k < out.length; k++) {
          const slab = out[k];
          if (slab === undefined) continue;
          const bx = Math.floor((slab.x0 + slab.x1) / 2);
          const by = Math.floor((slab.z0 + slab.z1) / 2);
          if (this.breach[by * this.width + bx] === 1) continue;
          out[kept++] = slab;
        }
        out.length = kept;
        cx = end;
      }
    }
    return out;
  }

  private rowSlabs(
    level: number,
    paving: PavingProfile,
    row: number,
    span: { xa: number; xb: number; za: number; zb: number; from: number; to: number },
    out: Slab[],
  ): void {
    const { xa, xb, za, zb, from, to } = span;
    const L = paving.length;
    // Joint numéro m du rang: décalé d'une demi-dalle un rang sur deux, puis d'un tirage.
    const joint = (m: number): number =>
      (m + (row % 2 === 0 ? 0 : 0.5) + (hash01(m, row, 101) - 0.5) * 2 * paving.jitter) * L;
    // Plus petit morceau d'un rang; une pierre brute ne se coupe pas en éclat au bout du rang.
    const least = L * ((paving.rough ?? 0) > 0 ? (paving.scatter !== undefined ? 0.75 : 0.6) : 0.3);
    // Coupes utiles à cette tuile: du début du rang (ou de deux dalles avant la tuile) à la
    // première coupe au-delà de la tuile.
    const first = Math.max(xa, from - 2 * L);
    const cuts: number[] = first === xa ? [xa] : [];
    for (let m = Math.floor(first / L) - 1; ; m++) {
      const at = joint(m);
      if (at >= xb - least) {
        cuts.push(xb);
        break;
      }
      if (at <= first + least) continue;
      cuts.push(at);
      if (at >= to) break;
    }
    // Pierres posées une à une: un bout de rang trop long se partage en deux pierres.
    if (paving.scatter !== undefined)
      for (let k = cuts.length - 2; k >= 0; k--) {
        const a = cuts[k] ?? xa;
        const b = cuts[k + 1] ?? xb;
        if (b - a > 1.4 * L) cuts.splice(k + 1, 0, (a + b) / 2);
      }
    const g = paving.joint / 2;
    for (let k = 0; k + 1 < cuts.length; k++) {
      const a = cuts[k] ?? xa;
      const b = cuts[k + 1] ?? xb;
      if (a < from || a >= to) continue;
      // Une dalle se reconnaît à son joint de gauche.
      const key = Math.round(a * 16);
      const lift = (hash01(key, row, 102) - 0.5) * 2 * paving.uneven;
      const corner = (c: number): number =>
        level + lift + (hash01(key + c, row, 103) - 0.5) * paving.uneven;
      const x0 = a + g;
      let z0 = za + g;
      const x1 = b - g;
      let z1 = zb - g;
      const scatter = paving.scatter;
      if (scatter !== undefined) {
        // Tirés sur la place de la pierre (et non sur `key`, `row`, déjà pris par les tirages
        // précédents: ils se suivraient).
        const px = Math.round(a * 37.3) + 11;
        const pz = Math.round(za * 53.7) + 7;
        if (hash01(px, pz, 108) < scatter.missing) continue;
        const cut = hash01(pz, px, 109) * scatter.shrink * (z1 - z0);
        const top = cut * hash01(px + 3, pz + 5, 110);
        z0 += top;
        z1 -= cut - top;
      }
      const rough = paving.rough ?? 0;
      out.push({
        x0,
        z0,
        x1,
        z1,
        tops: [corner(1), corner(2), corner(3), corner(4)],
        ...(rough > 0 ? { outline: roughOutline(x0, z0, x1, z1, rough, g, key, row) } : {}),
        bottom: level - paving.depth,
        tone: 1 + (hash01(key, row, 104) - 0.5) * 2 * paving.tone,
      });
    }
  }

  /**
   * Pierres de bordure des cases rigides de `rect`: posées dans leur case, le long de chaque côté
   * qui touche un sol plus bas ou souple, et enfoncées jusque sous ce sol (rien ne flotte).
   */
  kerbStones(rect: { x0: number; y0: number; x1: number; y1: number }): Slab[] {
    const out: Slab[] = [];
    const bury = this.settings.mesh.bury;
    for (let cy = rect.y0; cy < rect.y1; cy++)
      for (let cx = rect.x0; cx < rect.x1; cx++) {
        const own = this.profileAt(cx, cy);
        const kerb = own?.kerb;
        if (own === null || kerb === undefined) continue;
        const w = kerb.width;
        const on = ([0, 1, 2, 3] as const).map((side) => this.kerbOn(cx, cy, side) !== null);
        for (const side of [0, 1, 2, 3] as const) {
          if (on[side] !== true) continue;
          const s = SIDES[side];
          const other = this.profileAt(cx + s.dx, cy + s.dy);
          const alongX = side < 2;
          // Les pierres nord et sud tiennent les coins; celles de l'est et de l'ouest s'arrêtent à elles.
          const a0 = alongX ? cx : cy + (on[0] === true ? w : 0);
          const a1 = alongX ? cx + 1 : cy + 1 - (on[1] === true ? w : 0);
          const count = Math.max(1, Math.round((a1 - a0) / kerb.length));
          for (let k = 0; k < count; k++) {
            const from = a0 + ((a1 - a0) * k) / count + 0.006;
            const to = a0 + ((a1 - a0) * (k + 1)) / count - 0.006;
            const mid = (from + to) / 2;
            const ex = alongX ? mid : cx + (side === 3 ? 1 : 0);
            const ey = alongX ? cy + (side === 1 ? 1 : 0) : mid;
            const beside =
              other === null
                ? own.level
                : other.edge === 'souple'
                  ? this.softAt(cx + s.dx, cy + s.dy, ex, ey)
                  : other.level;
            const key = cx * 4 + side + k * 16;
            const top = own.level + kerb.height + (hash01(key, cy, 111) - 0.5) * 0.008;
            const c0 = side === 0 ? cy : side === 1 ? cy + 1 - w : side === 2 ? cx : cx + 1 - w;
            out.push({
              x0: alongX ? from : c0,
              z0: alongX ? c0 : from,
              x1: alongX ? to : c0 + w,
              z1: alongX ? c0 + w : to,
              tops: [top, top, top, top],
              bottom: Math.min(own.level, beside) - bury,
              tone: 1 + (hash01(key, cy, 112) - 0.5) * 0.08,
            });
          }
        }
      }
    return out;
  }
}

/** Point du côté d'une case, à la part `t` de sa longueur (d'ouest en est, ou du nord au sud). */
export function sidePoint(cx: number, cy: number, side: SideIndex, t: number): [number, number] {
  if (side === 0) return [cx + t, cy];
  if (side === 1) return [cx + t, cy + 1];
  if (side === 2) return [cx, cy + t];
  return [cx + 1, cy + t];
}

function flatDistance(flat: Flat, x: number, y: number): number {
  const dx = flat.bx - flat.ax;
  const dy = flat.by - flat.ay;
  const length2 = dx * dx + dy * dy;
  const t =
    length2 === 0
      ? 0
      : Math.min(1, Math.max(0, ((x - flat.ax) * dx + (y - flat.ay) * dy) / length2));
  return Math.hypot(x - flat.ax - dx * t, y - flat.ay - dy * t);
}

/** Le relief d'un lieu; l'appelant le garde le temps du lieu (aucune ressource vidéo). */
export function createRelief(
  field: GroundField,
  map: ReliefMap,
  settings: ReliefSettings = RELIEF_SETTINGS,
  edges: EdgeSettings = EDGE_SETTINGS,
  pathEdges: PathEdges = PATH_EDGES,
): Relief {
  return new Relief(field, map, settings, edges, pathEdges);
}
