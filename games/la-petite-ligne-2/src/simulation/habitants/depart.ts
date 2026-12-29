/**
 * Départ des habitants (`leaves`). Avec une rame à quai, il y monte. Sans rame, il s'en va à pied,
 * sous les yeux des joueurs. Il ne s'efface sur place que si personne ne le voit, ou si l'heure a
 * sauté par-dessus son départ (nuit dormie): il était dans le train.
 */
import type { VillagerDef } from '../../donnees/schemas/habitant';
import type { WorldState } from '../../etat/monde';
import { gameMinutes } from '../monde/trains-appeles';
import type { SimContext } from '../noyau/systemes';
import { evaluateAll } from '../regles/conditions';
import { VILLAGERS } from './reglages';

/** Heure de jeu au dernier pas, et pas du dernier saut. Hors de l'état: chez l'hôte seul. */
const clocks = new WeakMap<WorldState, { minutes: number; jumpedAt: number }>();

/** À appeler à chaque pas: note un saut d'heure. */
export function watchClock(sim: SimContext): void {
  const now = gameMinutes(sim);
  const known = clocks.get(sim.world);
  if (known === undefined) {
    clocks.set(sim.world, { minutes: now, jumpedAt: Number.NEGATIVE_INFINITY });
    return;
  }
  if (Math.abs(now - known.minutes) > VILLAGERS.jumpMinutes) known.jumpedAt = sim.world.tick;
  known.minutes = now;
}

/** L'heure vient-elle de sauter ? Les faits du calendrier suivent un pas ou deux après. */
export function clockJumped(sim: SimContext): boolean {
  const { jumpedAt = Number.NEGATIVE_INFINITY } = clocks.get(sim.world) ?? {};
  return (sim.world.tick - jumpedAt) * sim.dt <= VILLAGERS.jumpSeconds;
}

/** L'histoire veut-elle qu'il parte ? */
export function mustLeave(sim: SimContext, def: VillagerDef): boolean {
  const leaves = def.life?.leaves ?? null;
  return (
    leaves !== null && evaluateAll({ world: sim.world, content: sim.content, actor: null }, leaves)
  );
}

/** Quelqu'un doit-il encore monter dans la rame du lieu courant ? Elle l'attend. */
export function someoneBoards(sim: SimContext): boolean {
  const { place } = sim.world.common;
  const villagers = sim.world.places[place]?.villagers;
  return (sim.content.places[place]?.villagers ?? []).some((def) => {
    const presence = villagers?.[def.id]?.life?.presence;
    return presence !== undefined && presence !== 'away' && mustLeave(sim, def);
  });
}
