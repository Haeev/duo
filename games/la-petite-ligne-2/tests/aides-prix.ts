/** Le prix d'un jour ordinaire, le même pour les demandes et la commande du samedi (AD02, GA01). */
import type { Content } from '../src/donnees/charger';
import type { ShopDef } from '../src/donnees/schemas/commerce';
import { basePrice } from '../src/simulation/commerces/prix';
import { SHOP_TUNING } from '../src/simulation/commerces/reglages';

/**
 * Ce que ce commerce paie un objet un jour ordinaire, `null` s'il n'en veut pas. Un besoin « du jour »
 * unique se paie tous les jours: il compte. Ni l'amitié ni un repas n'y entrent.
 */
export function ordinaryPrice(content: Content, shop: ShopDef, item: string): number | null {
  const base = basePrice(content, shop, item);
  const always = shop.dailyNeeds?.length === 1 && shop.dailyNeeds[0] === item;
  return base === null ? null : base * (always ? SHOP_TUNING.dailyNeedFactor : 1);
}
