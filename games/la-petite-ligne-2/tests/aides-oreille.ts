/** Ce qu'une machine entend vraiment: musique, ambiances et effets d'un même monde, image par image. */
import { readFileSync } from 'node:fs';
import { createAudioEngine, type AudioEngineOptions } from '../src/audio/moteur';
import { createMusicDirector, type MusicDirector } from '../src/audio/musique/regie';
import type { MusicTable } from '../src/audio/musique/schemas';
import { loadMusicTable } from '../src/audio/musique/table';
import { loadTables } from '../src/audio/table';
import type { Content } from '../src/donnees/charger';
import type { WorldState } from '../src/etat/monde';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { fakeAudio, fakeLoad, fakeRandom, type FakeAudio, type FakeNode } from './aides-regie';

/** Durée (s) d'un effet, mesurée sur le fichier livré (`mesures.csv`). */
export function soundSeconds(id: string): number {
  const file = new URL('../assets-src/son/mesures.csv', import.meta.url);
  const [head = '', ...rows] = readFileSync(file, 'utf8').trim().split('\n');
  const cells = rows.map((row) => row.split(';')).find((row) => row[0] === `effets/${id}.ogg`);
  const seconds = Number(cells?.[head.split(';').indexOf('duree_s')]);
  if (!Number.isFinite(seconds)) throw new Error(`durée de « ${id} » inconnue`);
  return seconds;
}

export interface Part {
  readonly file: string;
  /** Départ et fin demandée (s sur l'horloge de l'essai); `null`: jusqu'au bout du fichier. */
  readonly from: number;
  to: number | null;
  readonly into: readonly FakeNode[];
}

export interface Ears {
  readonly director: MusicDirector;
  /** Tout ce qui est parti: tiges, jingles, effets, boucles d'ambiance. */
  readonly parts: readonly Part[];
  clock(): number;
  send(event: GameEvent): void;
  /** Niveau demandé de la boucle d'ambiance `file`, 0 si elle n'est pas partie. */
  level(file: string): number;
  /** Une image des deux moteurs. */
  frame(dt?: number): Promise<void>;
  frames(seconds: number, each?: () => void): Promise<void>;
  /** Départs entendus de ce fichier (un départ repris dans la même image ne s'entend pas). */
  heard(file: string): readonly Part[];
  dispose(): void;
}

function recorded(audio: FakeAudio, parts: Part[]): void {
  const context = audio.host.context as unknown as Record<string, () => Record<string, unknown>>;
  const make = context.createBufferSource;
  if (make === undefined) throw new Error('contexte factice');
  context.createBufferSource = () => {
    const node = make();
    let part: Part | null = null;
    node.start = (at: number = audio.now()) => {
      const { file } = node.buffer as { file: string };
      part = { file, from: at, to: null, into: node.to as readonly FakeNode[] };
      parts.push(part);
    };
    node.stop = (at: number = audio.now()) => {
      if (part !== null) part.to = at;
    };
    return node;
  };
}

export async function ears(
  content: Content,
  world: () => WorldState | null,
  options: {
    readonly local?: 0 | 1;
    readonly now?: () => number;
    readonly paused?: () => boolean;
    readonly lit?: () => boolean;
    /** Le journal de la régie. */
    readonly warn?: (message: string) => void;
    readonly table?: MusicTable;
  } = {},
): Promise<Ears> {
  const audio = fakeAudio();
  const parts: Part[] = [];
  recorded(audio, parts);
  const listeners: ((event: GameEvent) => void)[] = [];
  const view = {
    content,
    localIndex: () => options.local ?? 0,
    world,
    aim: () => null,
    onEvent: (listener: (event: GameEvent) => void) => {
      listeners.push(listener);
      return () => undefined;
    },
  } as unknown as AudioEngineOptions['view'];
  const load = async (url: string): Promise<AudioBuffer> =>
    Object.assign(await fakeLoad(), { file: url });
  const shared = { host: audio.host, view, assetUrl: (file: string) => file, load };
  const director = createMusicDirector({
    ...shared,
    table: options.table ?? loadMusicTable(),
    random: fakeRandom,
    sessionNow: options.now ?? (() => (1_798_000_000 + audio.now()) * 1000),
    ...(options.paused === undefined ? {} : { paused: options.paused }),
    ...(options.lit === undefined ? {} : { lit: options.lit }),
    ...(options.warn === undefined ? {} : { warn: options.warn }),
  });
  const engine = createAudioEngine({
    ...shared,
    tables: loadTables(),
    random: fakeRandom,
    cameraYaw: () => 0,
    now: () => audio.now() * 1000,
  });
  await Promise.all([director.ready(), engine.ready()]);
  const frame = async (dt = 1 / SIM_HZ): Promise<void> => {
    audio.advance(dt);
    engine.frame(dt);
    director.frame(dt);
    await new Promise((resolve) => setImmediate(resolve));
  };
  return {
    director,
    parts,
    clock: () => audio.now(),
    send(event) {
      for (const listener of listeners) listener(event);
    },
    level: (file) => parts.find((p) => p.file === file)?.into[0]?.gain.value ?? 0,
    frame,
    async frames(seconds, each) {
      for (let i = 0; i < Math.round(seconds * SIM_HZ); i++) {
        each?.();
        await frame();
      }
    },
    heard: (file) =>
      parts.filter((p) => p.file === file && (p.to === null || p.to > p.from + 0.02)),
    dispose() {
      director.dispose();
      engine.dispose();
    },
  };
}
