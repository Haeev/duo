// Contrôle du 28 décembre (BR03, BR04, BR05, BR12, BR14): l'étape du potager et la commande de
// radis se finissent toujours, quels que soient la saison, les plantes déjà en terre, les graines
// et l'argent qui restent, et depuis une partie de la 0.24.0.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { restoreWorld } from '../src/sauvegarde/sauvegarde';
import { calendarOf } from '../src/simulation/monde/calendrier';
import { createSim, type Sim } from '../src/simulation/noyau/pas';
import { journal } from '../src/simulation/quetes/lecture';
import { countHeld } from '../src/simulation/regles/conditions';
import { giveItem } from '../src/simulation/sac/actions';
import { MEMBERS } from './aides';
import { contextOf, wait } from './aides-l3';
import { CELLS, hold, workCell } from './aides-potager';
import {
  ACT_1,
  ACT_2,
  aubruneAt,
  aubruneContent,
  openStep,
  passed,
  readScenes,
  talk,
} from './aides-suites-aubrune';

const content = aubruneContent();
const FIRST_DAY = { spring: 2, summer: 16, autumn: 30, winter: 44 } as const;
type Season = keyof typeof FIRST_DAY;
const stepsOf = (quest: string): string[] =>
  content.places.aubrune?.quests[quest]?.chapters.flatMap((c) => c.steps.map((s) => s.id)) ?? [];

type Field = NonNullable<Sim['world']['places'][string]>['objects'][string]['field'];
function field(sim: Sim): NonNullable<Field> {
  const object = sim.world.places.aubrune?.objects.potager;
  if (object === undefined) throw new Error('potager');
  return (object.field ??= { cells: [], work: null } as unknown as NonNullable<Field>);
}

/** Des plantes qui repoussent tiennent ces cases (rien ne les arrache). */
function perennials(sim: Sim, count: number, crop = 'tomate'): void {
  const cells = field(sim).cells;
  while (cells.length < 24) cells.push(null);
  for (const [column, row] of CELLS.slice(0, count))
    cells[row * 6 + column] = {
      crop,
      growth: 1,
      watered: false,
      days: 0,
      wet: 0,
      day: sim.world.common.day,
    };
}

function gardening(season: Season): Sim {
  const steps = stepsOf(ACT_1);
  const sim = aubruneAt(content, { [ACT_1]: steps.slice(0, steps.indexOf('potager')) });
  sim.world.common.day = FIRST_DAY[season];
  expect(calendarOf(content, sim.world.common.day).season).toBe(season);
  openStep(sim, 'aubrune.acte1.potager');
  sim.world.common.day += 1;
  for (const p of sim.world.players) p.money = 0;
  return sim;
}

const SEEDS = ['graines-radis', 'graines-carotte', 'graines-poireau'];

/** Sans un sou: chaque matin on demande à Odette, puis on sème tout ce qu'on a. Rend les jours. */
function garden(sim: Sim, limit = 6): number {
  const empty = (): (readonly [number, number])[] =>
    CELLS.filter(([c, r]) => (field(sim).cells[r * 6 + c]?.crop ?? null) === null);
  for (let day = 0; day < limit; day++) {
    if (passed(sim, ACT_1).includes('potager')) return day;
    sim.world.minutes = 600;
    talk(sim, 0, 'odette');
    for (const seed of SEEDS) {
      let left = countHeld(sim.world.players[0], seed);
      sim.world.players[0].toolbar.forEach((s, i, slots) => {
        if (s?.item === seed) slots[i] = null;
      });
      for (const [c, r] of empty()) {
        if (left === 0) break;
        hold(sim, 'beche');
        workCell(sim, c, r, 2);
        hold(sim, seed, 1);
        workCell(sim, c, r, 1);
        left -= 1;
      }
    }
    wait(sim, 0.4);
    if (passed(sim, ACT_1).includes('potager')) return day + 1;
    sim.world.common.day += 1;
    wait(sim, 0.2);
  }
  throw new Error('impasse au potager');
}

describe('l’étape du potager n’a pas d’impasse', () => {
  for (const season of ['spring', 'summer', 'autumn', 'winter'] as const)
    it(`${season}: sans graine ni argent, Odette suffit en deux jours`, () => {
      expect(garden(gardening(season))).toBeLessThanOrEqual(2);
    });

  for (const count of [1, 5, 6])
    it(`${String(count)} plant(s) de tomate déjà en terre: l’étape passe`, () => {
      const sim = gardening('spring');
      perennials(sim, count);
      expect(garden(sim)).toBeLessThanOrEqual(2);
    });

  it('capucines au potager, en hiver: l’étape passe encore', () => {
    const sim = gardening('winter');
    perennials(sim, 3, 'capucine');
    expect(garden(sim)).toBe(1);
  });

  it('Odette ne redonne qu’une fois par jour, et rien tant qu’il reste des graines', () => {
    const sim = gardening('spring');
    talk(sim, 0, 'odette');
    expect(countHeld(sim.world.players[0], 'graines-radis')).toBe(3);
    talk(sim, 0, 'odette');
    sim.world.players[0].toolbar.fill(null);
    talk(sim, 0, 'odette');
    talk(sim, 1, 'odette');
    const held = sim.world.players.map((p) => countHeld(p, 'graines-radis'));
    expect(held).toEqual([0, 0]);
    // Le lendemain, une graine en poche suffit à ne rien recevoir; vide, on en reçoit.
    sim.world.common.day += 1;
    giveItem(contextOf(sim), 0, 'graines-radis', 1);
    talk(sim, 0, 'odette');
    expect(countHeld(sim.world.players[0], 'graines-radis')).toBe(1);
    sim.world.players[0].toolbar.fill(null);
    talk(sim, 0, 'odette');
    expect(countHeld(sim.world.players[0], 'graines-radis')).toBe(3);
    // Rien à y gagner: aucun commerce ne rachète une graine.
    const bought = Object.values(content.places.aubrune?.shops ?? {}).flatMap((s) =>
      s.buys.map((b) => ('item' in b ? b.item : b.family)),
    );
    expect(bought.filter((id) => id === 'seed' || SEEDS.includes(id))).toEqual([]);
  });

  for (const [season, seed] of [
    ['spring', 'graines-radis'],
    ['summer', 'graines-carotte'],
    ['autumn', 'graines-radis'],
    ['winter', 'graines-poireau'],
  ] as const)
    it(`${season}: les six premières graines d’Odette se sèment ce jour-là`, () => {
      const steps = stepsOf(ACT_1);
      const sim = aubruneAt(content, { [ACT_1]: steps.slice(0, steps.indexOf('graines')) });
      sim.world.common.day = FIRST_DAY[season];
      openStep(sim, 'aubrune.acte1.graines');
      talk(sim, 0, 'odette', 'prendre');
      expect(countHeld(sim.world.players[0], seed)).toBe(6);
      expect(passed(sim, ACT_1)).toContain('graines');
      const [[column, row]] = CELLS;
      hold(sim, 'beche');
      workCell(sim, column, row, 2);
      hold(sim, seed, 1);
      workCell(sim, column, row, 1);
      expect(field(sim).cells[row * 6 + column]?.crop).toBe(seed.replace('graines-', ''));
    });

  it('trois radis récoltés avant de semer les trois derniers: un retard, pas une impasse', () => {
    const sim = gardening('spring');
    // Les trois premiers sont mangés, leurs cases sont vides; trois graines restent en poche.
    giveItem(contextOf(sim), 0, 'graines-radis', 3);
    expect(garden(sim)).toBeLessThanOrEqual(2);
  });

  for (const planted of [0, 1, 6])
    it(`une partie 0.24.0 arrêtée au potager, ${String(planted)} tomate(s) en terre`, () => {
      const path = new URL(
        './donnees/sauvegardes-0.24.0/acte-1-graines-recues.json',
        import.meta.url,
      );
      const data = JSON.parse(readFileSync(fileURLToPath(path), 'utf8')) as unknown;
      const restored = restoreWorld(content, { dataSchema: 2, data }, MEMBERS);
      if (!restored.ok) throw new Error(restored.reason);
      const sim = createSim(content, restored.world);
      perennials(sim, planted);
      wait(sim, 0.5);
      readScenes(sim);
      expect(garden(sim)).toBeLessThanOrEqual(2);
      expect(passed(sim, ACT_1)).toContain('potager');
    });
});

describe('la commande n’attend jamais une saison', () => {
  function order(day: number): Sim {
    const done = stepsOf(ACT_2);
    const sim = aubruneAt(content, {
      [ACT_2]: done.slice(0, done.indexOf('commande-jardin')),
    });
    sim.world.common.day = day;
    openStep(sim, 'aubrune.acte2.commande-jardin');
    giveItem(contextOf(sim), 0, 'oeuf', 4);
    giveItem(contextOf(sim), 0, 'pomme', 4);
    return sim;
  }

  for (const season of ['summer', 'winter'] as const)
    it(`${season}: quatre pommes tout de suite`, () => {
      const sim = order(FIRST_DAY[season]);
      talk(sim, 0, 'firmin');
      expect(passed(sim, ACT_2)).toContain('commande-jardin');
      expect(countHeld(sim.world.players[0], 'pomme')).toBe(0);
    });

  it('au printemps: les pommes ne comptent qu’après deux jours, les radis d’abord', () => {
    const sim = order(3);
    talk(sim, 0, 'firmin');
    expect(passed(sim, ACT_2)).not.toContain('commande-jardin');
    expect(countHeld(sim.world.players[0], 'pomme')).toBe(4);
    sim.world.common.day += 2;
    giveItem(contextOf(sim), 0, 'radis', 4);
    talk(sim, 0, 'firmin');
    expect(passed(sim, ACT_2)).toContain('commande-jardin');
    expect(countHeld(sim.world.players[0], 'pomme')).toBe(4);
    expect(countHeld(sim.world.players[0], 'radis')).toBe(0);
  });

  it('printemps, potager plein de vivaces: quatre pommes, deux jours plus tard, suffisent', () => {
    const sim = order(3);
    perennials(sim, 6);
    // Firmin prend les œufs, dit une fois pourquoi les pommes attendent, puis ce qui reste.
    expect(talk(sim, 0, 'firmin')[0]).toBe('firmin-oeufs-merci#a1');
    expect(talk(sim, 0, 'firmin')[0]).toBe('firmin-pommes-trop-tot#n1');
    expect(talk(sim, 0, 'firmin')[0]).toBe('firmin-commande-legumes#n1');
    expect(countHeld(sim.world.players[0], 'pomme')).toBe(4);
    sim.world.common.day += 2;
    talk(sim, 0, 'firmin');
    expect(passed(sim, ACT_2)).toContain('commande-jardin');
    expect(countHeld(sim.world.players[0], 'pomme')).toBe(0);
  });

  it('les radis remis sans les œufs: Firmin ne réclame plus que les œufs', () => {
    const sim = order(3);
    const asked = (): string | undefined =>
      journal(sim.world, sim.content, 1)
        .find((q) => q.quest === ACT_2)
        ?.steps.find((s) => s.id === 'commande-jardin')?.objective;
    expect(asked()).toMatch(/quatre œufs, et quatre radis/);
    for (const slots of sim.world.players.map((p) => p.toolbar))
      slots.forEach((s, i) => {
        if (s?.item === 'oeuf' || s?.item === 'pomme') slots[i] = null;
      });
    giveItem(contextOf(sim), 0, 'radis', 4);
    expect(talk(sim, 0, 'firmin')).toContain('firmin-radis-merci#a1');
    expect(passed(sim, ACT_2)).not.toContain('commande-jardin');
    expect(asked()).toMatch(/que quatre œufs/);
    expect(asked()).not.toMatch(/radis|pommes/);
    for (const p of [0, 1] as const)
      expect(talk(sim, p, 'firmin')[0]).toBe('firmin-commande-oeufs#n1');
    // Qui apporte les œufs entend qu'ils sont pris, jamais qu'il en manque (BT01).
    giveItem(contextOf(sim), 1, 'oeuf', 4);
    expect(talk(sim, 1, 'firmin')[0]).toBe('firmin-oeufs-merci#a1');
    expect(countHeld(sim.world.players[1], 'oeuf')).toBe(0);
    expect(passed(sim, ACT_2)).toContain('commande-jardin');
    // Une fois faite, l'étape se dit sans redemander ni radis ni pommes (BU07).
    const step = content.places.aubrune?.quests[ACT_2]?.chapters
      .flatMap((c) => c.steps)
      .find((s) => s.id === 'commande-jardin');
    expect(step?.doneText).toBe('La commande du jardin est livrée à Firmin.');
  });

  it('les œufs d’abord, par J2, puis les radis par J1: chaque remise est prise et dite (BU01)', () => {
    const sim = order(3);
    for (const slots of sim.world.players.map((p) => p.toolbar))
      slots.forEach((s, i) => {
        if (s?.item === 'oeuf' || s?.item === 'pomme') slots[i] = null;
      });
    const asked = (): string | undefined =>
      journal(sim.world, sim.content, 0)
        .find((q) => q.quest === ACT_2)
        ?.steps.find((s) => s.id === 'commande-jardin')?.objective;
    giveItem(contextOf(sim), 1, 'oeuf', 4);
    expect(talk(sim, 1, 'firmin')[0]).toBe('firmin-oeufs-merci#a1');
    expect(countHeld(sim.world.players[1], 'oeuf')).toBe(0);
    expect(passed(sim, ACT_2)).not.toContain('commande-jardin');
    expect(asked()).toMatch(/les œufs sont cochés, il reste quatre radis/);
    for (const p of [0, 1] as const)
      expect(talk(sim, p, 'firmin')[0]).toBe('firmin-commande-legumes#n1');
    giveItem(contextOf(sim), 0, 'radis', 4);
    expect(talk(sim, 0, 'firmin')).toEqual(['firmin-radis-merci#a1']);
    expect(passed(sim, ACT_2)).toContain('commande-jardin');
  });

  it('tout ensemble: une seule conversation suffit', () => {
    const sim = order(3);
    giveItem(contextOf(sim), 0, 'radis', 4);
    expect(talk(sim, 0, 'firmin')).toEqual(['firmin-radis-merci#a1', 'firmin-radis-merci#a2']);
    expect(passed(sim, ACT_2)).toContain('commande-jardin');
  });

  it('les pommes s’achètent chez Odette en toute saison, sans condition', () => {
    const line = content.places.aubrune?.shops['epicerie-ferrand']?.sells.find(
      (l) => l.item === 'pomme',
    );
    expect(line).toBeDefined();
    expect(line?.unlock).toBeUndefined();
  });
});
