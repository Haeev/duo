// KK01: les plats qu'une étape attend par un dialogue se lisent dans les fiches. La liste d'Aubrune est
// figée ici, étape par étape: une fiche qui change la fait rougir, et l'on dit si c'est voulu.
import { describe, expect, it } from 'vitest';
import { heldMeal } from '../src/simulation/besoins/manger';
import { activeSteps } from '../src/simulation/quetes/moteur';
import { mealsAsked } from '../src/simulation/quetes/plats-attendus';
import type { Sim } from '../src/simulation/noyau/pas';
import { remember } from '../src/simulation/regles/memoire';
import { contextOf } from './aides-l3';
import { ACT_2, aubruneAt, aubruneContent, openStep } from './aides-suites-aubrune';

const content = aubruneContent();
const suites = Object.values(content.places.aubrune?.quests ?? {});

function tient(sim: Sim, item: string): string | null | undefined {
  const [moi] = sim.world.players;
  moi.toolbar[0] = { item, count: 5 };
  moi.selected = 0;
  moi.needs.hunger = 30;
  const { story } = sim.world.common;
  if (story !== undefined) Object.assign(story, { scene: null, queue: [] });
  return heldMeal(sim, 0)?.refusal;
}
/** Une partie arrivée à cette étape, le fait qu'elle ouvre posé comme en jeu. */
function aLEtape(quest: string, step: string): Sim {
  const etapes = suites.find((q) => q.id === quest)?.chapters.flatMap((c) => c.steps) ?? [];
  const n = etapes.findIndex((s) => s.id === step);
  const sim = aubruneAt(content, { [quest]: etapes.slice(0, n).map((s) => s.id) });
  sim.world.minutes = 720;
  for (const e of etapes[n]?.onStart ?? []) if (e.type === 'remember') openStep(sim, e.key);
  return sim;
}

describe('KK01: les plats demandés par un dialogue', () => {
  it('étape par étape, dans tout Aubrune', () => {
    const liste = suites.flatMap((q) =>
      q.chapters.flatMap((c) =>
        c.steps.flatMap((s) => {
          const plats = [...new Set(mealsAsked(content, 'aubrune', s).map((a) => a.item))].sort();
          return plats.length === 0 ? [] : [`${q.id}/${s.id}: ${plats.join(', ')}`];
        }),
      ),
    );
    expect(liste.sort()).toEqual([
      'la-fete-des-barrieres-fleuries/bouquet: radis',
      'la-guerre-de-la-soupe/radis: carotte, radis',
      'la-minute-d-ecart/commande-jardin: oeuf, pomme, radis',
      'la-minute-d-ecart/oeuf: oeuf-au-plat',
      'le-fantome-du-moulin/mures: confiture-de-mures, mures',
      'le-train-de-5h12/vente-achille: oeuf',
      'le-train-de-5h12/vente-odette: oeuf',
      'les-lettres-en-retard/interets: confiture-de-mures, mures',
    ]);
  });

  it.each([
    ['la-guerre-de-la-soupe', 'radis', 'radis'],
    ['les-lettres-en-retard', 'interets', 'confiture-de-mures'],
    ['le-fantome-du-moulin', 'mures', 'mures'],
    ['le-train-de-5h12', 'vente-odette', 'oeuf'],
  ])('%s, étape %s: le plat se garde, puis se mange dès l’étape franchie', (quest, step, item) => {
    const sim = aLEtape(quest, step);
    const suite = suites.find((q) => q.id === quest);
    const etat = sim.world.progress.quests[quest];
    if (suite === undefined || etat === undefined) throw new Error(quest);
    expect(activeSteps(suite, etat.passed ?? []).map((s) => s.id)).toContain(step);
    expect(tient(sim, item)).toBe('quest-meal');
    etat.passed = [...(etat.passed ?? []), step];
    for (const e of suite.chapters.flatMap((c) => c.steps).find((s) => s.id === step)?.onDone ?? [])
      if (e.type === 'remember') remember(contextOf(sim), e.key, e.value, 'duo');
    expect(tient(sim, item)).toBeNull();
  });

  it('l’œuf au plat passe d’Honorine à Marthe: il se garde jusqu’à elle, et pas plus', () => {
    expect(tient(aLEtape(ACT_2, 'oeuf'), 'oeuf-au-plat')).toBe('quest-meal');
    const chezMarthe = aLEtape(ACT_2, 'marthe-oeuf');
    expect(tient(chezMarthe, 'oeuf-au-plat')).toBe('quest-meal');
    chezMarthe.world.progress.quests[ACT_2]?.passed?.push('marthe-oeuf');
    expect(tient(chezMarthe, 'oeuf-au-plat')).toBeNull();
  });

  it('QB01: les œufs remis à Firmin, ceux qui restent se mangent; les radis se gardent encore', () => {
    const sim = aLEtape(ACT_2, 'commande-jardin');
    expect([tient(sim, 'oeuf'), tient(sim, 'radis')]).toEqual(['quest-meal', 'quest-meal']);
    remember(contextOf(sim), 'aubrune.acte2.oeufs-donnes', true, 'duo');
    expect([tient(sim, 'oeuf'), tient(sim, 'radis')]).toEqual([null, 'quest-meal']);
    remember(contextOf(sim), 'aubrune.acte2.legumes-donnes', true, 'duo');
    expect(tient(sim, 'radis')).toBeNull();
  });

  it.each([
    ['la-guerre-de-la-soupe', 'radis', 'carotte', 'radis', 4],
    ['les-lettres-en-retard', 'interets', 'confiture-de-mures', 'mures', 4],
    ['le-fantome-du-moulin', 'mures', 'confiture-de-mures', 'mures', 4],
  ] as const)(
    'QB05: %s, le plat de remplacement ne se garde plus dès que l’on porte le plat demandé',
    (quest, step, remplacant, demande, nombre) => {
      const sim = aLEtape(quest, step);
      expect(tient(sim, remplacant)).toBe('quest-meal');
      sim.world.players[0].toolbar[1] = { item: demande, count: nombre - 1 };
      expect(tient(sim, remplacant)).toBe('quest-meal');
      sim.world.players[0].toolbar[1] = { item: demande, count: nombre };
      expect(tient(sim, remplacant)).toBeNull();
      expect(tient(sim, demande)).toBe('quest-meal');
    },
  );

  it('QB05: au printemps, Firmin refuse les pommes avant deux jours: elles ne se gardent qu’ensuite', () => {
    const sim = aLEtape(ACT_2, 'commande-jardin');
    expect(tient(sim, 'pomme')).toBeNull();
    sim.world.common.day += 2;
    expect(tient(sim, 'pomme')).toBe('quest-meal');
  });

  it('un plat que personne n’attend se mange, même pendant ces étapes', () => {
    expect(tient(aLEtape('la-guerre-de-la-soupe', 'radis'), 'pain')).toBeNull();
  });
});
