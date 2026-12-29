/** Contexte audio factice qui retient les niveaux demandés, et une régie de musique sur un vrai monde. */
import { createMusicDirector, type MusicOptions } from '../src/audio/musique/regie';
import { loadMusicTable } from '../src/audio/musique/table';
import type { Content } from '../src/donnees/charger';
import type { WorldState } from '../src/etat/monde';
import type { GameEvent } from '../src/simulation/noyau/evenements';

/** Nœud factice: ses branchements, et la dernière valeur demandée de son gain. */
export interface FakeNode {
  readonly to: FakeNode[];
  readonly gain: { value: number };
}

export interface FakeAudio {
  readonly host: MusicOptions['host'];
  /** Gains branchés sur ce bus de la plateforme. */
  into(bus: string): readonly FakeNode[];
}

export function fakeAudio(): FakeAudio {
  const nodes: FakeNode[] = [];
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
      start: (): void => undefined,
      stop: (): void => undefined,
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
  const context = {
    currentTime: 0,
    createGain: node,
    createStereoPanner: node,
    createBiquadFilter: node,
    createBufferSource: node,
  } as unknown as BaseAudioContext;
  return {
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

/** Une machine: la régie du joueur `local`, avec la table livrée, sur l'état qu'elle voit. */
export function machine(
  content: Content,
  world: WorldState,
  local: 0 | 1 = 0,
): {
  readonly director: ReturnType<typeof createMusicDirector>;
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
  const director = createMusicDirector({
    host: fakeAudio().host,
    view,
    table: loadMusicTable(),
    assetUrl: (file) => `/${file}`,
    random: fakeRandom,
    load: fakeLoad,
  });
  return {
    director,
    send: (event) => {
      for (const listener of listeners) listener(event);
    },
    wait: async (seconds) => {
      for (let t = 0; t < seconds; t += 0.5) director.frame(0.5);
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
  };
}
