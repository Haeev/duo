// QB02: les petites demandes et les fêtes. Aucune ne se tire un jour de fête, et une demande ouverte se
// remet toujours, même quand son habitant a sa réplique de fête ou de veillée.
import { describe, expect, it } from 'vitest';
import { drawRequest } from '../src/simulation/demandes/index';
import { todaysRequest } from '../src/simulation/demandes/lecture';
import { requestKey } from '../src/simulation/demandes/reglages';
import {
  onceKey,
  pickDialogue,
  startTalk,
  talkView,
} from '../src/simulation/dialogues/conversation';
import { eventsOn } from '../src/simulation/monde/agenda';
import type { Sim } from '../src/simulation/noyau/pas';
import { recall, remember } from '../src/simulation/regles/memoire';
import { addItem, countItem } from '../src/simulation/sac/inventaire';
import { afterStory, AUBRUNE, dayAt, placeOf, YEAR } from './aides-fetes';
import { act, contentWith, contextOf, wait } from './aides-l3';

const content = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
  settings.start = { ...settings.start, place: AUBRUNE, minute: 600 };
  Object.assign(files['lieux/aubrune/demandes.json'] ?? {}, {
    chance: 1,
    repeatAfterDays: 2,
    villagerGapDays: 2,
  });
});
const DEMANDES = placeOf(content).requests?.list ?? [];
/** Les jours de la deuxième année: le 13 de chaque saison, fête; le 6, veillée du quai le soir. */
const SAISONS = [0, 14, 28, 42].map((debut) => YEAR + debut);
const FETES = SAISONS.map((debut) => debut + 13);
const VEILLEES = SAISONS.map((debut) => debut + 6);

function calme(sim: Sim): Sim {
  const { story } = sim.world.common;
  if (story !== undefined) Object.assign(story, { scene: null, queue: [] });
  return sim;
}
/** L'histoire finie, tout le monde arrivé, à cette heure de ce jour. */
function au(jour: number, minute: number, commence = false): Sim {
  const sim = afterStory(content, []);
  dayAt(sim, jour - 3, 600);
  // Arrivées, cadeaux et souvenirs déjà entendus: il ne reste que les répliques qui reviennent.
  for (const d of placeOf(content).dialogues)
    if (d.once !== null)
      for (const p of [0, 1] as const)
        remember(contextOf(sim), onceKey(AUBRUNE, d, p), true, d.once === 'duo' ? 'duo' : p);
  sim.world.common.day = jour;
  sim.world.minutes = minute;
  calme(sim);
  // Le début d'une fête s'écrit au pas de jeu.
  if (commence) wait(sim, 1.1);
  return calme(sim);
}

it('les jours choisis sont bien ceux des fêtes et des veillées', () => {
  expect(DEMANDES).toHaveLength(12);
  for (const jour of FETES)
    expect(eventsOn(au(jour, 720), AUBRUNE, jour).map((e) => e.kind)).toEqual(
      expect.arrayContaining([expect.stringMatching(/^(festival|contest)$/)]),
    );
  for (const jour of VEILLEES)
    expect(eventsOn(au(jour, 1200), AUBRUNE, jour).map((e) => e.id)).toEqual(
      expect.arrayContaining([expect.stringMatching(/^veillee-du-quai/)]),
    );
});

it.each(FETES)(
  'jour %i, fête: aucune demande ne se tire; la veille et le lendemain, si',
  (jour) => {
    const tire = (j: number): string | null => {
      const sim = au(j, 370);
      drawRequest(contextOf(sim), AUBRUNE);
      return todaysRequest(content, sim.world)?.request.id ?? null;
    };
    expect(tire(jour)).toBeNull();
    expect(tire(jour - 1)).not.toBeNull();
    expect(tire(jour + 1)).not.toBeNull();
  },
);

it('QD01: tant que la première veillée du quai n’a pas eu lieu, les demandes se tirent comme avant', () => {
  const tirees = VEILLEES.flatMap((jour) => [jour, jour + 1, jour + 2]).map((jour) => {
    const sim = au(jour, 370);
    Reflect.deleteProperty(sim.world.progress.memory, 'aubrune.veillee.premiere');
    // Elle est au programme chaque soir, jusqu'à ce que le duo y vienne.
    expect(eventsOn(sim, AUBRUNE, jour).map((e) => e.id)).toContain('premiere-veillee-du-quai');
    drawRequest(contextOf(sim), AUBRUNE);
    return todaysRequest(content, sim.world)?.request.id ?? null;
  });
  expect(tirees).not.toContain(null);
});

it.each(VEILLEES)('jour %i, veillée de saison, le soir seulement: une demande se tire', (jour) => {
  const sim = au(jour, 370);
  drawRequest(contextOf(sim), AUBRUNE);
  expect(todaysRequest(content, sim.world)?.request.id).toBeDefined();
});

it('QD02: l’objet en poche, la demande passe devant une fois, puis la réplique de fête, et ainsi de suite', () => {
  const [jour] = FETES;
  const [demande] = DEMANDES;
  if (jour === undefined || demande === undefined) throw new Error('rien à essayer');
  const sim = au(jour, 720, true);
  for (const [champ, valeur] of [
    ['jour', jour],
    ['du-jour', demande.id],
    ['etat', 'open'],
  ] as const)
    remember(contextOf(sim), requestKey(AUBRUNE, champ), valeur, 'duo');
  const moi = sim.world.players[0];
  expect(addItem(content, moi, demande.item, demande.count)).toBe(0);
  const parle = (): string => {
    expect(startTalk(contextOf(sim), 0, demande.villager)).toBe(true);
    const id = moi.talk?.dialogue ?? '';
    for (let i = 0; i < 12 && moi.talk !== null; i++)
      act(
        sim,
        0,
        talkView(content, sim.world, 0)?.options.length === 0
          ? { type: 'talk_next' }
          : { type: 'talk_choose', option: 'plus-tard' },
      );
    expect(moi.talk).toBeNull();
    return id.startsWith('demande-') ? 'demande' : id.includes('-fete-') ? 'fête' : id;
  };
  expect([parle(), parle(), parle(), parle()]).toEqual(['demande', 'fête', 'demande', 'fête']);
});

describe.each(DEMANDES.map((d) => [d.id, d] as const))('%s', (_id, demande) => {
  it.each([
    ['de fête', FETES, 720],
    ['de veillée', VEILLEES, 1200],
  ] as const)('ouverte un jour %s: elle se remet, l’objet en poche', (_nom, jours, minute) => {
    for (const jour of jours) {
      const sim = au(jour, minute, true);
      for (const [champ, valeur] of [
        ['jour', jour],
        ['du-jour', demande.id],
        ['etat', 'open'],
      ] as const)
        remember(contextOf(sim), requestKey(AUBRUNE, champ), valeur, 'duo');
      const quand = `jour ${String(jour)}`;
      // Sans l'objet, l'habitant est à sa fête.
      const moi = sim.world.players[1];
      const sans = pickDialogue(sim, 1, demande.villager)?.id;
      expect(sans, quand).toMatch(minute === 720 ? /-fete-/ : /-veillee-/);
      expect(addItem(content, moi, demande.item, demande.count), quand).toBe(0);
      expect(pickDialogue(sim, 1, demande.villager)?.id, quand).toBe(`demande-${demande.id}`);
      expect(startTalk(contextOf(sim), 1, demande.villager), quand).toBe(true);
      for (let i = 0; i < 6 && talkView(content, sim.world, 1)?.options.length === 0; i++)
        act(sim, 1, { type: 'talk_next' });
      const avant = countItem(moi, demande.item);
      act(sim, 1, { type: 'talk_choose', option: 'donner' });
      expect(countItem(moi, demande.item), quand).toBe(avant - demande.count);
      expect(recall(sim.world, requestKey(AUBRUNE, 'etat'))?.v, quand).toBe('done');
      // Honorée: elle ne se redemande pas.
      for (let i = 0; i < 6 && moi.talk !== null; i++) act(sim, 1, { type: 'talk_next' });
      expect(pickDialogue(sim, 1, demande.villager)?.id, quand).not.toMatch(/^demande-/);
    }
  });
});
