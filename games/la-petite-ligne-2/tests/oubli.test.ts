// La mémoire des faits au-delà de son seuil (4 000): un fait d'histoire n'est jamais perdu. Ce qui ne
// servait qu'un jour passé s'oublie d'abord; ce que le carnet relit ne s'oublie pas (fournée 76, CE03).
import * as v from 'valibot';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { DATA_SCHEMA, type WorldState } from '../src/etat/monde';
import { ProgressSchema } from '../src/etat/progression';
import { createHost } from '../src/reseau/hote';
import { createGuest } from '../src/reseau/invite';
import { byteLength } from '../src/reseau/tranches';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { hasNews, heardKey, onceKey } from '../src/simulation/dialogues/conversation';
import { idleInput } from '../src/simulation/noyau/entrees';
import { deliveryKey, sceneKey } from '../src/simulation/quetes/faits';
import { storyReadKey } from '../src/simulation/quetes/index';
import { toldStories } from '../src/simulation/quetes/recits';
import { collectFacts } from '../src/simulation/quetes/valider';
import { evaluateAll } from '../src/simulation/regles/conditions';
import { recall, remember } from '../src/simulation/regles/memoire';
import { RULES } from '../src/simulation/regles/reglages';
import { MEMBERS, newSim } from './aides';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';
import { contextOf } from './aides-l3';
import { playedPlaces, worstProgress } from './aides-progression';
import { createVirtualLink, memoryLog } from './aides-reseau';

const SAVE_BUDGET = 512 * 1024;
const PLACES = ['aubrune', HAUTEFONTE];
const TODAY = 90;
const BOTH = [0, 1] as const;

let content: Content;
/** Les faits qui portent l'histoire des deux lieux: suites, scènes, dialogues, remises, relectures. */
let story: string[];
/** « Entendu » qu'aucun récit ne reprend, et ceux que le carnet relit. */
let free: string[];
let told: string[];
/** « Entendu » qu'une condition des fiches lit un autre jour, relevé dans les fichiers eux-mêmes. */
let read: string[];

function citedIn(node: unknown, out: Set<string>): void {
  if (typeof node !== 'object' || node === null) return;
  if ('type' in node && 'key' in node && String(node.key).startsWith('entendu.'))
    for (const p of BOTH)
      out.add('of' in node ? `${String(node.key)}.j${String(p)}` : String(node.key));
  for (const value of Object.values(node)) citedIn(value, out);
}

function lines(id: string) {
  return Object.values(content.places[id]?.quests ?? {});
}

/** Le duo a tout fini aux deux lieux et tout entendu. */
function finish(world: WorldState): void {
  for (const id of PLACES)
    for (const line of lines(id))
      world.progress.quests[line.id] = {
        chapter: line.chapters.at(-1)?.id ?? '',
        step: line.chapters.at(-1)?.steps.at(-1)?.id ?? '',
        done: true,
        passed: line.chapters.flatMap((c) => c.steps.map((s) => s.id)),
      };
}

beforeAll(async () => {
  const cited = new Set<string>();
  content = await openHautefonte((files) => {
    citedIn(files, cited);
  });
  read = [...cited];
  const facts = new Set(
    [...collectFacts(content).keys()].filter((key) => PLACES.includes(key.split('.')[0] ?? '')),
  );
  const heard: string[] = [];
  for (const id of PLACES) {
    const place = content.places[id];
    if (place === undefined) throw new Error(id);
    for (const scene of Object.keys(place.scenes)) facts.add(sceneKey(id, scene));
    for (const line of lines(id))
      for (const s of line.chapters.flatMap((c) => c.steps))
        if (s.done.some((c) => c.type === 'deliver')) facts.add(deliveryKey(line.id, s.id));
    for (const d of place.dialogues)
      for (const p of BOTH) {
        facts.add(storyReadKey(id, d.id, p));
        if (d.once !== null) facts.add(onceKey(id, d, p));
        else if (hasNews(d)) heard.push(heardKey(id, d, p));
      }
  }
  story = [...facts];
  // Le carnet lui-même dit quelles conversations il relit, tout entendu et tout franchi.
  const { world } = newSim(content);
  finish(world);
  for (const key of heard) world.progress.memory[key] = { v: 1, by: 0, day: 1 };
  const kept = new Set(
    PLACES.flatMap((id) => lines(id)).flatMap((line) =>
      toldStories(world, content, line.id).map((s) => `entendu.${s.place}.${s.id}`),
    ),
  );
  told = heard.filter((key) => kept.has(key.replace(/\.j[01]$/, '')));
  free = heard.filter((key) => !told.includes(key) && !cited.has(key));
}, 120_000);

/** Une partie au jour 90 dont la mémoire porte ces faits, puis du remplissage jusqu'à `total`. */
function full(keys: readonly string[], total: number, day = TODAY - 1) {
  const sim = newSim(content);
  finish(sim.world);
  sim.world.common.day = TODAY;
  const { memory } = sim.world.progress;
  for (const key of keys) memory[key] = { v: true, by: 'duo', day, who: 1 };
  for (let i = 0; Object.keys(memory).length < total; i++)
    memory[`ventes.epicerie-ferrand.soupe-de-legumes-${String(i)}.j1`] = { v: 9999, by: 1, day };
  return sim;
}

const facts = (world: WorldState): number => Object.keys(world.progress.memory).length;

describe('mémoire des faits au-delà de son seuil', () => {
  it('le carnet et des conditions relisent une partie des « entendu », le reste ne sert que le jour', () => {
    process.stdout.write(
      `« entendu »: ${String(told.length)} au carnet, ${String(read.length)} lus par une condition, ${String(free.length)} libres\n`,
    );
    expect(told.length).toBeGreaterThan(300);
    expect(read.length).toBeGreaterThan(50);
    expect(read).toContain('entendu.aubrune.colette-hygiene.j0');
    expect(read).toContain('entendu.aubrune.jeanne-tradition-devise.j1');
    expect(free.length).toBeGreaterThan(200);
  });

  it('aucune clé qu’une condition des fiches lit n’est jamais effacée', () => {
    const sim = full([...read, ...free], RULES.memory.maxFacts);
    const { memory } = sim.world.progress;
    for (let i = 0; i < free.length + 50; i++)
      remember(contextOf(sim), `aubrune.essai.neuf-${String(i)}`, true, 'duo');
    expect(free.filter((key) => memory[key] !== undefined)).toEqual([]);
    expect(read.filter((key) => memory[key] === undefined)).toEqual([]);
  });

  it('une fête dite il y a deux jours reste dite: Jeanne ne la redit pas, mémoire pleine', () => {
    const sim = full(free, RULES.memory.maxFacts - 1);
    const id = 'jeanne-tradition-devise';
    sim.world.progress.memory[`entendu.aubrune.${id}.j0`] = { v: 1, by: 0, day: TODAY - 2 };
    const again = content.places.aubrune?.dialogues
      .find((d) => d.id === id)
      ?.when.filter((c) => JSON.stringify(c).includes(`entendu.aubrune.${id}`));
    expect(again).toHaveLength(1);
    const mayRepeat = (): boolean =>
      evaluateAll({ world: sim.world, content, actor: 0 }, again ?? []);
    expect(mayRepeat()).toBe(false);
    for (let i = 0; i < free.length + 50; i++)
      remember(contextOf(sim), `aubrune.essai.neuf-${String(i)}`, true, 'duo');
    expect(mayRepeat()).toBe(false);
  });

  it('plus rien à oublier: la mémoire n’est relue qu’une fois par jour de jeu (GB03)', () => {
    const sim = full(free.slice(0, 3), RULES.memory.maxFacts);
    const { memory } = sim.world.progress;
    const entries = vi.spyOn(Object, 'entries');
    const scans = (): number => entries.mock.calls.filter(([of]) => of === memory).length;
    try {
      for (let i = 0; i < 40; i++)
        remember(contextOf(sim), `aubrune.essai.a${String(i)}`, 1, 'duo');
      expect(scans()).toBe(1);
      sim.world.common.day += 1;
      for (let i = 0; i < 40; i++)
        remember(contextOf(sim), `aubrune.essai.b${String(i)}`, 1, 'duo');
      expect(scans()).toBe(2);
    } finally {
      entries.mockRestore();
    }
    expect(facts(sim.world)).toBe(RULES.memory.maxFacts + 80 - 3);
  });

  it('hôte et invité reliés: un oubli chez l’hôte, et les deux mémoires sont égales', () => {
    const sim = full([...read, ...free], RULES.memory.maxFacts);
    let now = 0;
    const link = createVirtualLink({ latencyMs: 20, jitterMs: 5, lossPercent: 0 }, 7, () => now);
    const host = createHost(sim, link.host, memoryLog(), 0);
    const guest = createGuest(content, link.guest, MEMBERS[1].id, { now: () => now });
    host.sendAll();
    let seq = 0;
    const run = (steps: number): void => {
      for (let i = 0; i < steps; i++) {
        now += 1000 / 30;
        link.deliver(now);
        host.step(idleInput(0));
        guest.step(idleInput((seq += 1)));
        link.deliver(now);
      }
    };
    run(60);
    const before = free.filter((key) => sim.world.progress.memory[key] !== undefined).length;
    for (let i = 0; i < 12; i++)
      remember(contextOf(sim), `aubrune.essai.relie-${String(i)}`, true, 'duo');
    run(90);
    const left = free.filter((key) => sim.world.progress.memory[key] !== undefined).length;
    expect(before - left).toBeGreaterThanOrEqual(12);
    expect(guest.world()?.progress.memory).toEqual(
      JSON.parse(JSON.stringify(sim.world.progress.memory)),
    );
  });

  it('pleine: l’« entendu » libre le plus vieux part, jamais celui d’un récit ni un fait du jour', () => {
    const sim = full([...told, ...free.slice(2)], RULES.memory.maxFacts - 2);
    const { memory } = sim.world.progress;
    const [oldest = '', today = ''] = free;
    memory[oldest] = { v: 1, by: 0, day: 3 };
    memory[today] = { v: 1, by: 0, day: TODAY };
    expect(facts(sim.world)).toBe(RULES.memory.maxFacts);
    expect(remember(contextOf(sim), 'hautefonte.essai.neuf', true, 'duo')).toBe(true);
    expect(memory[oldest]).toBeUndefined();
    expect(facts(sim.world)).toBe(RULES.memory.maxFacts);
    // Tout ce qui pouvait partir est parti; les récits et le jour restent.
    for (let i = 0; i < free.length + 5; i++)
      remember(contextOf(sim), `hautefonte.essai.neuf-${String(i)}`, true, 'duo');
    expect(free.filter((key) => memory[key] !== undefined)).toEqual([today]);
    expect(told.filter((key) => memory[key] === undefined)).toEqual([]);
  });

  it('un « refus » du jour reste, celui d’hier part', () => {
    const sim = full([], RULES.memory.maxFacts - 2);
    const { memory } = sim.world.progress;
    memory['refus.aubrune.odette-graines-encore.j0'] = { v: 'radis', by: 0, day: TODAY };
    memory['refus.aubrune.odette-graines-encore.j1'] = { v: 'radis', by: 1, day: TODAY - 1 };
    for (const id of ['a', 'b']) remember(contextOf(sim), `aubrune.essai.${id}`, true, 'duo');
    expect(Object.keys(memory).filter((key) => key.startsWith('refus.'))).toEqual([
      'refus.aubrune.odette-graines-encore.j0',
    ]);
  });

  it('un lieu pas encore chargé garde ses « entendu »: ses fiches ne disent rien', () => {
    const sim = full([], RULES.memory.maxFacts - 1);
    const { memory } = sim.world.progress;
    memory['entendu.combe-veilleuse.inconnu.j0'] = { v: 1, by: 0, day: 1 };
    remember(contextOf(sim), 'aubrune.essai.neuf', true, 'duo');
    expect(memory['entendu.combe-veilleuse.inconnu.j0']).toBeDefined();
  });

  it('Aubrune puis Hautefonte finies, mémoire pleine: chaque fait d’histoire s’écrit et se relit', () => {
    // La mémoire est déjà pleine de tout le reste: chaque fait d'histoire arrive en trop.
    const sim = full(free, RULES.memory.maxFacts);
    for (const key of [...told, ...story])
      expect(remember(contextOf(sim), key, true, 'duo'), key).toBe(true);
    expect(facts(sim.world)).toBeGreaterThan(RULES.memory.maxFacts);
    const saved: unknown = JSON.parse(JSON.stringify(snapshotOf(sim.world).data));
    const back = restoreWorld(content, { dataSchema: DATA_SCHEMA, data: saved }, MEMBERS);
    if (!back.ok) throw new Error(back.reason);
    expect(story.length).toBeGreaterThan(1500);
    expect([...told, ...story].filter((key) => recall(back.world, key)?.v !== true)).toEqual([]);
    // Et la partie reprise en retient encore de nouveaux.
    const again = { ...contextOf(sim), world: back.world };
    expect(remember(again, 'hautefonte.essai.apres-reprise', true, 'duo')).toBe(true);
  });

  it('au pire du contenu: la sauvegarde tient, l’invité reçoit tout, l’hôte le journalise une fois', () => {
    // Aubrune finie, puis Hautefonte finie.
    const worst = Object.keys(worstProgress(playedPlaces(content)).memory).length;
    expect(worst).toBeGreaterThan(RULES.memory.maxFacts);
    const sim = full([...told, ...story], worst);
    expect(facts(sim.world)).toBe(worst);
    const bytes = byteLength(snapshotOf(sim.world).data);
    process.stdout.write(`sauvegarde à ${String(worst)} faits: ${String(bytes)} octets\n`);
    expect(bytes).toBeLessThanOrEqual(SAVE_BUDGET);
    let now = 0;
    const link = createVirtualLink({ latencyMs: 20, jitterMs: 5, lossPercent: 0 }, 11, () => now);
    const log = memoryLog();
    const host = createHost(sim, link.host, log, 0);
    const guest = createGuest(content, link.guest, MEMBERS[1].id, { now: () => now });
    host.sendAll();
    for (let i = 1; i <= 90; i++) {
      now += 1000 / 30;
      link.deliver(now);
      host.step(idleInput(0));
      guest.step(idleInput(i));
      link.deliver(now);
    }
    const seen = guest.world()?.progress;
    expect(seen).toEqual(v.parse(ProgressSchema, JSON.parse(JSON.stringify(sim.world.progress))));
    expect(facts(sim.world)).toBeGreaterThanOrEqual(worst);
    expect(log.entries.filter((e) => e.message.startsWith('mémoire des faits'))).toEqual([
      { level: 'warn', message: 'mémoire des faits au-delà de son seuil' },
    ]);
  });

  it('au journal: une ligne à 90 %, une fois par séance, puis une au dépassement', () => {
    const near = Math.ceil(RULES.memory.maxFacts * RULES.memory.warnShare);
    const sim = full([], near - 1);
    const log = memoryLog();
    const link = createVirtualLink({ latencyMs: 0, jitterMs: 0, lossPercent: 0 }, 1, () => 0);
    const host = createHost(sim, link.host, log, 0);
    const lines = (): string[] =>
      log.entries.flatMap((e) => (e.message.startsWith('mémoire') ? [e.message] : []));
    host.sendAll();
    expect(lines()).toEqual([]);
    for (let i = 0; i < 3; i++) {
      remember(contextOf(sim), `aubrune.essai.n${String(i)}`, true, 'duo');
      host.sendAll();
    }
    expect(lines()).toEqual(['mémoire des faits proche de son seuil']);
    const { memory } = sim.world.progress;
    for (let i = 0; facts(sim.world) <= RULES.memory.maxFacts; i++)
      memory[`aubrune.essai.p${String(i)}`] = { v: true, by: 'duo', day: TODAY };
    host.sendAll();
    host.sendAll();
    expect(lines()).toEqual([
      'mémoire des faits proche de son seuil',
      'mémoire des faits au-delà de son seuil',
    ]);
  });
});
