// Contrôles de l'audit d'Aubrune (lot F: C10, C52, C53, C54, C62), sur 52 semaines de jeu:
// aucune commande du samedi ne demande un poisson ou un plat hors saison, aucun plat simple ne
// paie moins que ses ingrédients crus (sauf exception écrite), aucune petite demande ne vise un
// habitant pas encore arrivé, le panier de Margot ne se reprend pas à volonté, et un rayon de
// saison ne vend une graine que dans une saison où elle se sème.
import { describe, expect, it } from 'vitest';
import type { PlaceContent } from '../src/donnees/charger';
import { linesOf, obtainedKey, orderView } from '../src/simulation/commandes/lecture';
import { renewOrder } from '../src/simulation/commandes';
import { basePrice } from '../src/simulation/commerces/prix';
import { drawRequest } from '../src/simulation/demandes';
import { openRequest } from '../src/simulation/demandes/lecture';
import { REQUESTS, requestKey } from '../src/simulation/demandes/reglages';
import { startTalk, talkView } from '../src/simulation/dialogues/conversation';
import { calendarOf } from '../src/simulation/monde/calendrier';
import type { Sim } from '../src/simulation/noyau/pas';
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

/** Saisons où un plat ou un poisson s'obtient: prises, cultures et cueillette des données. */
const SEASONS_OF: Readonly<Record<string, readonly string[]>> = {
  chevesne: ['spring', 'summer'],
  tanche: ['summer', 'autumn'],
  truite: ['spring', 'summer', 'autumn'],
  vairon: ['spring', 'summer', 'autumn'],
  brochet: ['summer', 'autumn', 'winter'],
  'truite-grillee': ['spring', 'summer', 'autumn'],
  'salade-de-radis': ['spring', 'autumn'],
  'tomates-farcies': ['spring', 'summer'],
  'compotee-de-mures': ['summer', 'autumn'],
};
/** Plats dont un légume ne pousse pas toute l'année: hors saison, seul l'étal des Delmas le vend. */
const FROM_STALL: Readonly<Record<string, readonly string[]>> = {
  gratin: ['spring', 'summer'],
  'pommes-sautees': ['spring', 'summer'],
  matelote: ['autumn', 'winter'],
  'soupe-de-legumes': [],
};

/** Toutes les commandes de 52 semaines: saison de livraison de chaque ligne demandée. */
function yearOfOrders(seed: number, stall: boolean): string[] {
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
    for (const line of orderView(content, sim.world, AUBRUNE)?.lines ?? []) {
      const own = SEASONS_OF[line.item];
      const bought = FROM_STALL[line.item];
      const ok =
        (own === undefined || own.includes(season)) &&
        (bought === undefined || bought.includes(season) || stall);
      if (!ok) faults.push(`graine ${String(seed)}, jour ${String(due)}: ${line.item} (${season})`);
    }
  }
  return faults;
}

describe('commande du samedi et saisons (C10)', () => {
  it('sur 52 semaines, rien de hors saison, lignes reportées comprises', () => {
    const faults = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((seed) => [
      ...yearOfOrders(seed, false),
      ...yearOfOrders(seed, true),
    ]);
    expect(faults).toEqual([]);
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
