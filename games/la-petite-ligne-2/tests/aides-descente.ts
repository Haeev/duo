/** La régie d'un joueur écoutée par les essais de la descente et de la coupure. */
import { createMusicDirector, type MusicDirector } from '../src/audio/musique/regie';
import { loadMusicTable } from '../src/audio/musique/table';
import type { WorldState } from '../src/etat/monde';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { gameContent } from './aides';
import { fakeAudio, fakeLoad, fakeRandom } from './aides-regie';

const content = gameContent();
const table = loadMusicTable();

export interface Part {
  readonly file: string;
  readonly from: number;
  /** Fin demandée (s), `null`: jusqu'au bout du fichier. */
  to: number | null;
}

/** La régie d'un joueur, image par image; ce qui part, quand, et jusqu'à quand. */
export async function listenTo(
  world: () => WorldState | null,
  now?: () => number,
): Promise<{
  director: MusicDirector;
  clock: () => number;
  parts: readonly Part[];
  jingles: () => readonly Part[];
  send: (event: GameEvent) => void;
  frames: (seconds: number, each?: () => void) => Promise<void>;
}> {
  const audio = fakeAudio();
  const listeners: ((event: GameEvent) => void)[] = [];
  const parts: Part[] = [];
  const context = audio.host.context as unknown as Record<string, () => Record<string, unknown>>;
  const make = context.createBufferSource;
  if (make === undefined) throw new Error('contexte factice');
  context.createBufferSource = () => {
    const node = make();
    let part: Part | null = null;
    node.start = (at: number) => {
      part = { file: (node.buffer as { file: string }).file, from: at, to: null };
      parts.push(part);
    };
    node.stop = (at: number = audio.now()) => {
      if (part !== null) part.to = at;
    };
    return node;
  };
  const director = createMusicDirector({
    host: audio.host,
    view: {
      content,
      localIndex: () => 0,
      world,
      onEvent: (listener: (event: GameEvent) => void) => {
        listeners.push(listener);
        return () => undefined;
      },
    } as never,
    table,
    assetUrl: (file) => file,
    random: fakeRandom,
    load: async (url) => Object.assign(await fakeLoad(), { file: url }),
    sessionNow: now ?? (() => (1_798_000_000 + audio.now()) * 1000),
  });
  await director.ready();
  const names = new Set(Object.values(table.jingles).map(({ file }) => file));
  return {
    director,
    clock: () => audio.now(),
    parts,
    // Un départ repris dans la même image ne s'est pas entendu.
    jingles: () =>
      parts.filter(({ file, from, to }) => names.has(file) && (to === null || to > from + 0.02)),
    send(event) {
      for (const listener of listeners) listener(event);
    },
    async frames(seconds, each) {
      for (let i = 0; i < Math.round(seconds * SIM_HZ); i++) {
        each?.();
        audio.advance(1 / SIM_HZ);
        director.frame(1 / SIM_HZ);
        if (i % 8 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
      }
    },
  };
}
