/**
 * Contrôles croisés des services, appelés par `donnees/valider.ts`: chaque meuble nommé est dans la
 * salle, chaque plat et chaque client existent, le tour de types suffit aux couverts, et l'ardoise
 * se remplit dès le premier jour. Une faute nomme son fichier.
 */
import type { Content, PlaceContent } from '../../donnees/charger';
import type { ServiceDef } from '../../donnees/schemas/service';
import type { Condition, Effect } from '../../donnees/schemas/regles';
import { stepSeconds } from '../cuisine/recettes';
import { interiorAt } from '../lieux/portes';
import { admittedTypes } from './lecture';
import { dishGesture } from './plats';
import { SERVICE } from './reglages';

export interface ServiceCheckers {
  condition(content: Content, c: Condition, at: string, problems: string[]): void;
  effect(content: Content, e: Effect, at: string, problems: string[]): void;
}

function checkRoom(content: Content, place: PlaceContent, def: ServiceDef, at: string): string[] {
  const problems: string[] = [];
  const { room } = def;
  const named: [string, string | null][] = [
    ...room.tables.flatMap((t): [string, string | null][] => [
      [t.table, null],
      [t.seat, 'sit'],
    ]),
    [room.pass, null],
    [room.hooks.salle, 'apron'],
    [room.hooks.cuisine, 'apron'],
    ...room.cook.map((id): [string, null] => [id, null]),
    ...room.prep.map((id): [string, null] => [id, null]),
    [room.sink, null],
  ];
  for (const [id, brick] of named) {
    const object = place.map.objects.find((o) => o.id === id);
    if (object === undefined) {
      problems.push(`${at}: meuble « ${id} » absent de la carte`);
      continue;
    }
    if (interiorAt(place, object.x, object.y) !== def.interior)
      problems.push(`${at}: meuble « ${id} » hors de l'intérieur « ${def.interior} »`);
    if (
      brick !== null &&
      content.props[object.type]?.bricks.some((b) => b.brick === brick) !== true
    )
      problems.push(`${at}: le meuble « ${id} » n'a pas la brique « ${brick} »`);
  }
  return problems;
}

export function validateServices(content: Content, check: ServiceCheckers): string[] {
  const problems: string[] = [];
  const recipe = (id: string, at: string): void => {
    if (content.recipes[id] === undefined) problems.push(`${at}: recette inconnue « ${id} »`);
    else if (content.recipes[id].service === undefined)
      problems.push(`${at}: la recette « ${id} » n'est pas marquée \`service\``);
  };
  for (const dish of Object.values(content.recipes)) {
    if (dish.service === undefined) continue;
    const at = `commun/recettes/${dish.id}.json, service`;
    if (dish.station === 'workbench') problems.push(`${at}: un plan d'établi n'est pas un plat`);
    const seconds = stepSeconds(dishGesture(dish));
    const { min, max } = SERVICE.gesture;
    if (seconds < min || seconds > max)
      problems.push(
        `${at}: geste de ${seconds.toFixed(1)} s, attendu entre ${String(min)} et ${String(max)} s`,
      );
  }
  // Deux plats sous la même vignette: la salle ne pourrait plus les distinguer.
  const hints = Object.values(content.recipes).flatMap((r) =>
    r.service === undefined ? [] : [r.service.hint],
  );
  for (const hint of new Set(hints.filter((h, i) => hints.indexOf(h) !== i)))
    problems.push(`commun/recettes: deux plats marqués \`service\` ont la vignette « ${hint} »`);
  for (const place of Object.values(content.places)) {
    const base = `lieux/${place.def.id}`;
    for (const client of Object.values(place.clients)) {
      const at = `${base}/clients/${client.id}.json`;
      for (const id of [...client.likes, ...client.dislikes]) recipe(id, at);
      for (const id of client.likes)
        if (client.dislikes.includes(id)) problems.push(`${at}: « ${id} » aimé et détesté`);
    }
    for (const def of Object.values(place.services)) {
      const at = `${base}/services/${def.id}.json`;
      if (!place.villagers.some((v) => v.id === def.keeper))
        problems.push(`${at}: habitant inconnu « ${def.keeper} »`);
      if (!place.interiors.some((i) => i.id === def.interior))
        problems.push(`${at}: intérieur inconnu « ${def.interior} »`);
      else problems.push(...checkRoom(content, place, def, at));
      if (!(def.from <= def.lastStart && def.lastStart < def.to))
        problems.push(`${at}: créneau impossible (from, lastStart, to)`);
      if (def.tip.min > def.tip.max) problems.push(`${at}: pourboire, min au-delà de max`);
      for (const id of def.house) recipe(id, at);
      for (const c of def.when) check.condition(content, c, at, problems);
      for (const level of def.levels) {
        const where = `${at}, ${String(level.stars)} étoile(s)`;
        for (const c of level.when) check.condition(content, c, where, problems);
        const types = admittedTypes(place.clients, level);
        const names = types.map((id) => place.clients[id]?.name);
        for (const name of new Set(names.filter((n, i) => names.indexOf(n) !== i)))
          problems.push(`${where}: deux types de clients se nomment « ${name ?? ''} »`);
        // Sinon deux clients assis ensemble portent le même nom: la vignette ne désigne plus personne.
        if (types.length < level.covers)
          problems.push(`${where}: moins de types de clients que de couverts`);
        if (level.covers > def.room.tables.length)
          problems.push(`${where}: plus de couverts que de tables`);
      }
      if (def.levels[0]?.when.length !== 0)
        problems.push(`${at}: le premier niveau doit être sans condition`);
      const first = Object.values(content.recipes).filter(
        (r) => r.service !== undefined && r.known === 'start' && !def.house.includes(r.id),
      );
      const wanted = Math.max(0, (def.levels[0]?.dishes ?? 0) - def.house.length);
      if (first.length < wanted)
        problems.push(`${at}: pas assez de plats marqués \`service\` connus dès le début`);
      for (const reward of def.rewards)
        for (const e of reward.effects)
          check.effect(content, e, `${at}, don ${reward.id}`, problems);
    }
  }
  return problems;
}
