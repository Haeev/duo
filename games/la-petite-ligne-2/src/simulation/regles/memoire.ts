/**
 * Mémoire des faits (cahier 4.9, R41): drapeaux et compteurs par clé `lieu.sujet.detail`, avec
 * l'auteur et le jour. Elle vit dans la tranche « progression »: toute écriture appelle `touch`.
 */
import * as v from 'valibot';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import { FactKeySchema, type FactValue } from '../../donnees/schemas/regles';
import type { Fact } from '../../etat/progression';
import type { ReadonlyWorld } from '../../etat/monde';
import type { SimContext } from '../noyau/systemes';
import { RULES } from './reglages';

export type FactAuthor = PlayerIndex | 'duo';

export function isFactKey(key: string): boolean {
  return v.is(FactKeySchema, key);
}

/** Clé d'un fait attaché à un joueur (`<clé>.j0`, `<clé>.j1`), convention de tous les faits par joueur. */
export function playerFactKey(key: string, player: PlayerIndex): string {
  return `${key}.j${String(player)}`;
}

export function otherPlayer(player: PlayerIndex): PlayerIndex {
  return player === 0 ? 1 : 0;
}

export function recall(world: ReadonlyWorld, key: string): Readonly<Fact> | null {
  return world.progress.memory[key] ?? null;
}

/**
 * Retient un fait. Refuse une clé mal formée et, au-delà de `maxFacts`, toute clé nouvelle (une
 * clé déjà connue se réécrit toujours): la mémoire ne grossit jamais sans fin.
 */
export function remember(sim: SimContext, key: string, value: FactValue, by: FactAuthor): boolean {
  const memory = sim.world.progress.memory;
  if (!isFactKey(key)) return false;
  const known = key in memory;
  if (!known && Object.keys(memory).length >= RULES.memory.maxFacts) return false;
  const previous = memory[key];
  if (previous?.v === value && previous.by === by && previous.day === sim.world.common.day)
    return true;
  memory[key] = { v: value, by, day: sim.world.common.day };
  sim.touch('progress');
  return true;
}

/** Efface un fait (décision rejouable qui se rouvre). Absent: rien. */
export function forget(sim: SimContext, key: string): void {
  const memory = sim.world.progress.memory;
  if (!(key in memory)) return;
  Reflect.deleteProperty(memory, key);
  sim.touch('progress');
}

/** Compteur: ajoute `amount` à la valeur numérique retenue (0 si absente ou d'un autre type). */
export function bump(sim: SimContext, key: string, by: FactAuthor, amount = 1): number {
  const fact = recall(sim.world, key);
  const before = fact?.v;
  const next = (typeof before === 'number' ? before : 0) + amount;
  if (!remember(sim, key, next, by)) return typeof before === 'number' ? before : 0;
  // Le compte garde qui l'a monté jusque-là: `noteSpoken` y ajoute celui qui parle.
  if (by === 'duo' && fact?.who !== undefined) signFact(sim, key, fact.who);
  return next;
}

/** Un fait du duo garde le joueur dont le geste l'a écrit, ou `duo` pour les deux ensemble: l'avis d'étape le dit, même après reprise. */
export function signFact(sim: SimContext, key: string, who: PlayerIndex | 'duo'): void {
  const fact = sim.world.progress.memory[key];
  if (fact?.by !== 'duo' || fact.who === who) return;
  fact.who = who;
  sim.touch('progress');
}
