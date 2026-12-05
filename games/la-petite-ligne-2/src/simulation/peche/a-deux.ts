/**
 * Pêche à deux (prise unique `crew: "pair"`): l'un à la canne, l'autre à l'épuisette.
 *
 * - Avant la fatigue, le poisson alterne élans (d'un côté) et souffles. À la canne, on sent le côté
 *   et l'on tient la touche pendant les élans (tenir pendant un souffle la brusque).
 * - Fatiguée, elle plonge d'un côté (la canne le sent), fait des bulles puis remonte de ce côté
 *   (l'épuisette la voit). L'épuisette plonge dans le bon couloir pendant la remontée, la canne
 *   tenue: elle est sortie. Sinon elle replonge, un peu reposée; on recommence.
 *
 * Les phases sont une fonction pure de la graine de la ligne et du temps: l'hôte et l'invité les
 * lisent sans réseau. Seuls les gestes partent (`fish_hold`, `fish_net`); l'hôte juge.
 *
 * Gestes datés: l'écran de l'invité dessine les phases sur le pas de son dernier état reçu, en
 * retard sur l'hôte (jusqu'à plus d'une seconde sur une machine lente). Chaque geste porte le pas
 * que l'écran montrait (`tick`), et l'hôte le juge sur ce pas (`gestureTick`) plutôt que sur le
 * sien: les fenêtres ne changent pas, seule la référence de temps change.
 */
import { createRandom, deriveSeed } from '@duo/sdk/sim';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { DeepReadonly } from '../../etat/monde';
import type { FishingLine, PairFight } from '../../etat/peche';
import { SIM_DT } from '../noyau/constantes';
import { FISHING } from './reglages';

/** Couloir vu de la berge: gauche, milieu, droite. */
export type Lane = -1 | 0 | 1;

export interface PairPhase {
  /** `pull`, `rest`: avant la fatigue; `dive`, `rise`: fatiguée. */
  kind: 'pull' | 'rest' | 'dive' | 'rise';
  side: Lane;
  /** Secondes écoulées dans la phase, et sa durée. */
  into: number;
  length: number;
  /** Les bulles paraissent quand la remontée arrive dans moins de `warn` s (aide de l'épuisette). */
  warn: number;
}

const P = FISHING.pair;

function lane(value: number): Lane {
  return value < 0 ? -1 : value > 0 ? 1 : 0;
}

/**
 * Phase du poisson `t` s après la touche (`tiredTick` nul) ou après sa fatigue. `out` évite une
 * allocation à chaque image. `netAid`: aide de l'épuisette (`simulation/aide`), qui allonge la
 * remontée (le temps de plonger) et l'avance des bulles.
 */
export function pairPhaseAt(
  seed: number,
  tiredTick: number | null,
  t: number,
  out: PairPhase = { kind: 'pull', side: 0, into: 0, length: 1, warn: P.warn },
  netAid = 1,
): PairPhase {
  const tired = tiredTick !== null;
  const random = createRandom(deriveSeed(seed, tired ? `remontee-${String(tiredTick)}` : 'a-deux'));
  const rise = P.rise * netAid;
  let start = 0;
  // Borne: au plus la durée du combat, en phases de la plus courte durée permise.
  for (let i = 0; i < 400; i++) {
    const side = lane(random.int(-1, 2));
    const first = tired
      ? random.float(P.dive.min, P.dive.max)
      : random.float(P.pull.min, P.pull.max);
    const second = tired ? rise : random.float(P.rest.min, P.rest.max);
    out.warn = Math.min(first, P.warn * netAid);
    if (t < start + first) {
      out.kind = tired ? 'dive' : 'pull';
      out.side = side;
      out.into = t - start;
      out.length = first;
      return out;
    }
    start += first;
    if (t < start + second) {
      out.kind = tired ? 'rise' : 'rest';
      out.side = side;
      out.into = t - start;
      out.length = second;
      return out;
    }
    start += second;
  }
  out.kind = tired ? 'dive' : 'rest';
  out.warn = P.warn;
  out.side = 0;
  out.into = 0;
  out.length = 1;
  return out;
}

/** Phase d'un combat à deux à `seconds` (horloge des pas, `tick * SIM_DT`, interpolée ou non). */
export function pairPhase(
  line: DeepReadonly<FishingLine>,
  pair: DeepReadonly<PairFight>,
  seconds: number,
  out?: PairPhase,
): PairPhase {
  const from = (pair.tired ?? pair.since) * SIM_DT;
  return pairPhaseAt(line.seed, pair.tired, Math.max(0, seconds - from), out, pair.netAid ?? 1);
}

/**
 * Secondes à tenir la canne pour la fatiguer: l'aide de la canne (`rodAid`) les raccourcit, comme
 * elle adoucit la pénalité d'un appui à contretemps.
 */
export function pairHoldSeconds(pair: DeepReadonly<PairFight>): number {
  return P.holdSeconds / (pair.rodAid ?? 1);
}

/** Part des forces perdues (0: fraîche, 1: fatiguée). */
export function pairFatigue(pair: DeepReadonly<PairFight>): number {
  return pair.tired !== null ? 1 : Math.min(1, pair.held / pairHoldSeconds(pair));
}

/** Les bulles: la remontée arrive dans moins de `warn` s. */
export function pairWarning(phase: Readonly<PairPhase>): boolean {
  return phase.kind === 'dive' && phase.length - phase.into <= phase.warn;
}

export type NetVerdict = 'landed' | 'deep' | 'side' | 'slack';

/**
 * Pas sur lequel l'hôte juge un geste reçu à son pas `now`, que l'écran du joueur montrait au pas
 * `shown`: ce pas s'il n'est ni dans le futur ni plus vieux que `gestureMaxAgeSeconds`, sinon
 * `now` (geste non daté, ou date douteuse: comme un geste sans retard).
 */
export function gestureTick(now: number, shown: number | undefined): number {
  if (shown === undefined || shown > now) return now;
  return (now - shown) * SIM_DT > P.gestureMaxAgeSeconds ? now : shown;
}

/**
 * Le plongeon montré au pas `shown` vise-t-il une remontée déjà jugée ? Un plongeon raté rejoue
 * le poisson (`missNet`): un geste fait avant, sur l'écran d'alors (double appui, paquet en
 * retard ou dans le désordre), ne se juge plus, ni pour réussir ni pour une seconde pénalité.
 */
export function netAlreadyJudged(
  pair: DeepReadonly<PairFight>,
  shown: number | undefined,
): boolean {
  return shown !== undefined && shown < (pair.judged ?? pair.since);
}

/** Jugement d'un plongeon d'épuisette dans `at`, au pas `tick` (`gestureTick`). */
export function judgeNet(
  line: DeepReadonly<FishingLine>,
  pair: DeepReadonly<PairFight>,
  tick: number,
  at: Lane,
): NetVerdict {
  const phase = pairPhase(line, pair, tick * SIM_DT);
  if (phase.kind !== 'rise') return 'deep';
  if (phase.side !== at) return 'side';
  return pair.down ? 'landed' : 'slack';
}

/**
 * Un pas de l'hôte: forces perdues à tenir la canne, fatigue. Rend `escaped` si le combat a trop
 * duré. `changed`: l'état a bougé (à transmettre).
 */
export function stepPair(
  line: DeepReadonly<FishingLine>,
  pair: PairFight,
  tick: number,
): { changed: boolean; escaped: boolean } {
  let changed = false;
  if (pair.tired === null && pair.down) {
    // Élans jugés sur le pas que l'écran de la canne montrait (son retard au dernier appui).
    const phase = pairPhase(line, pair, Math.max(0, tick - (pair.holdLag ?? 0)) * SIM_DT);
    const before = pair.held;
    const aid = pair.rodAid ?? 1;
    if (phase.kind === 'pull') pair.held = Math.min(120, pair.held + SIM_DT);
    else pair.held = Math.max(0, pair.held - (P.restPenalty / aid) * SIM_DT);
    changed = pair.held !== before;
    if (pair.held >= pairHoldSeconds(pair)) {
      pair.tired = tick;
      changed = true;
    }
  }
  return { changed, escaped: (tick - pair.since) * SIM_DT > P.maxSeconds };
}

/** Après un plongeon raté au pas `tick`: elle replonge, un peu reposée. */
export function missNet(pair: PairFight, tick: number): void {
  pair.judged = tick;
  pair.misses = Math.min(99, pair.misses + 1);
  pair.held = Math.min(pair.held, pairHoldSeconds(pair)) * P.missKeep;
  pair.tired = null;
}

/** Le combat à deux de la ligne de `player`, ou celui où `player` tient l'épuisette. */
export function pairRole(
  lines: DeepReadonly<[FishingLine | null, FishingLine | null]>,
  player: PlayerIndex,
): { role: 'rod' | 'net'; angler: PlayerIndex } | null {
  const mine = lines[player];
  if (mine?.pair !== undefined) return { role: 'rod', angler: player };
  const otherIndex: PlayerIndex = player === 0 ? 1 : 0;
  const other = lines[otherIndex];
  if (other?.pair?.netter === player) return { role: 'net', angler: otherIndex };
  return null;
}
