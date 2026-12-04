/**
 * Contrôles des petites demandes entre fichiers: habitant et objets connus, récompense sous les
 * plafonds du lieu, conditions valides, et surtout objet réellement obtenable à chaque saison où la
 * demande peut sortir (boutique sans déverrouillage, pêche du lieu, cueillette sur la carte; un
 * déverrouillage d'histoire doit être repris dans le `when` de la fiche).
 */
import type { Content, PlaceContent } from '../../donnees/charger';
import { SEASONS } from '../../donnees/schemas/prise';
import type { Condition } from '../../donnees/schemas/regles';
import type { RequestDef } from '../../donnees/schemas/demande';

export interface RequestCheckers {
  condition(content: Content, c: Condition, at: string, problems: string[]): void;
}

type Season = (typeof SEASONS)[number];

/** Saisons où la demande peut sortir: toutes, réduites par chaque condition `season_is` du `when`. */
export function allowedSeasons(request: RequestDef): Season[] {
  let seasons: Season[] = [...SEASONS];
  for (const c of request.when)
    if (c.type === 'season_is') seasons = seasons.filter((s) => c.seasons.includes(s));
  return seasons;
}

const same = (a: Condition, b: Condition): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Pourquoi l'objet ne s'obtient pas dans cette saison, ou `null` s'il s'obtient. */
function unobtainable(
  content: Content,
  place: PlaceContent,
  request: RequestDef,
  season: Season,
): string | null {
  const gated = (needs: Condition | undefined): boolean =>
    needs !== undefined && !request.when.some((c) => same(c, needs));
  let blocked = 'aucune source (boutique, pêche ou cueillette du lieu)';
  for (const shop of Object.values(place.shops)) {
    for (const line of shop.sells) {
      if (line.item !== request.item) continue;
      const needs = line.unlock ?? shop.when?.[0];
      if (!gated(line.unlock) && (shop.when ?? []).every((c) => !gated(c))) return null;
      blocked = `vendu par « ${shop.id} » sous condition, à reprendre dans le when (${JSON.stringify(needs)})`;
    }
  }
  for (const fish of Object.values(content.catches))
    if (
      fish.item === request.item &&
      fish.places.includes(place.def.id) &&
      (fish.seasons.length === 0 || fish.seasons.includes(season))
    )
      return null;
  const resources = new Set<string>();
  for (const object of place.map.objects)
    for (const brick of content.props[object.type]?.bricks ?? [])
      if (brick.brick === 'harvest') resources.add(brick.resource);
  for (const id of resources) {
    const resource = content.resources[id];
    if (resource?.tool !== null || resource.minTier > 0) continue;
    for (const loot of resource.loot)
      if (
        loot.item === request.item &&
        (loot.seasons.length === 0 || loot.seasons.includes(season))
      )
        return null;
    if (resource.loot.some((l) => l.item === request.item)) blocked = `hors saison en ${season}`;
  }
  return blocked;
}

export function validateRequests(content: Content, check: RequestCheckers): string[] {
  const problems: string[] = [];
  for (const place of Object.values(content.places)) {
    const requests = place.requests;
    if (requests === null) continue;
    const base = `lieux/${place.def.id}`;
    const { settings } = requests;
    if (requests.list.length === 0)
      problems.push(`${base}/demandes.json: aucune demande dans demandes/`);
    for (const request of requests.list) {
      const at = `${base}/demandes/${request.id}.json`;
      if (!place.villagers.some((v) => v.id === request.villager))
        problems.push(`${at}: habitant inconnu du lieu « ${request.villager} »`);
      const item = content.items[request.item];
      if (item === undefined) problems.push(`${at}: objet inconnu « ${request.item} »`);
      else if (item.family === 'tool' || item.family === 'bag')
        problems.push(`${at}: un outil ou un sac ne se demande pas`);
      const { reward } = request;
      if (reward.money === 0 && reward.items.length === 0)
        problems.push(`${at}: récompense vide (de l'argent ou un objet, en plus du lien)`);
      if (reward.money > settings.maxMoneyCents)
        problems.push(
          `${at}: ${String(reward.money)} centimes au-delà du plafond (${String(settings.maxMoneyCents)})`,
        );
      if (reward.bond > settings.maxBond)
        problems.push(
          `${at}: ${String(reward.bond)} points de lien au-delà du plafond (${String(settings.maxBond)})`,
        );
      for (const gift of reward.items)
        if (!(gift.item in content.items))
          problems.push(`${at}: objet offert inconnu « ${gift.item} »`);
      for (const c of request.when) check.condition(content, c, `${at}, when`, problems);
      const seasons = allowedSeasons(request);
      if (seasons.length === 0) problems.push(`${at}: les conditions de saison s'excluent`);
      if (item !== undefined)
        for (const season of seasons) {
          const why = unobtainable(content, place, request, season);
          if (why !== null)
            problems.push(`${at}: « ${request.item} » ne s'obtient pas en ${season}: ${why}`);
        }
      if (place.dialogues.filter((d) => d.id === `demande-${request.id}`).length > 1)
        problems.push(`${at}: le dialogue « demande-${request.id} » existe déjà`);
    }
  }
  return problems;
}
