// Rattachement (M-23): un ordinateur que Duo ne reconnaît pas. Les deux joueurs comparent un code; rien
// ne passe avant leurs deux accords.
import type { JSX } from 'preact';
import type { PairingRequestView } from '../../shared/state';
import { send } from '../bridge';
import { t } from '../textes';
import { Dialog, Icon } from '../ui/components';

export function PairingDialog({ request }: { request: PairingRequestView }): JSX.Element {
  const texts = t.rattachement;
  const { kind, name, code, accepted, peerAccepted, silent } = request;
  return (
    <Dialog
      title={texts.titre[kind](name)}
      message="M-23"
      action={{
        label: texts.meme,
        testId: 'rattachement-meme',
        disabled: code === null || accepted,
        onClick: () => {
          if (code !== null) void send('pairing:accept', { code });
        },
      }}
      back={{
        label: texts.plusTard,
        testId: 'rattachement-plus-tard',
        onClick: () => {
          void send('pairing:later', null);
        },
      }}
      focusBack
    >
      <p>{texts.quoi[kind](name)}</p>
      {code === null ? (
        <p class="ligne-icone" role="status" data-testid="rattachement-attente">
          <Icon name={silent ? 'warning' : 'info'} size="small" />{' '}
          {silent ? texts.muet(name) : texts.recherche}
        </p>
      ) : (
        <>
          <p id="rattachement-consigne">{texts.compare(name)}</p>
          {/* Lu chiffre par chiffre: « 482 913 » se lirait comme un nombre. */}
          <p
            class="rattachement-code"
            role="img"
            aria-label={`${texts.code} : ${Array.from(code).join(', ')}`}
            data-testid="rattachement-code"
          >
            {`${code.slice(0, 3)} ${code.slice(3)}`}
          </p>
          <button
            type="button"
            class="lien petit"
            data-testid="rattachement-different"
            onClick={() => {
              void send('pairing:refuse', null);
            }}
          >
            {texts.different}
          </button>
        </>
      )}
      {(accepted || peerAccepted) && (
        <p class="petit" role="status" data-testid="rattachement-accord">
          {accepted ? texts.attente(name) : texts.autreOui(name)}
        </p>
      )}
      <p class="petit texte-second">{texts.rien}</p>
      <p class="petit texte-second">{texts.seul(name)}</p>
    </Dialog>
  );
}

/** Remis à plus tard: l'accueil le rappelle, et rouvre la fenêtre. */
export function PairingReminder({ request }: { request: PairingRequestView }): JSX.Element {
  return (
    <div class="carte ligne-actions" data-testid="rattachement-rappel" role="status">
      <span>
        <Icon name="computer" /> {t.rattachement.rappel(request.name)}
      </span>
      <button
        type="button"
        class="bouton bouton-secondaire"
        data-testid="rattachement-rouvrir"
        onClick={() => {
          void send('pairing:open', null);
        }}
      >
        {t.rattachement.rouvrir}
      </button>
    </div>
  );
}
