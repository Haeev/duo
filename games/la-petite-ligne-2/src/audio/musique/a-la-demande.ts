/**
 * La musique jouée à l'instrument, lue après la première image. D'ici là, un remplaçant tient
 * l'horloge de l'air (celle de la session, la même pour les deux joueurs) et retient ce qu'on lui
 * demande: l'air se joue et se juge dès maintenant, et le son y entre là où il en est quand le lot
 * arrive. Le décompte dure 2,4 s au moins et rien n'est perdu si le lot vient avant sa fin.
 */
import { createLot } from '../../interface/a-la-demande';
import type { StageSound } from '../../simulation/musique/poste';
import { MUSIC } from '../../simulation/musique/reglages';
import type { GameStageOptions } from './jouee';
import type { StageAudio } from './scene';

type Start = Parameters<StageSound['start']>[0];
type Note = Parameters<StageSound['note']>[0];
type Tuning = Parameters<NonNullable<StageSound['tuning']>>[0];

export interface LateStage extends StageSound {
  airAt(timeStampMs: number): number | null;
  tuning(spec: Tuning): void;
  /** À chaque image: demande le lot, puis lui passe la main. */
  frame(): void;
  dispose(): void;
}

/** Une note demandée avant l'arrivée du lot, et son numéro une fois jouée pour de bon. */
interface Held {
  readonly spec: Note;
  sour: boolean;
  played: number | null;
}

export function createLateStage(
  options: GameStageOptions,
  read: () => Promise<{
    readonly createGameStage: (options: GameStageOptions) => StageAudio;
  }> = () => import('./jouee'),
): LateStage {
  const lot = createLot(read);
  let real: StageAudio | null = null;
  let disposed = false;
  let told = false;
  let air: { readonly spec: Start; level: number } | null = null;
  let tune: Tuning = null;
  /** Notes tenues, par numéro négatif: ceux du vrai son sont positifs. */
  const held = new Map<number, Held>();
  let nextHeld = -1;

  let hushed = false;
  /** Comme le vrai son: la musique du lieu ne se tait que si l'air s'entend assez, `level` dit. */
  const hush = (): void => {
    const on = air !== null && air.level > MUSIC.listen.hushAbove;
    if (on === hushed) return;
    hushed = on;
    options.music.hush(on);
  };
  const airNow = (): number | null =>
    air === null ? null : options.sessionNow() - air.spec.startAtMs;

  function takeOver(stage: StageAudio): void {
    real = stage;
    const at = airNow();
    if (air !== null && at !== null) {
      stage.start(air.spec);
      stage.level(air.level);
      for (const note of held.values()) {
        const { atMs, ms } = note.spec;
        // Une note finie, ou frappée avant l'arrivée du son, sonnerait en retard: on la laisse.
        if (atMs === null || atMs + ms <= at) continue;
        note.played = stage.note({ ...note.spec, sour: note.spec.sour || note.sour });
      }
      air = null;
    }
    if (tune !== null) stage.tuning?.(tune);
    tune = null;
  }

  return {
    frame() {
      if (disposed || real !== null) return;
      const loaded = lot.get();
      if (loaded !== null) {
        takeOver(loaded.createGameStage(options));
        return;
      }
      lot.want(air !== null || tune !== null);
      if (!lot.lost() || told) return;
      told = true;
      options.warn?.('musique jouée: son introuvable, les airs se jouent en silence');
    },
    start(spec) {
      held.clear();
      if (real !== null) {
        real.start(spec);
        return;
      }
      // Un air en chasse un autre: la musique revient jusqu'à ce que `level` dise s'il s'entend.
      air = null;
      hush();
      air = { spec, level: 1 };
      lot.renew();
    },
    airNow: () => (real === null ? airNow() : real.airNow()),
    airAt(timeStampMs) {
      if (real !== null) return real.airAt(timeStampMs);
      const at = airNow();
      return at === null ? null : at - (performance.now() - timeStampMs);
    },
    note(spec) {
      if (real !== null) return real.note(spec);
      const id = nextHeld;
      nextHeld -= 1;
      if (air !== null) held.set(id, { spec, sour: false, played: null });
      return id;
    },
    sour(id) {
      const early = held.get(id);
      if (early === undefined) {
        if (id > 0) real?.sour(id);
      } else if (real === null) early.sour = true;
      else if (early.played !== null) real.sour(early.played);
    },
    level(gain) {
      if (real !== null) {
        real.level(gain);
        return;
      }
      if (air === null) return;
      air.level = gain;
      hush();
    },
    stop() {
      held.clear();
      if (real !== null) {
        real.stop();
        return;
      }
      if (air === null) return;
      air = null;
      hush();
    },
    tuning(spec) {
      if (real === null) tune = spec;
      else real.tuning?.(spec);
    },
    dispose() {
      disposed = true;
      air = null;
      held.clear();
      real?.dispose();
    },
  };
}
