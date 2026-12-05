// Case « Plein écran » et sa touche, partagée par l'onglet Réglages (E16) et le panneau local
// « Réglages et touches » ouvert par le menu du jeu (ADR 0025). Elle suit l'état réel de la
// fenêtre, que le changement vienne d'ici, de F11 ou du menu de macOS.
import type { JSX, RefObject } from 'preact';
import type { AppState } from '../../shared/state';
import { send } from '../bridge';
import { fullscreenKey, t } from '../textes';

export function FullscreenSetting({
  state,
  inputRef,
}: {
  state: AppState;
  inputRef?: RefObject<HTMLInputElement | null>;
}): JSX.Element {
  const key = fullscreenKey(state.platform);
  return (
    <>
      <label class="case-a-cocher">
        <input
          type="checkbox"
          ref={inputRef ?? null}
          checked={state.fullscreen}
          aria-describedby="plein-ecran-aide"
          data-testid="reglages-plein-ecran"
          onChange={(event) => {
            void send('window:set-fullscreen', { fullscreen: event.currentTarget.checked });
          }}
        />
        <span>{t.reglages.pleinEcran}</span>
        <kbd class="touche">{key}</kbd>
      </label>
      <p id="plein-ecran-aide" class="petit texte-second">
        {t.reglages.pleinEcranAide(key)}
      </p>
    </>
  );
}
