/**
 * Bulle « Manger » (cahier 5, interface.md 4): un plat en main, rien à viser. Elle se pose au-dessus
 * de la barre, près du plat, et non sur le personnage. Rien si le plat ne servirait à rien: l'appui
 * répond alors « Tu n'as plus faim ». Pur, sans DOM.
 */
import type { Content } from '../donnees/charger';
import type { PlayerIndex } from '../donnees/schemas/communs';
import type { ReadonlyWorld } from '../etat/monde';
import { heldMeal } from '../simulation/besoins/manger';
import type { PromptModel } from './modeles';
import { TEXTS } from './textes';

export function eatPrompt(
  content: Content,
  world: ReadonlyWorld,
  local: PlayerIndex,
  key: string,
): PromptModel | null {
  const meal = heldMeal({ content, world }, local);
  if (meal?.refusal !== null) return null;
  return { kind: 'board', key, verb: TEXTS.prompt.eat, refusal: null, waiting: null };
}
