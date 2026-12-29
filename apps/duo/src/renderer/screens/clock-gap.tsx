// Deux ordinateurs qui ne sont pas à la même heure: dire lequel corriger, au lieu de « date inconnue »
// partout sans explication.
import type { JSX } from 'preact';
import type { AppState } from '../../shared/state';
import { t } from '../textes';
import { Icon } from '../ui/components';

/** Jour et heure en entier: l'année est souvent ce qui est faux. */
function fullDate(at: number): string {
  return new Date(at).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
}

export function ClockGap({ state }: { state: AppState }): JSX.Element | null {
  const gap = state.clocks ?? null;
  if (gap === null) return null;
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
      <span>{horloges.heures(fullDate(gap.here), fullDate(gap.there), name)}</span>
      <span>{where}</span>
      <span class="texte-second">{horloges.suite}</span>
    </div>
  );
}
