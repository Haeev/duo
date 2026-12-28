// Audit du 28 décembre, C09, C38 et C39: le duo reçoit ses arrosoirs, la commande de radis s'annonce
// et se livre, potager arrosé ou non; une sauvegarde de la 0.24.0 y arrive aussi.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { WorldState } from '../src/etat/monde';
import { DATA_SCHEMA } from '../src/etat/monde';
import { restoreWorld } from '../src/sauvegarde/sauvegarde';
import { fieldView } from '../src/simulation/cultures/potager';
import { skipToMorning } from '../src/simulation/noyau/horloge';
import { createSim, type Sim } from '../src/simulation/noyau/pas';
import { countHeld } from '../src/simulation/regles/conditions';
import { giveItem } from '../src/simulation/sac/actions';
import { MEMBERS } from './aides';
import { CELLS, hold, workCell } from './aides-potager';
import { contextOf, wait } from './aides-l3';
import {
  ACT_1,
  ACT_2,
  ACT_3,
  aubruneAt,
  aubruneContent,
  moveTo,
  openStep,
  passed,
  readScenes,
  talk,
} from './aides-suites-aubrune';

const content = aubruneContent();
const CANS = ['arrosoir', 'arrosoir-cuivre'];

function load(name: string): Sim {
  const path = fileURLToPath(new URL(`./donnees/sauvegardes-0.24.0/${name}.json`, import.meta.url));
  const data = JSON.parse(readFileSync(path, 'utf8')) as unknown;
  const restored = restoreWorld(content, { dataSchema: DATA_SCHEMA, data }, MEMBERS);
  if (!restored.ok) throw new Error(`${name}: ${restored.reason}`);
  return createSim(content, restored.world);
}

const cansOf = (world: WorldState): number[] =>
  world.players.map((p) => CANS.reduce((n, item) => n + countHeld(p, item), 0));

function sowSix(sim: Sim): void {
  for (const [c, r] of CELLS) {
    hold(sim, 'beche');
    workCell(sim, c, r, 2);
    hold(sim, 'graines-radis', 1);
    workCell(sim, c, r, 1);
  }
}

function water(sim: Sim): void {
  hold(sim, 'arrosoir');
  for (const [c, r] of CELLS)
    if (fieldView(sim, 'potager')?.some((p) => p.thirsty)) workCell(sim, c, r, 1);
}

/** Dort jusqu'à maturité; rend le nombre de nuits. */
function ripen(sim: Sim, watered: boolean): number {
  let nights = 0;
  while (!(fieldView(sim, 'potager') ?? []).every((p) => p.state === 'ripe') && nights < 8) {
    if (watered) water(sim);
    skipToMorning(contextOf(sim));
    sim.world.common.weather = 'clear';
    wait(sim, 0.2);
    nights += 1;
  }
  return nights;
}

function reap(sim: Sim): void {
  const me = sim.world.players[0];
  me.toolbar[0] = null;
  me.selected = 0;
  for (const [c, r] of CELLS) workCell(sim, c, r, 1);
}

function deliver(sim: Sim): void {
  giveItem(contextOf(sim), 0, 'oeuf', 4);
  sim.world.minutes = 600;
  talk(sim, 0, 'firmin');
}

describe('l’arrosoir', () => {
  it('attend les deux joueurs au jardin débroussaillé: un chacun, une seule fois', () => {
    const steps = content.places.aubrune?.quests[ACT_1]?.chapters[0]?.steps.map((s) => s.id) ?? [];
    const sim = aubruneAt(content, { [ACT_1]: steps.slice(0, steps.indexOf('potager')) });
    openStep(sim, 'aubrune.acte1.potager');
    moveTo(sim, 1, 'jd');
    wait(sim, 0.5);
    expect(sim.world.common.story?.scene?.id).toBe('les-arrosoirs-d-emile');
    readScenes(sim);
    expect(cansOf(sim.world)).toEqual([1, 1]);
    wait(sim, 3);
    expect(cansOf(sim.world)).toEqual([1, 1]);
  });

  it('se rachète à la forge, comme la hache et la bêche', () => {
    const sells = content.places.aubrune?.shops['forge-cazals']?.sells ?? [];
    const price = (item: string): number | undefined => sells.find((l) => l.item === item)?.price;
    expect(price('arrosoir')).toBe(price('beche'));
  });

  it('chaque outil que le potager demande, et chaque outil à améliorer, a une source', () => {
    const text = JSON.stringify([
      Object.values(content.places.aubrune?.scenes ?? {}),
      Object.values(content.places.aubrune?.quests ?? {}),
      content.places.aubrune?.dialogues,
    ]);
    const sold = Object.values(content.places.aubrune?.shops ?? {}).flatMap((s) =>
      s.sells.map((l) => l.item),
    );
    const given = (item: string): boolean =>
      text.includes(`{"type":"give_item","item":"${item}"`) || sold.includes(item);
    const wanted = Object.values(content.plans).flatMap((p) =>
      p.makes.kind === 'upgrade' ? [p.makes.from] : [],
    );
    expect(wanted).toContain('arrosoir');
    expect(['beche', 'arrosoir', ...wanted].filter((item) => !given(item))).toEqual([]);
  });
});

describe('la commande de radis', () => {
  it('l’acte 1 fait semer les six graines et dit combien de temps elles demandent', () => {
    const step = content.places.aubrune?.quests[ACT_1]?.chapters[0]?.steps.find(
      (s) => s.id === 'potager',
    );
    expect(step?.done).toEqual([{ type: 'sown', objects: ['potager'], count: 6 }]);
    expect(step?.objective).toMatch(/six cases.*quatre jours/);
  });

  for (const watered of [false, true])
    it(`potager ${watered ? 'arrosé chaque jour' : 'jamais arrosé'}: récoltée et livrée`, () => {
      const steps = content.places.aubrune?.quests[ACT_2]?.chapters.flatMap((c) =>
        c.steps.map((s) => s.id),
      );
      const sim = aubruneAt(content, { [ACT_2]: (steps ?? []).slice(0, 3) });
      openStep(sim, 'aubrune.acte2.commande-jardin');
      sim.world.common.weather = 'clear';
      sowSix(sim);
      expect(fieldView(sim, 'potager')).toHaveLength(6);
      expect(ripen(sim, watered)).toBe(watered ? 2 : 4);
      reap(sim);
      const me = sim.world.players[0];
      if (watered) expect(countHeld(me, 'radis')).toBe(0);
      const before = countHeld(me, 'radis') + countHeld(me, 'radis-croquant');
      expect(before).toBeGreaterThanOrEqual(4);
      deliver(sim);
      expect(passed(sim, ACT_2)).toContain('commande-jardin');
      expect(countHeld(me, 'radis') + countHeld(me, 'radis-croquant')).toBe(before - 4);
    });

  it('les radis simples partent d’abord, les croquants complètent; la soupe d’Odette aussi', () => {
    const soup = 'la-guerre-de-la-soupe';
    const steps =
      content.places.aubrune?.quests[soup]?.chapters.flatMap((c) => c.steps.map((s) => s.id)) ?? [];
    const sim = aubruneAt(content, { [soup]: steps.slice(0, steps.indexOf('radis')) });
    openStep(sim, 'aubrune.soupe.radis');
    giveItem(contextOf(sim), 0, 'radis', 1);
    giveItem(contextOf(sim), 0, 'radis-croquant', 5);
    talk(sim, 0, 'odette');
    expect(passed(sim, soup)).toContain('radis');
    expect(countHeld(sim.world.players[0], 'radis')).toBe(0);
    expect(countHeld(sim.world.players[0], 'radis-croquant')).toBe(2);
  });
});

describe('reprise d’une partie de la 0.24.0', () => {
  /** Passe au jardin et lit la scène qui y attend. */
  function visitGarden(sim: Sim, player: PlayerIndex = 0): void {
    moveTo(sim, player, 'jd');
    wait(sim, 0.5);
    readScenes(sim);
    wait(sim, 0.5);
  }

  it('au premier soir: les outils de Basile s’ouvrent quand même', () => {
    const sim = load('jour-1-nuit-pension');
    wait(sim, 0.5);
    talk(sim, 0, 'basile', 'merci');
    expect(countHeld(sim.world.players[0], 'beche')).toBe(1);
    expect(passed(sim, ACT_1)).toContain('outils');
    expect(cansOf(sim.world)).toEqual([0, 0]);
  });

  for (const name of ['acte-1-ventes', 'commande-avant', 'commande-pendant', 'commande-apres'])
    it(`${name}: chacun reçoit son arrosoir en repassant au jardin`, () => {
      const sim = load(name);
      wait(sim, 0.5);
      readScenes(sim);
      visitGarden(sim);
      expect(cansOf(sim.world)).toEqual([1, 1]);
    });

  for (const name of ['commande-avant', 'commande-pendant'])
    it(`${name}: la commande se livre avec quatre radis`, () => {
      const sim = load(name);
      wait(sim, 0.5);
      readScenes(sim);
      if (name === 'commande-avant') {
        sim.world.minutes = 600;
        talk(sim, 0, 'firmin');
        expect(passed(sim, ACT_2)).toContain('article-7');
      }
      for (let i = 0; i < 5; i++) {
        skipToMorning(contextOf(sim));
        wait(sim, 0.2);
      }
      expect(fieldView(sim, 'potager')?.filter((p) => p.state === 'ripe').length).toBe(6);
      const me = sim.world.players[0];
      me.toolbar.fill(null);
      reapAll(sim);
      deliver(sim);
      expect(passed(sim, ACT_2)).toContain('commande-jardin');
    });

  it('souper-ouvert: les outils et le souper ensemble, puis une nuit ouvre le bois', () => {
    const sim = load('souper-ouvert');
    wait(sim, 0.5);
    talk(sim, 0, 'odette', 'merci');
    expect(passed(sim, ACT_1)).toContain('souper');
    talk(sim, 0, 'basile', 'merci');
    expect(passed(sim, ACT_1)).toContain('outils');
    expect(sim.world.progress.quests['faire-connaissance']?.done).toBe(false);
    skipToMorning(contextOf(sim));
    wait(sim, 0.5);
    expect(passed(sim, ACT_1)).toContain('nuit-pension');
  });

  it('jour-1-nuit-pension: la nuit passe au lendemain', () => {
    const sim = load('jour-1-nuit-pension');
    wait(sim, 0.5);
    expect(passed(sim, ACT_1)).not.toContain('nuit-pension');
    skipToMorning(contextOf(sim));
    wait(sim, 0.5);
    expect(passed(sim, ACT_1)).toContain('nuit-pension');
  });

  it('poules-ouvert: six œufs, une fois, et la vente s’ouvre', () => {
    const sim = load('poules-ouvert');
    wait(sim, 0.5);
    readScenes(sim);
    talk(sim, 0, 'odette', 'oui');
    expect(passed(sim, ACT_1)).toContain('poules');
    expect(countHeld(sim.world.players[0], 'oeuf')).toBe(6);
  });

  it('nuit-du-train: la jauge pleine ne suffit plus, la nuit oui', () => {
    const sim = load('nuit-du-train');
    for (const p of sim.world.players) p.needs.sleep = 100;
    wait(sim, 0.5);
    expect(passed(sim, ACT_3)).not.toContain('nuit-du-train');
    skipToMorning(contextOf(sim));
    wait(sim, 0.5);
    expect(passed(sim, ACT_3)).toContain('nuit-du-train');
  });

  it('commande-apres: rien ne se redemande', () => {
    const sim = load('commande-apres');
    wait(sim, 1);
    expect(passed(sim, ACT_2)).toContain('commande-jardin');
  });
});

/** Récolte toutes les cases mûres, où que le robot les ait semées. */
function reapAll(sim: Sim): void {
  for (const plot of fieldView(sim, 'potager') ?? [])
    workCell(sim, plot.cell % 6, Math.floor(plot.cell / 6), 1);
}
