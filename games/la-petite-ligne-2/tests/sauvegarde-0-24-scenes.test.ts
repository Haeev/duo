// De vraies parties de la 0.24.0 fermées en pleine scène (revue du lot A, AR15 à AR17): elles se
// rouvrent, la scène va au bout avec son train, et l'histoire avance. Les fichiers sont décrits
// dans le README de leur dossier.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DATA_SCHEMA } from '../src/etat/monde';
import { restoreWorld } from '../src/sauvegarde/sauvegarde';
import { trainPoses, type TrainPose } from '../src/simulation/monde/trains';
import { createSim, type Sim } from '../src/simulation/noyau/pas';
import { MEMBERS } from './aides';
import { wait } from './aides-l3';
import { AUBRUNE, aubruneContent, both, playThrough, sceneNow, seen } from './aides-scenes';

const content = aubruneContent();

function load(name: string): Sim {
  const path = fileURLToPath(new URL(`./donnees/sauvegardes-0.24.0/${name}.json`, import.meta.url));
  const data: unknown = JSON.parse(readFileSync(path, 'utf8'));
  const restored = restoreWorld(content, { dataSchema: DATA_SCHEMA, data }, MEMBERS);
  if (!restored.ok) throw new Error(restored.reason);
  const sim = createSim(content, restored.world);
  wait(sim, 0.3);
  return sim;
}

function onTrack(sim: Sim): string {
  const pool: TrainPose[] = [];
  const count = trainPoses(sim, AUBRUNE, sim.world.minutes, pool);
  return pool
    .slice(0, count)
    .map((t) => `${t.event}:${t.phase}`)
    .join(' ');
}

function passed(sim: Sim, quest: string): readonly string[] {
  return sim.world.progress.quests[quest]?.passed ?? [];
}

describe('parties de la 0.24.0 fermées en pleine scène', () => {
  it('la draisine en attente laisse venir l’autorail à 5 h 12', () => {
    const sim = load('draisine-en-attente');
    expect(sceneNow(sim)).toMatchObject({ id: 'la-draisine', beat: 0 });
    both(sim, 'pn-s');
    sim.world.minutes = 311.9;
    wait(sim, 1);
    expect(sceneNow(sim)?.id).toBe('l-autorail-creme');
    expect(playThrough(sim, 'l-autorail-creme')).toBe(true);
    wait(sim, 0.5);
    expect(passed(sim, 'ceux-qui-partent')).toContain('veillee');
    expect(sceneNow(sim)?.id).toBe('la-draisine');
  });

  it.each(['autorail-attente', 'autorail-controleur'])(
    '%s: le final finit, sa rame à quai',
    (name) => {
      const sim = load(name);
      const beats = content.places[AUBRUNE]?.scenes['l-autorail-creme']?.beats ?? [];
      const tracks = new Set<string>();
      const done = playThrough(sim, 'l-autorail-creme', {
        visit: (run) => {
          const beat = beats[run.beat];
          if (beat?.do === 'say' && beat.who === 'anatole') tracks.add(onTrack(sim));
        },
      });
      expect(done).toBe(true);
      expect([...tracks]).toEqual(['autorail-de-la-veillee:stopped']);
      wait(sim, 0.5);
      expect(passed(sim, 'ceux-qui-partent')).toContain('veillee');
      expect(sim.world.progress.memory['aubrune.acte3.cartes']?.v).toBe(true);
    },
  );

  it('le concert reprend face à la locomotive et finit la suite', () => {
    const sim = load('concert-geste');
    expect(onTrack(sim)).toBe('train-du-samedi:stopped');
    expect(playThrough(sim, 'le-concert-du-quai')).toBe(true);
    wait(sim, 0.5);
    expect(sim.world.progress.quests['la-fanfare-de-la-halte']?.done).toBe(true);
    wait(sim, 25);
    expect(onTrack(sim)).toBe('');
  });

  it('Rosalie, à quai après la pendule, retrouve son train', () => {
    const sim = load('rosalie-a-quai');
    expect(seen(sim, 'la-pendule-repart')).toBe(true);
    expect(onTrack(sim)).toBe('train-du-samedi:stopped');
  });

  it('les leviers reprennent au nid et ouvrent la suite', () => {
    const sim = load('leviers-nid');
    expect(sceneNow(sim)?.id).toBe('les-leviers');
    expect(playThrough(sim, 'les-leviers')).toBe(true);
    wait(sim, 0.5);
    expect(passed(sim, 'la-minute-d-ecart')).toContain('leviers');
    expect(sim.world.progress.memory['aubrune.halte.signal']?.v).toBe(true);
  });
});
