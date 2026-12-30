/** L'horloge de la scène: à chaque seconde, ce que fait le câble. Rien d'ici ne part vers un écran. */
import { AMBIENCE, ANSWER, LOADS, STROKE, TIMES } from './reglages';

export type Moment =
  | { readonly kind: 'eteint' }
  | { readonly kind: 'fremit'; readonly since: number }
  /** `stroke` commence à 1. */
  | { readonly kind: 'effort'; readonly stroke: number; readonly since: number }
  | { readonly kind: 'mou' }
  | { readonly kind: 'mollit'; readonly since: number }
  | { readonly kind: 'silence' }
  | { readonly kind: 'choix' }
  | { readonly kind: 'rattrape'; readonly since: number }
  | { readonly kind: 'accroche'; readonly since: number }
  | { readonly kind: 'apres'; readonly since: number }
  | { readonly kind: 'fini' };

/** Le moment à `time` secondes, avant que les deux tirent. */
export function momentAt(time: number): Moment {
  if (time < TIMES.tremble) return { kind: 'eteint' };
  if (time < TIMES.pulls) return { kind: 'fremit', since: time - TIMES.tremble };
  if (time < TIMES.slackens) {
    const index = Math.floor((time - TIMES.pulls) / STROKE.period);
    const since = time - TIMES.pulls - index * STROKE.period;
    return since < STROKE.effort && index < LOADS.length
      ? { kind: 'effort', stroke: index + 1, since }
      : { kind: 'mou' };
  }
  if (time < TIMES.silence) return { kind: 'mollit', since: time - TIMES.slackens };
  return time < TIMES.choice ? { kind: 'silence' } : { kind: 'choix' };
}

/** Le moment, `since` secondes après l'appui commun. */
export function answerAt(since: number): Moment {
  if (since < ANSWER.slack) return { kind: 'rattrape', since };
  if (since < ANSWER.slack + ANSWER.hook) return { kind: 'accroche', since: since - ANSWER.slack };
  const after = since - ANSWER.slack - ANSWER.hook;
  return after < ANSWER.after ? { kind: 'apres', since: after } : { kind: 'fini' };
}

const smooth = (t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

/** Ce que le câble tire à cet instant (0 à 1). Part de zéro, sans à-coup. */
export function tensionAt(moment: Moment): number {
  if (moment.kind === 'effort')
    return (
      (LOADS[moment.stroke - 1] ?? 0) * Math.sin((Math.PI * moment.since) / STROKE.effort) ** 2
    );
  if (moment.kind === 'accroche')
    return ANSWER.load * smooth(moment.since / 0.8) * smooth((ANSWER.hook - moment.since) / 0.8);
  return 0;
}

/** Durée de l'effort en cours, ou null: le câble ne porte que pendant un effort. */
export function effortLength(moment: Moment): number | null {
  if (moment.kind === 'effort') return STROKE.effort;
  return moment.kind === 'accroche' ? ANSWER.hook : null;
}

export interface Ambience {
  readonly volet: number;
  readonly ruisseau: number;
  readonly vent: number;
}

/** Les trois sons du dehors, de 1 à 0. */
export function ambienceAt(time: number): Ambience {
  const left = (from: number): number => 1 - smooth((time - from) / AMBIENCE.fade);
  return {
    volet: left(AMBIENCE.volet),
    ruisseau: left(AMBIENCE.ruisseau),
    vent: left(AMBIENCE.vent),
  };
}
