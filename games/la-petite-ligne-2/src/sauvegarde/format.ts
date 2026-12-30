/**
 * Format versionné de la sauvegarde et migrations. Règles:
 * - `DATA_SCHEMA` (src/etat/monde.ts) est la version courante; la monter exige d'ajouter ici la
 *   migration de la version précédente ET une sauvegarde de référence `tests/donnees/sauvegarde-v<n>.json`
 *   (le test `sauvegarde.test.ts` échoue sinon).
 * - Pendant la refonte (jusqu'à l'Alpha), `STAGE_FLOOR` est la plus ancienne version acceptée: une
 *   sauvegarde plus ancienne est refusée poliment, la partie d'essai repart de zéro (client, 2026-11-10).
 *   À l'Alpha, `STAGE_FLOOR` passe à 1 et les migrations deviennent la seule voie.
 */
import * as v from 'valibot';
import { PLACED_MAX } from '../etat/lieu';
import { CentsSchema } from '../donnees/schemas/communs';
import { unpackFacts } from './faits';
import { moveInterruptedScene } from './scenes-0-24';
import { ServiceStateSchema } from '../etat/service';
import { DATA_SCHEMA, WorldSchema, type WorldState } from '../etat/monde';

/** Plus ancien format encore repris, dans l'étape en cours de la refonte. */
export const STAGE_FLOOR = 1;

/** Une migration fait passer les données de la version `n` à `n + 1`. Pure, sans effet de bord. */
export type Migration = (data: unknown) => unknown;
export type MigrationTable = Readonly<Record<number, Migration>>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Version 1 vers 2: l'apparence se révèle désormais à la photo du prologue (fait
 * `joueurs.apparence.j<n>`). Une partie de la version 1 a commencé par l'éditeur de personnage:
 * ses deux personnages ont déjà été vus, ils restent révélés.
 */
function revealBothLooks(data: unknown): unknown {
  if (!isRecord(data) || !isRecord(data.common) || !isRecord(data.progress))
    throw new Error('état sans tranche commune ou progression');
  const memory = data.progress.memory;
  if (!isRecord(memory)) throw new Error('mémoire des faits absente');
  const day = data.common.day;
  const revealed: Record<string, unknown> = {};
  // Clés figées: une migration ne suit pas les réglages (`RULES.look.revealedPrefix`).
  const keys = ['joueurs.apparence.j0', 'joueurs.apparence.j1'] as const;
  keys.forEach((key, player) => {
    revealed[key] = { v: true, by: player, day };
  });
  return {
    ...data,
    schema: 2,
    progress: { ...data.progress, memory: { ...memory, ...revealed } },
  };
}

/**
 * Version 2 vers 3: une scène interrompue retrouve son temps, treize ayant changé de longueur
 * (`scenes-0-24.ts`); sinon, champs facultatifs seulement (qui a mis la main aux étapes ouvertes). La
 * version monte aussi pour qu'un jeu plus ancien dise « plus récente » et non « abîmée ». La part déjà
 * faite se crédite à la reprise, qui connaît les étapes (`knowsHands`).
 */
function moveScenes(data: unknown): unknown {
  if (!isRecord(data)) throw new Error('état illisible');
  return { ...moveInterruptedScene(data), schema: 3 };
}

/** `MIGRATIONS[n]`: de la version `n` à `n + 1`. */
export const MIGRATIONS: MigrationTable = { 1: revealBothLooks, 2: moveScenes };

/**
 * Ce meuble en porte-t-il d'autres (une lampe sur une table) ? Il faut le contenu du jeu pour le
 * savoir: `restoreWorld` le donne. Les données viennent du disque, pas encore validées.
 */
export type BearsOthers = (prop: unknown, placed: readonly unknown[]) => boolean;

/** Un meuble que l'on peut ranger sans rien perdre: ni contenu, ni joueur dessus. */
function isIdle(states: unknown): boolean {
  if (!isRecord(states)) return true;
  return ['store', 'sit', 'sleep'].every((brick) => {
    const slots = states[brick];
    return !Array.isArray(slots) || slots.every((slot) => slot === null);
  });
}

/**
 * Jusqu'à la 0.24.0, rien n'arrêtait le mode déco à `PLACED_MAX` meubles: une telle partie est
 * valide, mais le schéma la refuserait entière. Les derniers posés retournent à l'inventaire du
 * logement du lieu, rien n'est perdu. Un meuble qui en porte d'autres attend qu'ils soient rangés:
 * sans lui, ils tomberaient au sol. Sans effet sous la limite, et ne modifie pas `data`.
 */
function stowSurplus(data: unknown, bears: BearsOthers): unknown {
  if (!isRecord(data) || !isRecord(data.places)) return data;
  const places: Record<string, unknown> = { ...data.places };
  let changed = false;
  for (const [id, place] of Object.entries(data.places)) {
    if (!isRecord(place) || !Array.isArray(place.placed) || place.placed.length <= PLACED_MAX)
      continue;
    const [home] = Object.entries(isRecord(place.housing) ? place.housing : {});
    if (home === undefined || !isRecord(home[1]) || !isRecord(home[1].stock)) continue;
    const held = new Set(
      (Array.isArray(home[1].held) ? home[1].held : []).map((h: unknown) =>
        isRecord(h) ? h.prop : null,
      ),
    );
    const stock: Record<string, unknown> = { ...home[1].stock };
    const objects: Record<string, unknown> = isRecord(place.objects) ? { ...place.objects } : {};
    const placed: unknown[] = [...(place.placed as unknown[])];
    for (let i = placed.length - 1; i >= 0 && placed.length > PLACED_MAX; i--) {
      const prop: unknown = placed[i];
      if (!isRecord(prop) || typeof prop.id !== 'string' || typeof prop.type !== 'string') continue;
      if (held.has(prop.id) || !isIdle(objects[prop.id]) || bears(prop, placed)) continue;
      const count = stock[prop.type];
      stock[prop.type] = (typeof count === 'number' ? count : 0) + 1;
      Reflect.deleteProperty(objects, prop.id);
      placed.splice(i, 1);
      // Il était peut-être posé sur un meuble déjà passé: on reprend du début.
      i = placed.length;
    }
    const housing = { ...(place.housing as object), [home[0]]: { ...home[1], stock } };
    places[id] = { ...place, placed, objects, housing };
    changed = true;
  }
  return changed ? { ...data, places } : data;
}

/** Un service retiré: son lieu, et son identifiant s'il se lisait encore. */
export interface LostService {
  readonly place: string;
  readonly service: string | null;
  /** Pourboires déjà gagnés, primes comprises si le service se lit (centimes); 0 si rien ne se lit. */
  readonly tips: number;
}

/**
 * Un service de restaurant ne dure que quelques minutes: écrit par une autre fabrication et refusé
 * par le schéma, il se perd seul, sans emporter toute la partie. Ne modifie pas `data`.
 */
function withoutBrokenServices(data: unknown): { data: unknown; lost: LostService[] } {
  const lost: LostService[] = [];
  if (!isRecord(data) || !isRecord(data.places)) return { data, lost };
  const places: Record<string, unknown> = { ...data.places };
  for (const [id, place] of Object.entries(data.places)) {
    if (!isRecord(place) || !('service' in place)) continue;
    if (v.is(ServiceStateSchema, place.service)) continue;
    const rest = { ...place };
    delete rest.service;
    places[id] = rest;
    const service = isRecord(place.service) ? place.service : {};
    const tips = isRecord(service.tally) ? service.tally.tips : 0;
    lost.push({
      place: id,
      service: typeof service.id === 'string' ? service.id : null,
      tips: v.is(CentsSchema, tips) ? tips : 0,
    });
  }
  return lost.length === 0 ? { data, lost } : { data: { ...data, places }, lost };
}

/**
 * Rend à la mémoire des faits sa forme de jeu; `null` si elle est abîmée. Une sauvegarde sans
 * `facts` porte `memory` telle quelle: toutes celles d'avant le format 3, et les premières du
 * format 3, jamais publiées.
 */
function withFacts(data: unknown): unknown {
  if (!isRecord(data) || !isRecord(data.progress) || !('facts' in data.progress)) return data;
  const { facts, ...progress } = data.progress;
  const memory = unpackFacts(facts);
  return memory === null ? null : { ...data, progress: { ...progress, memory } };
}

/** Première version où une étape ouverte retient qui y a mis la main. */
const HANDS_SINCE = 3;
/** Les parties lues d'une version qui ne le retenait pas. Rien n'en est écrit dans l'état. */
const withoutHands = new WeakSet<WorldState>();

/** Faux: cette partie vient d'une version qui ne disait pas qui avait fait quoi. */
export function knowsHands(world: WorldState): boolean {
  return !withoutHands.has(world);
}

export type ReadFailure = 'older-stage' | 'newer' | 'damaged';
export type ReadResult =
  | {
      readonly ok: true;
      readonly world: WorldState;
      readonly from: number;
      /** Services en cours illisibles, qui ne sont pas repris. */
      readonly lost: readonly LostService[];
    }
  | { readonly ok: false; readonly kind: ReadFailure; readonly reason: string };

/**
 * Lit les données d'une sauvegarde: version, migrations, schéma. Ne lève jamais: tout ce qui est
 * inattendu (forme inconnue, migration qui plante) est un refus nommé.
 */
export function readSave(
  loaded: { readonly dataSchema: number; readonly data: unknown },
  table: MigrationTable = MIGRATIONS,
  current: number = DATA_SCHEMA,
  floor: number = STAGE_FLOOR,
  bears: BearsOthers = () => false,
): ReadResult {
  const from = loaded.dataSchema;
  if (!Number.isInteger(from) || from < 1)
    return { ok: false, kind: 'damaged', reason: `format illisible: ${String(from)}` };
  if (from > current)
    return { ok: false, kind: 'newer', reason: `format ${from}, plus récent que ${current}` };
  if (from < floor)
    return {
      ok: false,
      kind: 'older-stage',
      reason: `format ${from}, antérieur à l’étape en cours (${floor})`,
    };
  let data = loaded.data;
  for (let version = from; version < current; version++) {
    const migrate = table[version];
    if (migrate === undefined)
      return {
        ok: false,
        kind: 'damaged',
        reason: `migration ${version} vers ${version + 1} absente`,
      };
    try {
      data = migrate(data);
    } catch (error) {
      return {
        ok: false,
        kind: 'damaged',
        reason: `migration ${version} vers ${version + 1}: ${String(error)}`,
      };
    }
  }
  const whole = withFacts(data);
  if (whole === null) return { ok: false, kind: 'damaged', reason: 'progress.facts: illisible' };
  const { data: cleared, lost } = withoutBrokenServices(stowSurplus(whole, bears));
  const parsed = v.safeParse(WorldSchema, cleared);
  if (!parsed.success) {
    const issue = parsed.issues[0];
    return {
      ok: false,
      kind: 'damaged',
      reason: `${v.getDotPath(issue) ?? 'racine'}: ${issue.message}`,
    };
  }
  if (from < HANDS_SINCE) withoutHands.add(parsed.output);
  return { ok: true, world: parsed.output, from, lost };
}
