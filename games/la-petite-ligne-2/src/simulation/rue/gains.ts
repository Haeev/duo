/**
 * Règle commune des petits gains de rue (12-densite.md 2.2, CA-H23): la rue rapporte moins qu'un
 * petit métier. Toute brique ou tout système qui paie « dans la rue » passe par `streetEarn`: le
 * duo n'y gagne pas plus de `STREET.earnings.dailyCapCents` par jour de jeu, tous éléments
 * confondus. Le compteur est un fait du duo (`rue.gains`), daté du jour: sauvegardé et transmis
 * avec la progression, sans rien ajouter à l'état.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld } from '../../etat/monde';
import type { SimContext } from '../noyau/systemes';
import { recall, remember } from '../regles/memoire';
import { earn } from '../sac/argent';
import { STREET } from './reglages';

/** Centimes déjà gagnés dans la rue par le duo aujourd'hui. */
export function streetEarnedToday(world: ReadonlyWorld): number {
  const fact = recall(world, STREET.earnings.memoryKey);
  if (fact?.day !== world.common.day) return 0;
  return typeof fact.v === 'number' ? fact.v : 0;
}

/** Ce que la rue peut encore rapporter au duo aujourd'hui (centimes). */
export function streetLeftToday(world: ReadonlyWorld): number {
  return Math.max(0, STREET.earnings.dailyCapCents - streetEarnedToday(world));
}

/**
 * Paie `cents` à ce joueur dans la limite de ce qui reste au duo aujourd'hui; renvoie ce qui est
 * vraiment entré dans sa bourse (0 quand le plafond est atteint).
 */
export function streetEarn(sim: SimContext, player: PlayerIndex, cents: number): number {
  const wanted = Math.min(Math.max(0, Math.floor(cents)), streetLeftToday(sim.world));
  if (wanted <= 0) return 0;
  const before = streetEarnedToday(sim.world);
  const added = earn(sim, player, wanted);
  if (added > 0) remember(sim, STREET.earnings.memoryKey, before + added, 'duo');
  return added;
}
