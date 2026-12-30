// Carte d'un jeu abîmé dans la bibliothèque: elle ne lance rien, dit ce qui se passe et quoi faire.
import type { JSX, Ref } from 'preact';
import type { BrokenGameView } from '../../shared/state';
import { send } from '../bridge';
import { t } from '../textes';
import { Icon } from './components';
import { UpdateBanner } from './update-banner';

/** Pourquoi, et quoi faire. */
export function explain(game: BrokenGameView): string {
  const { state, name } = game;
  switch (state) {
    case 'mending':
      return game.held === true ? t.abime.ouvre(name) : t.abime.repare(name);
    case 'disk-full':
      return t.abime.disquePlein(name);
    case 'offline':
      return t.abime.horsLigne(name);
    case 'failed':
      return explainFailure(game);
  }
}

function explainFailure({ why, name }: BrokenGameView): string {
  switch (why) {
    case 'held':
      return t.abime.tenu(name);
    case 'stuck':
      return t.abime.muet(name);
    case 'taken':
      return t.abime.repris(name);
    case 'refused':
      return t.abime.refuse(name);
    case 'unsupported':
      return t.abime.duoTropAncien(name);
    case 'not-found':
      return t.abime.introuvable(name);
    case undefined:
      break;
  }
  return t.abime.echec(name);
}

/** Reste en place pendant la réparation, sans effet: démonté, il perdrait le focus. */
function Action({
  label,
  kind,
  testId,
  reason,
  waiting,
  onClick,
}: {
  label: string;
  kind: 'principal' | 'secondaire';
  testId: string;
  reason: string;
  waiting: boolean;
  onClick: () => void;
}): JSX.Element {
  return (
    <button
      type="button"
      class={`bouton bouton-${kind}`}
      data-testid={testId}
      aria-disabled={waiting}
      aria-describedby={reason}
      onClick={() => {
        if (!waiting) onClick();
      }}
    >
      {label}
    </button>
  );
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
  const safe = `${testId}-sauvegardes`;
  const waiting = game.state === 'mending';
  const mention = game.held === true ? t.abime.mentionTenu : t.abime.mention;
  return (
    <div class="vignette-cadre" data-carte={game.id}>
      <div
        class="vignette vignette-abimee"
        role="group"
        tabIndex={0}
        ref={focusRef as Ref<HTMLDivElement>}
        aria-label={`${game.name}, ${mention}`}
        aria-describedby={`${text} ${safe}`}
        data-testid={testId}
        data-etat={game.state}
      >
        <span class="vignette-image vignette-sans-image" aria-hidden="true">
          <Icon name="warning" />
        </span>
        <span class="vignette-nom">{game.name}</span>
        <span class="petit texte-second">{mention}</span>
      </div>
      <p id={text} class="petit" role="status" data-testid={text}>
        {explain(game)}
      </p>
      <p id={safe} class="petit texte-second" data-testid={safe}>
        {t.abime.sauvegardes}
      </p>
      <UpdateBanner game={{ ...game, version: '' }} mends />
      <div class="bandeau-maj-actions">
        <Action
          label={t.abime.reessayer}
          kind="principal"
          testId={`${testId}-reessayer`}
          reason={text}
          waiting={waiting}
          onClick={() => {
            void send('update:retry', null);
          }}
        />
        <Action
          label={t.abime.installerFichier}
          kind="secondaire"
          testId={`${testId}-fichier`}
          reason={text}
          waiting={waiting}
          onClick={() => {
            void send('library:install-file', null);
          }}
        />
      </div>
    </div>
  );
}
