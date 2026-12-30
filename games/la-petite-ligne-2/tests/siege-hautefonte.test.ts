// Hautefonte, suite « Le bureau 512 » (hautefonte/05, étapes `guichet` et `escalier`): le siège de
// la Compagnie, Prudence à son guichet et ses badges, puis le cinquième étage et Corbière. Avec ce
// que ces étapes donnent à la ville: la carte gagnée chez Nanou, la charrette des quatre-saisons.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content, PlaceContent } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { worldSources } from '../src/interface/carnet/lectures';
import { mapModel } from '../src/interface/carnet/carte';
import { plansOf } from '../src/interface/carnet/plan';
import { windowView } from '../src/interface/rue/modele';
import { aimOf } from '../src/simulation/briques/visee';
import { isUnlocked } from '../src/simulation/commerces/prix';
import { SHOP_TUNING } from '../src/simulation/commerces/reglages';
import { talkView } from '../src/simulation/dialogues/conversation';
import { isShopOpen } from '../src/simulation/habitants/lecture';
import { doorRefusal, playerInterior } from '../src/simulation/lieux/index';
import type { Sim } from '../src/simulation/noyau/pas';
import { RULES } from '../src/simulation/regles/reglages';
import { gameDataFiles } from './aides';
import { unreachableQuestSpots, unreachableStoryElements } from './aides-acces';
import {
  askNanou,
  BOTH,
  buyOver,
  converse,
  countDoors,
  HAUTEFONTE,
  hautefonteFiles,
  openHautefonte,
  owned,
  passed,
  QUEST,
  read,
  recall,
  resumed,
  standAtCounter,
  throughArrival,
} from './aides-hautefonte';
import { act, wait } from './aides-l3';
import { createBench, FAST } from './aides-machine-lente';
import { visit, visitObject } from './aides-visite';

const DESK = 'siege-guichet-2';
const BADGE = 'badge-provisoire';
/** Un mardi (le jour 1 est un lundi) à 9 h: le siège est ouvert, Prudence à son guichet. */
const TUESDAY = 9;

let content: Content;
let place: PlaceContent;

beforeAll(async () => {
  content = await openHautefonte();
  const found = content.places[HAUTEFONTE];
  if (found === undefined) throw new Error('lieu absent');
  place = found;
  // Fabriquer le lieu prend 4 s seul, davantage quand toute la suite tourne.
}, 30_000);

/** La partie reprise à ce jour et cette heure: une reprise pose chacun à son poste du moment. */
function at(sim: Sim, day: number, hour: number): Sim {
  sim.world.common.day = day;
  sim.world.minutes = hour * 60;
  const next = resumed(sim);
  wait(next, 0.5);
  return next;
}

/** Les deux premières étapes jouées, puis le siège ouvert (jouées une fois, reprises ensuite). */
let ready: Sim | null = null;
function toDesk(): Sim {
  if (ready === null) {
    const sim = throughArrival(content);
    askNanou(sim, 0, 'plan');
    wait(sim, 0.5);
    ready = at(sim, TUESDAY, 9);
  }
  expect(recall(ready.world, 'hautefonte.acte1.guichet')).toBe('ouvert');
  return resumed(ready);
}

/** Au guichet, comme un joueur: par la porte, puis la touche d'action sur le plateau. */
function atDesk(sim: Sim, player: PlayerIndex, choice: string): string[] {
  visitObject(sim, player, DESK);
  standAtCounter(sim, player, DESK);
  return converse(sim, player, choice);
}

/** Monte au cinquième et va jusqu'au bout du couloir parler à Corbière. */
function atCorbiere(sim: Sim, readers: readonly PlayerIndex[]): string[] {
  const { body } = sim.world.players[readers[0] ?? 0];
  const landing = place.map.points['palier-cinquieme'];
  Object.assign(body, landing);
  // « Onze portes » veut les deux sur le palier: seul, on passe, et Corbière reçoit quand même.
  if (readers.length > 1) {
    Object.assign(sim.world.players[1].body, landing);
    read(sim, () => sim.world.common.story?.scene?.id === 'onze-portes', readers, 200);
    countDoors(sim);
    expect(recall(sim.world, 'scenes.hautefonte.onze-portes')).toBeDefined();
  } else read(sim, () => passed(sim.world).includes('visas'), readers);
  visit(sim, readers[0] ?? 0, 'corbiere');
  return converse(sim, readers[0] ?? 0, 'cherche');
}

describe('le guichet des badges et le cinquième, à deux', () => {
  it('se jouent de l’arrivée jusqu’aux badges, puis au thé de Corbière', () => {
    const sim = throughArrival(content);
    askNanou(sim, 0, 'plan');
    wait(sim, 0.5);

    // Trop tôt: la porte le dit, avec l'heure. Le carnet la dit aussi.
    const door = place.map.doors?.['porte-siege'];
    if (door === undefined) throw new Error('porte du siège absente');
    sim.world.common.day = TUESDAY;
    sim.world.minutes = 7 * 60 + 30;
    expect(doorRefusal(sim, 0, door)).toBe('door-locked');
    expect(door.says).toContain('8 h 30');
    sim.world.minutes = 8.5 * 60;
    // Prudence sort de chez elle, passe la porte et rejoint son guichet à pied.
    wait(sim, 40);
    expect(doorRefusal(sim, 0, door)).toBeNull();

    visitObject(sim, 0, DESK);
    standAtCounter(sim, 0, DESK);
    expect(playerInterior(sim, 0)).toBe('siege');
    expect(aimOf(sim, 0)).toMatchObject({ action: 'desk', verb: 'Parler', refusal: null });
    expect([owned(sim, 0, BADGE), owned(sim, 1, BADGE)]).toEqual([0, 0]);
    const said = converse(sim, 0, 'plus-tard');
    expect(said.at(-1)).toContain('Sous réserve');
    wait(sim, 0.5);
    expect(passed(sim.world)).toEqual(['arrivee', 'kiosque', 'guichet']);
    // Un badge chacun, même si un seul a parlé.
    expect([owned(sim, 0, BADGE), owned(sim, 1, BADGE)]).toEqual([1, 1]);

    const bond = sim.world.progress.bonds['j1-corbiere'] ?? 0;
    expect(atCorbiere(sim, BOTH).at(-1)).toContain('archives');
    expect(playerInterior(sim, 0)).toBe('siege-cinquieme');
    // Corbière n'a encore servi personne.
    expect([owned(sim, 0, 'tasse-de-the'), owned(sim, 1, 'tasse-de-the')]).toEqual([0, 0]);
    // Le thé se prend chez lui, à deux: l'autre les rejoint au bout du couloir.
    Object.assign(sim.world.players[1].body, place.map.points['couloir-511']);
    read(sim, () => recall(sim.world, 'scenes.hautefonte.le-the-de-corbiere') !== undefined);
    expect(passed(sim.world)).toEqual(['arrivee', 'kiosque', 'guichet', 'visas', 'escalier']);
    expect([owned(sim, 0, 'tasse-de-the'), owned(sim, 1, 'tasse-de-the')]).toEqual([1, 1]);
    // Vingt points à chacun, un peu plus à qui sent bon.
    expect((sim.world.progress.bonds['j1-corbiere'] ?? 0) - bond).toBeGreaterThanOrEqual(20);
  }, 20_000);

  it('l’invité mène l’étape du guichet: les deux machines ont la même progression', () => {
    const sim = toDesk();
    visitObject(sim, 1, DESK);
    standAtCounter(sim, 1, DESK);
    const bench = createBench(sim, content, FAST, 5);
    const guest = bench.sides[1];
    guest.send({ type: 'act' });
    bench.run(600);
    expect(sim.world.players[1].talk?.villager).toBe('prudence');
    for (let i = 0; i < 20 && sim.world.players[1].talk !== null; i++) {
      const world = guest.world();
      const view = world === null ? null : talkView(content, world, 1);
      const option = view?.options.at(0);
      if (option !== undefined) guest.send({ type: 'talk_choose', option: option.id });
      else if (view !== null) guest.send({ type: 'talk_next' });
      bench.run(500);
    }
    const done = (): boolean =>
      guest.world()?.progress.quests[QUEST]?.passed?.includes('guichet') === true;
    bench.run(3000, done);
    expect(guest.world()?.progress.quests[QUEST]).toEqual(sim.world.progress.quests[QUEST]);
    expect([owned(sim, 0, BADGE), owned(sim, 1, BADGE)]).toEqual([1, 1]);
    bench.dispose();
  }, 20_000);

  it('un joueur seul franchit les deux étapes (CA-31)', () => {
    const sim = toDesk();
    atDesk(sim, 0, 'commencer');
    wait(sim, 0.5);
    atCorbiere(sim, [0]);
    wait(sim, 1);
    expect(passed(sim.world)).toEqual(['arrivee', 'kiosque', 'guichet', 'visas', 'escalier']);
  }, 20_000);

  it('se sauvegarde et se reprend: devant le guichet, badges reçus, puis au cinquième', () => {
    const before = resumed(toDesk());
    expect(recall(before.world, 'hautefonte.acte1.guichet')).toBe('ouvert');
    wait(before, 1);
    atDesk(before, 0, 'commencer');
    wait(before, 0.5);

    const after = resumed(before);
    expect(passed(after.world)).toEqual(['arrivee', 'kiosque', 'guichet']);
    expect([owned(after, 0, BADGE), owned(after, 1, BADGE)]).toEqual([1, 1]);
    expect(playerInterior(after, 0)).toBe('siege');
    atCorbiere(after, BOTH);
    wait(after, 0.5);

    const end = resumed(after);
    expect(end.world.progress.quests[QUEST]?.passed).toContain('escalier');
    wait(end, 2);
    // L'accueil de Prudence ne se rejoue pas et ne redonne rien.
    atDesk(end, 1, 'commencer');
    expect([owned(end, 0, BADGE), owned(end, 1, BADGE)]).toEqual([1, 1]);
  }, 20_000);
});

describe('le siège vit à ses heures', () => {
  it('midi: guichet vide, Prudence déjeune dehors et le dit; dimanche: tout est fermé', () => {
    let sim = at(toDesk(), TUESDAY, 12);
    visitObject(sim, 0, DESK);
    standAtCounter(sim, 0, DESK);
    expect(aimOf(sim, 0)).toMatchObject({ id: DESK, refusal: 'desk-empty' });
    visit(sim, 1, 'prudence');
    expect(playerInterior(sim, 1)).toBeNull();
    expect(converse(sim, 1, '')[0]).toContain('13 h');
    expect(passed(sim.world)).not.toContain('guichet');
    sim = at(sim, TUESDAY, 13);
    expect(aimOf(sim, 0)).toMatchObject({ id: DESK, refusal: null });
    const door = place.map.doors?.['porte-siege'];
    if (door === undefined) throw new Error('porte du siège absente');
    sim = at(sim, 14, 10);
    expect(doorRefusal(sim, 1, door)).toBe('door-locked');
    expect(sim.world.places[HAUTEFONTE]?.villagers.prudence?.life?.presence).toBe('inside');
  }, 20_000);

  it('tout point de l’histoire s’atteint à pied, étage compris', () => {
    expect(unreachableQuestSpots(content, place)).toEqual([]);
    expect(unreachableStoryElements(content, place)).toEqual([]);
  });

  it('au cinquième, chacun a sa moitié du compte', () => {
    const scene = place.scenes['onze-portes'];
    const says = scene?.beats.filter((beat) => beat.do === 'say') ?? [];
    expect(says.filter((beat) => beat.to === 'a')).toHaveLength(1);
    expect(says.filter((beat) => beat.to === 'b')).toHaveLength(1);
  });
});

describe('le plan de la ville', () => {
  it('ouvre la carte du carnet: avant, elle dit où trouver un plan; après, elle a ses lieux', async () => {
    const plans = plansOf(await hautefonteFiles());
    expect(Object.keys(plans).sort()).toEqual(['aubrune', HAUTEFONTE]);
    const sources = worldSources(content, { plans });
    const sim = throughArrival(content);
    expect(sources.map(sim.world, 0)).toBeNull();
    expect(sources.mapHint?.(sim.world)).toContain('kiosque');
    askNanou(sim, 0, 'plan');
    wait(sim, 0.5);
    for (const p of BOTH) {
      const map = sources.map(sim.world, p);
      if (map === null) throw new Error('carte absente');
      const names = mapModel(map).places.map((spot) => spot.name);
      expect(names).toContain('le siège de la Compagnie');
      expect(names.length).toBeGreaterThanOrEqual(10);
    }
    expect(sources.mapHint?.(sim.world)).toBeNull();
    // Dans le siège, on se montre à sa porte, pas hors de la carte.
    const inside = at(sim, TUESDAY, 9);
    visitObject(inside, 0, DESK);
    const door = place.map.doors?.['porte-siege'];
    const me = sources.map(inside.world, 0)?.players[0];
    expect(Math.hypot((me?.x ?? 0) - (door?.x ?? 0), (me?.y ?? 0) - (door?.y ?? 0))).toBeLessThan(
      2,
    );
  }, 20_000);

  it('un lieu sans condition garde sa carte d’office', () => {
    const files = gameDataFiles();
    expect(plansOf(files).aubrune).toBeDefined();
    expect(content.places.aubrune?.def.map).toBeUndefined();
  });
});

describe('la charrette des quatre-saisons', () => {
  const SHOP = 'quatre-saisons';

  const STALL = 'ville-etal-marchande';

  it('ouvre de 7 h à 19 h: la marchande est derrière son étal, on lui achète de devant', () => {
    let sim = toDesk();
    expect(isShopOpen(sim, SHOP)).toBe(true);
    const stall = place.map.objects.find((o) => o.id === STALL);
    const keeper = sim.world.places[HAUTEFONTE]?.villagers.marchande?.body;
    expect(keeper?.y).toBeLessThan((stall?.y ?? 0) - 0.5);
    for (const p of BOTH) buyOver(sim, p, STALL, SHOP, 'carotte');

    // Avant 7 h, l'étal livré par les Halles se regarde déjà, et rien ne s'y vend.
    sim = at(sim, TUESDAY, 6.9);
    expect(isShopOpen(sim, SHOP)).toBe(false);
    // Avant qu'elle arrive (6 h 28 de chez elle), personne à qui parler: on regarde.
    sim = at(sim, TUESDAY, 6.4);
    standAtCounter(sim, 0, STALL);
    expect(aimOf(sim, 0)).toMatchObject({ id: STALL, verb: 'Regarder la vitrine', refusal: null });
    const opened = act(sim, 0, { type: 'act' });
    expect(opened).toContainEqual(expect.objectContaining({ type: 'browse_opened', shop: SHOP }));
    const had = owned(sim, 0, 'carotte');
    act(sim, 0, { type: 'shop_buy', shop: SHOP, item: 'carotte', count: 1, chest: false });
    expect(owned(sim, 0, 'carotte')).toBe(had);
  }, 20_000);

  it('l’étal avant l’ouverture montre ses légumes, la charrette ne vend que la saison', () => {
    const sim = at(toDesk(), TUESDAY, 6.9);
    standAtCounter(sim, 0, STALL);
    expect(aimOf(sim, 0)).toMatchObject({ action: 'browse', refusal: null });
    const items = windowView(content, sim.world, 0, SHOP)?.rows.map((row) => row.item) ?? [];
    expect(items).toEqual(place.shops[SHOP]?.sells.map((line) => line.item));
    // La vitrine montre toute l'année; la charrette, elle, ne vend que la saison (le printemps).
    const onSale = (item: string): boolean => {
      const line = place.shops[SHOP]?.sells.find((l) => l.item === item);
      return line !== undefined && isUnlocked({ content, world: sim.world }, line, 0);
    };
    expect(['radis', 'carotte', 'tomate', 'poireau'].map(onSale)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  }, 20_000);

  it('rien ne s’y achète pour se revendre plus cher ailleurs (CA-H06)', () => {
    const shops = Object.values(content.places).flatMap((p) => Object.values(p.shops));
    const best = (item: string): number =>
      Math.max(
        0,
        ...shops.map((shop) => {
          const line = shop.buys.find((buy) => 'item' in buy && buy.item === item);
          if (line === undefined || !('price' in line)) return 0;
          const need = (shop.dailyNeeds ?? [item]).includes(item) ? SHOP_TUNING.dailyNeedFactor : 1;
          const friend = Math.max(1, ...(shop.friendship ?? []).map((tier) => tier.factor));
          return line.price * need * friend * RULES.needs.betterPrices;
        }),
      );
    for (const id of [SHOP, 'kiosque-de-la-gare'])
      for (const line of place.shops[id]?.sells ?? [])
        expect(line.price, line.item).toBeGreaterThanOrEqual(best(line.item));
  });
});

describe('les heures du siège', () => {
  it('la porte, le carnet et Corbière disent la même heure de fermeture, en semaine et le samedi', () => {
    const door = place.map.doors?.['porte-siege'];
    if (door === undefined) throw new Error('porte du siège absente');
    const sim = throughArrival(content);
    const closing = (weekday: number): number => {
      sim.world.common.day = weekday;
      let last = 0;
      for (let minute = 0; minute < 1440; minute += 15) {
        sim.world.minutes = minute;
        if (doorRefusal(sim, 0, door) === null) last = minute + 15;
      }
      return last / 60;
    };
    // Jour 9: un mardi; jour 13: un samedi; jour 14: un dimanche.
    expect([closing(TUESDAY), closing(13), closing(14)]).toEqual([18, 12, 0]);
    const objectives = Object.values(place.quests)
      .flatMap((quest) => JSON.stringify(quest).match(/"objective":"[^"]*bureau 511[^"]*"/g) ?? [])
      .join();
    for (const text of [door.says ?? '', objectives]) {
      expect(text).toMatch(/8 h 30 à 18 h/);
      expect(text).toMatch(/samedi (de )?9 h à 12 h/);
    }
    const said = JSON.stringify(
      place.dialogues.find((d) => d.id === 'corbiere-premiere-visite')?.nodes,
    );
    expect(said).toMatch(/"passage-samedi":[^}]*avant midi/);
    expect(said).toMatch(/"passage-semaine":[^}]*avant dix-huit heures/);
    expect(said).toMatch(/"saturday"\]\}\],"next":"passage-samedi"/);
  });
});
