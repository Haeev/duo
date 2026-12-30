// Les heures de la Gare d'Hautefonte, telles que les données livrées les donnent: la porte de la
// brasserie, la marchande des quatre-saisons et son étal, les feux de nuit, les avis à lire.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content, PlaceContent } from '../src/donnees/charger';
import { isShopOpen } from '../src/simulation/habitants/lecture';
import { passages } from '../src/simulation/rue/lecture';
import { doorRefusal } from '../src/simulation/lieux/index';
import { isObjectPresent } from '../src/simulation/lieux/presents';
import type { Sim } from '../src/simulation/noyau/pas';
import { HAUTEFONTE, openHautefonte, resumed, throughArrival } from './aides-hautefonte';
import { wait } from './aides-l3';
import { chargerContexte } from '../outils/lieu/source';

/** Jour 1: un lundi. */
const [TUESDAY, SATURDAY, SUNDAY] = [9, 13, 14];

let content: Content;
let place: PlaceContent;
let sim: Sim;

beforeAll(async () => {
  content = await openHautefonte();
  const found = content.places[HAUTEFONTE];
  if (found === undefined) throw new Error('lieu absent');
  place = found;
  sim = resumed(throughArrival(content));
}, 60_000);

function set(day: number, hour: number): void {
  sim.world.common.day = day;
  sim.world.minutes = hour * 60;
}
/** Les meubles de la carte présents à cette heure, parmi `ids`. */
function present(day: number, hour: number, ids: readonly string[]): string[] {
  set(day, hour);
  return ids.filter((id) => {
    const object = place.map.objects.find((o) => o.id === id);
    if (object === undefined) throw new Error(`meuble absent de la carte: ${id}`);
    return isObjectPresent({ content, world: sim.world }, object);
  });
}

describe('la brasserie ferme à 23 h', () => {
  it('sa porte s’ouvre de 7 h à 23 h, pour les deux joueurs, et dit ses heures', () => {
    const door = place.map.doors?.['porte-brasserie'];
    if (door === undefined) throw new Error('porte de la brasserie absente');
    for (const [hour, refusal] of [
      [6.9, 'door-locked'],
      [7.1, null],
      [22.9, null],
      [23.1, 'door-locked'],
      [3, 'door-locked'],
    ] as const) {
      set(TUESDAY, hour);
      for (const player of [0, 1] as const)
        expect(doorRefusal(sim, player, door), `${String(hour)} h`).toBe(refusal);
    }
    expect(door.says).toContain('7 h à 23 h');
  });

  it('personne n’y va quand elle est fermée: la foule tombe à zéro de 23 h à 7 h', () => {
    const crowd = chargerContexte(HAUTEFONTE).foule as {
      zones: { brasserie: { keys: { minute: number; density: number }[] } };
      terraces: { opens: number; closes: number };
    };
    const { keys } = crowd.zones.brasserie;
    for (const { minute, density } of keys)
      if (minute <= 420 || minute >= 1380) expect(density, String(minute)).toBe(0);
    expect(keys[0]?.minute).toBe(0);
    expect(keys.at(-1)?.minute).toBe(1380);
    expect([crowd.terraces.opens, crowd.terraces.closes]).toEqual([420, 1380]);
  });
});

describe('la marchande des quatre-saisons', () => {
  it('vend de 7 h à 19 h', () => {
    const open = [6.9, 7.1, 15, 18.9, 19.1].map((hour) => {
      set(TUESDAY, hour);
      // Une reprise pose chacun à son poste du moment.
      const now = resumed(sim);
      wait(now, 0.5);
      return isShopOpen(now, 'quatre-saisons');
    });
    expect(open).toEqual([false, true, true, true, false]);
    // La vente suit la marchande (une demi-heure de marche avant 7 h); la vitrine dit les heures de la fiche.
    expect(place.shops['quatre-saisons']?.hours).toEqual({ from: 420, to: 1140 });
  });

  it('partie à 6 h 28 de chez elle, elle ouvre à 7 h, sans reprise de sauvegarde', () => {
    set(TUESDAY, 6.45);
    const live = resumed(sim);
    while (live.world.minutes < 410) wait(live, 0.5);
    expect(isShopOpen(live, 'quatre-saisons')).toBe(false);
    while (live.world.minutes < 423) wait(live, 0.5);
    expect(live.world.minutes).toBeLessThan(425);
    expect(isShopOpen(live, 'quatre-saisons')).toBe(true);
  });

  it('son étal est garni ou bâché, jamais les deux, jamais aucun', () => {
    const [full, folded] = ['ville-etal-marchande', 'ville-nuit-etal-marchande'];
    for (let hour = 0; hour < 24; hour += 0.25) {
      const garni = hour >= 6.25 && hour < 19;
      expect(present(TUESDAY, hour, [full, folded]), `${String(hour)} h`).toEqual([
        garni ? full : folded,
      ]);
    }
  });
});

describe('ce que la rue rentre et sort', () => {
  it('l’étal des invendus attend la sortie des bureaux: pas le samedi, pas le dimanche', () => {
    const stall = ['ville-compagnie-etal-soir', 'ville-compagnie-ardoise-soir'];
    expect(present(TUESDAY, 16, stall)).toEqual(stall);
    expect(present(TUESDAY, 19.5, stall)).toEqual([]);
    expect(present(SATURDAY, 16, stall)).toEqual([]);
    expect(present(SUNDAY, 16, stall)).toEqual([]);
  });

  it('le marché du terre-plein ferme à 13 h le dimanche; le cireur se repose', () => {
    const [stall, folded] = ['ville-marche-etal-1', 'ville-nuit-marche-etal-1'];
    for (const day of [TUESDAY, SATURDAY, SUNDAY])
      for (let hour = 0; hour < 24; hour += 0.5) {
        const open = hour >= 7 && hour < (day === SUNDAY ? 13 : 19);
        expect(present(day, hour, [stall, folded]), `${String(day)}, ${String(hour)} h`).toEqual([
          open ? stall : folded,
        ]);
      }
    expect(present(SATURDAY, 10, ['ville-buffet-cireur'])).toHaveLength(1);
    expect(present(SUNDAY, 10, ['ville-buffet-cireur'])).toEqual([]);
  });

  it('l’ardoise et la table de presse rentrent avec Nanou: 21 h, et 13 h le dimanche', () => {
    const hers = ['ville-kiosque-ardoise', 'depot-presse-lampisterie'];
    expect(present(TUESDAY, 20.9, hers)).toEqual(hers);
    expect(present(TUESDAY, 21.1, hers)).toEqual([]);
    expect(present(SUNDAY, 12.9, hers)).toEqual(hers);
    expect(present(SUNDAY, 13.1, hers)).toEqual([]);
  });

  it('au parvis, les tourtes le jour, le feu des porteurs le soir, à la même place', () => {
    const spot = ['ville-gateaux-parvis', 'ville-feu-parvis'];
    expect(present(TUESDAY, 12, spot)).toEqual(['ville-gateaux-parvis']);
    expect(present(TUESDAY, 21, spot)).toEqual(['ville-feu-parvis']);
    expect(present(TUESDAY, 2, spot)).toEqual([]);
  });

  it('sur toute la carte, aucun étal ne donne à manger sans vendeur, hors les fruits tachés du primeur', () => {
    const food = (item: string): boolean => content.items[item]?.food !== null;
    const free = place.map.objects.filter((o) =>
      content.props[o.type]?.bricks.some(
        (b) =>
          (b.brick === 'gather' && food(b.gives.item)) ||
          (b.brick === 'harvest' &&
            content.resources[b.resource]?.loot.some(({ item }) => food(item))),
      ),
    );
    // Voulu: ce que le primeur ne peut plus vendre, un seul par jour et pour les deux joueurs.
    expect(free.map((o) => o.id)).toEqual(['primeur-lampisterie-taches']);
  });

  it('hors des heures de son commerce, un étal est rentré, sauf le mobilier qui reste dehors', () => {
    // Scellés ou trop lourds: ils ferment sans bouger. Tout autre étal se rentre.
    const stays = [
      'etal-lampisterie',
      'cafe-lampisterie-table-1',
      'cafe-lampisterie-table-2',
      'ville-cafe-lampisterie-comptoir',
    ];
    const stalls = place.map.objects.flatMap((o) => {
      const shop = content.props[o.type]?.bricks.find((b) => b.brick === 'shop')?.shop;
      const hours = shop === undefined ? undefined : place.shops[shop]?.hours;
      return hours === undefined || stays.includes(o.id) ? [] : [{ id: o.id, hours }];
    });
    expect(stalls.map(({ id }) => id).sort()).toEqual([
      'depot-pain-lampisterie',
      'depot-presse-lampisterie',
      'ville-boulangerie-terminus',
      'ville-buvette-quai-9',
      'ville-gateaux-parvis',
      'ville-lamp-tourtes-soir',
    ]);
    const out: string[] = [];
    for (const { id, hours } of stalls)
      for (let minute = 0; minute < 1440; minute += 30) {
        // Un quart d'heure pour installer.
        if (minute >= hours.from - 15 && minute < hours.to) continue;
        if (present(TUESDAY, minute / 60, [id]).length > 0)
          out.push(`${id} à ${String(minute / 60)} h`);
      }
    // La buvette fait la pause: rien au quai 9 à midi.
    expect(present(TUESDAY, 12, ['ville-buvette-quai-9'])).toEqual([]);
    expect(out).toEqual([]);
  });

  it.each([
    ['lampisterie-quinquet', 'lampiste', [8.9], [9.2, 18.9, 19.6], [19.9]],
    ['cafe-de-la-lampisterie', 'cafetiere', [6.9], [7.2, 12, 23.5, 0.5], [1.2, 4]],
    ['boulangerie-du-terminus', 'boulanger', [6.4], [6.7, 12, 18.9, 19.9], [20.2]],
    ['marche-du-terre-plein', 'maraicher', [6.9], [7.2, 12.9, 13.2, 18.9], [19.2]],
    ['tourtes-de-paulette', 'tourtiere', [10.9], [11.2, 18.1, 19.2, 20.2, 22.9], [18.7, 23.2]],
    ['buvette-du-quai-9', 'buvetier', [4.9], [5.2, 9.9, 17.2, 19.9], [12, 20.2]],
  ])(
    '%s: ouvert quand on y trouve son commerçant, fermé sinon',
    (shop, keeper, before, open, after) => {
      const at = (hour: number): Sim => {
        set(TUESDAY, hour);
        const now = resumed(sim);
        wait(now, 0.5);
        return now;
      };
      expect(place.shops[shop]?.keeper).toBe(keeper);
      for (const hour of [...before, ...after])
        expect(isShopOpen(at(hour), shop), `${String(hour)} h`).toBe(false);
      for (const hour of open) {
        const now = at(hour);
        expect(isShopOpen(now, shop), `${String(hour)} h`).toBe(true);
        // Un étal de ce commerce est là, à portée de qui le tient.
        const body = now.world.places[HAUTEFONTE]?.villagers[keeper]?.body;
        const near = place.map.objects.filter(
          (o) =>
            content.props[o.type]?.bricks.some(
              (b) => (b.brick === 'shop' || b.brick === 'browse') && b.shop === shop,
            ) &&
            isObjectPresent({ content, world: now.world }, o) &&
            Math.hypot(o.x - (body?.x ?? 0), o.y - (body?.y ?? 0)) < 2,
        );
        expect(near, `${String(hour)} h, étal de ${shop}`).toHaveLength(1);
      }
    },
  );

  // Reprise à 18 h 54: elle est posée à son poste. Le trajet à pied: `tests/longues/soir-hautefonte.longue.ts`.
  it('Paulette ouvre son étal du soir à 19 h', () => {
    set(TUESDAY, 18.9);
    const live = resumed(sim);
    while (live.world.minutes < 1146) wait(live, 0.5);
    expect(isShopOpen(live, 'tourtes-de-paulette')).toBe(true);
    const body = live.world.places[HAUTEFONTE]?.villagers.tourtiere?.body;
    expect(Math.hypot((body?.x ?? 0) - 127.5, (body?.y ?? 0) - 408.6)).toBeLessThan(0.5);
  });

  it('la nuit, trois feux sur dix ont quelqu’un, et l’on s’y réchauffe', () => {
    set(TUESDAY, 22.5);
    const now = resumed(sim);
    wait(now, 0.5);
    const villagers = now.world.places[HAUTEFONTE]?.villagers ?? {};
    for (const [id, fire] of [
      ['porteur-de-nuit', 'ville-feu-parvis'],
      ['veilleur-du-marche', 'ville-feu-marche'],
      ['cheminote-de-nuit', 'ville-feu-cite'],
    ] as const) {
      const at = place.map.objects.find((o) => o.id === fire);
      const body = villagers[id]?.body;
      expect(
        Math.hypot((body?.x ?? 0) - (at?.x ?? 0), (body?.y ?? 0) - (at?.y ?? 0)),
        id,
      ).toBeLessThan(1.7);
    }
    expect(content.props.brasero?.bricks.map((b) => b.brick)).toEqual(['relieve']);
  });

  // La soirée entière, d'une traite et à pied: `tests/longues/soir-hautefonte.longue.ts`.
  it('le feu de la Lampisterie et celui du marché ne brûlent que si Honoré est là', () => {
    const alone: string[] = [];
    const seen = { 'feu-veilleur-lampisterie': 0, 'ville-feu-marche': 0 };
    // Il allume rue de la Lampisterie; il l'étouffe et s'en va; il arrive au marché.
    for (const [from, to] of [
      [1136, 1144],
      [1266, 1274],
      [1311, 1319],
    ] as const) {
      set(TUESDAY, from / 60);
      const live = resumed(sim);
      while (live.world.minutes < to) {
        wait(live, 1);
        const body = live.world.places[HAUTEFONTE]?.villagers['veilleur-du-marche']?.body;
        for (const id of ['feu-veilleur-lampisterie', 'ville-feu-marche'] as const) {
          const fire = place.map.objects.find((o) => o.id === id);
          if (fire === undefined) throw new Error(`feu absent: ${id}`);
          if (!isObjectPresent({ content, world: live.world }, fire)) continue;
          seen[id]++;
          if (Math.hypot((body?.x ?? 0) - fire.x, (body?.y ?? 0) - fire.y) > 1.7)
            alone.push(`${id} à ${live.world.minutes.toFixed(0)}`);
        }
      }
    }
    // Il dort de 5 h à 18 h 20, et marche de 21 h 10 à 21 h 49 (mesuré par l'essai long): rien ne brûle.
    for (const [from, to] of [
      [300, 1100],
      [1271, 1309],
    ] as const)
      for (let minute = from; minute < to; minute++)
        for (const id of present(TUESDAY, minute / 60, Object.keys(seen)))
          alone.push(`${id} à ${String(minute)}, sans lui`);
    expect(alone).toEqual([]);
    expect(seen['feu-veilleur-lampisterie']).toBeGreaterThan(10);
    expect(seen['ville-feu-marche']).toBeGreaterThan(5);
  });

  it('les bancs du quai 9 n’annoncent que des rames qui viennent', () => {
    const wait9 = content.props['banc-de-quai']?.bricks.find((b) => b.brick === 'wait');
    if (wait9?.brick !== 'wait') throw new Error('brique');
    const stops = Object.values(content.time.events[HAUTEFONTE] ?? {})
      .filter((e) => e.train?.stop.point === 'quai-9')
      .map((e) => e.hours.from)
      .sort((a, b) => a - b);
    expect(passages(wait9)).toEqual(stops);
  });

  it('les cagettes et les ardoises des boutiques se rentrent à 19 h', () => {
    const goods = place.map.objects.filter((o) =>
      /^ville-(compagnie|terminus|voyageurs|horloge|aiguilleurs|lampisterie)(-s)?-(caisse|ardoise)-\d/.test(
        o.id,
      ),
    );
    expect(goods.length).toBeGreaterThan(8);
    const ids = goods.map((o) => o.id);
    expect(present(TUESDAY, 12, ids)).toEqual(ids);
    expect(present(TUESDAY, 3, ids)).toEqual([]);
  });

  it('l’avis du terre-plein ouvre toujours sur l’heure des dernières rames, celle de la ligne', () => {
    const stop = place.map.objects.find((o) => o.id === 'arret-tp-avis');
    const read = content.props[stop?.type ?? '']?.bricks.find((b) => b.brick === 'read');
    expect(read?.brick === 'read' && read.texts.length).toBeGreaterThan(3);
    const line = (file: string): number => {
      const url = new URL(`../donnees-src/lieux/hautefonte/tramway/${file}.json`, import.meta.url);
      const timetable = /"to": (\d+),\s*"every": \d+,\s*"extra": \[([\d, ]*)\]/g;
      const hours = [...readFileSync(url, 'utf8').matchAll(timetable)].flatMap(
        ([, to = '', extra = '']) => [to, ...extra.split(',')].map(Number),
      );
      return Math.max(...hours);
    };
    const said = (minutes: number): string =>
      `${String(Math.floor(minutes / 60))} h${minutes % 60 === 0 ? '' : ` ${String(minutes % 60)}`}`;
    const head = `Dernière Ceinture: ${said(line('ceinture'))}. Dernière Rapide: ${said(line('rapide'))}.`;
    if (read?.brick === 'read') for (const text of read.texts) expect(text).toContain(head);
  });

  it('les avis du dortoir et la liste des objets trouvés se lisent', () => {
    const text = (id: string): string => {
      const type = place.map.objects.find((o) => o.id === id)?.type ?? '';
      const read = content.props[type]?.bricks.find((b) => b.brick === 'read');
      return read === undefined ? '' : read.texts.join(' ');
    };
    for (const id of ['ville-dortoir-parvis', 'ville-dortoir-avis'])
      expect(text(id), id).toMatch(/14, rue de la Lampisterie.*gratuit/);
    expect(text('ville-objets-trouves-liste')).toContain('parapluie vert');
  });
});
