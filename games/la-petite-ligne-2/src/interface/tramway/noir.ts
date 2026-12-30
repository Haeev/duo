/**
 * Ce que dit le noir quand le tram du voyageur ne s'affiche pas (`voile.ts`): un lot à part, lu
 * seulement ce jour-là. Le démarrage du jeu n'en porte rien.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld } from '../../etat/monde';
import { landingOf } from '../../simulation/tramway/lecture';
import { fill } from '../textes';
import { bound, clock, TRAM_TEXTS } from './textes';

/** « à la Gare », « aux Quais »: le quartier de l'arrêt, article compris. */
function to(district: string): string {
  return `à ${district}`.replace(/^à les /, 'aux ').replace(/^à le /, 'au ');
}

/** `null`: il est à pied, ou n'a plus où descendre. */
export function darkText(
  content: Content,
  world: ReadonlyWorld,
  player: PlayerIndex,
): string | null {
  const landing = landingOf({ content, world }, player);
  if (landing === null) return null;
  const values = { lieu: to(landing.stop.district), heure: clock(landing.at) };
  return bound(fill(TRAM_TEXTS.dark, values));
}
