// Le son d'un air joué à l'instrument n'est plus au démarrage: ce que le joueur entend et fait
// quand son code n'est pas encore là, et la borne d'une image restée noire.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createLateStage, type LateStage } from '../src/audio/musique/a-la-demande';
import { LISTENING } from '../src/audio/musique/contexte';
import type { StageAudio } from '../src/audio/musique/scene';
import { loadMusicTable } from '../src/audio/musique/table';
import type { AirScore } from '../src/donnees/schemas/air';
import { gameContent, newSim } from './aides';
import { ears } from './aides-oreille';

const SCORE = { tempo: 96, startMs: 0, lengthMs: 20_000 } as unknown as AirScore;
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
const note = (atMs: number | null, ms = 500, midi = 67) =>
  ({
    who: atMs === null ? 'me' : 'partner',
    timbre: 'cornet',
    midi,
    atMs,
    ms,
    sour: false,
    cents: 0,
  }) as const;

/** Le remplaçant, une heure de session à la main, un lot qui arrive quand on le dit. */
function waiting(): {
  stage: LateStage;
  clock: { ms: number };
  asked: () => number;
  arrive: () => Promise<void>;
  calls: string[];
  hush: ReturnType<typeof vi.fn<(on: boolean) => void>>;
} {
  const clock = { ms: 0 };
  const calls: string[] = [];
  const hush = vi.fn<(on: boolean) => void>();
  let asked = 0;
  let open: (value: { createGameStage: () => StageAudio }) => void = () => undefined;
  const lot = new Promise<{ createGameStage: () => StageAudio }>((resolve) => (open = resolve));
  let id = 0;
  const real: StageAudio = {
    start: ({ air, startAtMs }) => void calls.push(`start ${air} ${String(startAtMs)}`),
    level: (gain) => void calls.push(`level ${String(gain)}`),
    note: ({ atMs, midi, sour }) => {
      calls.push(`note ${String(midi)} ${String(atMs)}${sour ? ' fausse' : ''}`);
      return (id += 1);
    },
    sour: (played) => void calls.push(`sour ${String(played)}`),
    stop: () => void calls.push('stop'),
    airNow: () => 1234,
    airAt: () => 4321,
    tuning: (spec) => void calls.push(`tuning ${spec === null ? 'rien' : String(spec.midi)}`),
    prepare: () => Promise.resolve(),
    dispose: () => void calls.push('dispose'),
  };
  const stage = createLateStage({ music: { hush }, sessionNow: () => clock.ms } as never, () => {
    asked += 1;
    return lot;
  });
  return {
    stage,
    clock,
    calls,
    hush,
    asked: () => asked,
    async arrive() {
      open({ createGameStage: () => real });
      await settle();
      stage.frame();
    },
  };
}

describe('le son d’instrument arrive après la première image', () => {
  it('rien n’est lu avant la première image; ensuite, sans attendre qu’on joue', () => {
    const { stage, asked } = waiting();
    expect(asked()).toBe(0);
    stage.frame();
    stage.frame();
    expect(asked()).toBe(1);
  });

  it('lot là avant l’air: tout passe au vrai son', async () => {
    const { stage, calls, arrive } = waiting();
    stage.frame();
    await arrive();
    stage.start({ air: 'a', score: SCORE, startAtMs: 3000, leadMs: 2500 });
    stage.level(1);
    stage.sour(stage.note(note(null)));
    expect(calls).toEqual(['start a 3000', 'level 1', 'note 67 null', 'sour 1']);
    expect(stage.airNow()).toBe(1234);
    expect(stage.airAt(0)).toBe(4321);
  });

  it('première note avant le lot: l’air avance à l’heure commune, la musique du lieu se tait', () => {
    const { stage, clock, hush } = waiting();
    stage.frame();
    stage.start({ air: 'a', score: SCORE, startAtMs: 3000, leadMs: 2500 });
    stage.level(1);
    expect(hush).toHaveBeenLastCalledWith(true);
    expect(stage.airNow()).toBe(-3000);
    clock.ms = 3400;
    expect(stage.airNow()).toBe(400);
    expect(stage.airAt(performance.now() - 100)).toBeCloseTo(300, -1);
    // Loin de qui joue, la musique du lieu revient.
    stage.level(0);
    expect(hush).toHaveBeenLastCalledWith(false);
  });

  it('le lot arrive en plein air: l’accompagnement part, les notes à venir sonnent, pas les passées', async () => {
    const { stage, clock, calls, arrive } = waiting();
    stage.frame();
    stage.start({ air: 'a', score: SCORE, startAtMs: 3000, leadMs: 2500 });
    stage.level(0.5);
    const [past, struck, long, next] = [
      stage.note(note(0, 500, 60)),
      stage.note(note(null, 500, 62)),
      stage.note(note(800, 900, 64)),
      stage.note(note(2000, 500, 65)),
    ];
    expect(new Set([past, struck, long, next]).size).toBe(4);
    stage.sour(long);
    clock.ms = 4000;
    await arrive();
    expect(calls).toEqual(['start a 3000', 'level 0.5', 'note 64 800 fausse', 'note 65 2000']);
    // Les numéros donnés d'avance valent toujours, sans jamais viser la note d'un autre.
    stage.sour(next);
    stage.sour(past);
    expect(calls.at(-1)).toBe('sour 2');
    expect(calls).toHaveLength(5);
  });

  it('air abandonné, ou accordage lâché, avant l’arrivée: rien ne sonne après coup', async () => {
    const { stage, calls, arrive, hush } = waiting();
    stage.frame();
    stage.start({ air: 'a', score: SCORE, startAtMs: 3000, leadMs: 2500 });
    stage.level(1);
    stage.note(note(500));
    stage.stop();
    expect(hush).toHaveBeenLastCalledWith(false);
    stage.tuning({ timbre: 'cornet', midi: 69, cents: 12, holding: true });
    stage.tuning(null);
    expect(stage.airNow()).toBeNull();
    await arrive();
    expect(calls).toEqual([]);
  });

  it('accordage en cours à l’arrivée: le diapason sonne', async () => {
    const { stage, calls, arrive } = waiting();
    stage.frame();
    stage.tuning({ timbre: 'cornet', midi: 69, cents: 12, holding: true });
    await arrive();
    expect(calls).toEqual(['tuning 69']);
  });

  it('code introuvable: dit une fois au journal, et l’air se joue quand même', async () => {
    const warn = vi.fn<(message: string) => void>();
    const now = vi.spyOn(performance, 'now').mockReturnValue(0);
    const stage = createLateStage(
      { music: { hush: () => undefined }, sessionNow: () => 5000, warn } as never,
      () => Promise.reject(new Error('absent')),
    );
    for (const at of [0, 2000, 6000, 20_000, 40_000]) {
      now.mockReturnValue(at);
      stage.frame();
      await settle();
      stage.frame();
    }
    now.mockRestore();
    expect(warn.mock.calls).toEqual([
      ['musique jouée: son introuvable, les airs se jouent en silence'],
    ]);
    stage.start({ air: 'a', score: SCORE, startAtMs: 3000, leadMs: 2500 });
    expect(stage.airNow()).toBe(2000);
  });

  it('main.ts passe par lui, à chaque image', () => {
    const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    expect(main).toContain('createLateStage({');
    expect(main).toMatch(/music\.frame\(frame\.dt\);\s*stageSound\.frame\(\);/);
  });

  it('le vrai module s’y branche', async () => {
    const { createGameStage } = await import('../src/audio/musique/jouee');
    expect(createGameStage).toBeTypeOf('function');
  });
});

describe('image restée noire à l’arrivée', () => {
  it('le thème part à la borne, puis la musique du lieu', async () => {
    const content = gameContent();
    const { world } = newSim(content);
    Object.assign(world.common, { place: 'aubrune', phase: 'day', weather: 'clear', day: 3 });
    world.minutes = 600;
    const table = loadMusicTable();
    const theme = table.jingles['arrivee-aubrune']?.file ?? '';
    const pause = { on: false };
    const heard = await ears(content, () => world, { lit: () => false, paused: () => pause.on });
    const { darkWaitSeconds } = LISTENING.table;
    await heard.frames(darkWaitSeconds / 2);
    // Une pause ne compte pas: l'image ne pouvait pas s'éclairer.
    pause.on = true;
    await heard.frames(darkWaitSeconds);
    pause.on = false;
    await heard.frames(darkWaitSeconds / 2 - 1);
    expect(heard.heard(theme)).toEqual([]);
    await heard.frames(2);
    expect(heard.heard(theme)).toHaveLength(1);
    await heard.frames(table.timing.arrivalHoldSeconds + 2);
    expect(heard.director.state().track).toBe('bourg-matin');
    heard.dispose();
  });
});
