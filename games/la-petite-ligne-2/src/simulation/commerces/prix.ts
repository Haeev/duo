/**
 * Lecture pure d'un commerce (hôte, invité et interface lisent les mêmes règles): ouverture,
 * articles visibles et stock, prix de rachat de ce commerçant pour ce joueur, besoin du jour,
 * plafond du jour, mémoire des prix. Aucun contenu nommé: tout vient des données du commerce.
 */
import type { Content } from '../../donnees/charger';
import type { ShopBuy, ShopDef, ShopPiece, ShopSell } from '../../donnees/schemas/commerce';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { Condition } from '../../donnees/schemas/regles';
import type { ReadonlyWorld } from '../../etat/monde';
import { bondKey } from '../../etat/progression';
import { modifiersOf } from '../besoins/jauges';
import { closedByEvent } from '../monde/agenda';
import { calendarOf, occursOn } from '../monde/calendrier';
import { evaluate, evaluateAll } from '../regles/conditions';
import { RULES } from '../regles/reglages';
import { SHOP_TUNING } from './reglages';

export interface ShopLook {
  readonly content: Content;
  readonly world: ReadonlyWorld;
}

/** Le commerce de ce nom dans le lieu courant, ou `null`. */
export function shopDef(look: ShopLook, shop: string): ShopDef | null {
  return look.content.places[look.world.common.place]?.shops[shop] ?? null;
}

/** Ouvert à cette heure (la plage peut passer minuit). */
export function isOpen(shop: ShopDef, minutes: number): boolean {
  const { from, to } = shop.hours;
  return from <= to ? minutes >= from && minutes < to : minutes >= from || minutes < to;
}

/** Commerce tenu: ses conditions d'histoire (`when`) sont vraies. */
export function isAvailable(look: ShopLook, shop: ShopDef): boolean {
  return shop.when === undefined || evaluateAll({ ...look, actor: null }, shop.when);
}

/** On y commerce maintenant: tenu (histoire), ouvert (heures) et pas fermé par un événement du jour. */
export function isTrading(look: ShopLook, shop: ShopDef): boolean {
  return (
    isAvailable(look, shop) && isOpen(shop, look.world.minutes) && !closedByEvent(look, shop.id)
  );
}

/** Moments où le commerçant dit sa réplique dans l'écran de boutique. */
export type ShopMoment = 'bought' | 'sold' | 'not-wanted' | 'not-enough-money';

/**
 * La réplique du commerçant pour ce moment, lue dans la fiche du commerce (`lines`, `refusal`);
 * `null`: il n'en a pas, l'écran dit son texte commun. `not-wanted` et `not-enough-money` sont
 * les raisons des refus (`refused`) de même nom.
 */
export function shopSays(shop: ShopDef, moment: ShopMoment): string | null {
  // Un tronc n'a pas de voix: son écriteau remercie, ou dit qu'il manque de l'argent.
  if (shop.unattended !== undefined)
    return moment === 'bought'
      ? shop.unattended.thanks
      : moment === 'not-enough-money'
        ? shop.unattended.noMoney
        : null;
  switch (moment) {
    case 'bought':
      return shop.lines?.bought ?? null;
    case 'sold':
      return shop.lines?.sold ?? null;
    case 'not-wanted':
      return shop.refusal ?? null;
    case 'not-enough-money':
      return shop.lines?.noMoney ?? null;
  }
}

/** La réplique du commerçant devant ce refus, `null` si la raison n'en appelle pas. */
export function shopSaysRefusal(shop: ShopDef, reason: string): string | null {
  return reason === 'not-wanted' || reason === 'not-enough-money' ? shopSays(shop, reason) : null;
}

function roundPrice(cents: number): number {
  const step = SHOP_TUNING.priceStep;
  return Math.max(step, Math.round(cents / step) * step);
}

function familyPrice(shop: ShopDef, family: string): number | null {
  for (const line of shop.buys) if ('family' in line && line.family === family) return line.price;
  return null;
}

/**
 * Prix de rachat de base de ce commerçant (centimes), sans bonus: objet précis d'abord (prix ou
 * coefficient du prix de sa famille), puis famille; `null`: il n'en veut pas.
 */
export function basePrice(content: Content, shop: ShopDef, item: string): number | null {
  // Un objet d'histoire ne se vend pas.
  if (content.items[item]?.story === true) return null;
  const family = content.items[item]?.family;
  for (const line of shop.buys) {
    if (!('item' in line) || line.item !== item) continue;
    if ('price' in line) return line.price;
    const ref = family === undefined ? null : familyPrice(shop, family);
    return ref === null ? null : roundPrice(ref * line.factor);
  }
  return family === undefined ? null : familyPrice(shop, family);
}

/** La ligne de rachat qui s'applique à cet objet: la sienne d'abord, puis celle de sa famille. */
export function buyLineFor(content: Content, shop: ShopDef, item: string): ShopBuy | null {
  const family = content.items[item]?.family;
  let byFamily: ShopBuy | null = null;
  for (const line of shop.buys) {
    if ('item' in line && line.item === item) return line;
    if ('family' in line && line.family === family) byFamily ??= line;
  }
  return byFamily;
}

/** Petit hachage stable (FNV-1a): le même chez l'hôte et chez l'invité, sans `Math.random`. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Les candidats de ce jour: ceux de sa saison, dont le fait attendu (`after`) date d'un autre jour. */
function needsOn(look: ShopLook, shop: ShopDef, day: number): string[] {
  const all = shop.dailyNeeds ?? shop.buys.flatMap((line) => ('item' in line ? [line.item] : []));
  const { season } = calendarOf(look.content, day);
  return all.filter((item) => {
    const rule = shop.needRules?.[item];
    if (rule?.seasons?.includes(season) === false) return false;
    return (
      rule?.after === undefined || (look.world.progress.memory[rule.after]?.day ?? Infinity) < day
    );
  });
}

/** Dernier jour avant `day` où la liste a pu changer: le premier de sa saison, ou l'entrée d'un `after`. */
function listStart(look: ShopLook, shop: ShopDef, day: number): number {
  let start = day - calendarOf(look.content, day).dayOfSeason + 1;
  for (const { after } of Object.values(shop.needRules ?? {})) {
    const entry = after === undefined ? 0 : (look.world.progress.memory[after]?.day ?? 0) + 1;
    if (entry <= day) start = Math.max(start, entry);
  }
  return start;
}

/** Jours de fête déjà lus, par fiche: le tour les recompte depuis le début de la saison. */
const FESTIVE = new WeakMap<ShopDef, Map<number, boolean>>();

/** Jour où une fête ferme ce commerce: lu au calendrier seul, que l'histoire la tienne ou non. */
function festive(look: ShopLook, shop: ShopDef, day: number): boolean {
  const known = FESTIVE.get(shop) ?? new Map<number, boolean>();
  FESTIVE.set(shop, known);
  let is = known.get(day);
  if (is === undefined) {
    const { places, time } = look.content;
    is = Object.entries(places).some(
      ([place, { shops }]) =>
        shop.id in shops &&
        (time.events[place] ?? []).some((event) => {
          const closed = event.closes?.shops;
          return (
            closed !== undefined &&
            (closed === 'all' || closed.includes(shop.id)) &&
            occursOn(look.content, event, day)
          );
        }),
    );
    known.set(day, is);
  }
  return is;
}

function needOn(look: ShopLook, shop: ShopDef, day: number): string | null {
  const needs = needsOn(look, shop, day);
  const count = needs.length;
  if (count < 2) return needs[0] ?? null;
  const draw = (of: string | number): number =>
    hash(`${String(look.world.seed)}:${String(of)}:${shop.id}`);
  // Le tour court depuis le premier jour de cette liste, et ne répète pas le besoin de la veille.
  let from = listStart(look, shop, day);
  while (from > 1 && needsOn(look, shop, from - 1).join() === needs.join())
    from = listStart(look, shop, from - 1);
  const before = (): string | null => (from > 1 ? needOn(look, shop, from - 1) : null);
  if (count === 2) {
    const start = draw(0) + from;
    const shift = needs[start % 2] === before() ? 1 : 0;
    return needs[(draw(0) + day + shift) % 2] ?? null;
  }
  const shuffled = (cycle: number): string[] =>
    needs
      .map((item) => ({ item, key: draw(`${item}:${String(from)}:${String(cycle)}`) }))
      .sort((a, b) => a.key - b.key || a.item.localeCompare(b.item))
      .map(({ item }) => item);
  let turn = 0;
  for (let d = from; d < day; d++) if (!festive(look, shop, d)) turn += 1;
  const cycle = Math.floor(turn / count);
  const order = shuffled(cycle);
  // Le dernier du cycle d'avant n'ouvre pas celui-ci: les deux premiers s'échangent, jamais le dernier.
  const [first = '', second = ''] = order;
  if (first === (cycle > 0 ? shuffled(cycle - 1).at(-1) : before()))
    order.splice(0, 2, second, first);
  const need = order[turn % count] ?? null;
  if (!festive(look, shop, day)) return need;
  // Jour de fête: une matinée hors du tour, ni le besoin de la veille ni celui du lendemain.
  const yesterday = day > 1 ? needOn(look, shop, day - 1) : null;
  return order.find((item) => item !== need && item !== yesterday) ?? need;
}

/** Dernier calcul de chaque fiche: l'ardoise et la boutique le relisent à chaque image. */
const LAST_NEED = new WeakMap<ShopDef, { readonly key: string; readonly need: string | null }>();

/**
 * Le besoin du jour écrit à la craie devant la boutique, à tour de rôle parmi ceux de la saison:
 * chaque cycle fait paraître chaque besoin une fois, dans un ordre tiré de la graine et du cycle,
 * jamais le même deux jours de suite. À deux besoins, un jour sur deux. Un jour de fête ne compte
 * pas dans le tour.
 */
export function dailyNeed(look: ShopLook, shop: ShopDef): string | null {
  const { seed, common, progress } = look.world;
  const facts = Object.values(shop.needRules ?? {}).map((rule) =>
    rule.after === undefined ? '' : String(progress.memory[rule.after]?.day),
  );
  const key = [seed, common.day, ...facts].join();
  let last = LAST_NEED.get(shop);
  if (last?.key !== key) {
    last = { key, need: needOn(look, shop, common.day) };
    LAST_NEED.set(shop, last);
  }
  return last.need;
}

/**
 * Le rayon tournant du jour (`rotating` de la fiche): les lignes de la saison et du jour de la
 * semaine, dans un ordre fixé par la graine de la partie, puis une fenêtre de `count` articles qui
 * avance de `count` chaque jour. D'un jour au suivant l'assortiment change donc dès que la liste
 * du jour en a plus que `count`. Rendues comme des lignes de vente ordinaires (de la bourse).
 */
export function rotatingToday(look: ShopLook, shop: ShopDef): ShopSell[] {
  const shelf = shop.rotating;
  if (shelf === undefined) return [];
  const day = look.world.common.day;
  const date = calendarOf(look.content, day);
  const seed = String(look.world.seed);
  const eligible = shelf.lines
    .filter(
      (line) =>
        (line.seasons === undefined || line.seasons.includes(date.season)) &&
        (line.weekdays === undefined || line.weekdays.includes(date.weekday)),
    )
    .map((line) => ({ line, key: hash(`${seed}:${shop.id}:${line.item}`) }))
    .sort((a, b) => a.key - b.key || a.line.item.localeCompare(b.line.item));
  const count = Math.min(shelf.count, eligible.length);
  const start = ((Math.max(1, day) - 1) * shelf.count) % Math.max(1, eligible.length);
  const out: ShopSell[] = [];
  for (let i = 0; i < count; i++) {
    const pick = eligible[(start + i) % eligible.length]?.line;
    if (pick !== undefined)
      out.push({ item: pick.item, price: pick.price, dailyStock: pick.dailyStock });
  }
  return out;
}

/** Ce que le commerce vend aujourd'hui: le rayon du jour d'abord, puis son rayon fixe. */
export function sellsToday(look: ShopLook, shop: ShopDef): ShopSell[] {
  return [...rotatingToday(look, shop), ...shop.sells];
}

/** Cœurs d'amitié de ce joueur avec cet habitant. */
export function heartsWith(world: ReadonlyWorld, villager: string, player: PlayerIndex): number {
  const points = world.progress.bonds[bondKey(villager, player)] ?? 0;
  return Math.min(RULES.bonds.hearts, Math.floor(points / RULES.bonds.perHeart));
}

export interface Offer {
  /** Prix de l'unité pour ce joueur, aujourd'hui (centimes, multiple du pas). */
  readonly unit: number;
  /** Prix de base, celui que retient la mémoire des prix. */
  readonly base: number;
  /** C'est le besoin du jour. */
  readonly need: boolean;
}

/** Ce que ce commerçant donne à ce joueur pour une unité: base, besoin du jour, amitié, besoins. */
export function offerFor(
  look: ShopLook,
  shop: ShopDef,
  item: string,
  player: PlayerIndex,
): Offer | null {
  const base = basePrice(look.content, shop, item);
  if (base === null) return null;
  // Rachat conditionné par l'histoire: tant que sa condition est fausse, il n'en veut pas.
  const line = buyLineFor(look.content, shop, item);
  if (line?.unlock !== undefined && !evaluate({ ...look, actor: player }, line.unlock)) return null;
  const need = dailyNeed(look, shop) === item;
  let factor = need ? SHOP_TUNING.dailyNeedFactor : 1;
  const hearts = heartsWith(look.world, shop.keeper, player);
  let friend = 1;
  for (const tier of shop.friendship ?? [])
    if (hearts >= tier.hearts) friend = Math.max(friend, tier.factor);
  factor *= friend * modifiersOf(look.content, look.world, player).sellPrice;
  return { unit: roundPrice(base * factor), base, need };
}

/** Premier jour de la période de réassort qui contient `day`. */
export function restockPeriod(line: ShopSell, day: number): number {
  const every = line.restockDays ?? 1;
  return day - ((day - 1) % every);
}

/** Clé, dans `sold` de la journée du commerce, de ce qu'un joueur a pris d'un article à parts. */
export function shareKey(item: string, player: PlayerIndex): string {
  return `${item}-j${String(player)}`;
}

/** Vendus depuis le dernier réassort sous cette clé (l'objet, ou la part d'un joueur). */
function soldSince(look: ShopLook, shop: ShopDef, line: ShopSell, key: string): number {
  const sold = look.world.places[look.world.common.place]?.shops?.[shop.id]?.sold[key];
  return sold?.[0] === restockPeriod(line, look.world.common.day) ? sold[1] : 0;
}

/** Exemplaires encore en rayon (`Infinity`: sans limite). */
export function stockLeft(look: ShopLook, shop: ShopDef, line: ShopSell): number {
  if (line.dailyStock === null) return Number.POSITIVE_INFINITY;
  return Math.max(0, line.dailyStock - soldSince(look, shop, line, line.item));
}

/** Ce que ce joueur peut encore prendre de sa part (`perPlayer`; `Infinity`: pas de part). */
export function shareLeft(
  look: ShopLook,
  shop: ShopDef,
  line: ShopSell,
  player: PlayerIndex,
): number {
  if (line.perPlayer === undefined) return Number.POSITIVE_INFINITY;
  const taken = soldSince(look, shop, line, shareKey(line.item, player));
  return Math.max(0, line.perPlayer - taken);
}

/** Ce que l'on lit aujourd'hui dans un article de ce tronc (`pages`), `null` s'il n'a rien à lire. */
export function pageOfDay(shop: ShopDef, day: number): string | null {
  const pages = shop.unattended?.pages ?? [];
  return pages[(day - 1) % Math.max(1, pages.length)] ?? null;
}

/** L'article (objet ou pièce de tenue) est débloqué pour ce joueur (fait d'histoire, amitié). */
export function isUnlocked(
  look: ShopLook,
  line: { readonly unlock?: Condition },
  player: PlayerIndex,
): boolean {
  return line.unlock === undefined || evaluate({ ...look, actor: player }, line.unlock);
}

/** La pièce de tenue en vente dans ce commerce, ou `null`. */
export function pieceLine(shop: ShopDef, piece: string): ShopPiece | null {
  return shop.pieces?.find((line) => line.piece === piece) ?? null;
}

/** Les pièces de tenue que ce joueur voit en rayon (débloquées), dans l'ordre de la fiche. */
export function piecesOnSale(look: ShopLook, shop: ShopDef, player: PlayerIndex): ShopPiece[] {
  return (shop.pieces ?? []).filter((line) => isUnlocked(look, line, player));
}

/** Centimes que le commerçant peut encore dépenser aujourd'hui en rachats (`Infinity`: sans plafond). */
export function capLeft(look: ShopLook, shop: ShopDef): number {
  if (shop.dailyBuyCap === undefined) return Number.POSITIVE_INFINITY;
  const state = look.world.places[look.world.common.place]?.shops?.[shop.id];
  const spent = state?.day === look.world.common.day ? state.spent : 0;
  return Math.max(0, shop.dailyBuyCap - spent);
}

/** Mémoire des prix d'un objet: commerce et prix de base vus, du meilleur au moins bon. */
export function knownPrices(world: ReadonlyWorld, item: string): { shop: string; cents: number }[] {
  const seen = world.progress.prices[item] ?? {};
  return Object.entries(seen)
    .map(([shop, cents]) => ({ shop, cents }))
    .sort((a, b) => b.cents - a.cents || a.shop.localeCompare(b.shop));
}

/** Par table de lieux: un lieu qui arrive (ADR 0029) la remplace, et la liste se refait. */
const shopLists = new WeakMap<Content['places'], ReadonlyMap<string, ShopDef>>();

/**
 * Tous les commerces du jeu présents, par identifiant (tenancier d'un prix retenu, répliques). À
 * redemander à chaque usage, sans en garder copie.
 */
export function allShops(content: Content): ReadonlyMap<string, ShopDef> {
  const known = shopLists.get(content.places);
  if (known !== undefined) return known;
  const out = new Map<string, ShopDef>();
  for (const place of Object.values(content.places))
    for (const shop of Object.values(place.shops)) out.set(shop.id, shop);
  shopLists.set(content.places, out);
  return out;
}
