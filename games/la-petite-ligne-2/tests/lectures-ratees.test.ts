// Une lecture ratée, une image longue, un air lointain: ce que la relecture de cf300099 demande
// (EJ01, EJ02, EJ04, EJ05).
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import listening from '../src/audio/donnees/ecoute.json';
import { createSoundReader } from '../src/audio/lecture';
import { createLateStage } from '../src/audio/musique/a-la-demande';
import { createMusicDirector, type MusicOptions } from '../src/audio/musique/regie';
import { loadMusicTable } from '../src/audio/musique/table';
import { Cut } from '../src/rendu/voyage/coupure';
import type { WorldState } from '../src/etat/monde';
import { gameContent, newSim } from './aides';
import { fakeAudio, fakeRandom } from './aides-regie';

const content = gameContent();
const table = loadMusicTable();
const { retrySeconds, answerSeconds, darkWaitSeconds } = listening;
const THEME = table.jingles['arrivee-aubrune']?.file ?? '';
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function morning(): WorldState {
  const { world } = newSim(content);
  Object.assign(world.common, { place: 'aubrune', phase: 'day', weather: 'clear', day: 3 });
  world.minutes = 600;
  return world;
}

/** La régie sur ce monde; `answer` décide du sort de chaque lecture (numéro d'essai, à partir de 1). */
async function director(
  answer: (file: string, turn: number) => 'ok' | 'fail' | 'silent',
  options: { lit?: () => boolean } = {},
): Promise<{
  music: ReturnType<typeof createMusicDirector>;
  started: () => readonly { file: string; at: number; offset: number }[];
  turns: Record<string, number>;
  said: string[];
  clock: () => number;
  frames: (seconds: number, dt?: number) => Promise<void>;
}> {
  const audio = fakeAudio();
  const started: { file: string; at: number; offset: number }[] = [];
  const context = audio.host.context as unknown as Record<string, () => Record<string, unknown>>;
  const make = context.createBufferSource;
  if (make === undefined) throw new Error('contexte factice');
  context.createBufferSource = () => {
    const node = make();
    node.start = (at: number, offset = 0) => {
      started.push({ file: (node.buffer as { file: string }).file, at, offset });
    };
    return node;
  };
  const turns: Record<string, number> = {};
  const said: string[] = [];
  const world = morning();
  const music = createMusicDirector({
    host: audio.host,
    view: {
      content,
      localIndex: () => 0,
      world: () => world,
      onEvent: () => () => undefined,
    } as unknown as MusicOptions['view'],
    table,
    assetUrl: (file) => file,
    random: fakeRandom,
    sessionNow: () => (1_798_000_000 + audio.now()) * 1000,
    warn: (message) => said.push(message),
    load: (file) => {
      const turn = (turns[file] ?? 0) + 1;
      turns[file] = turn;
      const fate = answer(file, turn);
      if (fate === 'silent') return new Promise(() => undefined);
      if (fate === 'fail') return Promise.reject(new Error('lu trop tôt'));
      return Promise.resolve({ file } as unknown as AudioBuffer);
    },
    ...options,
  });
  await settle();
  return {
    music,
    started: () => started,
    turns,
    said,
    clock: () => audio.now(),
    async frames(seconds, dt = 0.1) {
      for (let t = 0; t < seconds - 1e-9; t += dt) {
        audio.advance(dt);
        music.frame(dt);
        await settle();
      }
    },
  };
}

describe('un fichier de musique raté se redemande (EJ01)', () => {
  it('« bourg-matin » raté une fois: il joue dès que l’essai suivant réussit, entier', async () => {
    const heard = await director((file, turn) =>
      file.includes('bourg-matin') && turn === 1 ? 'fail' : 'ok',
    );
    await heard.frames(table.timing.arrivalHoldSeconds + 1);
    expect(heard.music.state().track).toBeNull();
    await heard.frames((retrySeconds[0] ?? 0) + 1);
    expect(heard.music.state().track).toBe('bourg-matin');
    const stems = heard.started().filter(({ file }) => file.includes('bourg-matin'));
    expect(new Set(stems.map(({ file }) => file)).size).toBe(2);
    await heard.frames(20);
    expect(heard.music.state().track).toBe('bourg-matin');
    expect(heard.said.filter((line) => line.includes('perdu'))).toEqual([]);
    heard.music.dispose();
  });

  it('une seule tige ratée: l’air joue sans elle, puis reprend entier au même endroit', async () => {
    const heard = await director((file, turn) =>
      file.includes('bourg-matin-air') && turn === 1 ? 'fail' : 'ok',
    );
    await heard.frames(table.timing.arrivalHoldSeconds + 1);
    expect(heard.music.state().track).toBe('bourg-matin');
    expect(heard.started().some(({ file }) => file.includes('bourg-matin-air'))).toBe(false);
    await heard.frames((retrySeconds[0] ?? 0) + 1);
    const last = heard.started().slice(-2);
    expect(last.map(({ file }) => file).sort()).toEqual([
      'musique/bourg-matin-air.ogg',
      'musique/bourg-matin-fond.ogg',
    ]);
    expect(last[0]).toMatchObject({ at: last[1]?.at, offset: last[1]?.offset });
    const seconds = table.tracks['bourg-matin']?.seconds ?? 0;
    const place = (1_798_000_000 + (last[0]?.at ?? 0)) % seconds;
    expect((last[0]?.offset ?? 0) - table.timing.preroll).toBeCloseTo(place, 1);
    heard.music.dispose();
  });

  it('le thème raté à l’ouverture est là pour la prochaine arrivée', async () => {
    const heard = await director((file, turn) => (file === THEME && turn === 1 ? 'fail' : 'ok'));
    await heard.frames((retrySeconds[0] ?? 0) + 1);
    expect(heard.turns[THEME]).toBe(2);
    heard.music.playJingle('arrivee-aubrune');
    expect(heard.started().at(-1)?.file).toBe(THEME);
    heard.music.dispose();
  });

  it('perdu pour de bon: autant d’essais que d’attentes, et le journal le dit une fois', async () => {
    const heard = await director((file) => (file.includes('bourg-matin') ? 'fail' : 'ok'));
    await heard.frames(80, 0.25);
    const fond = 'musique/bourg-matin-fond.ogg';
    expect(heard.turns[fond]).toBe(1 + retrySeconds.length);
    expect(heard.said.filter((line) => line.includes(fond))).toEqual([
      `musique: fichier illisible: ${fond} (Error: lu trop tôt)`,
      `musique: fichier perdu après ${String(1 + retrySeconds.length)} essais: ${fond}`,
    ]);
    heard.music.dispose();
  });

  it('une lecture qui ne répond jamais compte comme ratée au bout du délai', async () => {
    const heard = await director((file, turn) =>
      file.includes('bourg-matin') && turn === 1 ? 'silent' : 'ok',
    );
    // L'air ne se demande qu'après le thème d'arrivée.
    await heard.frames(table.timing.arrivalHoldSeconds + answerSeconds + 1);
    expect(heard.music.state().track).toBeNull();
    expect(heard.said.join('\n')).toContain(`sans réponse après ${String(answerSeconds)} s`);
    await heard.frames(8);
    expect(heard.music.state().track).toBe('bourg-matin');
    heard.music.dispose();
  });
});

describe('le lecteur commun aux effets et à la musique', () => {
  const buffer = (name: string): AudioBuffer => ({ name }) as unknown as AudioBuffer;

  it('quitter la ville pendant une redemande: sa réponse ne garde rien (EJ05)', async () => {
    const recovered = vi.fn();
    const gate: { open: (value: AudioBuffer) => void } = { open: () => undefined };
    let turn = 0;
    const reader = createSoundReader({
      family: 'audio',
      assetUrl: (file) => file,
      warn: () => undefined,
      recovered,
      load: () => {
        turn += 1;
        if (turn === 1) return Promise.reject(new Error('raté'));
        return new Promise((resolve) => (gate.open = resolve));
      },
    });
    expect(await reader.read('cloche')).toBeNull();
    reader.frame((retrySeconds[0] ?? 0) + 0.1);
    expect(turn).toBe(2);
    reader.abandon('cloche');
    gate.open(buffer('cloche'));
    await settle();
    expect(recovered).not.toHaveBeenCalled();
    expect(reader.missing()).toEqual([]);
    reader.frame(100);
    expect(turn).toBe(2);
  });

  it('une réponse tardive sert encore, une seule fois', async () => {
    const recovered = vi.fn();
    const gates: ((value: AudioBuffer) => void)[] = [];
    const reader = createSoundReader({
      family: 'audio',
      assetUrl: (file) => file,
      warn: () => undefined,
      recovered,
      load: () => new Promise((resolve) => gates.push(resolve)),
    });
    const first = reader.read('cloche');
    reader.frame(answerSeconds + 0.1);
    expect(await first).toBeNull();
    gates[0]?.(buffer('tard'));
    await settle();
    expect(recovered).toHaveBeenCalledTimes(1);
    reader.frame(100);
    expect(gates).toHaveLength(1);
    expect(reader.missing()).toEqual([]);
  });

  it('les attentes ne sont écrites que dans les données', () => {
    for (const file of ['schemas', 'lancement', 'lecture', 'moteur', 'musique/contexte']) {
      const code = readFileSync(new URL(`../src/audio/${file}.ts`, import.meta.url), 'utf8');
      expect(code, file).not.toMatch(/\[\s*2,\s*6,\s*15\s*\]/);
    }
  });
});

describe('image longue au noir (EJ02)', () => {
  it('même borne que le noir du rendu', () => {
    const source = readFileSync(new URL('../src/rendu/voyage/coupure.ts', import.meta.url), 'utf8');
    expect(/const LONGEST_STEP = ([\d.]+);/.exec(source)?.[1]).toBe(
      String(listening.longestFrameSeconds),
    );
  });

  it.each([
    ['des images courtes', [0.1]],
    ['une compilation de 5 s par image', [5]],
    ['un lieu chargé en 12 s, puis des images d’une seconde', [12, 1]],
    ['une fenêtre réduite une minute', [0.1, 0.1, 60, 0.1]],
  ])('%s: jamais le thème avant l’image', async (_name, pattern) => {
    const cut = new Cut();
    cut.start();
    let running = true;
    const heard = await director(() => 'ok', { lit: () => !running });
    let shown: number | null = null;
    for (let i = 0; i < 400 && heard.clock() < 200; i++) {
      const dt = pattern[Math.min(i, pattern.length - 1)] ?? 0.1;
      // Rien ne se compile jamais: le noir tient jusqu'à sa propre borne.
      cut.step(dt, false);
      ({ running } = cut);
      // La lumière remonte: l'image se voit déjà, même si le fondu n'est pas fini (`lit`).
      if (!cut.dark) shown ??= heard.clock();
      await heard.frames(dt, dt);
    }
    const theme = heard.started().find(({ file }) => file === THEME);
    expect(theme).toBeDefined();
    expect(shown).not.toBeNull();
    expect(theme?.at ?? 0).toBeGreaterThanOrEqual(shown ?? Infinity);
    heard.music.dispose();
  });

  it('une image qui ne revient jamais ne retient pas le thème plus que la borne', async () => {
    const heard = await director(() => 'ok', { lit: () => false });
    await heard.frames(darkWaitSeconds - 0.5);
    expect(heard.started()).toEqual([]);
    await heard.frames(1.5);
    expect(heard.started().map(({ file }) => file)).toEqual([THEME]);
    heard.music.dispose();
  });
});

describe('un air lointain, son d’instrument pas encore là (EJ04)', () => {
  it('à 30 m, la musique du lieu ne se tait pas; de près, si', () => {
    const hush = vi.fn<(on: boolean) => void>();
    const stage = createLateStage({ music: { hush }, sessionNow: () => 0 } as never, () =>
      Promise.reject(new Error('absent')),
    );
    const air = { air: 'a', score: { tempo: 96 }, startAtMs: 3000, leadMs: 2500 } as never;
    stage.start(air);
    stage.level(0);
    expect(hush).not.toHaveBeenCalled();
    stage.level(1);
    expect(hush.mock.calls).toEqual([[true]]);
    // Relevé à chaque image: dit une seule fois.
    stage.level(0.9);
    expect(hush).toHaveBeenCalledTimes(1);
    stage.level(0);
    stage.stop();
    expect(hush.mock.calls).toEqual([[true], [false]]);
  });
});
