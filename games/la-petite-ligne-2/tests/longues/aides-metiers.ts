/**
 * Les métiers du robot: cuisiner, pêcher, ramasser les œufs, tenir le potager. Chacun passe par
 * les entrées du jeu. Les mini-jeux qui se jouent sur la machine du joueur (cuisine, pêche) sont
 * joués par leur modèle local, celui de l'interface, avec le joueur automatique que le jeu fournit
 * (`botAct`, `createAngler`): seules leurs notes et leur journal partent à la simulation, comme
 * en vrai.
 */
import { fieldView } from '../../src/simulation/cultures/potager';
import { botAct, createMinigame } from '../../src/simulation/cuisine/minijeu';
import { capLeft, isTrading, offerFor } from '../../src/simulation/commerces/prix';
import { partOf } from '../../src/simulation/cuisine/recettes';
import { SIM_DT, SIM_HZ } from '../../src/simulation/noyau/constantes';
import type { GameEvent } from '../../src/simulation/noyau/evenements';
import { isBlockedCell } from '../../src/simulation/noyau/grille';
import { allows, seasonOf } from '../../src/simulation/outils/saison';
import { pairPhase } from '../../src/simulation/peche/a-deux';
import { createAngler } from '../../src/simulation/peche/combat';
import { heldRod, placeSpots, shadowsNow, spotInFront } from '../../src/simulation/peche/lecture';
import { canStartFishing, createLocalFishing } from '../../src/simulation/peche/local';
import { fishOf, gameSeconds, shadowPosition } from '../../src/simulation/peche/ombres';
import { evaluate } from '../../src/simulation/regles/conditions';

import { vehicleAimId } from '../../src/simulation/vehicules/cible';
import { garageDoor, lineOf, poseVehicle, type ReadVehicle } from '../../src/simulation/vehicules/voie';

import { TOOLING, type Outcome, type Story } from './aides-histoire';
import { other, type Held, type P, type Spot } from './aides-robot';

const OK = 'ok';
const TOMORROW = 'demain';

function refusalIn(events: readonly GameEvent[], player: P): string | null {
  const refused = events.find((e) => e.type === 'refused' && e.player === player);
  return refused?.type === 'refused' ? refused.reason : null;
}

function objectsWithBrick(story: Story, brick: string, test: (b: Record<string, unknown>) => boolean): string[] {
  const r = story.robot;
  const out: string[] = [];
  for (const object of r.place.map.objects)
    for (const b of r.content.props[object.type]?.bricks ?? [])
      if (b.brick === brick && test(b)) out.push(object.id);
  // La maison du duo d'abord (ses postes s'appellent `maison-...`).
  return out.sort((a, b) => Number(b.startsWith('maison-')) - Number(a.startsWith('maison-')));
}

/** Avance contre l'objet (quelques pas tenus vers lui). */
function nudge(story: Story, player: P, id: string): void {
  const r = story.robot;
  const object = r.place.map.objects.find((o) => o.id === id);
  if (object === undefined) return;
  for (let i = 0; i < 12; i++) {
    const body = r.world.players[player].body;
    const d = Math.hypot(object.x - body.x, object.y - body.y);
    if (d < 0.2) return;
    const held: [Held, Held] = [{}, {}];
    held[player] = { moveX: (object.x - body.x) / d, moveY: (object.y - body.y) / d };
    r.step(held);
  }
}

// ------------------------------------------------------------------ cuisine

/** Joue la part de mini-jeu lancée par `started` et envoie ses notes. */
function playCookPart(story: Story, started: Extract<GameEvent, { type: 'cook_started' }>): GameEvent[] {
  const r = story.robot;
  const recipe = r.content.recipes[started.recipe];
  const def = recipe === undefined ? null : partOf(recipe, started.part);
  if (def === null) return [];
  const game = createMinigame({ steps: def.steps, seed: started.seed, windowScale: 1 });
  const events: GameEvent[] = [];
  for (let i = 0; i < 60 * 30 && !game.view().finished; i++) {
    botAct(game);
    const grade = game.update(SIM_DT);
    events.push(...(grade === null ? r.step() : r.send(started.player, { type: 'cook_step', grade })));
  }
  events.push(...r.wait(0.5));
  return events;
}

export function cook(story: Story, player: P, recipeId: string, item: string, count: number): Outcome {
  const r = story.robot;
  const recipe = r.content.recipes[recipeId];
  if (recipe === undefined) return `recette ${recipeId} absente`;
  const holder = (): P => (r.count(other(player), item) > r.count(player, item) ? other(player) : player);
  for (let made = 0; made < 6 && r.count(holder(), item) < count; made++) {
    for (const input of recipe.inputs) {
      const got = story.acquire(player, input.item, input.count);
      if (got !== OK) return got === TOMORROW ? TOMORROW : `pour cuisiner ${item}: ${got}`;
    }
    // Repas à deux: l'autre moitié réunit sa part avant que rien ne commence.
    const second = recipe.second ?? null;
    const partner = other(player);
    for (const input of second?.inputs ?? []) {
      const got = story.acquire(partner, input.item, input.count);
      if (got !== OK) return got === TOMORROW ? TOMORROW : `pour cuisiner ${item} (seconde part): ${got}`;
    }
    let failure: Outcome = `aucun poste « ${recipe.station} » dans le lieu`;
    let done = false;
    for (const station of objectsWithBrick(story, 'cook', (b) => b.station === recipe.station).slice(0, 2)) {
      const reached = r.reach(player, station);
      if (reached !== null) {
        failure = reached;
        continue;
      }
      const aim = r.aim(player);
      if (aim !== null && aim.refusal !== null) {
        failure = `poste ${station}: « ${aim.verb} » refusé (${aim.refusal})`;
        continue;
      }
      r.press(player);
      let events = r.send(player, { type: 'cook_start', target: station, recipe: recipeId });
      if (refusalIn(events, player) === 'too-far') {
        // La touche d'action vise le poste de plus loin que la cuisine ne le permet: on se colle.
        nudge(story, player, station);
        events = r.send(player, { type: 'cook_start', target: station, recipe: recipeId });
      }
      const started = events.find((e) => e.type === 'cook_started' && e.player === player);
      if (started?.type !== 'cook_started') {
        failure = `recette ${recipeId} refusée au poste ${station} (${refusalIn(events, player) ?? 'sans raison dite'})`;
        continue;
      }
      const before = r.count(player, item);
      const played = playCookPart(story, started);
      // Repas à deux: l'autre moitié fait sa part au second poste.
      if (second !== null && r.count(player, item) === before) {
        failure = `aucun poste « ${second.station} » atteint pour la seconde part`;
        for (const station2 of objectsWithBrick(story, 'cook', (b) => b.station === second.station).slice(0, 2)) {
          if (r.reach(partner, station2) !== null) continue;
          r.press(partner);
          const events2 = r.send(partner, { type: 'cook_start', target: station2, recipe: recipeId });
          const started2 = events2.find((e) => e.type === 'cook_started' && e.player === partner);
          if (started2?.type !== 'cook_started') {
            failure = `seconde part de ${recipeId} refusée au poste ${station2} (${refusalIn(events2, partner) ?? 'sans raison dite'})`;
            continue;
          }
          playCookPart(story, started2);
          break;
        }
      }
      if (r.count(player, item) + r.count(other(player), item) > before) {
        done = true;
        break;
      }
      // La première part est faite: un autre plan de travail n'y changerait rien.
      return second === null
        ? `le plat ${item} ne sort pas du poste ${station} (${refusalIn(played, player) ?? 'mini-jeu fini sans plat'})`
        : `le plat ${item} ne sort pas: première part faite au poste ${station}, ${failure}`;
    }
    if (!done) return failure;
  }
  if (r.count(player, item) >= count) return OK;
  // Le plat à deux sort chez celui qui a fini: il le passe de la main à la main.
  const partner = other(player);
  const body = r.world.players[player].body;
  const slot = r.slots(partner).find((x) => x.stack?.item === item);
  if (slot !== undefined && r.walkTo(partner, { x: body.x, y: body.y }, 1) === null) {
    r.face(partner, body);
    r.send(partner, { type: 'give_stack', from: slot.ref });
    r.wait(0.3);
  }
  return r.count(player, item) >= count
    ? OK
    : `le plat ${item} est chez l'autre joueur et ne se passe pas (${r.lastRefusal(partner) ?? 'sans raison dite'})`;
}

// ------------------------------------------------------------------ pêche

/** Une place au bord d'un coin de pêche d'où la canne peut sortir (essayée de tête). */
/**
 * Les derniers pas jusqu'à la berge: la marche s'arrête à une case près, la canne veut l'eau à
 * portée. On avance droit sur le point tant qu'on s'en rapproche, puis on se tourne vers l'eau.
 */
function standOnBank(story: Story, player: P, bank: Spot, area: { x: number; y: number; w: number; h: number }): void {
  const r = story.robot;
  let best = r.distance(player, bank);
  for (let i = 0, stalled = 0; i < 90 && best > 0.1 && stalled < 6; i++) {
    const body = r.world.players[player].body;
    const d = Math.hypot(bank.x - body.x, bank.y - body.y);
    const held: [Held, Held] = [{}, {}];
    held[player] = { moveX: (bank.x - body.x) / d, moveY: (bank.y - body.y) / d };
    r.step(held);
    const now = r.distance(player, bank);
    if (now < best - 0.005) {
      best = now;
      stalled = 0;
    } else stalled++;
  }
  const here = r.world.players[player].body;
  r.face(player, intoArea(area, here.x, here.y));
}

/** Portée sûre d'un lancer (m), sous `FISHING.cast.max`. */
const CAST_REACH = 5.5;

/** Le point du coin d'eau le plus proche, pris un peu à l'intérieur: c'est vers lui qu'on se tourne. */
function intoArea(area: { x: number; y: number; w: number; h: number }, x: number, y: number): Spot {
  const inset = 0.6;
  return {
    x: Math.max(area.x + inset, Math.min(area.x + area.w - inset, x)),
    y: Math.max(area.y + inset, Math.min(area.y + area.h - inset, y)),
  };
}

function bankOf(
  story: Story,
  player: P,
  area: { x: number; y: number; w: number; h: number },
  near: Spot | null = null,
): (Spot & { facing: number }) | null {
  const r = story.robot;
  const body = r.world.players[player].body;
  const saved = { ...body };
  // La berge la plus proche du joueur, ou de l'ombre visée quand le lancer serait trop long.
  const origin = near ?? saved;
  let best: (Spot & { facing: number; d: number }) | null = null;
  const cx = area.x + area.w / 2;
  const cy = area.y + area.h / 2;
  for (let gx = area.x - 2; gx <= area.x + area.w + 2; gx += 0.5)
    for (let gy = area.y - 2; gy <= area.y + area.h + 2; gy += 0.5) {
      const inside = gx > area.x && gx < area.x + area.w && gy > area.y && gy < area.y + area.h;
      if (inside || isBlockedCell(r.blockers, Math.floor(gx), Math.floor(gy))) continue;
      const d = Math.hypot(gx - origin.x, gy - origin.y);
      if (best !== null && d >= best.d) continue;
      const near = intoArea(area, gx, gy);
      for (const facing of [Math.atan2(near.y - gy, near.x - gx), Math.atan2(cy - gy, cx - gx)]) {
        body.x = gx;
        body.y = gy;
        body.facing = facing;
        if (!canStartFishing(r.content, r.world, player)) continue;
        best = { x: gx, y: gy, facing, d };
        break;
      }
    }
  Object.assign(body, saved);
  return best;
}

/** Les conditions de sortie d'une prise, telles que les données les posent (heures, temps, saisons). */
function conditionsOf(story: Story, item: string): string {
  const def = fishOf(story.robot.content, item);
  if (def === null) return 'rien de connu';
  const hours = `de ${String(def.hours.from / 60)} h à ${String(def.hours.to / 60)} h`;
  return `${hours}, temps [${def.weathers.join(', ') || 'tous'}], saisons [${def.seasons.join(', ') || 'toutes'}], rareté ${def.rarity}`;
}

export function fish(story: Story, player: P, item: string, count: number): Outcome {
  const r = story.robot;
  const rod = r.slots(player).find((s) => s.stack !== null && r.content.items[s.stack.item]?.tool?.kind === 'rod');
  if (rod?.stack === null || rod === undefined) return `pour pêcher ${item}: le joueur n'a pas de canne`;
  const held = r.hold(player, rod.stack.item);
  if (held !== null) return held;
  const reasons: string[] = [];
  const spots = placeSpots(r.content, r.world).filter((spot) => JSON.stringify(spot).includes(`"${item}"`));
  if (spots.length === 0) return `aucun coin de pêche du lieu ne donne ${item}`;
  for (const spot of spots) {
    for (let attempt = 0; attempt < 10 && r.count(player, item) < count; attempt++) {
      const bank = bankOf(story, player, spot.area);
      if (bank === null) {
        reasons.push(`coin ${spot.id}: aucune berge d'où sortir la canne`);
        break;
      }
      if (r.distance(player, bank) > 0.3) {
        const walked = r.walkTo(player, bank, 0.12);
        if (walked !== null) {
          reasons.push(`coin ${spot.id}: ${walked}`);
          break;
        }
        r.hold(player, rod.stack.item);
      }
      // Les derniers pas, puis face à l'eau depuis là où l'on est vraiment arrivé.
      standOnBank(story, player, bank, spot.area);
      if (!canStartFishing(r.content, r.world, player)) {
        // La bulle « Pêcher » ne vient pas: on dit laquelle des conditions du jeu manque.
        if (heldRod(r.content, r.world, player) === null) {
          reasons.push(`coin ${spot.id}: la canne n'est pas en main`);
          break;
        }
        if (spotInFront(r.content, r.world, player) === null) {
          const b = r.world.players[player].body;
          reasons.push(`coin ${spot.id}: sur la berge, aucun coin de pêche devant soi (joueur en ${b.x.toFixed(2)}; ${b.y.toFixed(2)} tourné ${b.facing.toFixed(2)}, berge visée ${bank.x.toFixed(2)}; ${bank.y.toFixed(2)} tournée ${bank.facing.toFixed(2)})`);
          break;
        }
        reasons.push(`coin ${spot.id}: aucune ombre dans l'eau à ${r.clock()} (temps ${r.world.common.weather}; ${item} demande ${conditionsOf(story, item)})`);
        r.wait((30 / 60) * r.content.settings.clock.secondsPerHour);
        continue;
      }
      const shadows = shadowsNow(r.content, r.world, spot);
      const shadow = shadows.find((s) => s.catch === item);
      if (shadow === undefined) {
        reasons.push(`coin ${spot.id}: pas d'ombre de ${item} à ${r.clock()} (temps ${r.world.common.weather}; ombres: ${shadows.map((s) => s.catch).join(', ') || 'aucune'}; ${item} demande ${conditionsOf(story, item)})`);
        // La vague d'ombres change avec l'heure: on patiente une demi-heure de jeu.
        r.wait((30 / 60) * r.content.settings.clock.secondsPerHour);
        continue;
      }
      let at = shadowPosition(shadow, gameSeconds(r.content, r.world.common.day, r.world.minutes));
      if (r.distance(player, at) > CAST_REACH) {
        // L'ombre tourne trop loin de cette berge: on longe l'eau jusqu'à elle.
        const closer = bankOf(story, player, spot.area, at);
        if (closer !== null && r.walkTo(player, closer, 0.12) === null) {
          standOnBank(story, player, closer, spot.area);
          r.hold(player, rod.stack.item);
        }
        at = shadowPosition(shadow, gameSeconds(r.content, r.world.common.day, r.world.minutes));
      }
      const local = createLocalFishing(r.content, player);
      const cast = r.send(player, { type: 'fish_cast', x: at.x, y: at.y });
      const refused = refusalIn(cast, player);
      if (refused !== null) {
        reasons.push(`coin ${spot.id}: lancer refusé (${refused})`);
        r.wait(1);
        continue;
      }
      local.update(0, r.world);
      local.press();
      local.update(SIM_DT, r.world);
      const angler = createAngler(1, 99);
      for (let i = 0; i < 60 * 40; i++) {
        const phase = local.phase();
        if (phase.kind === 'bite' && phase.plunge) local.press();
        if (phase.kind === 'fight') local.hold(angler(phase.fight));
        const out = local.update(SIM_DT, r.world);
        r.step(
          [{}, {}],
          out.map((intent) => ({ player, intent })),
        );
        if (phase.kind === 'end' || phase.kind === 'closed') break;
      }
      r.wait(0.5);
    }
    if (r.count(player, item) >= count) return OK;
  }
  const summary = `pêche de ${item}: ${String(r.count(player, item))} sur ${String(count)}; ${[...new Set(reasons)].slice(0, 4).join('; ')}`;
  // Le poisson n'est pas sorti de la journée (prise rare, temps contraire): on revient demain.
  if (reasons.length > 0 && reasons.every((x) => x.includes('ombre'))) {
    r.note(summary);
    return TOMORROW;
  }
  return summary;
}

// ------------------------------------------------------------------ élevage

export function eggs(story: Story, player: P, item: string, count: number): Outcome {
  const r = story.robot;
  const shelters = objectsWithBrick(story, 'shelter', () => true);
  const shelter = shelters[0];
  if (shelter === undefined) return 'aucun poulailler dans le lieu';
  const reached = r.reach(player, shelter);
  if (reached !== null) return reached;
  r.press(player);
  const collected = r.send(player, { type: 'shelter_collect', target: shelter });
  const empty = refusalIn(collected, player);
  // Mangeoire: les poules ne pondent que nourries.
  let fill = refusalIn(r.send(player, { type: 'shelter_fill', target: shelter }), player);
  if (fill === 'no-feed') {
    const food = 'grain';
    const got = story.acquire(player, food, 4);
    if (got === OK) {
      r.reach(player, shelter);
      fill = refusalIn(r.send(player, { type: 'shelter_fill', target: shelter }), player);
    } else fill = `no-feed (${got})`;
  }
  if (r.count(player, item) >= count) return OK;
  if (fill !== null && fill !== 'feeder-full') r.note(`poulailler: mangeoire non remplie (${fill})`);
  if (empty === 'nest-empty' || empty === null) return TOMORROW;
  return `poulailler ${shelter}: ramassage refusé (${empty})`;
}

// ------------------------------------------------------------------ potager

/**
 * Fait le tour du champ: récolte ce qui est mûr (mains vides), puis bêche et sème tant qu'il
 * reste des graines. Rend le nombre de cases semées.
 */
export function tendField(story: Story, player: P, field: string, seed: string | null): number {
  const r = story.robot;
  const object = r.place.map.objects.find((o) => o.id === field);
  if (object === undefined || r.reach(player, field) !== null) return 0;
  const spade = r.slots(player).find((s) => s.stack !== null && r.content.items[s.stack.item]?.tool?.kind === 'spade')?.stack?.item ?? null;
  let sown = 0;
  for (const spot of r.spotsFor(player, field).slice(0, 28)) {
    if (r.walkTo(player, spot, 0.1) !== null) continue;
    r.face(player, object);
    const act = (): boolean => {
      const aim = r.aim(player);
      if (aim?.id !== field || aim.refusal !== null) return false;
      r.press(player);
      r.finishGesture(player);
      r.wait(0.15);
      return true;
    };
    r.emptyHands(player);
    act();
    if (seed === null || spade === null || r.count(player, seed) === 0) continue;
    r.hold(player, spade);
    for (let i = 0; i < 12 && act(); i++);
    if (r.hold(player, seed) !== null) continue;
    if (act()) sown += 1;
  }
  r.emptyHands(player);
  return sown;
}

/** Arrose tout ce qui a soif, arrosoir en main; rend le nombre de coups. */
export function waterField(story: Story, field: string): number {
  const r = story.robot;
  const thirsty = (): boolean => (fieldView(r.sim, field) ?? []).some((x) => x.thirsty);
  const player = ([0, 1] as const).find((p) =>
    r.slots(p).some((s) => s.stack !== null && r.content.items[s.stack.item]?.tool?.kind === 'can'),
  );
  const can = player === undefined ? undefined : r.slots(player).find((s) => s.stack !== null && r.content.items[s.stack.item]?.tool?.kind === 'can');
  const object = r.place.map.objects.find((o) => o.id === field);
  const held = can?.stack?.item;
  if (player === undefined || held === undefined || object === undefined || !thirsty()) return 0;
  if (r.reach(player, field) !== null) return 0;
  let strokes = 0;
  for (const spot of r.spotsFor(player, field).slice(0, 28)) {
    if (!thirsty()) break;
    if (r.walkTo(player, spot, 0.1) !== null) continue;
    r.hold(player, held);
    r.face(player, object);
    const aim = r.aim(player);
    if (aim?.id !== field || aim.verb !== 'Arroser' || aim.refusal !== null) continue;
    r.press(player);
    r.finishGesture(player);
    r.wait(0.15);
    strokes += 1;
  }
  r.emptyHands(player);
  return strokes;
}

function crop(story: Story, player: P, item: string, count: number): Outcome | null {
  const r = story.robot;
  const def = Object.values(r.content.crops).find((c) => c.qualities.some((q) => q.item === item));
  if (def === undefined) return null;
  // Une récolte en vente au bourg s'achète d'abord: la cultiver prend des jours.
  const reasons: string[] = [];
  const bought = story.buyFromShops(player, item, count, reasons);
  if (bought === OK) return OK;
  if (reasons.length > 0) r.note(`${item} au bourg: ${reasons.join('; ')}`);
  if (bought === TOMORROW) return TOMORROW;
  // En vente et à portée de bourse, mais l'achat ne passe pas: c'est le commerce qui résiste.
  if (reasons.length > 0 && !reasons.some((x) => x.includes('le duo a') || x.includes('ne vend pas encore')))
    return `il manque ${String(count)} ${item}: ${reasons.join('; ')}`;
  const field = objectsWithBrick(story, 'field', () => true)[0];
  if (field === undefined) return `aucun champ dans le lieu pour ${item}`;
  // Hors saison, la graine est refusée et ce qui est semé ne pousse plus: attendre un jour de plus
  // n'y change rien, c'est la saison qu'il faudrait attendre.
  const season = seasonOf(r.content.settings.clock, r.world.common.day);
  if (!allows(def.seasons, season) && r.count(player, item) < count) {
    tendField(story, player, field, null);
    if (r.count(player, item) >= count) return OK;
    const left = String(count - r.count(player, item));
    // En vente au bourg mais hors de portée de bourse: c'est l'argent qui manque, pas la saison.
    if (reasons.some((x) => x.includes('le duo a'))) return `il manque ${left} ${item}: ${reasons.join('; ')}`;
    return `il manque ${left} ${item}: la culture ${def.id} ne se sème pas et ne pousse pas en ${season} (saisons ${JSON.stringify(def.seasons)})${reasons.length === 0 ? ', et aucun commerce n’en vend' : `; ${reasons.join('; ')}`}`;
  }
  let seeds: Outcome = OK;
  if (r.count(player, def.seed) === 0) {
    seeds = story.acquire(player, def.seed, Math.max(1, count));
    if (seeds !== OK && seeds !== TOMORROW) r.note(`graines ${def.seed}: ${seeds}`);
  }
  const sown = tendField(story, player, field, def.seed);
  if (r.count(player, item) >= count) return OK;
  // Ni de quoi l'acheter, ni de quoi le semer: c'est l'argent qui manque, pas le temps.
  if (sown === 0 && seeds !== OK && seeds !== TOMORROW && reasons.some((x) => x.includes('le duo a')))
    return `il manque ${String(count)} ${item}: ${reasons.join('; ')}`;
  story.waitWhy = `potager: ${String(r.count(player, item))} ${item} sur ${String(count)}, ${String(sown)} case(s) semée(s) ce jour`;
  r.note(story.waitWhy);
  return TOMORROW;
}

// ------------------------------------------------------------------ logement

/**
 * Restaure une pièce du logement par son ardoise de chantier: apporter les matériaux, payer le
 * devis, puis travailler à deux. Rend `ok` quand le fait `<lieu>.<logement>.<pièce>` vaut
 * `restored`, sinon ce que le jeu a refusé.
 */
export function restoreRoom(story: Story, housingId: string, roomId: string): Outcome {
  const r = story.robot;
  const housing = r.place.housings[housingId];
  const room = housing?.rooms.find((x) => x.id === roomId);
  if (housing === undefined || room === undefined) return `pièce ${housingId}.${roomId} absente des données`;
  const key = `${r.world.common.place}.${housingId}.${roomId}`;
  const restored = (): boolean => story.fact(key) === 'restored';
  if (restored()) return OK;
  for (const required of room.requires) {
    const before = restoreRoom(story, housingId, required);
    if (before !== OK) return `la pièce ${roomId} demande d'abord ${required}: ${before}`;
  }
  const stage = room.stages[0];
  if (stage === undefined) return `pièce ${roomId} sans étape de chantier`;
  // Ce qui est déjà apporté et payé reste acquis au chantier.
  const progress = r.state.housing?.[housingId]?.rooms[roomId];
  for (const material of stage.materials) {
    const missing = material.count - (progress?.delivered[material.item] ?? 0);
    if (missing <= 0) continue;
    const got = story.acquire(0, material.item, missing);
    if (got !== OK) return got === TOMORROW ? TOMORROW : `matériaux de la pièce ${roomId}: ${got}`;
  }
  const site = room.site;
  if (site === undefined) return `pièce ${roomId} sans ardoise de chantier`;
  for (const p of [0, 1] as const) {
    const reached = r.reach(p, site);
    if (reached !== null) return `ardoise ${site}: ${reached}`;
    r.press(p);
  }
  const refusals: string[] = [];
  const send = (p: P, intent: Parameters<typeof r.send>[1]): void => {
    const refused = refusalIn(r.send(p, intent), p);
    if (refused !== null) refusals.push(`${intent.type}: ${refused}`);
  };
  if (stage.materials.length > 0) send(0, { type: 'housing_supply', housing: housingId, room: roomId });
  const due = stage.cost - (r.state.housing?.[housingId]?.rooms[roomId]?.paid ?? 0);
  if (due > 0) {
    // Le chantier puise dans le coffre commun, puis dans la bourse de qui paie: l'autre moitié
    // verse donc sa part au coffre (carnet, touche V) avant le paiement.
    const short = due - r.world.common.chest - r.world.players[0].money;
    const share = Math.min(r.world.players[1].money, Math.max(0, short));
    if (share > 0) {
      send(1, { type: 'chest_deposit', amount: share });
      r.note(`j1 verse ${String(share)} c au coffre commun pour le devis de la pièce ${roomId}`);
    }
    send(0, { type: 'housing_pay', housing: housingId, room: roomId });
    if (refusals.some((x) => x.includes('not-enough-money'))) {
      const purse = r.world.players[0].money + r.world.players[1].money + r.world.common.chest;
      return `argent: le devis de la pièce ${roomId} est de ${String(stage.cost)} c, le duo a ${String(purse)} c (bourses et coffre)`;
    }
  }
  for (const p of [0, 1] as const)
    send(p, { type: 'housing_work', housing: housingId, room: roomId, on: true });
  r.waitUntil(restored, stage.work + 10);
  if (restored()) return OK;
  return `la pièce ${roomId} ne se restaure pas: ${refusals.join('; ') || 'aucun refus dit'} (étape « ${stage.name} », ${stage.says ?? ''})`;
}

// ------------------------------------------------------------------ pêche à deux

/**
 * La prise unique dont la sortie retient `key` (la Baronne), pêchée à deux: l'un à la canne
 * amorcée, l'autre à l'épuisette. La canne tient la touche pendant les élans du poisson
 * (`fish_hold`), l'épuisette plonge dans le couloir de la remontée (`fish_net`): ce sont les
 * messages que l'interface envoie pour ces touches. `null`: aucune prise ne retient ce fait.
 */
export function pairCatchFor(story: Story, key: string): Outcome | null {
  const r = story.robot;
  const def = Object.values(r.content.catches).find((c) => c.unique?.fact === key);
  if (def?.unique === undefined) return null;
  const unique = def.unique;
  const spot = placeSpots(r.content, r.world).find((x) => x.id === unique.spot);
  if (spot === undefined) return `le coin de pêche ${unique.spot} est absent du lieu`;
  const angler: P = r.slots(1).some((x) => x.stack?.item === unique.bait) && !r.slots(0).some((x) => x.stack?.item === unique.bait) ? 1 : 0;
  const netter = other(angler);
  const rod = r.slots(angler).find((x) => x.stack !== null && r.content.items[x.stack.item]?.tool?.kind === 'rod');
  if (rod?.stack === null || rod === undefined) return `pour ${def.id}: le joueur ${String(angler)} n'a pas de canne`;
  if (unique.bait !== null) {
    const baited = story.acquire(angler, unique.bait, 1);
    if (baited !== OK) return baited === TOMORROW ? TOMORROW : `appât ${unique.bait}: ${baited}`;
  }
  // L'heure de la prise: on l'attend sur place.
  if (!r.inHours(def.hours.from, def.hours.to)) {
    if (r.world.minutes > def.hours.to) return TOMORROW;
    story.dayBefore(def.hours.from);
    story.waitUntilMinute(def.hours.from + 2);
  }
  const held = r.hold(angler, rod.stack.item);
  if (held !== null) return held;
  let last: Outcome = `${def.id} n'a pas mordu`;
  for (let attempt = 0; attempt < 4 && story.fact(key) === undefined; attempt++) {
    if (!r.inHours(def.hours.from, def.hours.to)) return TOMORROW;
    const bank = bankOf(story, angler, spot.area);
    if (bank === null) return `coin ${spot.id}: aucune berge d'où sortir la canne (${r.clock()})`;
    const walked = r.walkTo(angler, bank, 0.12);
    if (walked !== null) return `coin ${spot.id}: ${walked}`;
    standOnBank(story, angler, bank, spot.area);
    r.hold(angler, rod.stack.item);
    const here = r.world.players[angler].body;
    const beside = r.walkTo(netter, { x: here.x, y: here.y }, 2);
    if (beside !== null) return `l'épuisette ne rejoint pas la canne: ${beside}`;
    // La moitié a pu bousculer la canne en arrivant: on se remet en place, face à l'eau.
    standOnBank(story, angler, bank, spot.area);
    const now = r.world.players[angler].body;
    if (spotInFront(r.content, r.world, angler)?.id !== spot.id) {
      last = `coin ${spot.id}: la canne n'a pas ce coin devant elle (joueur en ${now.x.toFixed(1)}; ${now.y.toFixed(1)}, coin vu: ${spotInFront(r.content, r.world, angler)?.id ?? 'aucun'})`;
      r.wait(1);
      continue;
    }
    const shadow = shadowsNow(r.content, r.world, spot).find((x) => x.catch === def.id);
    if (shadow === undefined) {
      last = `coin ${spot.id}: pas d'ombre de ${def.id} à ${r.clock()}`;
      r.wait((10 / 60) * r.content.settings.clock.secondsPerHour);
      continue;
    }
    const at = shadowPosition(shadow, gameSeconds(r.content, r.world.common.day, r.world.minutes));
    const cast = r.send(angler, { type: 'fish_cast', x: at.x, y: at.y, ...(unique.bait === null ? {} : { bait: unique.bait }) });
    const refused = refusalIn(cast, angler);
    if (refused !== null) {
      last = `coin ${spot.id}: lancer refusé (${refused})`;
      r.wait(2);
      continue;
    }
    let down = false;
    let netAt: number | null = -1;
    const limit = Math.round(150 * SIM_HZ);
    for (let i = 0; i < limit; i++) {
      const line = r.state.fishing?.lines[angler] ?? null;
      if (line === null) break;
      const intents: { player: P; intent: { type: 'fish_hold'; down: boolean } | { type: 'fish_net'; lane: -1 | 0 | 1 } }[] = [];
      const pair = line.pair;
      if (pair !== undefined) {
        const phase = pairPhase(line, pair, r.world.tick * SIM_DT);
        const want = pair.tired !== null || phase.kind === 'pull';
        if (want !== down) {
          down = want;
          intents.push({ player: angler, intent: { type: 'fish_hold', down } });
        }
        // Un plongeon par remontée, la canne tenue.
        if (phase.kind === 'rise' && pair.down && phase.into > 0.3 && netAt !== pair.tired) {
          netAt = pair.tired;
          intents.push({ player: netter, intent: { type: 'fish_net', lane: phase.side } });
        }
      }
      r.step([{}, {}], intents);
    }
    r.wait(1);
    last = `${def.id} s'est décrochée (${r.lastRefusal(angler) ?? 'ligne finie sans prise'})`;
  }
  return story.fact(key) === undefined ? last : OK;
}

// ------------------------------------------------------------------ véhicule de voie

/** Le véhicule et l'arrêt dont l'arrivée retient ce fait (« allez jusqu'au passage »), ou `null`. */
function stopRemembering(story: Story, key: string): { vehicle: string; stop: string } | null {
  for (const def of Object.values(story.robot.place.vehicles))
    for (const stop of def.stops)
      for (const rule of stop.arrive ?? [])
        if (rule.effects.some((e) => e.type === 'remember' && e.key === key)) return { vehicle: def.id, stop: stop.id };
  return null;
}

/**
 * Mène le véhicule de voie à l'arrêt qui retient `key`, par les gestes des deux joueurs: sortir
 * le véhicule à la porte de la remise, monter chacun d'un côté, donner le sens (touche de course
 * à l'arrêt), pomper à tour de rôle au battement, serrer le frein à l'approche. `null`: aucun
 * véhicule du lieu ne retient ce fait.
 */
export function rideFor(story: Story, key: string): Outcome | null {
  const r = story.robot;
  const found = stopRemembering(story, key);
  if (found === null) return null;
  const def = r.place.vehicles[found.vehicle];
  const line = def === undefined ? null : lineOf(r.place, def);
  if (def === undefined || line === null) return `véhicule ${found.vehicle} sans voie dans le lieu`;
  const stop = line.stops.find((x) => x.id === found.stop);
  if (stop === undefined) return `arrêt ${found.stop} absent de la voie de ${def.id}`;
  const state = (): ReadVehicle | undefined => r.state.vehicles?.[def.id];
  const players = [0, 1] as const;
  const pressOn = (p: P, id: string, at: Spot): Outcome => {
    for (let attempt = 0; attempt < 4; attempt++) {
      const walked = r.walkTo(p, at, attempt < 2 ? 1.6 : 1);
      r.face(p, at);
      r.wait(0.2);
      const aim = r.aim(p);
      if (aim?.id === id) {
        if (aim.refusal !== null) return `« ${aim.verb} » refusé (${aim.refusal})`;
        r.press(p);
        r.wait(0.4);
        return OK;
      }
      if (walked !== null && attempt === 3) return walked;
    }
    return `la bulle de ${id} ne vient pas (visée: ${r.aim(p)?.id ?? 'rien'})`;
  };
  // Sortir le véhicule de sa remise.
  if (state()?.out !== true) {
    const door = { x: 0, y: 0 };
    garageDoor(line, door);
    let out = pressOn(0, vehicleAimId('garage', def.id), door);
    // « Un train arrive »: on attend qu'il soit passé (au plus une demi-journée), comme le dit la bulle.
    for (let i = 0; i < 16 && out.includes('train-due'); i++) {
      r.wait(r.content.settings.clock.secondsPerHour / 2);
      out = pressOn(0, vehicleAimId('garage', def.id), door);
    }
    if (out !== OK) return `porte de la remise de ${def.name}: ${out}`;
    if (state()?.out !== true) return `${def.name} ne sort pas de sa remise (${r.lastRefusal(0) ?? 'sans raison dite'})`;
  }
  // Monter, chacun à sa place.
  const pose = { model: '', x: 0, y: 0, yaw: 0, front: 0, back: 0 };
  for (const p of players) {
    const now = state();
    if (now === undefined || now.riders.includes(p)) continue;
    if (!poseVehicle(r.place, def, now, pose)) return `${def.name} n'a pas de pose sur la voie`;
    const boarded = pressOn(p, vehicleAimId('board', def.id), { x: pose.x, y: pose.y });
    if (boarded !== OK) return `monter sur ${def.name} (joueur ${String(p)}): ${boarded}`;
  }
  const aboard = state();
  if (aboard === undefined || !players.every((p) => aboard.riders.includes(p)))
    return `les deux joueurs ne sont pas à bord de ${def.name} (${r.lastRefusal(0) ?? r.lastRefusal(1) ?? 'sans raison dite'})`;
  // Le sens de marche: la touche de course, appuyée à l'arrêt.
  const wanted = stop.s >= aboard.s ? 1 : -1;
  if (aboard.dir !== wanted) {
    r.step([{ run: true }, {}]);
    r.step([{}, {}]);
  }
  if (state()?.dir !== wanted) return `${def.name} ne prend pas le sens voulu`;
  // Pomper à tour de rôle au battement; frein serré quand la distance d'arrêt est atteinte.
  const beat = Math.round(def.drive.beat * SIM_HZ);
  const limit = Math.round(240 * SIM_HZ);
  let turn: P = 0;
  let braking = false;
  let warned = false;
  for (let tick = 0; tick < limit; tick++) {
    const now = state();
    if (!now?.out) return `${def.name} a été rangée en route${warned ? ' (un train était annoncé)' : ''}`;
    warned ||= now.warned;
    const left = (stop.s - now.s) * wanted;
    const stopping = (now.speed * now.speed) / (2 * def.speed.brake);
    if (!braking && left <= stopping + 1.5) braking = true;
    if (braking && now.speed <= 0.02) break;
    const held: [Held, Held] = [braking ? { run: true } : {}, {}];
    if (!braking && tick % beat === 0) {
      held[turn] = { ...held[turn], act: true };
      r.step(held, [{ player: turn, intent: { type: 'act' } }]);
      turn = other(turn);
    } else r.step(held);
  }
  r.step([{}, {}]);
  r.wait(0.5);
  const end = state();
  if (end?.stop === stop.id) return OK;
  return `${def.name} s'est arrêtée à ${end === undefined ? '?' : (Math.abs(stop.s - end.s)).toFixed(1)} m de l'arrêt « ${stop.name} » (arrêt reconnu: ${end?.stop ?? 'aucun'}, portée ${String(def.stopReach)} m)`;
}

// ------------------------------------------------------------------ épargne

/** Une pièce que l'histoire attend, devis ouvert: ce qu'il faut réunir pour la payer. */
export interface SavingsGoal {
  readonly housing: string;
  readonly room: string;
  /** Reste du devis, plus les matériaux qui s'achètent au rayon (centimes). */
  readonly cents: number;
}

/** L'argent du duo: les deux bourses et le coffre commun (ce qui paie un chantier). */
export function duoMoney(story: Story): number {
  const w = story.robot.world;
  return w.players[0].money + w.players[1].money + w.common.chest;
}

/**
 * La pièce de logement qu'une étape de quête du lieu attend (fait `<lieu>.<logement>.<pièce>` à
 * `restored`), dont le devis est ouvert par l'histoire et pas encore payé; `null` sinon.
 */
export function savingsGoal(story: Story): SavingsGoal | null {
  const r = story.robot;
  const place = r.world.common.place;
  const waited = new Set<string>();
  for (const quest of Object.values(r.place.quests))
    for (const chapter of quest.chapters)
      for (const step of chapter.steps)
        for (const c of step.done)
          if (c.type === 'remembered' && c.equals === 'restored') waited.add(c.key);
  for (const [housing, def] of Object.entries(r.place.housings))
    for (const room of def.rooms) {
      const key = `${place}.${housing}.${room.id}`;
      const stage = room.stages[0];
      if (!waited.has(key) || story.fact(key) === 'restored' || stage === undefined) continue;
      if (!stage.when.every((c) => evaluate({ world: r.world, content: r.content, actor: null }, c))) continue;
      const paid = r.state.housing?.[housing]?.rooms[room.id]?.paid ?? 0;
      let cents = Math.max(0, stage.cost - paid);
      if (cents === 0) continue;
      for (const m of stage.materials) {
        const prices = Object.values(r.place.shops).flatMap((s) => s.sells.filter((l) => l.item === m.item).map((l) => l.price));
        if (prices.length > 0) cents += Math.min(...prices) * m.count;
      }
      return { housing, room: room.id, cents };
    }
  return null;
}

/**
 * Vend `item` de son sac aux commerces ouverts qui le rachètent, le mieux payé d'abord, sans
 * dépasser ce que chacun peut encore payer aujourd'hui (l'écran de boutique le dit). Rend le gain.
 */
function sellToBuyers(story: Story, player: P, item: string, keep = 0): number {
  const r = story.robot;
  const look = { content: r.content, world: r.world };
  const buyers = Object.values(r.place.shops)
    .map((shop) => ({ shop, offer: offerFor(look, shop, item, player) }))
    .filter((x) => x.offer !== null && isTrading(look, x.shop))
    .sort((a, b) => (b.offer?.unit ?? 0) - (a.offer?.unit ?? 0));
  let gained = 0;
  for (const { shop, offer } of buyers) {
    const have = r.count(player, item) - keep;
    if (have <= 0 || offer === null) break;
    const count = Math.min(have, Math.floor(capLeft(look, shop) / offer.unit));
    if (count <= 0) continue;
    const before = r.world.players[player].money;
    const sold = story.sell(player, shop.id, item, count);
    if (sold !== OK) r.note(`épargne: ${sold}`);
    gained += r.world.players[player].money - before;
  }
  return gained;
}

/** Un commerce ouvert rachète-t-il cet objet à ce joueur maintenant ? */
function buyerOpen(story: Story, player: P, item: string): boolean {
  const r = story.robot;
  const look = { content: r.content, world: r.world };
  return Object.values(r.place.shops).some(
    (shop) => isTrading(look, shop) && offerFor(look, shop, item, player) !== null && capLeft(look, shop) > 0,
  );
}

/** Récolte jusqu'à `count` exemplaires de `item` (ce que la carte en donne ce jour), puis les vend. */
function harvestAndSell(story: Story, player: P, item: string, count: number): number {
  const r = story.robot;
  if (!buyerOpen(story, player, item)) return 0;
  const kept = story.isKept(item);
  story.acquire(player, item, r.count(player, item) + count);
  if (!kept) story.unkeep(item);
  // Ce que les étapes ouvertes demandent reste en poche.
  return sellToBuyers(story, player, item, story.reserved(item));
}

/** Pêche ce qui passe (l'espèce dont une ombre est dans l'eau), `count` prises au plus, puis vend. */
function fishAndSell(story: Story, player: P, count: number): number {
  const r = story.robot;
  const rod = r.slots(player).some((s) => s.stack !== null && r.content.items[s.stack.item]?.tool?.kind === 'rod');
  if (!rod) return 0;
  let gained = 0;
  for (let i = 0; i < count; i++) {
    // Seulement ce qu'un commerce ouvert rachète maintenant (le café attend Colette, à la fin de l'acte 2).
    const shadow = placeSpots(r.content, r.world)
      .flatMap((spot) => shadowsNow(r.content, r.world, spot))
      .find((s) => buyerOpen(story, player, s.catch));
    if (shadow === undefined) break;
    const kept = story.isKept(shadow.catch);
    const before = r.count(player, shadow.catch);
    const caught = fish(story, player, shadow.catch, before + 1);
    if (!kept) story.unkeep(shadow.catch);
    gained += sellToBuyers(story, player, shadow.catch, story.reserved(shadow.catch));
    if (caught !== OK) break;
  }
  return gained;
}

/**
 * Une séance de travail pour l'épargne, comme un duo qui a fini ses affaires du jour: l'un coupe
 * et vend du bois, l'autre pêche, puis pierres des grèves; on mange entre deux tournées. S'arrête
 * à `cents` (argent du duo), à l'heure `until`, ou quand plus rien ne rapporte. Rend le gain.
 */
export function workForMoney(story: Story, cents: number, until: number): number {
  const r = story.robot;
  const dawn = r.content.settings.clock.dayStart;
  const working = (): boolean => duoMoney(story) < cents && r.world.minutes >= dawn && r.world.minutes < until;
  // Les commerces ouvrent à 7 h: on commence la tournée à 8 h.
  if (r.world.minutes >= dawn && r.world.minutes < SAVING_FROM) story.waitUntilMinute(SAVING_FROM);
  const start = duoMoney(story);
  const earned = story.ledger.savings.earned;
  const add = (what: string, gain: number): void => {
    if (gain > 0) earned[what] = (earned[what] ?? 0) + gain;
  };
  for (let round = 0; round < SAVING_ROUNDS && working(); round++) {
    const before = duoMoney(story);
    add('bûches', harvestAndSell(story, 0, 'buche', SAVING_LOGS));
    if (working()) add('poissons', fishAndSell(story, 1, SAVING_FISH));
    if (working()) add('bûches', harvestAndSell(story, 1, 'buche', SAVING_LOGS));
    if (working()) add('pierres', harvestAndSell(story, 0, 'pierre', SAVING_STONES));
    story.upkeep();
    if (duoMoney(story) <= before) break;
  }
  const gained = duoMoney(story) - start;
  story.ledger.savings.sessions.push({ at: r.clock(), day: r.world.common.day, gained, duo: duoMoney(story) });
  r.note(`épargne: séance de travail, ${String(gained)} c de plus; le duo a ${String(duoMoney(story))} c pour ${String(cents)} c`);
  return gained;
}

/** Tournées d'une séance d'épargne, et ce que chaque tournée récolte. */
const SAVING_ROUNDS = 6;
const SAVING_FROM = 8 * 60;
const SAVING_LOGS = 12;
const SAVING_FISH = 4;
const SAVING_STONES = 5;

// ------------------------------------------------------------------ aiguillage

/** Le métier qui fournit cet objet, s'il y en a un: `null` si ce n'en est pas un. */
export function tradeFor(story: Story, player: P, item: string, count: number): Outcome | null {
  const r = story.robot;
  if (item === 'oeuf') return eggs(story, player, item, count);
  if (fishOf(r.content, item) !== null) return fish(story, player, item, count);
  const recipe = Object.values(r.content.recipes).find((x) => x.output.item === item);
  if (recipe !== undefined) return cook(story, player, recipe.id, item, count);
  const grown = crop(story, player, item, count);
  if (grown !== null) return grown;
  return null;
}

export { TOOLING };
