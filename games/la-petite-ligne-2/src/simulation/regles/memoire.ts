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
import { forgetSpent } from './oubli';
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
 * Retient un fait; seule une clé mal formée est refusée. À partir de `maxFacts`, une clé nouvelle
 * fait d'abord oublier ce qui ne servait qu'un jour passé (`oubli.ts`). S'il ne reste rien à oublier,
 * le fait s'écrit quand même: l'hôte le journalise (`reseau/hote.ts`), l'histoire n'est pas perdue.
 */
export function remember(sim: SimContext, key: string, value: FactValue, by: FactAuthor): boolean {
  const memory = sim.world.progress.memory;
  if (!isFactKey(key)) return false;
  if (!(key in memory)) {
    const room = RULES.memory.maxFacts - Object.keys(memory).length;
    if (room < 1) forgetSpent(sim, 1 - room);
  }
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
  const before = recall(sim.world, key)?.v;
  const next = (typeof before === 'number' ? before : 0) + amount;
  return remember(sim, key, next, by) ? next : typeof before === 'number' ? before : 0;
}

/** Un fait du duo garde le joueur dont la conversation l'a écrit, même après reprise. */
export function signFact(sim: SimContext, key: string, who: PlayerIndex): void {
  const fact = sim.world.progress.memory[key];
  if (fact?.by !== 'duo' || fact.who === who) return;
  fact.who = who;
  sim.touch('progress');
}
