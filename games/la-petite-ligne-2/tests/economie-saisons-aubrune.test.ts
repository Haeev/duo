// Contrôles de l'audit d'Aubrune (lot F: C10, C52, C53, C54, C62), sur 52 semaines de jeu:
// aucune commande du samedi ne demande un poisson ou un plat hors saison, aucun plat simple ne
// paie moins que ses ingrédients crus (sauf exception écrite), aucune petite demande ne vise un
// habitant pas encore arrivé, le panier de Margot ne se reprend pas à volonté, et un rayon de
// saison ne vend une graine que dans une saison où elle se sème.
import { describe, expect, it } from 'vitest';
import type { PlaceContent } from '../src/donnees/charger';
import { deliveredKey, linesOf, obtainedKey, orderView } from '../src/simulation/commandes/lecture';
import { renewOrder } from '../src/simulation/commandes';
import { basePrice } from '../src/simulation/commerces/prix';
import { isRipe } from '../src/simulation/cultures/potager';
import { drawRequest } from '../src/simulation/demandes';
import { openRequest } from '../src/simulation/demandes/lecture';
import { REQUESTS, requestKey } from '../src/simulation/demandes/reglages';
import { startTalk, talkView } from '../src/simulation/dialogues/conversation';
import { calendarOf } from '../src/simulation/monde/calendrier';
import type { Sim } from '../src/simulation/noyau/pas';
import { evaluateAll } from '../src/simulation/regles/conditions';
import { applyEffects } from '../src/simulation/regles/effets';
import { remember } from '../src/simulation/regles/memoire';
import { countItem, removeItem } from '../src/simulation/sac/inventaire';
import { act, contentWith, contextOf, wait } from './aides-l3';
import { newSim } from './aides';

type Json = Record<string, unknown>;

const AUBRUNE = 'aubrune';
const WEEKS = 52;

const content = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Json };
  settings.start = { ...settings.start, place: AUBRUNE, minute: 600 };
});

function aubrune(): PlaceContent {
  const place = content.places[AUBRUNE];
  if (place === undefined) throw new Error('Aubrune absent');
  return place;
}

function quietSim(seed: number): Sim {
  const sim = newSim(content, seed);
  wait(sim, 0.2);
  const story = sim.world.common.story;
  if (story !== undefined) story.scene = null;
  return sim;
}

const ALL: readonly string[] = ['spring', 'summer', 'autumn', 'winter'];
/** L'étal des Delmas, ouvert avec leur arrivée: il vend ses légumes toute l'année. */
const STALL = 'cour-des-delmas';

/** Saisons où un objet s'obtient, calculées des prises, cultures, ressources, recettes et étals. */
function seasonsOf(item: string, stall: boolean): readonly string[] {
  const recipe = Object.values(content.recipes).find((r) => r.output.item === item);
  if (recipe !== undefined) {
    const inputs = [...recipe.inputs, ...(recipe.second?.inputs ?? [])];
    return inputs.reduce<readonly string[]>(
      (common, i) => common.filter((s) => seasonsOf(i.item, stall).includes(s)),
      ALL,
    );
  }
  const sources: (readonly string[])[] = [];
  for (const prise of Object.values(content.catches))
    if (prise.item === item) sources.push(prise.seasons);
  for (const crop of Object.values(content.crops))
    if (crop.qualities.some((q) => q.item === item)) sources.push(crop.seasons);
  for (const resource of Object.values(content.resources))
    for (const loot of resource.loot) if (loot.item === item) sources.push(loot.seasons);
  for (const [id, shop] of Object.entries(aubrune().shops))
    if ((id !== STALL || stall) && shop.sells.some((l) => l.item === item)) sources.push([]);
  // Sans source saisonnière connue (œufs, bois, pierres): toute l'année.
  if (sources.length === 0 || sources.some((s) => s.length === 0)) return ALL;
  return ALL.filter((season) => sources.some((s) => s.includes(season)));
}

/**
 * Toutes les commandes de 52 semaines, chacune livrée en entier avant la suivante (sans quoi les
 * reports remplissent le carnet et plus rien n'est tiré).
 */
function yearOfOrders(seed: number, stall: boolean, drawn: Set<string>): string[] {
  const sim = quietSim(seed);
  const ctx = contextOf(sim);
  const orders = aubrune().orders;
  if (orders === null) throw new Error('guichet absent');
  remember(ctx, 'aubrune.acte2.fini', true, 'duo');
  if (stall) remember(ctx, 'aubrune.acte3.train2', true, 'duo');
  for (const { line } of linesOf(orders).values())
    remember(ctx, obtainedKey(line.item), true, 'duo');
  const faults: string[] = [];
  let due = 6;
  for (let week = 0; week < WEEKS; week++, due += 7) {
    sim.world.common.day = due - 7 > 0 ? due - 7 : 1;
    renewOrder(ctx, AUBRUNE, orders, due);
    const season = calendarOf(content, due).season;
    const lines = orderView(content, sim.world, AUBRUNE)?.lines ?? [];
    if (lines.length < orders.desk.lines.min)
      faults.push(`graine ${String(seed)}, jour ${String(due)}: ${String(lines.length)} lignes`);
    for (const line of lines) {
      drawn.add(line.id);
      if (!seasonsOf(line.item, stall).includes(season))
        faults.push(`graine ${String(seed)}, jour ${String(due)}: ${line.item} (${season})`);
      remember(ctx, deliveredKey(AUBRUNE, line.id), line.asked, 'duo');
    }
  }
  return faults;
}

describe('commande du samedi et saisons (C10)', () => {
  it('sur 52 semaines livrées, chaque ligne sort, aucune hors saison', () => {
    const drawn = new Set<string>();
    const faults = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((seed) => [
      ...yearOfOrders(seed, false, drawn),
      ...yearOfOrders(seed, true, drawn),
    ]);
    expect(faults).toEqual([]);
    const orders = aubrune().orders;
    if (orders === null) throw new Error('guichet absent');
    expect([...linesOf(orders).keys()].filter((id) => !drawn.has(id))).toEqual([]);
  });

  it('une ligne reportée devenue hors saison est retirée sans pénalité, les autres restent', () => {
    const sim = quietSim(3);
    const ctx = contextOf(sim);
    const orders = aubrune().orders;
    if (orders === null) throw new Error('guichet absent');
    remember(ctx, 'aubrune.acte2.fini', true, 'duo');
    for (const item of ['chevesne', 'gardon', 'perche', 'goujon'])
      remember(ctx, obtainedKey(item), true, 'duo');
    // Été (jour 27) puis automne (jour 34): le chevesne ne mord plus.
    sim.world.common.day = 20;
    renewOrder(ctx, AUBRUNE, orders, 27);
    const summer = orderView(content, sim.world, AUBRUNE)?.lines.map((l) => l.item) ?? [];
    expect(summer).toContain('chevesne');
    const chest = sim.world.common.chest;
    renewOrder(ctx, AUBRUNE, orders, 34);
    const autumn = orderView(content, sim.world, AUBRUNE)?.lines.map((l) => l.item) ?? [];
    expect(autumn).not.toContain('chevesne');
    for (const item of summer.filter((i) => i !== 'chevesne')) expect(autumn).toContain(item);
    expect(sim.world.common.chest).toBe(chest);
  });
});

describe('les plats commandés paient leurs ingrédients (C53)', () => {
  const shops = (): PlaceContent['shops'] => aubrune().shops;
  /** Ce que vaut un ingrédient cru: meilleure vente (commande ou comptoir), sinon son prix d'achat. */
  function rawValue(item: string): number {
    const orders = aubrune().orders;
    if (orders === null) throw new Error('guichet absent');
    const sales = [...linesOf(orders).values()]
      .filter(({ line }) => line.item === item)
      .map(({ line }) => line.price);
    for (const shop of Object.values(shops())) {
      const price = basePrice(content, shop, item);
      if (price !== null) sales.push(price);
    }
    if (sales.length > 0) return Math.max(...sales);
    const buys = Object.values(shops()).flatMap((shop) =>
      shop.sells.filter((line) => line.item === item).map((line) => line.price),
    );
    if (buys.length === 0) throw new Error(`${item}: ni vendu ni acheté`);
    return Math.min(...buys);
  }

  /**
   * Écarts admis (economie-aubrune.md, 2 et 6.1): tous les ingrédients s'achètent, et payer le plat
   * au-dessus ouvrirait une boucle d'argent (soupe), ou le plat se vend au comptoir et la commande ne
   * dépasse pas 1,3 fois ce rachat (tarte: 1,70 au fournil).
   */
  const EXCEPTIONS = ['soupe-de-legumes', 'tarte-aux-pommes'];

  it('chaque plat simple vaut au moins ses ingrédients crus, sauf exception écrite', () => {
    const orders = aubrune().orders;
    if (orders === null) throw new Error('guichet absent');
    const short: string[] = [];
    for (const { line, table } of linesOf(orders).values()) {
      if (table !== 'cuisine') continue;
      const recipe = Object.values(content.recipes).find((r) => r.output.item === line.item);
      if (recipe === undefined) throw new Error(`${line.item}: sans recette`);
      const raw = recipe.inputs.reduce((sum, i) => sum + rawValue(i.item) * i.count, 0);
      const paid = line.price * recipe.output.count;
      if (paid < raw) short.push(line.item);
    }
    expect(short.sort()).toEqual([...EXCEPTIONS].sort());
  });
});

describe('petites demandes et habitants pas encore arrivés (C62)', () => {
  it('sur 52 semaines, avant puis après le train de l’acte 2, jamais un absent', () => {
    const absent: string[] = [];
    for (const facts of [[], ['aubrune.acte2.train']]) {
      for (const seed of [100, 101, 102]) {
        const sim = quietSim(seed);
        const ctx = contextOf(sim);
        for (const key of facts) remember(ctx, key, true, 'duo');
        wait(sim, 1);
        for (let day = 3; day <= WEEKS * 7; day++) {
          sim.world.common.day = day;
          drawRequest(contextOf(sim), AUBRUNE);
          const open = openRequest(content, sim.world);
          const state = aubrune().requests?.list.find((r) => r.id === drawnToday(sim));
          if (state !== undefined && open === null)
            absent.push(`graine ${String(seed)}, jour ${String(day)}: ${state.villager}`);
        }
      }
    }
    expect(absent).toEqual([]);
  });
});

function drawnToday(sim: Sim): unknown {
  return sim.world.progress.memory[requestKey(AUBRUNE, REQUESTS.facts.today)]?.v;
}

describe('le panier de Margot (C52)', () => {
  const VEGETABLES = ['carotte', 'poireau', 'pomme-de-terre'];

  function talkToEnd(sim: Sim, player: 0 | 1): void {
    expect(startTalk(contextOf(sim), player, 'margot')).toBe(true);
    for (let i = 0; i < 12 && sim.world.players[player].talk !== null; i++) {
      const option = talkView(content, sim.world, player)?.options[0];
      act(
        sim,
        player,
        option === undefined ? { type: 'talk_next' } : { type: 'talk_choose', option: option.id },
      );
    }
  }

  function potatoes(sim: Sim, player: 0 | 1): number {
    return countItem(sim.world.players[player], 'pomme-de-terre');
  }

  it('un panier par joueur et par jour; le lendemain, le rattrapage reste offert', () => {
    const sim = quietSim(5);
    const ctx = contextOf(sim);
    remember(ctx, 'aubrune.acte3.train2', true, 'duo');
    remember(ctx, 'aubrune.soupe.legumes', 'ouvert', 'duo');
    wait(sim, 1);
    for (const player of [0, 1] as const) {
      talkToEnd(sim, player);
      for (const item of VEGETABLES) expect(countItem(sim.world.players[player], item)).toBe(1);
    }
    for (let i = 0; i < 5; i++) {
      removeItem(sim.world.players[0], 'pomme-de-terre', potatoes(sim, 0));
      talkToEnd(sim, 0);
    }
    expect(potatoes(sim, 0)).toBe(0);
    expect(countItem(sim.world.players[0], 'carotte')).toBe(1);
    sim.world.common.day += 1;
    talkToEnd(sim, 0);
    expect(potatoes(sim, 0)).toBe(1);
  });
});

describe('le panier du Concours de la soupe (C52)', () => {
  it('un joueur qui a tout mangé retrouve un second panier le jour même, jamais un troisième', () => {
    const sim = quietSim(5);
    const ctx = contextOf(sim);
    remember(ctx, 'aubrune.acte3.train2', true, 'duo');
    for (const key of ['aubrune.acte3.fini', 'aubrune.soupe.fini']) remember(ctx, key, true, 'duo');
    remember(ctx, 'aubrune.concours.marmite', 'ouvert', 'duo');
    const carrots = (): number => countItem(sim.world.players[0], 'carotte');
    const dialogue = aubrune().dialogues.find((d) => d.id === 'margot-panier');
    if (dialogue === undefined) throw new Error('margot-panier absent');
    // 13e jour de l'automne, midi: le concours est ouvert.
    sim.world.common.day = 2 * content.settings.clock.seasonDays + 13;
    sim.world.minutes = 720;
    wait(sim, 1.1);
    const rules = () => ({ world: sim.world, content, actor: 0 as const });
    const take = (): boolean => {
      if (!evaluateAll(rules(), dialogue.when)) return false;
      let id: string | null = dialogue.start;
      while (id !== null) {
        const node: (typeof dialogue.nodes)[string] | undefined = dialogue.nodes[id];
        if (node === undefined) break;
        if (node.kind === 'branch')
          id = node.cases.find((c) => evaluateAll(rules(), c.when))?.next ?? node.otherwise;
        else if (node.kind === 'effects') {
          applyEffects(ctx, 0, node.effects);
          id = node.next;
        } else break;
      }
      return true;
    };
    const eatAll = (): void => {
      for (const item of ['carotte', 'poireau', 'pomme-de-terre'])
        removeItem(sim.world.players[0], item, countItem(sim.world.players[0], item));
    };
    expect(take()).toBe(true);
    expect(carrots()).toBe(1);
    eatAll();
    expect(take()).toBe(true);
    expect(carrots()).toBe(1);
    eatAll();
    expect(take()).toBe(false);
    expect(carrots()).toBe(0);
  });
});

describe('un rayon de saison ne vend que des graines à semer (C54)', () => {
  // Reste connu, même défaut hors des fichiers du lot F: l'épicerie propose le tournesol (été) au
  // printemps. À retirer d'ici quand la ligne sera corrigée.
  const KNOWN = ['epicerie-ferrand: graines-tournesol (spring)'];

  it('chaque graine du rayon tournant se sème dans chaque saison où elle est proposée', () => {
    const faults: string[] = [];
    for (const shop of Object.values(aubrune().shops))
      for (const line of shop.rotating?.lines ?? []) {
        const crop = Object.values(content.crops).find((c) => c.seed === line.item);
        if (crop === undefined) continue;
        for (const season of line.seasons ?? ['spring', 'summer', 'autumn', 'winter'])
          if (!(crop.seasons as readonly string[]).includes(season))
            faults.push(`${shop.id}: ${line.item} (${season})`);
      }
    expect(faults.filter((f) => !KNOWN.includes(f))).toEqual([]);
  });
});

describe('la première commande d’une saison laisse le temps de cultiver (C10)', () => {
  const FIRST_DUE = 6;
  const SEASON_DAYS = content.settings.clock.seasonDays;

  /** Sème le premier jour de la saison, arrose (ou non) chaque jour, regarde le samedi. */
  function ripeOnSaturday(crop: string, first: number, watered: boolean): boolean {
    const sim = quietSim(1);
    sim.world.common.day = first;
    const state = sim.world.places[AUBRUNE];
    if (state === undefined) throw new Error('lieu');
    state.objects.potager = {
      field: {
        cells: [{ crop, growth: 0, watered, days: 0, wet: 0, day: first }],
        work: null,
      },
    };
    const plot = () => {
      const cell = sim.world.places[AUBRUNE]?.objects.potager?.field?.cells[0];
      if (cell === null || cell === undefined) throw new Error('parcelle');
      return cell;
    };
    for (let day = first + 1; day < first + FIRST_DUE; day++) {
      sim.world.common.day = day;
      sim.world.minutes = 600;
      wait(sim, 0.2);
      // Sans arrosage, un temps sec chaque jour: la pluie ne doit pas aider le résultat.
      plot().watered = watered;
    }
    sim.world.common.day = first + FIRST_DUE - 1;
    wait(sim, 0.2);
    const def = content.crops[crop];
    if (def === undefined) throw new Error(crop);
    return isRipe(def, plot().growth);
  }

  /** Cultures demandées dès le premier samedi d'une saison qui suit une saison sans semis. */
  function fresh(): [string, number][] {
    const orders = aubrune().orders;
    if (orders === null) throw new Error('guichet absent');
    const items = new Set([...linesOf(orders).values()].map(({ line }) => line.item));
    for (const recipe of Object.values(content.recipes))
      if (items.has(recipe.output.item)) for (const i of recipe.inputs) items.add(i.item);
    const out: [string, number][] = [];
    for (const crop of Object.values(content.crops)) {
      if (!crop.qualities.some((q) => items.has(q.item))) continue;
      ALL.forEach((season, index) => {
        const before = ALL[(index + ALL.length - 1) % ALL.length] ?? '';
        const seasons = crop.seasons as readonly string[];
        if (seasons.includes(season) && !seasons.includes(before))
          out.push([crop.id, 1 + (ALL.length + index) * SEASON_DAYS]);
      });
    }
    return out;
  }

  it('arrosée chaque jour, chaque culture demandée est mûre au premier samedi', () => {
    const cases = fresh();
    expect(cases.map(([crop]) => crop)).toEqual(
      expect.arrayContaining(['tomate', 'poireau', 'tournesol', 'radis']),
    );
    expect(cases.filter(([crop, first]) => !ripeOnSaturday(crop, first, true))).toEqual([]);
  });
});
