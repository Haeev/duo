/**
 * Ardoises de boutique, la logique: quelles ardoises le lieu porte (meubles de la carte à champ
 * `shop`) et ce que chacune dit. Tout se lit dans l'état déjà transmis (graine, jour, heure, faits)
 * par les mêmes règles que l'écran de boutique (`simulation/commerces/prix.ts`): l'invité écrit
 * donc la même chose que l'hôte, sans rien recalculer de la simulation. Aucun commerce nommé: une
 * ardoise de plus est une ligne du plan (`jeu.shop`). Le dessin est dans `ardoises-dessin.ts`.
 */
import type { PlaceContent } from '../../donnees/charger';
import { closedByEvent } from '../../simulation/monde/agenda';
import { dailyNeed, isAvailable, isOpen, type ShopLook } from '../../simulation/commerces/prix';
import { SHOP_TUNING } from '../../simulation/commerces/reglages';
import { SLATE_SETTINGS, type SlateSettings } from './reglages-ardoises';

/** Une ardoise posée: l'identifiant du meuble de la carte et le commerce dont elle parle. */
export interface ShopSlate {
  readonly id: string;
  readonly shop: string;
}

/**
 * Ce que dit l'ardoise. `need`: l'article cherché (identifiant, nom) et le signe du bonus;
 * `closed`: le commerce est tenu mais fermé à cette heure ou ce jour (fête); `blank`: ardoise
 * essuyée (commerce pas encore tenu, ou sans besoin du jour).
 */
export type SlateWriting =
  | { readonly kind: 'need'; readonly item: string; readonly name: string; readonly bonus: string }
  | { readonly kind: 'closed'; readonly text: string }
  | { readonly kind: 'blank' };

/** Les ardoises du lieu: les meubles de sa carte qui nomment un commerce (`shop`). */
export function shopSlates(place: PlaceContent): ShopSlate[] {
  const slates: ShopSlate[] = [];
  for (const object of place.map.objects)
    if (object.shop !== undefined) slates.push({ id: object.id, shop: object.shop });
  return slates;
}

/** Le coefficient du besoin du jour écrit à la française (1,5). */
function factorText(factor: number): string {
  return String(Math.round(factor * 100) / 100).replace('.', ',');
}

/** Ce que l'ardoise de ce commerce dit maintenant (lieu courant de l'état). */
export function slateWriting(
  look: ShopLook,
  shopId: string,
  settings: SlateSettings = SLATE_SETTINGS,
): SlateWriting {
  const shop = look.content.places[look.world.common.place]?.shops[shopId];
  if (shop === undefined || !isAvailable(look, shop)) return { kind: 'blank' };
  if (!isOpen(shop, look.world.minutes) || closedByEvent(look, shop.id))
    return { kind: 'closed', text: settings.texts.closed };
  const item = dailyNeed(look, shop);
  if (item === null) return { kind: 'blank' };
  return {
    kind: 'need',
    item,
    name: look.content.items[item]?.name ?? item,
    bonus: settings.texts.bonus.replace('{facteur}', factorText(SHOP_TUNING.dailyNeedFactor)),
  };
}

/** Clé d'une écriture: deux écritures de même clé donnent la même image. */
export function writingKey(writing: SlateWriting): string {
  switch (writing.kind) {
    case 'need':
      return `need:${writing.item}:${writing.name}:${writing.bonus}`;
    case 'closed':
      return `closed:${writing.text}`;
    case 'blank':
      return 'blank';
  }
}

/**
 * Le moment de relecture: change au changement de jour et toutes les `recheckMinutes` minutes
 * du jeu. Entre deux relectures, l'ardoise n'est ni relue ni redessinée.
 */
export function slateStamp(
  day: number,
  minutes: number,
  settings: SlateSettings = SLATE_SETTINGS,
): number {
  return day * 1440 + Math.floor(minutes / settings.recheckMinutes);
}
