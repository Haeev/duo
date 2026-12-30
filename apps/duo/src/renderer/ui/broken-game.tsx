// Carte d'un jeu abîmé dans la bibliothèque: elle ne lance rien, dit ce qui se passe et quoi faire.
import type { JSX, Ref } from 'preact';
import type { BrokenGameView } from '../../shared/state';
import { send } from '../bridge';
import { t } from '../textes';
import { Icon } from './components';
import { UpdateBanner } from './update-banner';

function explain({ state, name }: BrokenGameView): string {
  switch (state) {
    case 'mending':
      return t.abime.repare(name);
    case 'disk-full':
      return t.abime.disquePlein(name);
    case 'offline':
      return t.abime.horsLigne(name);
    case 'failed':
      return t.abime.retenu(name);
  }
}

export function BrokenGameCard({
  game,
  focusRef,
}: {
  game: BrokenGameView;
  focusRef: Ref<HTMLElement> | null;
}): JSX.Element {
  const testId = `abime-${game.id}`;
  const text = `${testId}-texte`;
  return (
    <div class="vignette-cadre">
      <div
        class="vignette vignette-abimee"
        role="group"
        tabIndex={0}
        ref={focusRef as Ref<HTMLDivElement>}
        aria-label={`${game.name}, ${t.abime.mention}`}
        aria-describedby={text}
        data-testid={testId}
        data-etat={game.state}
      >
        <span class="vignette-image vignette-sans-image" aria-hidden="true">
          <Icon name="warning" />
        </span>
        <span class="vignette-nom">{game.name}</span>
        <span class="petit texte-second">{t.abime.mention}</span>
      </div>
      <p id={text} class="petit" role="status" data-testid={text}>
        {explain(game)}
      </p>
      <UpdateBanner game={{ ...game, version: '' }} />
      {game.state !== 'mending' && (
        <div class="bandeau-maj-actions">
          <button
            type="button"
            class="bouton bouton-principal"
            data-testid={`${testId}-reessayer`}
            onClick={() => {
              void send('update:retry', null);
            }}
          >
            {t.abime.reessayer}
          </button>
          <button
            type="button"
            class="bouton bouton-secondaire"
            data-testid={`${testId}-fichier`}
            onClick={() => {
              void send('library:install-file', null);
            }}
          >
            {t.abime.installerFichier}
          </button>
        </div>
      )}
    </div>
  );
}
