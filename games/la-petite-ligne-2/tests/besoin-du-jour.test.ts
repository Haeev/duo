// Le besoin du jour, saison par saison: rien d'introuvable, un vrai tour de rôle, les fêtes hors du
// tour, les œufs de l'histoire au prix convenu, et la réplique du commerçant qui l'annonce.
import { beforeAll, describe, expect, it } from 'vitest';

import type { Content } from '../src/donnees/charger';
import type { ShopDef } from '../src/donnees/schemas/commerce';
import type { ReadonlyWorld } from '../src/etat/monde';
import { dailyNeed, offerFor } from '../src/simulation/commerces/prix';
import { shopProblems } from '../src/simulation/commerces/validation';
import { startTalk, talkView } from '../src/simulation/dialogues/conversation';
import { DIALOGUES } from '../src/simulation/dialogues/reglages';
import { calendarOf, occursOn } from '../src/simulation/monde/calendrier';
import { gameContent, newSim } from './aides';
import { act, contentWith, contextOf } from './aides-l3';
import { quietAubrune } from './aides-scenes';
import { visit } from './aides-visite';

const YEARS = 112;
const EGGS = { odette: 'aubrune.acte1.vendu-odette', achille: 'aubrune.acte1.vendu-achille' };

let content: Content;
let shops: ShopDef[];
let base: ReadonlyWorld;

beforeAll(() => {
  content = gameContent();
  shops = Object.values(content.places.aubrune?.shops ?? {}).filter((s) => s.buys.length > 0);
  base = newSim(content).world;
});

/** Une partie à ce jour; `sold`: jour où les deux ventes d'œufs de l'histoire se sont faites. */
function world(seed: number, day: number, sold: number | null = 0): ReadonlyWorld {
  const fact = { v: true, by: 'duo', day: sold ?? 0 } as const;
  const memory =
    sold === null
      ? base.progress.memory
      : { ...base.progress.memory, [EGGS.odette]: fact, [EGGS.achille]: fact };
  return {
    ...base,
    seed,
    common: { ...base.common, day },
    progress: { ...base.progress, memory },
  };
}

function needs(shop: ShopDef, seed: number, sold: number | null = 0): string[] {
  return Array.from(
    { length: YEARS },
    (_, i) => dailyNeed({ content, world: world(seed, i + 1, sold) }, shop) ?? '',
  );
}

const seasonOf = (day: number): string => calendarOf(content, day).season;
const festive = (day: number): boolean =>
  (content.time.events.aubrune ?? []).some(
    (e) => e.closes?.shops === 'all' && occursOn(content, e, day),
  );

/** Saisons où l'on trouve vraiment cet objet: ressources de la carte, cultures, pêche, poules. */
function seasonsOf(item: string): Set<string> {
  const all = ['spring', 'summer', 'autumn', 'winter'];
  const out = new Set<string>();
  const add = (seasons: readonly string[]): void => {
    for (const season of seasons.length === 0 ? all : seasons) out.add(season);
  };
  for (const object of content.places.aubrune?.map.objects ?? [])
    for (const brick of content.props[object.type]?.bricks ?? []) {
      if (brick.brick !== 'harvest') continue;
      for (const line of content.resources[object.resource ?? brick.resource]?.loot ?? [])
        if (line.item === item && !line.rare) add(line.seasons);
    }
  for (const crop of Object.values(content.crops))
    if (crop.qualities.some((q) => q.item === item)) add(crop.seasons);
  const caught = content.catches[item];
  if (caught !== undefined) add(caught.seasons);
  if (item === 'oeuf') add([]);
  return out;
}

describe('besoin du jour: saisons', () => {
  it('sur deux années et 20 graines, aucun commerce ne réclame un objet introuvable', () => {
    const found = new Map(
      shops.flatMap((s) => s.dailyNeeds ?? []).map((item) => [item, seasonsOf(item)]),
    );
    for (const shop of shops)
      for (let seed = 1; seed <= 20; seed++)
        for (const [i, need] of needs(shop, seed).entries())
          expect(
            found.get(need)?.has(seasonOf(i + 1)),
            `${shop.id}, jour ${String(i + 1)}: ${need} en ${seasonOf(i + 1)}`,
          ).toBe(true);
  });

  it('chez Margot, un besoin de printemps et un d’hiver au moins', () => {
    const farm = shops.find((s) => s.id === 'cour-des-delmas');
    if (farm === undefined) throw new Error('cour-des-delmas');
    const seen = needs(farm, 7);
    for (const season of ['spring', 'summer', 'autumn', 'winter'])
      expect(new Set(seen.filter((_, i) => seasonOf(i + 1) === season)).size, season).toBe(2);
  });

  it('jamais le même deux jours de suite, saisons et fêtes comprises, s’il y a le choix', () => {
    for (const shop of shops)
      for (let seed = 1; seed <= 60; seed++) {
        const list = needs(shop, seed);
        for (let i = 1; i < list.length; i++)
          expect(list[i], `${shop.id}, graine ${String(seed)}, jour ${String(i + 1)}`).not.toBe(
            list[i - 1],
          );
      }
  });

  it('le chargement refuse une saison sans besoin, un objet étranger, une réplique oubliée', () => {
    const shop = shops.find((s) => s.id === 'cour-des-delmas');
    if (shop === undefined) throw new Error('cour-des-delmas');
    const { needRules: shipped, ...bare } = shop;
    expect(shipped).toBeDefined();
    const says = 'Aujourd’hui.';
    const check = (needRules: ShopDef['needRules']): string =>
      shopProblems(content, {
        ...bare,
        dailyNeeds: ['mures', 'coquelicot'],
        ...(needRules === undefined ? {} : { needRules }),
      }).join('\n');
    expect(check({ mures: { seasons: ['summer'] }, coquelicot: { seasons: ['spring'] } })).toMatch(
      /aucun besoin du jour assuré en autumn\naucun besoin du jour assuré en winter/,
    );
    // Un besoin qui attend un fait n'assure pas la saison.
    expect(check({ mures: { after: 'a.b' }, coquelicot: { after: 'a.b' } })).toMatch(/en spring/);
    expect(check({ pomme: { says } })).toMatch(/`needRules` de « pomme », absent/);
    expect(check({ mures: { says } })).toMatch(/sans sa réplique \(`says`\): coquelicot/);
    expect(check({ mures: { says }, coquelicot: { says } })).toBe('');
    expect(check(undefined)).toBe('');
  });
});

describe('besoin du jour: les fêtes', () => {
  it('un jour de fête ne compte pas dans le tour: chaque cycle est entier sur les jours ouverts', () => {
    const joiner = shops.find((s) => s.id === 'menuiserie-cornu');
    if (joiner === undefined) throw new Error('menuiserie-cornu');
    expect(Array.from({ length: YEARS }, (_, i) => i + 1).filter(festive)).toHaveLength(8);
    for (let seed = 1; seed <= 300; seed++) {
      const at = `graine ${String(seed)}`;
      const list = needs(joiner, seed);
      const open = list.filter((_, i) => !festive(i + 1));
      for (let i = 0; i + 3 <= open.length; i += 3)
        expect(open.slice(i, i + 3).sort(), at).toEqual(['bois-flotte', 'buche', 'pierre']);
      const gap = (days: readonly string[]): number =>
        Math.max(
          ...days
            .join()
            .split('buche')
            .map((s) => s.split(',').filter(Boolean).length),
        );
      // Quatre jours ouverts au plus sans la bûche: cinq au calendrier si une fête tombe dedans.
      expect(gap(open), at).toBeLessThanOrEqual(4);
      expect(gap(list), at).toBeLessThanOrEqual(5);
    }
  });
});

describe('besoin du jour: les œufs de l’histoire', () => {
  it.each([
    ['epicerie-ferrand', 60],
    ['fournil-pradel', 100],
  ])('%s: pas d’œuf à l’ardoise avant sa vente, ni le jour même; ensuite, si', (id, price) => {
    const shop = shops.find((s) => s.id === id);
    if (shop === undefined) throw new Error(id);
    for (let seed = 1; seed <= 60; seed++) {
      expect(needs(shop, seed, null)).toEqual(
        needs(shop, seed, null).map((n) => (n === 'oeuf' ? 'interdit' : n || 'oeuf')),
      );
      const list = needs(shop, seed, 3);
      expect(list.slice(0, 3)).not.toContain('oeuf');
      // Le tour déjà passé ne se réécrit pas quand la vente se fait.
      expect(list.slice(0, 3)).toEqual(needs(shop, seed, null).slice(0, 3));
      expect(list).toContain('oeuf');
      expect(offerFor({ content, world: world(seed, 3, 3) }, shop, 'oeuf', 0)?.unit).toBe(price);
    }
    // Le fait attendu est bien celui qu'écrit la vente.
    const key = shop.needRules?.oeuf?.after ?? '';
    expect(JSON.stringify(content.places.aubrune?.dialogues)).toContain(`"key":"${key}","value"`);
  });
});

describe('besoin du jour: dit par le commerçant', () => {
  it('à la fin d’une conversation ordinaire, objet en poche ou non, avec les deux choix', () => {
    const aubrune = contentWith((files) => {
      const settings = files['commun/reglages.json'] as { start: object };
      settings.start = { ...settings.start, place: 'aubrune' };
    });
    const sim = quietAubrune(aubrune, 640, 16);
    visit(sim, 0, 'basile');
    const talk = content.places.aubrune?.dialogues.find(
      (d) => d.villager === 'basile' && d.priority === 0 && d.when.length === 0,
    );
    expect(startTalk(contextOf(sim), 0, 'basile', talk)).toBe(true);
    for (let i = 0; i < 8 && sim.world.players[0].talk?.node !== DIALOGUES.shopOffer.node; i++)
      act(sim, 0, { type: 'talk_next' });
    const shop = shops.find((s) => s.id === 'menuiserie-cornu');
    if (shop === undefined) throw new Error('menuiserie-cornu');
    const view = talkView(content, sim.world, 0);
    expect(view?.speaker).toBe('basile');
    expect(view?.text).toBe(shop.needRules?.[dailyNeed(sim, shop) ?? '']?.says);
    expect(view?.options.map((o) => o.id)).toEqual([
      DIALOGUES.shopOffer.open,
      DIALOGUES.shopOffer.leave,
    ]);
  });

  it('chaque besoin de chaque commerce a sa réplique, qui dit qu’il est mieux payé', () => {
    for (const shop of shops)
      for (const item of shop.dailyNeeds ?? []) {
        const says = shop.needRules?.[item]?.says ?? '';
        expect(says, `${shop.id}, ${item}`).toMatch(/aujourd'hui/iu);
        expect(says, `${shop.id}, ${item}`).toMatch(/paie mieux/u);
        expect(says.length).toBeLessThanOrEqual(150);
      }
  });
});
