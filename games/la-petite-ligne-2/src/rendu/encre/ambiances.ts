/**
 * Rendu encré: les ambiances, en données (`ambiances.json`). Une ambiance ne touche à aucune
 * géométrie ni texture: ce sont les trois tons de la lumière (clair, demi-teinte, ombre), la
 * couleur de l'encre, les lampes, la brume, la vignette et la teinte dominante. Une fiche par
 * identifiant d'ambiance du climat (`climat.json` du lieu, champ `ambience` de la saison), sinon
 * la fiche `defaut`; cinq heures repères (aube, midi clair, fin d'après-midi dense, crépuscule,
 * nuit) dehors et dedans, interpolées en continu selon l'heure du jeu (décision du client du
 * 2026-11-10: le jour clair est celui de midi, le jour dense celui de la fin de journée). Une
 * fiche porte aussi les surfaces de sa saison (herbe, feuillage, neige, sol mouillé); la météo
 * relève ces surfaces et dit ce qui tombe (`weatherLook`). Logique pure, sans Three.js.
 */
import * as v from 'valibot';
import ambiancesJson from './ambiances.json';
import { hex, type Rgb } from './couches';
import { INK_SETTINGS } from './reglages';

export const AMBIANCE_KEYS = ['aube', 'midi', 'apres-midi', 'crepuscule', 'nuit'] as const;
export type AmbianceKey = (typeof AMBIANCE_KEYS)[number];
export type Particles = 'poussiere' | 'lucioles' | 'aucune';

export interface Ambiance {
  /** Soleil imposé (dedans): azimut depuis le nord et hauteur (degrés). Absent: celui de l'heure. */
  sun: readonly [number, number] | null;
  /** Part de l'ombre portée du soleil (0: aucune, dedans; 1: entière). */
  sunShadow: number;
  /** Les trois tons de la lumière, multipliés à la couleur de la pièce. */
  lit: Rgb;
  half: Rgb;
  shade: Rgb;
  ink: Rgb;
  /** Hachures: dans l'ombre propre et, plus lâches, dans l'ombre portée (0 à 1). */
  hatchOwn: number;
  hatchCast: number;
  /** Aplat d'encre pleine au coeur des ombres propres (0 à 1): les « noirs » de la planche. */
  blackFill: number;
  /** Force du relief des textures sur les tons, et de l'encre au pied des objets (0 à 1). */
  relief: number;
  grime: number;
  /** Personnages: part de l'ombre relevée vers la demi-teinte, et force du liseré clair. */
  characterLift: number;
  characterRim: number;
  /**
   * Teinte du liseré des personnages et sa part (0: le liseré est leur couleur éclaircie; 1: il
   * est de cette teinte). La nuit, un liseré froid détache leur silhouette hors des lampes.
   */
  characterRimColor: Rgb;
  characterRimTint: number;
  /** Force des lampes (0: éteintes) et couleur ajoutée dans leur flaque. */
  lamps: number;
  lampColor: Rgb;
  /** Vitres: couleur et force de leur lueur. */
  windowGlow: Rgb;
  windowAmount: number;
  /** Rectangle de lumière que les fenêtres éclairées posent sur le sol dehors (0: aucun). */
  spill: number;
  /** Reflet du ciel dessiné sur les vitres (de jour): couleur et force. */
  glint: Rgb;
  glintAmount: number;
  /** Brume au sol: force (0: aucune), épaisseur en mètres, couleur. */
  mist: number;
  mistTop: number;
  mistColor: Rgb;
  /** Vent: force (1: brise) et direction vers laquelle il souffle, en degrés depuis le nord. */
  wind: number;
  windAzimuth: number;
  /** Particules de l'air: poussière dans le soleil, lucioles, ou rien. */
  particles: Particles;
  /** Vignette: couleur, force au bord, rayon où elle commence (0,5 = bord court de l'image). */
  vignetteColor: Rgb;
  vignette: number;
  vignetteStart: number;
  /** Teinte dominante, multipliée à toute l'image; puis saturation et contraste (1: inchangés). */
  tint: Rgb;
  saturation: number;
  contrast: number;
  /** Fond hors du monde. */
  background: Rgb;
}

const NUMBERS = [
  'sunShadow',
  'hatchOwn',
  'hatchCast',
  'blackFill',
  'relief',
  'grime',
  'characterLift',
  'characterRim',
  'characterRimTint',
  'lamps',
  'windowAmount',
  'spill',
  'glintAmount',
  'mist',
  'mistTop',
  'wind',
  'windAzimuth',
  'vignette',
  'vignetteStart',
  'saturation',
  'contrast',
] as const;
const COLORS = [
  'lit',
  'half',
  'shade',
  'ink',
  'characterRimColor',
  'lampColor',
  'windowGlow',
  'glint',
  'mistColor',
  'vignetteColor',
  'tint',
  'background',
] as const;
type NumberField = (typeof NUMBERS)[number];
type ColorField = (typeof COLORS)[number];

const Unit = v.pipe(v.number(), v.finite(), v.minValue(0), v.maxValue(4));
const ColorSchema = v.union([
  v.pipe(
    v.string(),
    v.regex(/^#[0-9a-fA-F]{6}$/),
    v.transform((text): Rgb => hex(text)),
  ),
  v.pipe(
    v.tuple([Unit, Unit, Unit]),
    v.transform((t): Rgb => t),
  ),
]);
const Degrees = v.pipe(v.number(), v.finite(), v.minValue(0), v.maxValue(360));

const numberEntries = Object.fromEntries(
  NUMBERS.map((name) => [name, name === 'windAzimuth' ? Degrees : Unit]),
) as Record<NumberField, typeof Unit>;
const colorEntries = Object.fromEntries(COLORS.map((name) => [name, ColorSchema])) as Record<
  ColorField,
  typeof ColorSchema
>;

/** Une heure repère: tous les champs sont facultatifs, ils héritent (voir `resolveAmbiances`). */
const KeySchema = v.partial(
  v.strictObject({
    ...numberEntries,
    ...colorEntries,
    /** `null`: le soleil suit l'heure (une heure du dedans peut ainsi défaire un soleil fixe). */
    sun: v.nullable(v.tuple([Degrees, v.pipe(v.number(), v.minValue(0), v.maxValue(90))])),
    particles: v.picklist(['poussiere', 'lucioles', 'aucune']),
  }),
);
const KeysSchema = v.partial(
  v.strictObject({
    aube: KeySchema,
    midi: KeySchema,
    'apres-midi': KeySchema,
    crepuscule: KeySchema,
    nuit: KeySchema,
  }),
);
/**
 * Surfaces de la saison (constantes sur la journée, donc portées par la fiche et non par ses
 * heures): teinte de l'herbe et des tiges, du feuillage (deux teintes, réparties d'un arbre à
 * l'autre), neige au sol et sol mouillé. Teinte: la couleur visée à clarté égale, sa part (0: la
 * couleur du modèle) et un gain de clarté. Aucune géométrie ni texture: tout se fait dans le
 * nuanceur du sol et des volumes, sans lecture de texture de plus.
 */
const TintSchema = v.strictObject({ tint: ColorSchema, share: Unit, gain: Unit });
const SurfacesSchema = v.partial(
  v.strictObject({
    grass: TintSchema,
    leaves: v.strictObject({ tints: v.tuple([ColorSchema, ColorSchema]), share: Unit, gain: Unit }),
    /** Neige au sol et sur les toits (0: aucune, 1: tout blanc), et sa couleur. */
    snow: v.pipe(v.number(), v.minValue(0), v.maxValue(1)),
    snowColor: ColorSchema,
    /** Sol mouillé (0: sec, 1: détrempé): il fonce. */
    wet: v.pipe(v.number(), v.minValue(0), v.maxValue(1)),
  }),
);

/**
 * Précipitation dessinée: traits de pluie ou flocons, un seul appel instancié, tout le mouvement
 * dans le nuanceur de sommets. `count`: particules dans le volume autour du point visé (`span`
 * mètres de côté, `height` de haut); `fall`: vitesse de chute (m/s); `length`: longueur d'un
 * trait (m) ou rien pour un flocon; `width`: épaisseur (trait) ou demi-taille (flocon) en points
 * d'écran; `drift`: part du vent qui les pousse; `sway`: balancement d'un flocon (m).
 * Lisibilité (facultatif): `night`, couleur plancher quand l'heure est sombre (le trait reste
 * plus clair que la nuit); `glow`, part de la lumière des lampes proches qu'il accroche; `splash`,
 * durée (s) d'un petit impact au sol ou sur un toit (0 ou absent: aucun).
 */
export const PrecipitationSchema = v.strictObject({
  night: v.exactOptional(ColorSchema),
  glow: v.exactOptional(v.pipe(v.number(), v.minValue(0), v.maxValue(3))),
  splash: v.exactOptional(v.pipe(v.number(), v.minValue(0), v.maxValue(0.5))),
  shape: v.picklist(['streak', 'flake']),
  count: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(4000)),
  span: v.pipe(v.number(), v.minValue(4), v.maxValue(80)),
  height: v.pipe(v.number(), v.minValue(1), v.maxValue(40)),
  fall: v.pipe(v.number(), v.minValue(0.1), v.maxValue(40)),
  length: v.pipe(v.number(), v.minValue(0), v.maxValue(3)),
  width: v.pipe(v.number(), v.minValue(0.5), v.maxValue(8)),
  drift: v.pipe(v.number(), v.minValue(0), v.maxValue(4)),
  sway: v.pipe(v.number(), v.minValue(0), v.maxValue(2)),
  color: ColorSchema,
  opacity: v.pipe(v.number(), v.minValue(0), v.maxValue(1)),
});
export type Precipitation = v.InferOutput<typeof PrecipitationSchema>;

const SheetSchema = v.strictObject({
  /** Fiche dont celle-ci hérite (`defaut` si absent). */
  extends: v.exactOptional(v.string()),
  /** Note d'intention, ignorée du moteur. */
  pourquoi: v.exactOptional(v.string()),
  dehors: v.exactOptional(KeysSchema),
  dedans: v.exactOptional(KeysSchema),
  /**
   * Pièce à fenêtres d'un bâtiment (elle a sa coque d'ombre: le soleil n'y entre que par les
   * fenêtres): chaque heure part de la même heure du dedans.
   */
  piece: v.exactOptional(KeysSchema),
  /** Surfaces de la saison; ce qui manque vient de la fiche mère (`defaut` les donne toutes). */
  surfaces: v.exactOptional(SurfacesSchema),
});
const ScaleSchema = v.partial(v.strictObject(numberEntries));
const ChannelScale = v.pipe(
  v.tuple([Unit, Unit, Unit]),
  v.transform((t): Rgb => t),
);
const colorScaleEntries = Object.fromEntries(COLORS.map((name) => [name, ChannelScale])) as Record<
  ColorField,
  typeof ChannelScale
>;

export const AmbianceFileSchema = v.strictObject({
  format: v.literal('duo-ambiances/1'),
  /** Heures repères du jour, croissantes (minutes depuis minuit); on boucle par minuit. */
  stops: v.pipe(
    v.array(
      v.strictObject({
        minute: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(1439)),
        key: v.picklist(AMBIANCE_KEYS),
      }),
    ),
    v.minLength(2),
    v.check(
      (stops) => stops.every((stop, i) => i === 0 || stop.minute > (stops[i - 1]?.minute ?? -1)),
      'heures repères croissantes',
    ),
  ),
  sheets: v.record(v.string(), SheetSchema),
  /** Précipitations nommées, appelées par la météo. */
  precipitations: v.record(v.string(), PrecipitationSchema),
  /**
   * Météo: facteurs (`scale`) et planchers (`atLeast`) posés sur l'ambiance de l'heure; lumière
   * couverte (`flatten`: part dont les tons clair et d'ombre se rapprochent de la demi-teinte, la
   * lumière d'un ciel couvert vient de partout; `neutral`: part dont ces trois tons et la teinte
   * perdent leur couleur, à clarté égale: le soleil doré du soir ne perce pas les nuages; `colorScale`: facteurs par canal posés sur des
   * couleurs de l'ambiance, pour refroidir la lumière ou la teinte); planchers des surfaces
   * (`surfaces`: neige, sol mouillé); précipitation qui tombe et sa part (1: le nombre de la fiche
   * de la précipitation).
   */
  weather: v.record(
    v.string(),
    v.strictObject({
      scale: v.exactOptional(ScaleSchema),
      atLeast: v.exactOptional(ScaleSchema),
      flatten: v.exactOptional(v.pipe(v.number(), v.minValue(0), v.maxValue(1))),
      neutral: v.exactOptional(v.pipe(v.number(), v.minValue(0), v.maxValue(1))),
      /** Particules de l'air imposées (pas de lucioles ni de poussière dans la pluie). */
      particles: v.exactOptional(v.picklist(['poussiere', 'lucioles', 'aucune'])),
      colorScale: v.exactOptional(v.partial(v.strictObject(colorScaleEntries))),
      surfaces: v.exactOptional(
        v.partial(
          v.strictObject({
            snow: v.pipe(v.number(), v.minValue(0), v.maxValue(1)),
            wet: v.pipe(v.number(), v.minValue(0), v.maxValue(1)),
          }),
        ),
      ),
      precipitation: v.exactOptional(
        v.strictObject({
          kind: v.string(),
          share: v.pipe(v.number(), v.minValue(0), v.maxValue(2)),
        }),
      ),
    }),
  ),
});
export type AmbianceFile = v.InferOutput<typeof AmbianceFileSchema>;
type KeyPatch = v.InferOutput<typeof KeySchema>;

/** Surfaces résolues d'une fiche: tout est donné. */
export interface Surfaces {
  readonly grass: { readonly tint: Rgb; readonly share: number; readonly gain: number };
  readonly leaves: {
    readonly tints: readonly [Rgb, Rgb];
    readonly share: number;
    readonly gain: number;
  };
  readonly snow: number;
  readonly snowColor: Rgb;
  readonly wet: number;
}

export interface AmbianceSheet {
  readonly dehors: Readonly<Record<AmbianceKey, Readonly<Ambiance>>>;
  readonly dedans: Readonly<Record<AmbianceKey, Readonly<Ambiance>>>;
  readonly piece: Readonly<Record<AmbianceKey, Readonly<Ambiance>>>;
  readonly surfaces: Surfaces;
}

export interface AmbianceBook {
  readonly stops: AmbianceFile['stops'];
  readonly sheets: ReadonlyMap<string, AmbianceSheet>;
  readonly weather: AmbianceFile['weather'];
  readonly precipitations: AmbianceFile['precipitations'];
}

export const DEFAULT_SHEET = 'defaut';

function patched(base: Readonly<Ambiance>, patch: KeyPatch | undefined): Ambiance {
  const next: Ambiance = { ...base };
  if (patch === undefined) return next;
  for (const name of NUMBERS) {
    const value = patch[name];
    if (value !== undefined) next[name] = value;
  }
  for (const name of COLORS) {
    const value = patch[name];
    if (value !== undefined) next[name] = value;
  }
  if (patch.sun !== undefined) next.sun = patch.sun;
  if (patch.particles !== undefined) next.particles = patch.particles;
  return next;
}

/**
 * Résout l'héritage. Dehors: le midi de la fiche part du midi de sa fiche mère, et chaque autre
 * heure part de la même heure de la fiche mère (à défaut, du midi). Dedans: chaque heure part de
 * la même heure du dehors. Pièce: chaque heure part de la même heure du dedans. La fiche `defaut`
 * doit donner un midi complet.
 */
export function resolveAmbiances(raw: unknown): AmbianceBook {
  const file = v.parse(AmbianceFileSchema, raw);
  const root = file.sheets[DEFAULT_SHEET]?.dehors?.midi;
  if (root === undefined) throw new Error('ambiances: la fiche « defaut » doit décrire le midi');
  const missing = [...NUMBERS, ...COLORS].filter((name) => root[name] === undefined);
  if (missing.length > 0 || root.particles === undefined)
    throw new Error(`ambiances: midi de « defaut » incomplet (${missing.join(', ')})`);
  const rootSurfaces = file.sheets[DEFAULT_SHEET]?.surfaces;
  const surfaceFields = ['grass', 'leaves', 'snow', 'snowColor', 'wet'] as const;
  const absent = surfaceFields.filter((name) => rootSurfaces?.[name] === undefined);
  if (absent.length > 0)
    throw new Error(`ambiances: surfaces de « defaut » incomplètes (${absent.join(', ')})`);
  for (const [name, weather] of Object.entries(file.weather)) {
    const kind = weather.precipitation?.kind;
    if (kind !== undefined && file.precipitations[kind] === undefined)
      throw new Error(
        `ambiances: la météo « ${name} » appelle une précipitation inconnue (${kind})`,
      );
  }
  const sheets = new Map<string, AmbianceSheet>();
  const resolve = (id: string, seen: readonly string[]): AmbianceSheet => {
    const done = sheets.get(id);
    if (done !== undefined) return done;
    const sheet = file.sheets[id];
    if (sheet === undefined) throw new Error(`ambiances: fiche « ${id} » inconnue`);
    if (seen.includes(id)) throw new Error(`ambiances: héritage en boucle (${id})`);
    const parent =
      id === DEFAULT_SHEET ? null : resolve(sheet.extends ?? DEFAULT_SHEET, [...seen, id]);
    // Le midi de `defaut` est complet (contrôlé plus haut): il sert de socle à tout le reste.
    const day = patched(parent?.dehors.midi ?? ({ sun: null } as Ambiance), sheet.dehors?.midi);
    const dehors = {} as Record<AmbianceKey, Ambiance>;
    const dedans = {} as Record<AmbianceKey, Ambiance>;
    const piece = {} as Record<AmbianceKey, Ambiance>;
    for (const key of AMBIANCE_KEYS) {
      dehors[key] = key === 'midi' ? day : patched(parent?.dehors[key] ?? day, sheet.dehors?.[key]);
      const inside = patched(dehors[key], sheet.dedans?.[key]);
      // Une fiche fille garde les réglages du dedans de sa mère là où elle ne dit rien.
      dedans[key] =
        parent === null
          ? inside
          : patched(patched(parent.dedans[key], sheet.dehors?.[key]), sheet.dedans?.[key]);
      piece[key] =
        parent === null
          ? patched(inside, sheet.piece?.[key])
          : patched(
              patched(patched(parent.piece[key], sheet.dehors?.[key]), sheet.dedans?.[key]),
              sheet.piece?.[key],
            );
    }
    // Contrôlé plus haut: `defaut` donne toutes les surfaces, chaque fiche fille en hérite.
    const surfaces = { ...(parent?.surfaces ?? ({} as Surfaces)), ...sheet.surfaces } as Surfaces;
    const resolved = { dehors, dedans, piece, surfaces };
    sheets.set(id, resolved);
    return resolved;
  };
  for (const id of Object.keys(file.sheets)) resolve(id, []);
  return { stops: file.stops, sheets, weather: file.weather, precipitations: file.precipitations };
}

let shared: AmbianceBook | null = null;

/** Les ambiances livrées, contrôlées à la première lecture. */
export function gameAmbiances(): AmbianceBook {
  shared ??= resolveAmbiances(ambiancesJson);
  return shared;
}

const MINUTES_PER_DAY = 1440;

/** Les deux heures repères qui encadrent `minutes`, et la part du chemin de l'une à l'autre. */
export function ambianceSpan(
  minutes: number,
  stops: AmbianceBook['stops'],
): { from: AmbianceKey; to: AmbianceKey; t: number } {
  const first = stops[0];
  const last = stops[stops.length - 1];
  if (first === undefined || last === undefined) throw new Error('ambiances: aucune heure repère');
  const m = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  for (let i = 0; i < stops.length - 1; i += 1) {
    const a = stops[i];
    const b = stops[i + 1];
    if (a === undefined || b === undefined) break;
    if (m >= a.minute && m < b.minute)
      return { from: a.key, to: b.key, t: (m - a.minute) / (b.minute - a.minute) };
  }
  const span = first.minute + MINUTES_PER_DAY - last.minute;
  const since = m >= last.minute ? m - last.minute : m + MINUTES_PER_DAY - last.minute;
  return { from: last.key, to: first.key, t: span > 0 ? since / span : 0 };
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Mélange de deux ambiances (`t` de 0 à 1); les champs sans milieu prennent le plus proche. */
export function blendAmbiances(a: Readonly<Ambiance>, b: Readonly<Ambiance>, t: number): Ambiance {
  if (t <= 0) return { ...a };
  if (t >= 1) return { ...b };
  const out: Ambiance = { ...(t < 0.5 ? a : b) };
  for (const name of NUMBERS) out[name] = a[name] + (b[name] - a[name]) * t;
  for (const name of COLORS) out[name] = mix(a[name], b[name], t);
  // La direction du vent tourne par le plus court chemin.
  const turn = ((b.windAzimuth - a.windAzimuth + 540) % 360) - 180;
  out.windAzimuth = (a.windAzimuth + turn * t + 360) % 360;
  return out;
}

export interface AmbianceQuery {
  /** Identifiant d'ambiance du climat du lieu (fiche de ce nom, sinon `defaut`). */
  readonly sheet: string | null;
  /** Minutes depuis minuit. */
  readonly minutes: number;
  /** Part du dedans (0: dehors, 1: dans une pièce). */
  readonly indoor: number;
  /** Météo du moment (`clear` ou inconnue: rien de plus). */
  readonly weather: string | null;
  /**
   * Changement de temps en cours (`WeatherFade` d'`index.ts`): météo d'avant et part du chemin
   * vers `weather` (1 ou absent: `weather` seule). Le temps passe ainsi d'un état à l'autre sans
   * saut.
   */
  readonly weatherFrom?: string | null;
  readonly weatherShare?: number;
  /** Le dedans est une pièce à fenêtres (ambiances `piece`), et non un lieu clos sans façade. */
  readonly room?: boolean;
}

/**
 * Part allumée des fenêtres du dehors pour une force de lampes d'ambiance: nulle tant que la
 * dernière lampe n'est pas pleinement allumée (`INK_SETTINGS.lamps`), pleine `windowRamp` plus
 * loin. Une rue n'a donc jamais ses fenêtres allumées sous un réverbère éteint.
 */
export function windowShare(
  lamps: number,
  settings: typeof INK_SETTINGS.lamps = INK_SETTINGS.lamps,
): number {
  const allLit = settings.from + settings.spread + settings.ramp;
  return Math.min(1, Math.max(0, (lamps - allLit) / settings.windowRamp));
}

/**
 * Une ambiance sous une météo (copie: `hour` reste intacte). Facteurs et planchers des nombres
 * (`floors` faux: sans les planchers, pour une pièce); lumière couverte: tons clair et d'ombre
 * rapprochés de la demi-teinte (`flatten`), couleur de la lumière retirée en partie (`neutral`),
 * puis facteurs par canal sur les couleurs (`colorScale`), écrits dans des tableaux neufs (ceux de
 * l'ambiance d'entrée peuvent être ceux du livre).
 */
export function withWeather(
  hour: Readonly<Ambiance>,
  book: AmbianceBook,
  weather: string | null,
  floors = true,
): Ambiance {
  const out: Ambiance = { ...hour };
  const entry = weather === null ? undefined : book.weather[weather];
  if (entry === undefined) return out;
  for (const name of NUMBERS) {
    const scale = entry.scale?.[name];
    if (scale !== undefined) out[name] *= scale;
    const floor = floors ? entry.atLeast?.[name] : undefined;
    if (floor !== undefined) out[name] = Math.max(out[name], floor);
  }
  const flat = entry.flatten ?? 0;
  if (flat > 0) {
    out.lit = mix(hour.lit, hour.half, flat);
    out.shade = mix(hour.shade, hour.half, flat);
  }
  const grey = entry.neutral ?? 0;
  if (grey > 0)
    for (const name of ['lit', 'half', 'shade', 'tint'] as const) {
      const c = out[name];
      const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
      out[name] = mix(c, [l, l, l], grey);
    }
  if (entry.particles !== undefined) out.particles = entry.particles;
  const scales = entry.colorScale;
  if (scales !== undefined)
    for (const name of COLORS) {
      const k = scales[name];
      if (k === undefined) continue;
      const c = out[name];
      out[name] = [c[0] * k[0], c[1] * k[1], c[2] * k[2]];
    }
  return out;
}

/** L'ambiance d'un instant: fiche du lieu, heure, dedans ou dehors, météo. */
export function ambianceAt(book: AmbianceBook, query: AmbianceQuery): Ambiance {
  const sheet =
    (query.sheet === null ? undefined : book.sheets.get(query.sheet)) ??
    book.sheets.get(DEFAULT_SHEET);
  if (sheet === undefined) throw new Error('ambiances: fiche « defaut » absente');
  const span = ambianceSpan(query.minutes, book.stops);
  const hour = blendAmbiances(sheet.dehors[span.from], sheet.dehors[span.to], span.t);
  const share = query.weatherShare ?? 1;
  const weathered = (base: Readonly<Ambiance>, floors: boolean): Ambiance => {
    const now = withWeather(base, book, query.weather, floors);
    if (share >= 1 || query.weatherFrom === undefined || query.weatherFrom === query.weather)
      return now;
    return blendAmbiances(withWeather(base, book, query.weatherFrom, floors), now, share);
  };
  const outside = weathered(hour, true);
  // Dehors, les fenêtres s'allument après les lampes (réglage commun d'allumage).
  const lit = windowShare(outside.lamps);
  outside.windowAmount *= lit;
  outside.spill *= lit;
  if (query.indoor <= 0) return outside;
  const keys = query.room === true ? sheet.piece : sheet.dedans;
  const indoors = blendAmbiances(keys[span.from], keys[span.to], span.t);
  // Pièce à fenêtres: le jour y entre du dehors, couvert comme lui (pas de nappe de soleil sous
  // la pluie); sans les planchers (la brume du dehors n'entre pas). Lieu clos: rien du ciel.
  const inside = query.room === true ? weathered(indoors, false) : indoors;
  const out = blendAmbiances(outside, inside, query.indoor);
  out.sun = query.indoor >= 0.5 ? inside.sun : null;
  return out;
}

/**
 * Lumière du dehors à ajouter dans une pièce sombre là où elle entre par un passage ouvert: ce qui
 * manque au ton d'ombre de la pièce pour rejoindre le ton clair du dehors, canal par canal. Pleine
 * le jour, bleue sous la lune, presque nulle par nuit couverte.
 */
export function daylightThrough(outside: Readonly<Ambiance>, room: Readonly<Ambiance>): Rgb {
  return [
    Math.max(0, outside.lit[0] - room.shade[0]),
    Math.max(0, outside.lit[1] - room.shade[1]),
    Math.max(0, outside.lit[2] - room.shade[2]),
  ];
}

/** Ce que la saison et la météo posent sur les surfaces, et ce qui tombe du ciel. */
export interface WeatherLook {
  readonly surfaces: Surfaces;
  /** Précipitation qui tombe et nombre de particules voulu (avant la part des options), ou `null`. */
  readonly precipitation: { readonly def: Precipitation; readonly count: number } | null;
}

function lookOf(sheet: AmbianceSheet, book: AmbianceBook, weather: string | null): WeatherLook {
  const entry = weather === null ? undefined : book.weather[weather];
  const floor = entry?.surfaces;
  const surfaces: Surfaces =
    floor === undefined
      ? sheet.surfaces
      : {
          ...sheet.surfaces,
          snow: Math.max(sheet.surfaces.snow, floor.snow ?? 0),
          wet: Math.max(sheet.surfaces.wet, floor.wet ?? 0),
        };
  const call = entry?.precipitation;
  const def = call === undefined ? undefined : book.precipitations[call.kind];
  return {
    surfaces,
    precipitation:
      call === undefined || def === undefined
        ? null
        : { def, count: Math.round(def.count * call.share) },
  };
}

/**
 * Surfaces d'une fiche (saison du lieu, sinon `defaut`) sous une météo: la météo relève la neige
 * et le sol mouillé à son plancher, et dit ce qui tombe. Pendant un changement de temps (`from`,
 * `share` de 0 à 1): neige et sol mouillé passent de l'un à l'autre; une même précipitation
 * change de nombre, deux précipitations différentes se relaient (la première cesse pendant la
 * première moitié, la seconde commence pendant la seconde).
 */
export function weatherLook(
  book: AmbianceBook,
  sheetId: string | null,
  weather: string | null,
  from: string | null = weather,
  share = 1,
): WeatherLook {
  const sheet =
    (sheetId === null ? undefined : book.sheets.get(sheetId)) ?? book.sheets.get(DEFAULT_SHEET);
  if (sheet === undefined) throw new Error('ambiances: fiche « defaut » absente');
  const to = lookOf(sheet, book, weather);
  if (share >= 1 || from === weather) return to;
  const before = lookOf(sheet, book, from);
  const t = Math.max(0, share);
  const surfaces: Surfaces = {
    ...to.surfaces,
    snow: before.surfaces.snow + (to.surfaces.snow - before.surfaces.snow) * t,
    wet: before.surfaces.wet + (to.surfaces.wet - before.surfaces.wet) * t,
  };
  const a = before.precipitation;
  const b = to.precipitation;
  let precipitation: WeatherLook['precipitation'] = null;
  if (a !== null && b !== null && a.def === b.def)
    precipitation = { def: b.def, count: Math.round(a.count + (b.count - a.count) * t) };
  else if (a !== null && b !== null)
    precipitation =
      t < 0.5
        ? { def: a.def, count: Math.round(a.count * (1 - 2 * t)) }
        : { def: b.def, count: Math.round(b.count * (2 * t - 1)) };
  else if (a !== null) precipitation = { def: a.def, count: Math.round(a.count * (1 - t)) };
  else if (b !== null) precipitation = { def: b.def, count: Math.round(b.count * t) };
  return { surfaces, precipitation };
}

/**
 * Pièce sous la lune (`moon`: part de la lune dans la lumière des fenêtres, `roomMoonShare`): la
 * nappe des fenêtres ne garde que `share` de son écart au ton d'ombre (tons clair et demi-teinte
 * ramenés vers lui, écrits dans `lit` et `half`, que l'ambiance prend), et l'ombre du soleil
 * autant. À `share` nul, la lune n'entre plus et la carte d'ombre n'est pas dessinée.
 */
export function moonlitRoom(
  ambiance: Ambiance,
  moon: number,
  share: number,
  lit: [number, number, number],
  half: [number, number, number],
): void {
  if (moon <= 0) return;
  const keep = 1 - moon * (1 - share);
  for (let i = 0; i < 3; i++) {
    const s = ambiance.shade[i] ?? 0;
    lit[i] = s + ((ambiance.lit[i] ?? 0) - s) * keep;
    half[i] = s + ((ambiance.half[i] ?? 0) - s) * keep;
  }
  // Tableaux propres: l'ambiance rendue partage ceux du livre.
  ambiance.lit = lit;
  ambiance.half = half;
  ambiance.sunShadow *= keep;
}

/**
 * Fondu d'une météo à l'autre: la météo d'avant, celle d'à présent et la part du chemin (de 0 à
 * 1). `step` avance d'une image; `snap` (saut du temps, vue imposée, autre lieu) prend la météo
 * d'un coup. Un retour à la météo d'avant en plein fondu repart d'où l'on en était.
 */
export class WeatherFade {
  from: string | null = null;
  to: string | null = null;
  share = 1;
  private started = false;
  private minutes = Number.NaN;

  constructor(
    private readonly settings: typeof INK_SETTINGS.weatherFade = INK_SETTINGS.weatherFade,
  ) {}

  step(weather: string | null, dt: number, minutes: number, snap: boolean): void {
    const jump =
      !Number.isNaN(this.minutes) &&
      Math.abs(minutes - this.minutes) > this.settings.snapMinutes &&
      Math.abs(minutes - this.minutes) < MINUTES_PER_DAY - this.settings.snapMinutes;
    this.minutes = minutes;
    if (!this.started || snap || jump) {
      this.started = true;
      this.from = weather;
      this.to = weather;
      this.share = 1;
      return;
    }
    if (weather !== this.to) {
      const back = weather === this.from;
      this.from = this.to;
      this.to = weather;
      this.share = back ? 1 - this.share : 0;
    }
    if (this.share < 1)
      this.share = Math.min(1, this.share + dt / Math.max(0.01, this.settings.seconds));
    if (this.share >= 1) this.from = this.to;
  }

  /** Le fondu est en cours (surfaces à recalculer à chaque image). */
  moving(): boolean {
    return this.share < 1;
  }
}
