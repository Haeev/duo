// Deux ordinateurs qui ne sont pas à la même heure: dire lequel corriger, au lieu de « date inconnue »
// partout sans explication.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { AppState, ClockGapView } from '../../shared/state';
import { t } from '../textes';
import { Icon } from '../ui/components';

const TICK_MS = 5000;

/** Jour et heure en entier: l'année est souvent ce qui est faux. */
function fullDate(at: number): string {
  return new Date(at).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
}

/** Les deux heures avancent à l'écran, comme les horloges qu'elles montrent. */
function useElapsed(gap: ClockGapView): number {
  const since = useRef({ gap, at: performance.now() });
  if (since.current.gap !== gap) since.current = { gap, at: performance.now() };
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      tick((count) => count + 1);
    }, TICK_MS);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return performance.now() - since.current.at;
}

export function ClockGap({ state }: { state: AppState }): JSX.Element | null {
  const gap = state.clocks ?? null;
  return gap === null ? null : <GapCard state={state} gap={gap} />;
}

function GapCard({ state, gap }: { state: AppState; gap: ClockGapView }): JSX.Element {
  const elapsed = useElapsed(gap);
  const name = state.peer.status === 'unknown' ? '' : state.peer.profile.pseudo;
  const { horloges } = t;
  const title = gap.wrong === 'peer' ? horloges.titre.peer(name) : horloges.titre[gap.wrong];
  const where =
    gap.wrong === 'self'
      ? horloges.ici[state.platform]
      : gap.wrong === 'peer'
        ? horloges.labas(name)
        : horloges.deux;
  return (
    <div class="carte ecart-horloge" data-testid="ecart-horloge" role="status">
      <strong class="ligne-icone">
        <Icon name="warning" /> {title}
      </strong>
      <span>
        {horloges.heures(fullDate(gap.here + elapsed), fullDate(gap.there + elapsed), name)}
      </span>
      <span>{where}</span>
      <span class="texte-second">{horloges.suite}</span>
    </div>
  );
}
