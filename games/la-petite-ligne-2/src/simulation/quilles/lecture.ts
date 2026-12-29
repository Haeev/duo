/**
 * Lectures pures d'un jeu de café, partagées par l'hôte, l'interface et les tests: ouverture
 * (heures, météo, tenancier, histoire), tronc du jour, records, coup de pouce, points d'une boule.
 */
import type { Content, PlaceContent } from '../../donnees/charger';
import type { CafeGameDef } from '../../donnees/schemas/jeu-de-cafe';
import type { ReadonlyWorld } from '../../etat/monde';
import { isOffstage } from '../../etat/habitants';
import { evaluateAll } from '../regles/conditions';
import { pinCount, type Roll } from './modele';
import { SKITTLES, type BallSpecial } from './reglages';

/** Raison de fermeture, clé de texte de refus (`interface/textes.ts`), `null`: ouvert. */
export type SkittlesClosed =
  'skittles-locked' | 'skittles-hours' | 'skittles-weather' | 'skittles-keeper' | null;

/** Le jeu de ce nom dans le lieu courant, ou `null`. */
export function gameOf(content: Content, world: ReadonlyWorld, id: string): CafeGameDef | null {
  return content.places[world.common.place]?.games[id] ?? null;
}

/** Clé de mémoire d'un jeu: `quilles.<jeu>.<clé>`. */
export function gameKey(game: string, key: string): string {
  return `${SKITTLES.memory.prefix}.${game}.${key}`;
}

/**
 * Où est cette quille, vue du lanceur: « devant à gauche », « tout à droite ». Elles n'ont pas de
 * numéro à l'écran, un joueur ne peut montrer que leur place.
 */
export function pinPlace(game: CafeGameDef, id: string): string {
  const { layout } = game.pins;
  const pin = layout.find((p) => p.id === id);
  if (pin === undefined) return '';
  const rows = layout.map((p) => p.u);
  const middle = (Math.min(...rows) + Math.max(...rows)) / 2;
  // À moins d'un rayon, c'est la même ligne.
  const near = game.pins.radius;
  const side = Math.abs(pin.v) < near ? '' : pin.v < 0 ? 'à gauche' : 'à droite';
  const depth = Math.abs(pin.u - middle) < near ? '' : pin.u < middle ? 'devant' : 'derrière';
  if (depth === '') return side === '' ? 'du milieu' : `tout ${side}`;
  return side === '' ? `tout ${depth}` : `${depth} ${side}`;
}

function keeperPresent(place: PlaceContent, world: ReadonlyWorld, game: CafeGameDef): boolean {
  const state = world.places[place.def.id]?.villagers[game.keeper];
  if (state === undefined) return false;
  const life = state.life;
  if (life === undefined) return true;
  if (isOffstage(life.presence)) return false;
  if (game.keeperActivity === undefined) return true;
  const schedule = place.villagers.find((villager) => villager.id === game.keeper)?.life?.schedule;
  return schedule?.[life.entry]?.activity === game.keeperActivity;
}

/** Pourquoi le jeu est fermé maintenant (dans l'ordre: histoire, heure, temps, tenancier). */
export function closedReason(
  content: Content,
  world: ReadonlyWorld,
  game: CafeGameDef,
): SkittlesClosed {
  const place = content.places[world.common.place];
  if (place === undefined) return 'skittles-locked';
  if (!evaluateAll({ content, world, actor: null }, game.when)) return 'skittles-locked';
  const minutes = world.minutes;
  const { from, to } = game.hours;
  const open = from <= to ? minutes >= from && minutes < to : minutes >= from || minutes < to;
  if (!open) return 'skittles-hours';
  if (game.closedWeather.includes(world.common.weather)) return 'skittles-weather';
  if (!keeperPresent(place, world, game)) return 'skittles-keeper';
  return null;
}

/** Le tronc du jour (centimes): regarni chaque matin, il garde ce qui reste dans la journée. */
export function tillOf(world: ReadonlyWorld, game: CafeGameDef): number {
  const fact = world.progress.memory[gameKey(game.id, SKITTLES.memory.till)];
  if (fact === undefined || typeof fact.v !== 'number') return game.stakes.tillCents;
  // Écrit un autre jour: regarni depuis (le jeu n'ouvre qu'après l'heure du regarnissage, que
  // la validation garde avant l'ouverture).
  return fact.day === world.common.day ? fact.v : game.stakes.tillCents;
}

export interface SkittlesRecord {
  readonly score: number;
  readonly by: string;
  /** Battu par le duo dans cette partie (sinon celui de la fiche). */
  readonly ours: boolean;
}

/** Record de la maison (`pair`) ou record seul (`solo`). */
export function recordOf(
  world: ReadonlyWorld,
  game: CafeGameDef,
  which: 'pair' | 'solo',
): SkittlesRecord {
  const m = SKITTLES.memory;
  const memory = world.progress.memory;
  const score = memory[gameKey(game.id, which === 'pair' ? m.pairRecord : m.soloRecord)]?.v;
  const by = memory[gameKey(game.id, which === 'pair' ? m.pairNames : m.soloNames)]?.v;
  if (typeof score === 'number' && typeof by === 'string') return { score, by, ours: true };
  return { score: game.records[which].score, by: game.records[which].by, ours: false };
}

/** La planche du dimanche est-elle acceptée (pli divisé, trace du premier mètre et demi seul) ? */
export function helpActive(world: ReadonlyWorld, game: CafeGameDef): boolean {
  return world.progress.memory[gameKey(game.id, SKITTLES.memory.help)]?.v === true;
}

/** Parties ratées de suite. */
export function failStreak(world: ReadonlyWorld, game: CafeGameDef): number {
  const value = world.progress.memory[gameKey(game.id, SKITTLES.memory.failed)]?.v;
  return typeof value === 'number' ? value : 0;
}

/** Points d'une boule et ses marques; `announced`: index de la quille annoncée, -1: aucune. */
export function scoreBall(
  game: CafeGameDef,
  roll: Pick<Roll, 'fallenMask' | 'first' | 'outcome'>,
  announced: number,
): { points: number; special: BallSpecial[] } {
  const s = game.scoring;
  const special: BallSpecial[] = [];
  const fallen = pinCount(roll.fallenMask);
  let points = fallen * s.perPin;
  const all = game.pins.layout.length;
  if (fallen === all) {
    points += s.allDown;
    special.push('all-down');
  }
  const chief = game.pins.layout.findIndex((pin) => pin.role === 'chief');
  if (chief >= 0 && roll.first === chief) {
    points += s.chiefFirst;
    special.push('chief');
  }
  const pin = game.pins.layout[announced];
  if (
    announced >= 0 &&
    pin !== undefined &&
    s.announceable.includes(pin.id) &&
    roll.first === announced
  ) {
    points += s.announced;
    special.push('announced');
  }
  if (roll.outcome === 'gutter') special.push('gutter');
  // Sortie après un frôlement: aucune quille couchée, la boule file quand même dans la terre.
  if (roll.outcome === 'out' && roll.fallenMask === 0) special.push('out');
  if (roll.outcome === 'soft') special.push('soft');
  if (roll.outcome === 'jump') special.push('jump');
  if (roll.outcome === 'butt') special.push('butt');
  if (fallen >= SKITTLES.bigPins) special.push('big');
  return { points, special };
}

/** Lot d'un total (centimes, avant le plafond du tronc). */
export function prizeFor(game: CafeGameDef, total: number): number {
  let prize = 0;
  for (const [score, cents] of game.stakes.tiers)
    if (total >= score) prize = Math.max(prize, cents);
  return prize;
}

/** Index d'une quille par son repère, -1: aucune. */
export function pinIndex(game: CafeGameDef, id: string | null): number {
  return id === null ? -1 : game.pins.layout.findIndex((pin) => pin.id === id);
}
