/**
 * Contrôles d'un commerce que le schéma ne peut pas faire seul (appelés par `donnees/valider.ts`):
 * objets et pièces de tenue connus, coefficient sans prix de famille, besoin du jour impossible, identifiant en double
 * (la mémoire des prix range les commerces par identifiant, tous lieux confondus).
 */
import * as v from 'valibot';
import type { Content } from '../../donnees/charger';
import type { ShopDef } from '../../donnees/schemas/commerce';
import { IdSchema } from '../../donnees/schemas/communs';
import { SEASONS, WEEKDAYS } from '../../donnees/schemas/temps';
import { RULES } from '../regles/reglages';
import { WARDROBE } from '../regles/recompenses';
import { basePrice, shareKey } from './prix';
import { SHOP_TUNING } from './reglages';

/** Le moins cher où l'objet se vend au rayon fixe d'un commerce du jeu, `null` nulle part. */
function cheapestFixed(content: Content, item: string): number | null {
  let best: number | null = null;
  for (const place of Object.values(content.places))
    for (const shop of Object.values(place.shops))
      for (const line of shop.sells)
        if (line.item === item) best = best === null ? line.price : Math.min(best, line.price);
  return best;
}

/** Le plus qu'un commerçant du jeu paie une unité: besoin du jour, amitié au plus haut, repas. */
function bestResale(content: Content, item: string): number {
  let best = 0;
  for (const place of Object.values(content.places))
    for (const shop of Object.values(place.shops)) {
      const base = basePrice(content, shop, item);
      if (base === null) continue;
      const needs =
        shop.dailyNeeds ?? shop.buys.flatMap((line) => ('item' in line ? [line.item] : []));
      const need = needs.includes(item) ? SHOP_TUNING.dailyNeedFactor : 1;
      const friend = Math.max(1, ...(shop.friendship ?? []).map((tier) => tier.factor));
      best = Math.max(best, base * need * friend * RULES.needs.betterPrices);
    }
  return best;
}

/** Les objets que nomme une valeur de données (`item`, `items`), à toute profondeur. */
function namedItems(value: unknown, out: Set<string>): void {
  if (Array.isArray(value)) for (const entry of value) namedItems(entry, out);
  else if (typeof value === 'object' && value !== null)
    for (const [key, entry] of Object.entries(value)) {
      if (key === 'item' && typeof entry === 'string') out.add(entry);
      else if (key === 'items' && Array.isArray(entry))
        for (const id of entry)
          if (typeof id === 'string') out.add(id);
          else namedItems(entry, out);
    }
}

/** Ingrédients, matériaux et objets d'histoire (quêtes, commandes): ce qui fait tenir le jeu. */
function neededItems(content: Content): { inputs: Set<string>; story: Set<string> } {
  const inputs = new Set<string>();
  for (const recipe of Object.values(content.recipes))
    for (const part of [...recipe.inputs, ...(recipe.second?.inputs ?? [])]) inputs.add(part.item);
  for (const plan of Object.values(content.plans))
    for (const part of plan.materials) inputs.add(part.item);
  for (const item of Object.values(content.items))
    for (const part of item.tool?.work?.upgrade?.cost.items ?? []) inputs.add(part.item);
  const story = new Set<string>();
  for (const place of Object.values(content.places)) {
    namedItems(place.quests, story);
    namedItems(place.orders, story);
  }
  return { inputs, story };
}

/**
 * Rayon tournant (`rotating`): jamais vide (chaque saison, chaque jour de la semaine), rien
 * d'indispensable (objet d'histoire, objet de quête ou de commande qui ne se vend pas au rayon
 * fixe, besoin du jour), jamais moins cher que le rayon fixe d'un commerce ni revendable avec
 * bénéfice, ingrédients et matériaux seulement s'ils se vendent déjà au rayon fixe.
 */
function rotatingProblems(content: Content, shop: ShopDef): string[] {
  const shelf = shop.rotating;
  if (shelf === undefined) return [];
  const problems: string[] = [];
  for (const season of SEASONS)
    for (const weekday of WEEKDAYS) {
      const today = shelf.lines.filter(
        (line) =>
          (line.seasons === undefined || line.seasons.includes(season)) &&
          (line.weekdays === undefined || line.weekdays.includes(weekday)),
      ).length;
      if (today < shelf.count)
        problems.push(
          `rayon tournant: ${String(today)} article(s) en ${season} le ${weekday}, il en faut ${String(shelf.count)}`,
        );
    }
  const { inputs, story } = neededItems(content);
  const needs = new Set<string>();
  for (const place of Object.values(content.places))
    for (const other of Object.values(place.shops))
      for (const item of other.dailyNeeds ?? []) needs.add(item);
  const seen = new Set<string>();
  for (const line of shelf.lines) {
    const at = `rayon tournant, « ${line.item} »`;
    const item = content.items[line.item];
    if (item === undefined) {
      problems.push(`${at}: objet inconnu`);
      continue;
    }
    if (seen.has(line.item)) problems.push(`${at}: en double`);
    seen.add(line.item);
    if (shop.sells.some((fixed) => fixed.item === line.item))
      problems.push(`${at}: déjà au rayon fixe de ce commerce`);
    const fixed = cheapestFixed(content, line.item);
    if (item.story === true) problems.push(`${at}: objet d'histoire`);
    if (story.has(line.item) && fixed === null)
      problems.push(`${at}: une quête ou une commande le demande, il doit se vendre au rayon fixe`);
    if (needs.has(line.item)) problems.push(`${at}: besoin du jour d'un commerce`);
    if (inputs.has(line.item) && fixed === null)
      problems.push(`${at}: ingrédient ou matériau qui ne se vend pas au rayon fixe`);
    if (fixed !== null && line.price < fixed)
      problems.push(`${at}: moins cher qu'au rayon fixe (${String(fixed)} centimes)`);
    if (bestResale(content, line.item) > line.price)
      problems.push(`${at}: revendable plus cher qu'il ne s'achète`);
  }
  return problems;
}

export function shopProblems(content: Content, shop: ShopDef): string[] {
  const problems: string[] = [];
  for (const line of shop.sells) {
    if (line.perPlayer === undefined) continue;
    // Une part se garde sous `<objet>-j0`, une clé comme un identifiant (`etat/lieu.ts`).
    if (!v.is(IdSchema, shareKey(line.item, 0)))
      problems.push(
        `article « ${line.item} »: nom trop long pour \`perPlayer\` (la clé « ${shareKey(line.item, 0)} » dépasse 40 signes)`,
      );
    if (line.dailyStock !== null && line.dailyStock < 2 * line.perPlayer)
      problems.push(
        `article « ${line.item} »: \`dailyStock\` ${String(line.dailyStock)}, il en faut ${String(2 * line.perPlayer)} pour que chacun ait sa part (\`perPlayer\` ${String(line.perPlayer)})`,
      );
  }
  const known = (item: string): boolean => item in content.items;
  for (const line of shop.sells)
    if (!known(line.item)) problems.push(`objet vendu inconnu « ${line.item} »`);
  problems.push(...rotatingProblems(content, shop));
  const pieces = new Set<string>();
  for (const line of shop.pieces ?? []) {
    const piece = content.pieces[line.piece];
    if (piece === undefined) problems.push(`pièce de tenue vendue inconnue « ${line.piece} »`);
    else if (!piece.tags.includes(WARDROBE.lockedTag))
      problems.push(
        `pièce « ${line.piece} » en vente sans l'étiquette « ${WARDROBE.lockedTag} » (déjà à tous)`,
      );
    if (pieces.has(line.piece)) problems.push(`pièce vendue en double: ${line.piece}`);
    pieces.add(line.piece);
  }
  const seen = new Set<string>();
  for (const line of shop.buys) {
    const key = 'item' in line ? line.item : `famille ${line.family}`;
    if (seen.has(key)) problems.push(`rachat en double: ${key}`);
    seen.add(key);
    if (!('item' in line)) continue;
    if (!known(line.item)) problems.push(`objet racheté inconnu « ${line.item} »`);
    else if ('factor' in line && basePrice(content, shop, line.item) === null)
      problems.push(`coefficient sans prix pour la famille de « ${line.item} »`);
  }
  const needs = shop.dailyNeeds ?? [];
  for (const [i, item] of needs.entries()) {
    if (needs.indexOf(item) < i) problems.push(`besoin du jour en double: ${item}`);
    if (!known(item)) problems.push(`besoin du jour inconnu « ${item} »`);
    else if (basePrice(content, shop, item) === null)
      problems.push(`besoin du jour « ${item} » que le commerce ne rachète pas`);
  }
  problems.push(...needRuleProblems(shop, needs));
  let owners = 0;
  for (const place of Object.values(content.places)) if (shop.id in place.shops) owners += 1;
  if (owners > 1)
    problems.push(`identifiant « ${shop.id} » déjà pris par un commerce d'un autre lieu`);
  return problems;
}

/** Précisions des besoins du jour: sur un vrai candidat, et jamais une saison sans aucun besoin. */
function needRuleProblems(shop: ShopDef, needs: readonly string[]): string[] {
  const rules = shop.needRules;
  if (rules === undefined) return [];
  const problems = Object.keys(rules)
    .filter((item) => !needs.includes(item))
    .map((item) => `\`needRules\` de « ${item} », absent de \`dailyNeeds\``);
  for (const season of SEASONS)
    if (
      !needs.some((item) => {
        const rule = rules[item];
        return rule?.after === undefined && rule?.seasons?.includes(season) !== false;
      })
    )
      problems.push(`aucun besoin du jour assuré en ${season}`);
  const silent = needs.filter((item) => rules[item]?.says === undefined);
  if (silent.length > 0 && silent.length < needs.length)
    problems.push(`besoin du jour sans sa réplique (\`says\`): ${silent.join(', ')}`);
  return problems;
}
