/**
 * Lecture pure des briques de la rue: la même chez l'hôte, chez l'invité et dans l'interface
 * (aucun `Math.random`, rien d'écrit). Variante du texte du jour, prochain passage attendu,
 * nouveauté de la semaine d'une vitrine, envies notées.
 */
import type { Content } from '../../donnees/charger';
import type { Brick } from '../../donnees/schemas/briques';
import type { ShopDef } from '../../donnees/schemas/commerce';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import { SEASONS } from '../../donnees/schemas/temps';
import type { ReadonlyWorld } from '../../etat/monde';
import { calendarOf } from '../monde/calendrier';
import { playerFactKey } from '../regles/memoire';
import { STREET } from './reglages';

type ReadBrick = Extract<Brick, { brick: 'read' }>;
type WaitBrick = Extract<Brick, { brick: 'wait' }>;

export interface StreetLook {
  readonly content: Content;
  readonly world: ReadonlyWorld;
}

/** Petit hachage stable (FNV-1a), le même sur les deux machines. */
export function streetHash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Numéro de la période de rotation en cours (jour, semaine ou saison de jeu). */
export function rotationPeriod(look: StreetLook, rotation: ReadBrick['rotation']): number {
  const day = Math.max(1, look.world.common.day);
  if (rotation === 'day') return day;
  if (rotation === 'week') return Math.floor((day - 1) / STREET.read.weekDays);
  const date = calendarOf(look.content, day);
  return (date.year - 1) * SEASONS.length + SEASONS.indexOf(date.season);
}

/**
 * La variante du texte à lire sur ce meuble (`id`: son instance) pendant la période en cours.
 * Un départ tiré de la graine de la partie, puis une variante de plus à chaque période: les
 * deux joueurs lisent la même, et deux périodes de suite ne montrent jamais le même texte.
 */
export function readVariant(look: StreetLook, id: string, brick: ReadBrick): number {
  const count = brick.texts.length;
  const start = streetHash(`${String(look.world.seed)}:lire:${id}`) % count;
  return (start + rotationPeriod(look, brick.rotation)) % count;
}

/** Minutes du jour de chaque passage de l'horaire, dans l'ordre. */
export function passages(brick: WaitBrick): number[] {
  const out: number[] = [];
  for (let at = brick.from; at <= brick.to && at < 1440; at += brick.every) out.push(at);
  return out;
}

/** Minute du jour du prochain passage strictement après `minutes` (le lendemain s'il n'y en a plus). */
export function nextPassage(brick: WaitBrick, minutes: number): number {
  const all = passages(brick);
  for (const at of all) if (at > minutes) return at;
  return all[0] ?? brick.from;
}

/** Minutes de jeu d'ici au passage `at` (minute du jour), en passant minuit au besoin. */
export function minutesUntil(minutes: number, at: number): number {
  return (((at - minutes) % 1440) + 1440) % 1440;
}

/** Les articles que montre la vitrine: le rayon fixe puis les lignes du rayon tournant, sans doublon. */
export function windowItems(shop: ShopDef): string[] {
  const items: string[] = [];
  for (const line of shop.sells) if (!items.includes(line.item)) items.push(line.item);
  for (const line of shop.rotating?.lines ?? [])
    if (!items.includes(line.item)) items.push(line.item);
  return items;
}

/** La nouveauté de la semaine de cette vitrine: un article tiré de la graine et de la semaine. */
export function noveltyOfWeek(look: StreetLook, shop: ShopDef): string | null {
  const items = windowItems(shop);
  if (items.length === 0) return null;
  const week = rotationPeriod(look, 'week');
  const start = streetHash(`${String(look.world.seed)}:vitrine:${shop.id}`) % items.length;
  return items[(start + week) % items.length] ?? null;
}

/** Clé du fait « envie notée » de ce joueur pour cet objet. */
export function wishKey(item: string, player: PlayerIndex): string {
  return playerFactKey(`${STREET.browse.wishPrefix}.${item}`, player);
}

/** Les objets que ce joueur a notés sur sa liste d'envies, dans l'ordre des clés. */
export function wishesOf(world: ReadonlyWorld, player: PlayerIndex): string[] {
  const prefix = `${STREET.browse.wishPrefix}.`;
  const suffix = `.j${String(player)}`;
  const out: string[] = [];
  for (const key of Object.keys(world.progress.memory))
    if (key.startsWith(prefix) && key.endsWith(suffix))
      out.push(key.slice(prefix.length, key.length - suffix.length));
  return out.sort();
}
