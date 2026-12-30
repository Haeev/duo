/**
 * Choix de la musique, logique pure (testée dans Node): du contexte du jeu (lieu, heure, météo,
 * saison, phase, scène, événement) vers un morceau et des couches, et d'un événement vers un jingle.
 */
import type { GameEvent } from '../../simulation/noyau/evenements';
import type { JingleRule, MusicTable, When } from './schemas';

export interface MusicContext {
  readonly place: string;
  /** Zone du lieu où se trouve le joueur de cette machine, `null` si inconnue. */
  readonly zone: string | null;
  /** Heure de jeu, de 0 à 24. */
  readonly hour: number;
  readonly weather: string;
  readonly season: string;
  readonly phase: string;
  readonly scene: string | null;
  /** Temps de la scène en cours (0: le premier). */
  readonly beat?: number;
  /** Pour chaque temps atteint par cette scène, depuis combien de secondes il l'est. */
  readonly beatAges?: readonly number[];
  /** Départ demandé par l'histoire, ou écran de fin de chapitre ouvert. */
  readonly ending?: boolean;
  /** Scènes du lieu vécues jusqu'au bout aujourd'hui. */
  readonly seen?: readonly string[];
  /** Les mêmes, vécues n'importe quel jour. */
  readonly past?: readonly string[];
  readonly events: readonly string[];
  /** Heure de début (min depuis minuit) des événements en cours, par identifiant. */
  readonly eventStarts?: Readonly<Record<string, number>>;
  /** Morceaux du lieu lui-même (`music` de `lieu.json`), quand aucune règle ne convient. */
  readonly own?: { readonly day: string; readonly night: string } | null;
}

export interface MusicChoice {
  readonly rule: string | null;
  readonly track: string | null;
  readonly pacing: string;
  /** La règle coupe le silence en cours quand elle prend la main. */
  readonly entrance: boolean;
  /** Pour une telle règle, minutes de jeu écoulées depuis qu'elle vaut; `null` sinon. */
  readonly openSince: number | null;
  /** La règle fait taire ce qui joue en tant de secondes; `null`: fondu ordinaire. */
  readonly clearSeconds: number | null;
  /** Écart de niveau par rôle de tige (dB), somme des couches retenues. */
  readonly stemsDb: Readonly<Record<string, number>>;
  readonly gainDb: number;
  /** Passe-bas du morceau (Hz), `null`: ouvert. */
  readonly lowpassHz: number | null;
  /** Couches retenues (pour les tests et le diagnostic). */
  readonly modifiers: readonly string[];
}

/** Tranche horaire de cette heure (la première de la table qui la contient). */
export function bandOf(table: MusicTable, hour: number): string | null {
  const h = ((hour % 24) + 24) % 24;
  for (const [id, [from, to]] of Object.entries(table.bands)) {
    if (from === to) return id;
    if (from < to ? h >= from && h < to : h >= from || h < to) return id;
  }
  return null;
}

/** Début (h) de la suite de tranches de `bands` qui mène à `band` sans interruption. */
function bandsStart(table: MusicTable, bands: readonly string[], band: string): number {
  let from = table.bands[band]?.[0] ?? 0;
  const left = new Set(bands);
  for (;;) {
    const before = [...left].find((id) => table.bands[id]?.[1] === from);
    if (before === undefined) return from;
    left.delete(before);
    from = table.bands[before]?.[0] ?? from;
  }
}

/**
 * Depuis quand (min de jeu) cette règle vaut: le plus récent du début de ses tranches horaires et
 * de celui de sa fête. Lu sur l'heure du jeu, commune: qui arrive plus tard retrouve le même.
 */
function openSince(table: MusicTable, when: When, ctx: MusicContext, band: string | null): number {
  const elapsed = (from: number): number => (((ctx.hour * 60 - from) % 1440) + 1440) % 1440;
  const starts = (when.events ?? [])
    .filter((id) => ctx.events.includes(id))
    .flatMap((id) => ctx.eventStarts?.[id] ?? []);
  if (when.bands !== undefined && band !== null)
    starts.push(bandsStart(table, when.bands, band) * 60);
  return starts.length === 0 ? 0 : Math.min(...starts.map(elapsed));
}

function listed(list: readonly string[] | undefined, value: string | null): boolean {
  return list === undefined || (value !== null && list.includes(value));
}

/** Combien de temps (s) sonnent les coups que ce temps de scène fait partir; 0: aucun. */
export function tollSeconds(table: MusicTable, scene: string, beat: number): number {
  const rule = table.rules.find(
    ({ when: { scenes, fromBeat = 0, afterSeconds } }) =>
      afterSeconds !== undefined && fromBeat === beat && scenes?.includes(scene) === true,
  );
  return rule?.when.afterSeconds ?? 0;
}

/** Des coups de cloche de cette scène sonnent-ils encore ? Une règle attend leur fin. */
export function stillTolling(
  table: MusicTable,
  ctx: Pick<MusicContext, 'scene' | 'beat' | 'beatAges'>,
): boolean {
  const { scene, beat = 0, beatAges } = ctx;
  if (scene === null) return false;
  return table.rules.some(({ when: { scenes, fromBeat = 0, afterSeconds } }) => {
    if (afterSeconds === undefined || scenes?.includes(scene) !== true) return false;
    return beat >= fromBeat && (beatAges?.[fromBeat] ?? 0) < afterSeconds;
  });
}

/** Le train emmène le duo: le lieu courant est déjà celui d'arrivée, mais personne n'y est. */
export function isAboard(phase: string): boolean {
  return phase === 'boarding' || phase === 'travel';
}

function beatReached({ fromBeat, afterSeconds }: When, ctx: MusicContext): boolean {
  if (fromBeat === undefined && afterSeconds === undefined) return true;
  const beat = fromBeat ?? 0;
  if (ctx.scene === null || (ctx.beat ?? 0) < beat) return false;
  return afterSeconds === undefined || (ctx.beatAges?.[beat] ?? 0) >= afterSeconds;
}

export function whenMatches(when: When, ctx: MusicContext, band: string | null): boolean {
  return (
    listed(when.places, ctx.place) &&
    listed(when.zones, ctx.zone) &&
    (when.outside === undefined || ctx.zone === null || !when.outside.includes(ctx.zone)) &&
    listed(when.bands, band) &&
    listed(when.weathers, ctx.weather) &&
    listed(when.seasons, ctx.season) &&
    listed(when.phases, ctx.phase) &&
    listed(when.scenes, ctx.scene) &&
    beatReached(when, ctx) &&
    (when.ending === undefined || ctx.ending === true) &&
    (when.seen === undefined || when.seen.some((id) => ctx.seen?.includes(id) === true)) &&
    (when.past === undefined || when.past.some((id) => ctx.past?.includes(id) === true)) &&
    (when.events === undefined || when.events.some((id) => ctx.events.includes(id)))
  );
}

/**
 * Ce qui doit jouer dans ce contexte: première règle qui convient, sinon la musique du lieu, puis
 * toutes les couches qui conviennent.
 */
export function choose(table: MusicTable, ctx: MusicContext): MusicChoice {
  const band = bandOf(table, ctx.hour);
  const rule = table.rules.find((r) => whenMatches(r.when, ctx, band)) ?? null;
  const own = rule === null ? (ctx.own ?? null) : null;
  const night = band !== null && table.placeMusic.nightBands.includes(band);
  const wanted = own === null ? (rule?.play ?? null) : night ? own.night : own.day;
  const track = wanted !== null && wanted in table.tracks ? wanted : null;
  const stemsDb: Record<string, number> = {};
  let gainDb = 0;
  let lowpassHz: number | null = null;
  const used: string[] = [];
  if (track !== null) {
    for (const modifier of table.modifiers) {
      if (rule?.without?.includes(modifier.id) === true) continue;
      if (!whenMatches(modifier.when, ctx, band)) continue;
      used.push(modifier.id);
      gainDb += modifier.gainDb;
      for (const [stem, db] of Object.entries(modifier.stemsDb))
        stemsDb[stem] = (stemsDb[stem] ?? 0) + db;
      if (modifier.lowpassHz !== undefined)
        lowpassHz =
          lowpassHz === null ? modifier.lowpassHz : Math.min(lowpassHz, modifier.lowpassHz);
    }
  }
  return {
    rule: rule?.id ?? null,
    track,
    pacing: rule?.pacing ?? (own === null ? 'steady' : table.placeMusic.pacing),
    entrance: rule?.entrance === true,
    openSince: rule?.entrance === true ? openSince(table, rule.when, ctx, band) : null,
    clearSeconds: rule?.clearSeconds ?? null,
    stemsDb,
    gainDb,
    lowpassHz,
    modifiers: used,
  };
}

export interface JingleHit {
  readonly jingle: string;
  /** L'événement concerne l'autre joueur: un peu plus bas. */
  readonly own: boolean;
}

type Fields = Readonly<Record<string, unknown>>;

function ruleMatches(rule: JingleRule, event: Fields): boolean {
  if (event.type !== rule.on) return false;
  return Object.entries(rule.where).every(([field, expected]) => event[field] === expected);
}

/** Le jingle que cet événement déclenche pour le joueur `local`, ou `null`. */
export function jingleForEvent(
  table: MusicTable,
  event: GameEvent,
  local: 0 | 1 | null,
): JingleHit | null {
  const fields = event as unknown as Fields;
  for (const rule of table.jingleRules) {
    if (!ruleMatches(rule, fields)) continue;
    const raw = fields[rule.actor];
    const actor = raw === 0 || raw === 1 ? raw : null;
    const own = actor === null || actor === local;
    if (rule.audience === 'own' && !own) return null;
    return { jingle: rule.jingle, own };
  }
  return null;
}
