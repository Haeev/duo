// Hautefonte, suite « Le bureau 512 » (hautefonte/05, étapes 5 et 6): le carnet montre quatre
// lignes de visa, puis Léonce donne le sien contre un service du midi. Hors créneau il renvoie à
// midi; qui ne peut pas jouer le service obtient le visa par une scène; ensuite, jeu libre.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { worldSources } from '../src/interface/carnet/lectures';
import { isKnown } from '../src/simulation/cuisine/recettes';
import type { Sim } from '../src/simulation/noyau/pas';
import { remember } from '../src/simulation/regles/memoire';
import { journal } from '../src/simulation/quetes/lecture';
import { closedReason } from '../src/simulation/service/lecture';
import {
  countDoors,
  converse,
  HAUTEFONTE,
  openHautefonte,
  passed,
  QUEST,
  read,
  recall,
} from './aides-hautefonte';
import { contextOf, wait } from './aides-l3';
import { brasserieAt, SERVICE_ID, takeAprons } from './aides-midi';
import { playService, standAt } from './aides-service';

const COUNTER = 'brasserie-comptoir';
const FACT = 'hautefonte.acte1';

let content: Content;
beforeAll(async () => {
  content = await openHautefonte();
}, 30_000);

const known = (sim: Sim): boolean => {
  const recipe = content.recipes['sandre-meuniere'];
  if (recipe === undefined) throw new Error('recette absente');
  return isKnown(sim.world, recipe);
};

function talk(sim: Sim, player: PlayerIndex, choice = ''): string {
  standAt(sim, player, COUNTER);
  return converse(sim, player, choice).join(' ');
}

/** Les lignes de visa que lit le carnet de ce joueur: vrai, tamponnée. */
function visas(sim: Sim, player: PlayerIndex): readonly boolean[] {
  const quest = worldSources(content)
    .quests(sim.world, player)
    .find((q) => q.id === QUEST);
  return quest?.checklist?.map((l) => l.done) ?? [];
}

/** Après la brasserie: la suite n'est pas finie, son objectif annonce ce qui reste, et rien ne la presse. */
function stillOpen(sim: Sim): void {
  wait(sim, 2);
  expect(sim.world.progress.quests[QUEST]).toMatchObject({ done: false, step: 'visas-restants' });
  for (const p of [0, 1] as const) {
    const entry = journal(sim.world, content, p).find((q) => q.quest === QUEST);
    expect(entry).toMatchObject({ done: false, chapter: 'Quatre visas', tracked: true });
    expect(entry?.steps.map((s) => s.objective).join()).toContain('Trois visas restent à obtenir');
  }
}

describe('étape « visas »', () => {
  it('la scène ouvre quatre lignes au carnet, puis l’étape de la brasserie', () => {
    const sim = brasserieAt(content, 700, { briefed: false });
    const quest = sim.world.progress.quests[QUEST];
    if (quest === undefined) throw new Error('suite absente');
    // Juste avant la fin de l'étape `guichet`: Prudence a donné les badges, l'acte 2 s'ouvre.
    Object.assign(quest, {
      chapter: 'terminus-pour-vous',
      step: 'guichet',
      passed: ['arrivee', 'kiosque'],
    });
    remember(contextOf(sim), `${FACT}.prudence-badge`, 'fait', 'duo');
    read(sim, () => passed(sim.world).includes('visas'));
    wait(sim, 0.5);
    expect(recall(sim.world, `${FACT}.visas`)).toBe('fait');
    // Le cinquième étage et les visas sont ouverts ensemble: le carnet montre les deux buts.
    expect(passed(sim.world)).not.toContain('escalier');
    const goals = journal(sim.world, content, 0).find((q) => q.quest === QUEST)?.steps;
    expect(goals?.map((s) => s.id)).toEqual(['escalier', 'visa-brasserie']);
    for (const p of [0, 1] as const) expect(visas(sim, p)).toEqual([false, false, false, false]);
  });
});

describe('étape « visa-brasserie »', () => {
  it('Léonce explique, le service se joue, le visa, les pourboires et la recette tombent', () => {
    const sim = brasserieAt(content, 720, { briefed: false });
    const place = content.places[HAUTEFONTE];
    const service = place?.services[SERVICE_ID];
    if (service === undefined) throw new Error('service absent');
    expect(closedReason(sim, service)).toBe('service-locked');
    expect(talk(sim, 0)).toContain('midi pile');
    expect(closedReason(sim, service)).toBeNull();
    expect(known(sim)).toBe(false);
    const money = sim.world.players.map((p) => p.money);
    takeAprons(sim);
    // Trois clients comptés d'avance, trois servis pour de vrai, puis la fermeture: le service entier est
    // dans `tests/longues/visa-service.longue.ts`.
    const state = sim.world.places[HAUTEFONTE]?.service;
    if (state === undefined) throw new Error('aucun service');
    state.tally.served = 3;
    const six = playService(sim, undefined, () => state.tally.served >= 6);
    state.end = sim.world.tick + 1;
    const events = [...six.events, ...playService(sim).events];
    const end = events.find((e) => e.type === 'service_ended');
    if (end?.type !== 'service_ended') throw new Error('service sans fin');
    expect(end.served).toBeGreaterThanOrEqual(6);
    read(sim, () => passed(sim.world).includes('visa-brasserie'));
    expect(recall(sim.world, `${FACT}.leonce-visa`)).toBe('fait');
    expect(recall(sim.world, `${FACT}.visa-brasserie`)).toBe('fait');
    expect(known(sim)).toBe(true);
    expect(sim.world.players.map((p) => p.money)).toEqual(
      money.map((m, i) => m + (end.shares[i] ?? 0)),
    );
    for (const p of [0, 1] as const) expect(visas(sim, p)).toEqual([true, false, false, false]);
    // Trois visas restent: la suite est en cours, et le carnet le dit au lieu de « Terminée ».
    stillOpen(sim);
    // Jeu libre: pas deux fois le même jour, mais chaque midi.
    expect(closedReason(sim, service)).toBe('service-done-today');
    sim.world.common.day += 1;
    sim.world.minutes = 720;
    expect(closedReason(sim, service)).toBeNull();
    takeAprons(sim);
    expect(sim.world.places[HAUTEFONTE]?.service?.phase).toBe('open');
  }, 40_000);

  it('moins de six clients servis: le visa quand même, la recette une autre fois', () => {
    const sim = brasserieAt(content, 720);
    takeAprons(sim);
    const state = sim.world.places[HAUTEFONTE]?.service;
    if (state === undefined) throw new Error('aucun service');
    state.tally.served = 5;
    state.end = sim.world.tick + 1;
    read(sim, () => passed(sim.world).includes('visa-brasserie'));
    expect(known(sim)).toBe(false);
  });

  it('se franchit avant d’avoir vu Corbière, et le cinquième étage reste à faire ensuite', () => {
    const sim = brasserieAt(content, 720, { climbed: false });
    takeAprons(sim);
    const state = sim.world.places[HAUTEFONTE]?.service;
    if (state === undefined) throw new Error('aucun service');
    state.end = sim.world.tick + 1;
    read(sim, () => passed(sim.world).includes('visa-brasserie'));
    expect(passed(sim.world)).not.toContain('escalier');
    const ids = (): string[] | undefined =>
      journal(sim.world, content, 0)
        .find((q) => q.quest === QUEST)
        ?.steps.map((s) => s.id);
    expect(ids()).toEqual(['escalier', 'visas-restants']);
    // Corbière reçoit les joueurs: l'étape passe, sans attendre la scène du palier (CA-31).
    remember(contextOf(sim), `${FACT}.corbiere-visite`, 'fait', 'duo');
    wait(sim, 1);
    expect(passed(sim.world)).toContain('escalier');
    const together = (name: string): void => {
      const at = content.places[HAUTEFONTE]?.map.points[name];
      if (at === undefined) throw new Error(name);
      for (const p of [0, 1] as const)
        Object.assign(sim.world.players[p].body, { x: at.x - p * 0.8, y: at.y });
    };
    // À deux sur le palier, elle se joue quand même. Le thé se prend chez lui, il ne reste que les visas.
    together('palier-cinquieme');
    read(sim, () => sim.world.common.story?.scene?.id === 'onze-portes-apres');
    countDoors(sim);
    expect(recall(sim.world, 'scenes.hautefonte.onze-portes-apres')).toBeDefined();
    wait(sim, 1);
    expect(recall(sim.world, 'scenes.hautefonte.le-the-de-corbiere')).toBeUndefined();
    together('couloir-511');
    read(sim, () => recall(sim.world, 'scenes.hautefonte.le-the-de-corbiere') !== undefined);
    expect(passed(sim.world)).toContain('escalier');
    expect(ids()).toEqual(['visas-restants']);
    stillOpen(sim);
  });

  it('hors créneau, Léonce renvoie à midi et rien n’avance', () => {
    const sim = brasserieAt(content, 600, { briefed: false });
    expect(talk(sim, 1, 'revenir')).toContain('Reviens à midi');
    wait(sim, 1);
    expect(passed(sim.world)).not.toContain('visa-brasserie');
    // Il a donné la consigne: à midi, les tabliers se prennent.
    sim.world.minutes = 720;
    takeAprons(sim);
    expect(sim.world.places[HAUTEFONTE]?.service?.phase).toBe('open');
  });

  it('la variante « scène » donne le visa sans service, demandée par un seul joueur', () => {
    const sim = brasserieAt(content, 600, { briefed: false });
    const money = sim.world.players.map((p) => p.money);
    talk(sim, 1, 'sans-nous');
    read(sim, () => passed(sim.world).includes('visa-brasserie'));
    expect(recall(sim.world, `${FACT}.leonce-visa`)).toBe('fait');
    // La recette et les pourboires se gagnent en tablier.
    expect(known(sim)).toBe(false);
    expect(sim.world.players.map((p) => p.money)).toEqual(money);
    expect(visas(sim, 0)).toEqual([true, false, false, false]);
    stillOpen(sim);
  });
});

describe('étape annoncée (`coming`)', () => {
  interface Step {
    id: string;
    coming?: true;
    done: unknown[];
  }
  const edited = (edit: (steps: Step[]) => void): Promise<Content> =>
    openHautefonte((files) => {
      const line = files[`lieux/${HAUTEFONTE}/quetes/${QUEST}.json`] as {
        chapters: { steps: Step[] }[];
      };
      edit(line.chapters.at(-1)?.steps ?? []);
    });

  it('se refuse ailleurs qu’en fin de suite', async () => {
    await expect(edited((steps) => steps.reverse())).rejects.toThrow('ailleurs qu');
  }, 30_000);

  it('se refuse dès que son but peut être atteint', async () => {
    await expect(
      edited((steps) => {
        const [visas] = steps;
        const last = steps.at(-1);
        if (visas !== undefined && last !== undefined) last.done = visas.done;
      }),
    ).rejects.toThrow('retire `coming`');
  }, 30_000);

  it('sans l’annonce, un but impossible reste une erreur, comme avant', async () => {
    await expect(
      edited((steps) => {
        delete steps.at(-1)?.coming;
      }),
    ).rejects.toThrow('aucune donnée');
  }, 30_000);
});
