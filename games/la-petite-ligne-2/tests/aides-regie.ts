/** Contexte audio factice qui retient les niveaux demandés, et une régie de musique sur un vrai monde. */
import { createMusicDirector, type MusicOptions } from '../src/audio/musique/regie';
import type { MusicTable } from '../src/audio/musique/schemas';
import { loadMusicTable } from '../src/audio/musique/table';
import type { Content } from '../src/donnees/charger';
import type { WorldState } from '../src/etat/monde';
import { HostCalm } from '../src/simulation/ambiance/index';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { createPlaceState } from '../src/simulation/noyau/monde';

/** Nœud factice: ses branchements, et la dernière valeur demandée de son gain. */
export interface FakeNode {
  readonly to: FakeNode[];
  readonly gain: { value: number };
}

export interface FakeAudio {
  readonly host: MusicOptions['host'];
  /** Départs de source: instant et position dans le fichier (s). */
  readonly starts: readonly { readonly at: number; readonly offset: number }[];
  /** Arrêts demandés: à quel moment, pour quand. */
  readonly stops: readonly { readonly at: number; readonly until: number }[];
  /** Horloge du contexte (s). */
  now(): number;
  /** Avance l'horloge du contexte. */
  advance(seconds: number): void;
  /** Gains branchés sur ce bus de la plateforme. */
  into(bus: string): readonly FakeNode[];
}

export function fakeAudio(): FakeAudio {
  const nodes: FakeNode[] = [];
  const starts: { at: number; offset: number }[] = [];
  const stops: { at: number; until: number; source: Record<string, unknown> }[] = [];
  const param = (value: number): Record<string, unknown> => {
    const p: Record<string, unknown> = { value };
    p.setTargetAtTime = (target: number): void => {
      p.value = target;
    };
    p.setValueAtTime = p.setTargetAtTime;
    p.linearRampToValueAtTime = p.setTargetAtTime;
    p.cancelScheduledValues = (): void => undefined;
    return p;
  };
  const node = (): FakeNode => {
    const made: FakeNode & Record<string, unknown> = {
      to: [],
      gain: param(1) as unknown as { value: number },
      frequency: param(0),
      Q: param(1),
      pan: param(0),
      playbackRate: param(1),
      connect: (target: FakeNode): void => {
        made.to.push(target);
      },
      disconnect: (): void => undefined,
      start: (at: number, offset = 0): void => {
        starts.push({ at, offset });
      },
      stop: (until = clock.currentTime): void => {
        stops.push({ at: clock.currentTime, until, source: made });
      },
    };
    nodes.push(made);
    return made;
  };
  const buses = new Map<string, FakeNode>();
  const bus = (name: string): FakeNode => {
    const known = buses.get(name) ?? node();
    buses.set(name, known);
    return known;
  };
  const clock = {
    currentTime: 0,
    createGain: node,
    createStereoPanner: node,
    createBiquadFilter: node,
    createBufferSource: node,
  };
  const context = clock as unknown as BaseAudioContext;
  return {
    starts,
    stops,
    now: () => clock.currentTime,
    advance: (seconds) => {
      const before = clock.currentTime;
      clock.currentTime += seconds;
      // Une source arrivée à son arrêt prévient, comme dans un navigateur.
      for (const { until, source } of [...stops])
        if (until > before && until <= clock.currentTime)
          (source.onended as (() => void) | null)?.();
    },
    host: { context, bus: (name) => bus(name) as unknown as AudioNode },
    into: (name) => nodes.filter((n) => n.to.includes(bus(name))),
  };
}

export const fakeRandom = {
  int: (a: number): number => a,
  float: (a: number, b: number): number => (a + b) / 2,
} as unknown as MusicOptions['random'];

export const fakeLoad = (): Promise<AudioBuffer> =>
  Promise.resolve({ duration: 70, length: 1, numberOfChannels: 1 } as unknown as AudioBuffer);

/** L'hôte de chaque monde d'essai: il annonce les silences, que les régies ne font que lire. */
const hosts = new WeakMap<WorldState, HostCalm>();

/** L'hôte regarde `world` à cette heure de session (s) et écrit son annonce dans le lieu courant. */
export function announce(
  content: Content,
  world: WorldState,
  time: number,
  table: MusicTable,
): void {
  const host = hosts.get(world) ?? new HostCalm(table, content, 0);
  hosts.set(world, host);
  const calm = host.look(world, time);
  const { place } = world.common;
  const def = content.places[place];
  if (def === undefined) return;
  const state = (world.places[place] ??= createPlaceState(content, def));
  state.calm = calm.map(([from, to]) => [from, to]);
}

/** Une machine: la régie du joueur `local`, avec la table livrée, sur l'état qu'elle voit. */
export function machine(
  content: Content,
  world: WorldState,
  local: 0 | 1 = 0,
  table: MusicTable = loadMusicTable(),
  /** Heure de session (s) lue par cette machine, d'après le temps écoulé (s); le même par défaut. */
  session: (elapsed: number) => number = (elapsed) => elapsed,
): {
  readonly director: ReturnType<typeof createMusicDirector>;
  readonly audio: FakeAudio;
  readonly send: (event: GameEvent) => void;
  /** Laisse passer `seconds` de jeu, puis les décodages. */
  readonly wait: (seconds: number) => Promise<void>;
} {
  const listeners: ((event: GameEvent) => void)[] = [];
  const view = {
    content,
    localIndex: () => local,
    world: () => world,
    onEvent: (listener: (event: GameEvent) => void) => {
      listeners.push(listener);
      return () => undefined;
    },
  } as unknown as MusicOptions['view'];
  const audio = fakeAudio();
  const director = createMusicDirector({
    host: audio.host,
    view,
    table,
    assetUrl: (file) => `/${file}`,
    random: fakeRandom,
    load: fakeLoad,
    sessionNow: () => session(audio.now()) * 1000,
  });
  return {
    director,
    audio,
    send: (event) => {
      for (const listener of listeners) listener(event);
    },
    wait: async (seconds) => {
      for (let t = 0; t < seconds; t += 0.5) {
        audio.advance(0.5);
        announce(content, world, session(audio.now()), table);
        director.frame(0.5);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    },
  };
}
