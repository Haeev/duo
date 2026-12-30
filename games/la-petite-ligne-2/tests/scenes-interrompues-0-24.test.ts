// Une partie de la 0.24.0 fermée en pleine scène, dans une scène dont les temps ont changé de numéro
// depuis: elle reprend à ce qu'on lisait, va au bout, et chaque effet passe une fois. Les parties sont
// celles du robot de la 0.24.0, arrêtées à chaque temps (`sauvegardes-0.24.0/README.md`).
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { BeatDef } from '../src/donnees/schemas/scene';
import { restoreWorld } from '../src/sauvegarde/sauvegarde';
import { trainPoses, type TrainPose } from '../src/simulation/monde/trains';
import { createSim, type Sim } from '../src/simulation/noyau/pas';
import { MEMBERS } from './aides';
import { wait } from './aides-l3';
import { AUBRUNE, aubruneContent, obstaclesOnly, playThrough, sceneNow } from './aides-scenes';

const DIR = new URL('./donnees/sauvegardes-0.24.0/scenes/', import.meta.url);
/** Sans ses meubles traversables: mêmes scènes, mêmes chemins, un pas deux fois moins cher. */
const content = obstaclesOnly(aubruneContent());

interface Change {
  readonly path: readonly (string | number)[];
  readonly value?: unknown;
}
interface Stopped {
  readonly scene: string;
  /** Les temps de la scène dans la 0.24.0. */
  readonly beats: readonly BeatDef[];
  readonly base: object;
  readonly stops: readonly { readonly beat: number; readonly changes: readonly Change[] }[];
}

/** Dit autrement aujourd'hui: `scène.ancien temps`, et le début de la réplique ou de la consigne. */
const REWORDED: Readonly<Record<string, string>> = {
  'l-autorail-creme.1': 'La nuit du 5 h 12.',
  'l-autorail-creme.2': 'À la barrière, tourne la manivelle',
  'l-autorail-creme.9': 'Aubrune. Trente ans de retard',
  'la-cachette-d-emile.10': 'Y a un escalier dans la deuxième niche.',
  'la-pendule-repart.4': "Tiens l'échelle, sous la pendule",
  'la-pendule-repart.6': "L'heure juste, Pélissier.",
  // La pendule repart avant « Tic. Tac. », et non plus après la poignée de main: sans cette réplique
  // relue, elle resterait arrêtée.
  'la-pendule-repart.9': 'Tic. Tac.',
  'la-pendule-repart.15': "À l'heure dite, le train de Rosalie",
  'la-trappe.1': 'Dans la chambre, sous la fenêtre',
  'le-concert-du-quai.4': 'Un sifflet, un panache: voilà',
  'le-concert-du-quai.12': 'Rosalie reprend la mesure au sifflet',
  'le-train-des-cinq.0': 'La même heure à la pendule et au sifflet.',
  'les-leviers.1': 'Trois leviers.',
  // Le premier levier se choisit: d'abord l'indice à la craie, qu'ils n'ont pas lu.
  'les-leviers.3': 'Au pied du mât, à la craie',
  'les-leviers.4': "L'aiguille claque à tes pieds",
  'les-leviers.5': 'Et maintenant ?',
  'les-leviers.7': 'Retiens le levier du signal',
  'les-leviers.9': 'Reste le levier',
};
/** Effet déjà passé dans la 0.24.0, et que la scène d'aujourd'hui redit plus loin: la même valeur. */
const TWICE: Readonly<Record<string, readonly string[]>> = {
  'la-pendule-repart': ['aubrune.acte2.train'],
  'la-cachette-d-emile': ['aubrune.verrou.v10'],
};

/** L'étape de quête que la scène finie franchit. */
const STEP: Readonly<Record<string, readonly (readonly [quest: string, step: string])[]>> = {
  'l-autorail-creme': [['ceux-qui-partent', 'veillee']],
  'la-cachette-d-emile': [['ceux-qui-partent', 'cachette']],
  'la-pendule-repart': [['la-minute-d-ecart', 'le-train']],
  'la-trappe': [['ceux-qui-partent', 'trappe']],
  'le-train-des-cinq': [['ceux-qui-partent', 'train-des-cinq']],
  'les-leviers': [['la-minute-d-ecart', 'leviers']],
};

/** Ce que les joueurs ont à l'écran à partir de ce temps: une réplique, ou une consigne. */
function shown(beats: readonly BeatDef[], from: number): { at: number; text: string } {
  const at = beats.findIndex((b, i) => i >= from && (b.do === 'say' || b.do === 'await'));
  const beat = beats[at];
  if (beat?.do === 'say') return { at, text: beat.text };
  return { at, text: beat?.do === 'await' ? (beat.parts[0]?.hint ?? '') : 'la fin' };
}

type Fact = readonly [key: string, value: unknown];
function factsOf(beats: readonly BeatDef[]): Fact[] {
  return beats.flatMap((beat) =>
    beat.do === 'effects'
      ? beat.effects.flatMap((e): Fact[] => {
          if (e.type === 'remember') return [[e.key, e.value]];
          return e.type === 'unlock_zone' ? [[`zone ${e.zone}`, true]] : [];
        })
      : [],
  );
}

function reopen({ base, stops }: Stopped, beat: number): Sim {
  const data = structuredClone(base) as Record<string | number, unknown>;
  for (const { path, value } of stops.find((stop) => stop.beat === beat)?.changes ?? []) {
    let at = data;
    for (const key of path.slice(0, -1)) at = at[key] as typeof data;
    const last = path.at(-1) ?? '';
    if (value === undefined) Reflect.deleteProperty(at, last);
    else at[last] = value;
  }
  const back = restoreWorld(content, { dataSchema: 2, data }, MEMBERS);
  if (!back.ok) throw new Error(back.reason);
  return createSim(content, back.world);
}

function onTrack(sim: Sim): string {
  const pool: TrainPose[] = [];
  const count = trainPoses(sim, AUBRUNE, sim.world.minutes, pool);
  return pool
    .slice(0, count)
    .map((t) => `${t.event}:${t.phase}`)
    .join(' ');
}

const SAVED = readdirSync(fileURLToPath(DIR)).map(
  (file) => JSON.parse(readFileSync(new URL(file, DIR), 'utf8')) as Stopped,
);

describe.each(SAVED)('« $scene », fermée par la 0.24.0', (saved) => {
  const { scene, beats: before, stops } = saved;
  const now = content.places[AUBRUNE]?.scenes[scene]?.beats ?? [];

  it.each(stops.map(({ beat }) => beat))('au temps %i', (beat) => {
    const sim = reopen(saved, beat);
    const from = sceneNow(sim)?.beat ?? -1;
    const was = shown(before, beat);
    const wanted = REWORDED[`${scene}.${String(was.at)}`] ?? was.text;
    expect(shown(now, from).text.slice(0, wanted.length)).toBe(wanted);

    // Chaque effet d'aujourd'hui est déjà passé, ou passera: jamais ni l'un ni l'autre, ni les deux.
    const done = new Set(
      factsOf(before.slice(0, beat)).map(([key, value]) => `${key}=${String(value)}`),
    );
    for (const [key, value] of factsOf(now.slice(0, from)))
      expect(done, `sauté: ${key}`).toContain(`${key}=${String(value)}`);
    for (const [key, value] of factsOf(now.slice(from)))
      if (TWICE[scene]?.includes(key) !== true)
        expect(done, `redit: ${key}`).not.toContain(`${key}=${String(value)}`);

    // Jouée jusqu'au bout une fois par tranche: là où l'écart entre les deux numéros change.
    const previous = stops[stops.findIndex((stop) => stop.beat === beat) - 1]?.beat;
    const shift = (n: number): number => (sceneNow(reopen(saved, n))?.beat ?? -1) - n;
    if (previous !== undefined && shift(previous) === from - beat) return;
    expect(playThrough(sim, scene)).toBe(true);
    // Elle laisse ce qu'elle laissait: la dernière valeur de chacun de ses faits.
    const { memory } = sim.world.progress;
    for (const [key, value] of new Map(factsOf(before)))
      if (!key.startsWith('zone ')) expect(memory[key]?.v, key).toBe(value);
    wait(sim, 0.5);
    for (const [quest, step] of STEP[scene] ?? [])
      expect(sim.world.progress.quests[quest]?.passed, step).toContain(step);
    // La rame des scènes à train est repartie; celle de Rosalie attend la suite de l'histoire.
    if (!now.some((b) => b.do === 'train') || scene === 'la-pendule-repart') return;
    wait(sim, 25);
    expect(onTrack(sim)).toBe('');
  });
});

describe('une scène que la table ne connaît pas', () => {
  const leviers = SAVED.find(({ scene }) => scene === 'les-leviers');
  /** La scène interrompue d'une vraie partie, changée, puis relue. */
  function read(change: Record<string, unknown>) {
    if (leviers === undefined) throw new Error('les-leviers');
    const data = structuredClone(leviers.base) as { common: { story: { scene: object } } };
    Object.assign(data.common.story.scene, change);
    const back = restoreWorld(content, { dataSchema: 2, data }, MEMBERS);
    if (!back.ok) throw new Error(back.reason);
    return { was: data.common.story.scene, run: back.world.common.story?.scene };
  }

  it.each([
    ['une scène inchangée depuis', { id: 'le-toit', beat: 3, read: [true, false] }],
    ['une scène inconnue', { id: 'constructor', beat: 1 }],
    ['un numéro au-delà de ses temps', { beat: 13 }],
    ['la même scène dans un autre lieu', { place: 'essai-gare', beat: 5 }],
  ])('%s: rien ne change', (_, change) => {
    const { was, run } = read(change);
    expect(run).toEqual(was);
  });

  it('un temps déplacé repart de son début: ni lu, ni à moitié fait', () => {
    const { run } = read({ beat: 6, since: 1, read: [false, true], readAt: 2 });
    expect(run).toMatchObject({ beat: 7, read: [false, false], parts: [false, false] });
    expect(run?.since).toBeGreaterThan(1);
    expect(run).not.toHaveProperty('readAt');
  });
});
