// Une scène fige l'heure du jeu, pas la rue (JH02): les passants d'Hautefonte marchent encore, puis
// l'heure les rattrape. Personne ne recule, ne saute, n'apparaît ni ne disparaît en pleine rue; on ne
// monte et ne descend qu'aux trams de l'heure du jeu.
import { beforeAll, describe, expect, it } from 'vitest';
import { CROWD_AHEAD, CrowdAhead } from '../../src/rendu/foule/avance';
import { type CrowdWalker, crowdAtTime } from '../../src/simulation/foule';
import { SIM_DT } from '../../src/simulation/noyau/constantes';
import { crowdStage, h, nobodyRunOver, RUSH } from '../aides-passants';

const DAY = 5 * 1440;
const EVERYWHERE = { minX: -1e9, minY: -1e9, maxX: 1e9, maxY: 1e9 };

let stage: Awaited<ReturnType<typeof crowdStage>>;
beforeAll(async () => {
  stage = await crowdStage();
}, 60_000);

/** Joue `seconds` secondes depuis `at`, l'heure figée entre 2 s et `held` s plus tard. */
function* street(
  at: number,
  held: number,
  seconds: number,
): Generator<{ t: number; game: number; frozen: boolean; walkers: readonly CrowdWalker[] }> {
  const { plan } = stage;
  const ahead = new CrowdAhead(plan.secondsPerMinute);
  const out: CrowdWalker[] = [];
  let game = DAY + at;
  const steps = 3;
  for (let tick = 0; tick * SIM_DT < seconds; tick += steps) {
    const t = tick * SIM_DT;
    const frozen = t >= 2 && t < 2 + held;
    if (!frozen && tick > 0) game += (steps * SIM_DT) / plan.secondsPerMinute;
    ahead.follow(tick, game);
    const n = crowdAtTime(plan, game + ahead.minutesAhead, EVERYWHERE, out, 4000, ahead);
    yield { t, game, frozen, walkers: out.slice(0, n) };
  }
}

/** Part d'un vrai tram, ou va en prendre un (les trains du quai 9, eux, ne se voient pas). */
const linked = (w: CrowdWalker, end: 'from' | 'to'): boolean => {
  const stops = stage.plan.corridors[w.corridor]?.lanes?.stops;
  return (stops?.[(w.dir === 0) === (end === 'from') ? 0 : 1]?.passages ?? null) !== null;
};

function shown(ahead: CrowdAhead, tick: number, game: number): number {
  ahead.follow(tick, game);
  return game + ahead.minutesAhead;
}

describe('l’heure des passants', () => {
  it('avance pendant la scène, se laisse rattraper sans reculer, et retrouve l’heure du jeu', () => {
    const ahead = new CrowdAhead(2);
    let tick = 0;
    let game = 100;
    const go = (seconds: number, frozen: boolean): number[] =>
      Array.from({ length: Math.round(seconds / SIM_DT) }, () => {
        tick += 1;
        if (!frozen) game += SIM_DT / 2;
        return shown(ahead, tick, game);
      });
    ahead.follow(tick, game);
    expect(go(4, false).at(-1)).toBeCloseTo(102, 6);
    expect(go(20, true).at(-1)).toBeCloseTo(112, 6);
    expect(ahead.gameAt(107)).toBeCloseTo(102, 6);
    const back = go(100, false);
    back.reduce((a, b) => {
      expect(b).toBeGreaterThan(a);
      return b;
    });
    expect(back.at(-1)).toBeCloseTo(game, 6);
    // Ce qu'elle a dit reste vrai: la densité d'un départ ne change pas après coup.
    expect(ahead.gameAt(107)).toBeCloseTo(102, 6);
    for (const minute of [101, 104, 120, 140])
      expect(ahead.gameAt(ahead.shownAt(minute))).toBeCloseTo(minute, 6);
    expect(CROWD_AHEAD.pace).toBeGreaterThan(0.5);
  });

  it('s’arrête quand le jeu est en pause: les pas de l’hôte ne passent plus', () => {
    const ahead = new CrowdAhead(2);
    for (let i = 0; i < 3; i++) expect(shown(ahead, 10, 100)).toBe(100);
  });

  // Limite connue (`src/simulation/foule/README.md`): l'état ne garde pas la durée des scènes. Si ce cas change,
  // c'est qu'elle est levée, ou qu'elle s'aggrave.
  it('une machine qui recharge après une scène montre d’autres passants, le temps du rattrapage', () => {
    const { plan } = stage;
    const spm = plan.secondsPerMinute;
    const stayed = new CrowdAhead(spm);
    const reloaded = new CrowdAhead(spm);
    const scene = 60;
    let game = DAY + h(17, 50);
    let apart = 0;
    let most = 0;
    for (let tick = 0; tick * SIM_DT < scene + 400; tick++) {
      const after = tick * SIM_DT - scene;
      if (after > 0) {
        game += SIM_DT / spm;
        reloaded.follow(tick, game);
      }
      stayed.follow(tick, game);
      const gap = stayed.minutesAhead - reloaded.minutesAhead;
      if (after <= 0) continue;
      most = Math.max(most, gap);
      if (gap > 0.01) apart = after;
    }
    // Une scène de 60 s: 29 minutes de jeu d'écart au retour, cinq minutes réelles pour l'effacer.
    expect(most).toBeCloseTo(scene / spm, 0);
    expect(apart).toBeGreaterThan(290);
    expect(apart).toBeLessThan(301);
  });

  it('revient à l’heure du jeu après une nuit', () => {
    const ahead = new CrowdAhead(2);
    shown(ahead, 0, 100);
    expect(shown(ahead, 60, 100)).toBeCloseTo(101, 6);
    expect(shown(ahead, 62, 900)).toBe(900);
  });

  it('est la même sur les deux machines, que l’état arrive à chaque pas ou par paquets', () => {
    const [host, guest] = [new CrowdAhead(2), new CrowdAhead(2)];
    let game = 100;
    for (let tick = 0; tick < 9000; tick++) {
      if (tick < 300 || (tick >= 1500 && tick < 4000) || tick >= 4600) game += SIM_DT / 2;
      shown(host, tick, game);
      if (tick % 4 !== 0) continue;
      // Deux centièmes de minute de jeu: cinq centimètres de marche.
      expect(Math.abs(shown(guest, tick, game) - game - host.minutesAhead)).toBeLessThan(0.02);
    }
  });
});

describe('les passants d’Hautefonte pendant une scène', () => {
  it('sans scène, rien ne change', () => {
    const { plan } = stage;
    const plain: CrowdWalker[] = [];
    for (const { game, walkers } of street(h(8, 20), 0, 6)) {
      const n = crowdAtTime(plan, game, EVERYWHERE, plain, 4000);
      expect(walkers).toEqual(plain.slice(0, n));
    }
  });

  it('aucune rame qui finit son mouvement ne les traverse, et personne ne saute', () => {
    nobodyRunOver(
      stage,
      RUSH.filter((_, i) => i % 6 === 0),
      true,
    );
  }, 20_000);

  it.each([
    ['le matin', h(8, 10)],
    ['le soir', h(17, 50)],
  ])('%s, ils marchent encore, et personne ne saute, ne recule ni ne surgit', (_, at) => {
    let last = new Map<number, CrowdWalker>();
    const faults: string[] = [];
    let walked = 0;
    let first = 0;
    const counts = { scene: Infinity, start: 0 };
    for (const { t, frozen, walkers } of street(at, 25, 160)) {
      const now = new Map(walkers.map((w) => [w.id, { ...w }]));
      if (t === 0) counts.start = walkers.length;
      if (frozen) counts.scene = Math.min(counts.scene, walkers.length);
      for (const [id, w] of now) {
        const was = last.get(id);
        if (was === undefined) {
          // Il part du bout de son chemin, ou descend du tram.
          if (t > 0 && w.along > 0.6) faults.push(`${t.toFixed(1)} s: ${String(id)} surgit`);
          if (t > 0 && frozen && linked(w, 'from'))
            faults.push(`${t.toFixed(1)} s: ${String(id)} descend d’un tram absent`);
          continue;
        }
        const moved = Math.hypot(w.x - was.x, w.y - was.y);
        if (moved > 0.4) faults.push(`${t.toFixed(1)} s: ${String(id)} saute ${moved.toFixed(2)}`);
        if (w.along < was.along - 1e-6 && Math.abs(w.length - was.length) < 1e-6)
          faults.push(`${t.toFixed(1)} s: ${String(id)} recule`);
        if (frozen && t > 3 && t < 3.2) {
          first += 1;
          if (moved > 0.02) walked += 1;
        }
      }
      for (const [id, was] of last)
        if (!now.has(id)) {
          if (was.length - was.along > 0.8)
            faults.push(`${t.toFixed(1)} s: ${String(id)} disparaît en route`);
          if (frozen && t > 2.2 && linked(was, 'to'))
            faults.push(`${t.toFixed(1)} s: ${String(id)} monte dans un tram absent`);
        }
      last = now;
    }
    expect(faults.slice(0, 12)).toEqual([]);
    expect(walked / first).toBeGreaterThan(0.75);
    // La rue ne se vide pas pendant la scène.
    expect(counts.scene).toBeGreaterThan(counts.start * 0.8);
  });
});
