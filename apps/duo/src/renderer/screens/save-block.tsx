// Sauvegarde dans le salon (E08): partie à continuer ou partie neuve (confirmée, M-33), état de
// la copie chez l'autre joueur (ADR 0030), ce que Duo a trouvé d'anormal (M-20, M-21, M-34), et
// les copies de secours que l'hôte peut reprendre.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import type { SaveCopyView, SaveNoteView, SalonView } from '../../shared/state';
import { send } from '../bridge';
import { percent, t, when } from '../textes';
import { Dialog, Icon } from '../ui/components';

/** L'hôte ne peut pas lancer: comparaison en cours, ou partie d'une version plus récente du jeu. */
export function saveReason(salon: SalonView): string | null {
  if (salon.role !== 'host') return null;
  if (salon.saveSyncing) return t.sauvegardes.comparaison;
  if (salon.saveChoice === 'continue' && salon.saveNote?.kind === 'newer')
    return t.sauvegardes.plusRecenteCourt;
  if (salon.saveNote?.kind === 'unreceived' && !salon.saveNote.accepted)
    return t.sauvegardes.pasRecue.court;
  return null;
}

function noteText(note: SaveNoteView, role: SalonView['role'], peerName: string): string {
  const missing = t.sauvegardes.pasRecue;
  switch (note.kind) {
    case 'conflict':
      return t.sauvegardes.divergence(note.kept, note.other);
    case 'fallback':
      return t.sauvegardes.abimee(note.label);
    case 'unreadable':
      return t.sauvegardes.illisible;
    case 'newer':
      return t.sauvegardes.plusRecente(note.version);
    case 'unreceived':
      return role === 'host'
        ? missing.hote(note.label, peerName, note.cause)
        : missing.invite(note.label, peerName, note.cause);
    case 'undelivered':
      return missing.pasLivree(note.label, peerName);
  }
}

/** Réessayer (les deux places) et, pour l'hôte, lancer sans la partie de l'autre (confirmé). */
function MissingActions({
  salon,
  onAskOlder,
}: {
  salon: SalonView;
  onAskOlder: () => void;
}): JSX.Element | null {
  const note = salon.saveNote;
  if (note?.kind !== 'unreceived' && note?.kind !== 'undelivered') return null;
  const texts = t.sauvegardes.pasRecue;
  const host = salon.role === 'host' && note.kind === 'unreceived';
  // Trop grosse ou abîmée là-bas: recommencer donnerait la même réponse.
  const retry =
    note.kind === 'undelivered' || (note.cause !== 'too-large' && note.cause !== 'damaged');
  return (
    <div class="ligne-actions">
      {retry && (
        <button
          type="button"
          class="bouton bouton-secondaire"
          data-testid="sauvegarde-reessayer"
          disabled={salon.saveSyncing}
          onClick={() => {
            void send('salon:retry-saves', null);
          }}
        >
          {texts.reessayer}
        </button>
      )}
      {host && !note.accepted && (
        <button
          type="button"
          class="lien petit"
          data-testid="sauvegarde-sans-elle"
          onClick={onAskOlder}
        >
          {texts.lancerQuandMeme}
        </button>
      )}
    </div>
  );
}

/** Jouer sans la partie la plus avancée se confirme: elle ne sera pas continuée. */
export function OlderGameDialog({
  label,
  peerName,
  onClose,
}: {
  label: string;
  peerName: string;
  onClose: () => void;
}): JSX.Element {
  const texts = t.sauvegardes.pasRecue.fenetre;
  return (
    <Dialog
      title={texts.titre}
      message="M-21"
      action={{
        label: texts.action,
        testId: 'sans-elle-confirmer',
        onClick: () => {
          onClose();
          void send('salon:accept-older', null);
        },
      }}
      back={{ label: texts.retour, testId: 'sans-elle-retour', onClick: onClose }}
      focusBack
    >
      <p>{texts.texte(label, peerName)}</p>
    </Dialog>
  );
}

function PeerCopyLine({
  salon,
  peerName,
}: {
  salon: SalonView;
  peerName: string;
}): JSX.Element | null {
  if (salon.saveSyncing)
    return (
      <p class="petit texte-second" role="status" data-testid="sauvegarde-copie">
        {t.sauvegardes.comparaison}
      </p>
    );
  if (salon.peerCopy === null) return null;
  const texts = t.sauvegardes.copie;
  // Vu de l'invité, une partie proposée est celle de l'hôte: elle ne se reprend que chez lui.
  if (salon.role === 'guest')
    return (
      <p
        class="petit ligne-icone texte-second"
        data-testid="sauvegarde-copie"
        data-etat="unsupported"
      >
        <Icon name="info" size="small" />
        {texts.ancienInvite(peerName)}
      </p>
    );
  const alone = salon.save === null;
  const text =
    salon.peerCopy === 'up-to-date'
      ? texts.aJour(peerName)
      : salon.peerCopy === 'pending'
        ? texts.enCours(peerName)
        : salon.peerCopy === 'failed'
          ? texts.echec(peerName)
          : alone
            ? texts.ancienSansPartie(peerName)
            : texts.ancien(peerName);
  const good = salon.peerCopy === 'up-to-date';
  return (
    <p
      class={`petit ligne-icone ${good ? 'texte-succes' : 'texte-second'}`}
      data-testid="sauvegarde-copie"
      data-etat={salon.peerCopy}
    >
      <Icon name={good ? 'success' : 'info'} size="small" /> {text}
    </p>
  );
}

export function SaveBlock({
  salon,
  hostName,
  peerName,
  onAskNew,
  onOpenCopies,
  onAskOlder,
}: {
  salon: SalonView;
  hostName: string;
  peerName: string;
  onAskNew: () => void;
  onOpenCopies: () => void;
  onAskOlder: () => void;
}): JSX.Element {
  const game = salon.game;
  if (game.saves === null) {
    return <p class="texte-second">{t.salon.sansSauvegarde}</p>;
  }
  const note =
    salon.saveNote === null ? null : (
      <>
        <p
          class={`petit ligne-icone ${salon.saveNote.kind === 'conflict' ? '' : 'note-sauvegarde'}`}
          role="status"
          data-testid="sauvegarde-note"
          data-note={salon.saveNote.kind}
        >
          <Icon name="warning" size="small" /> {noteText(salon.saveNote, salon.role, peerName)}
          {salon.saveNote.kind === 'unreceived' &&
            salon.saveNote.accepted &&
            ` ${t.sauvegardes.pasRecue.acceptee(peerName)}`}
        </p>
        <MissingActions salon={salon} onAskOlder={onAskOlder} />
      </>
    );
  const save = salon.save;
  const progress =
    salon.saveProgress === null || salon.saveChoice === 'new' ? null : (
      <p class="petit texte-second" data-testid="sauvegarde-avancement">
        {t.salon.historique.avancement(percent(salon.saveProgress))}
      </p>
    );
  if (salon.role === 'guest') {
    const detail =
      salon.saveChoice === 'continue' && save !== null
        ? `${save.label}, ${when(save.writtenAt)}`
        : t.salon.nouvellePartie;
    return (
      <>
        <p data-testid="salon-sauvegarde-invite">{t.salon.choisiePar(hostName, detail)}</p>
        {progress}
        {note}
        <PeerCopyLine salon={salon} peerName={peerName} />
      </>
    );
  }
  const options: { value: 'continue' | 'new'; label: string }[] = [];
  if (save !== null)
    options.push({ value: 'continue', label: t.salon.continuer(save.label, when(save.writtenAt)) });
  options.push({ value: 'new', label: t.salon.nouvellePartie });
  return (
    <div class="choix-sauvegarde">
      {note}
      <div class="choix-sauvegarde" role="radiogroup" aria-label={t.salon.sauvegarde}>
        {options.map((option) => (
          <label class="option-sauvegarde" key={option.value}>
            <input
              type="radio"
              name="sauvegarde"
              value={option.value}
              checked={salon.saveChoice === option.value}
              data-testid={`sauvegarde-${option.value}`}
              onChange={(event) => {
                if (option.value === 'new' && save !== null) {
                  // Le choix attend la confirmation: le bouton revient sur la partie en cours.
                  event.currentTarget.checked = false;
                  const current = event.currentTarget
                    .closest('[role="radiogroup"]')
                    ?.querySelector<HTMLInputElement>(`input[value="${salon.saveChoice}"]`);
                  if (current !== null && current !== undefined) current.checked = true;
                  onAskNew();
                  return;
                }
                void send('salon:save-choice', { choice: option.value });
              }}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
      {progress}
      {salon.saveChoice === 'new' && save !== null && (
        <p class="petit texte-second" data-testid="sauvegarde-mise-de-cote">
          {t.sauvegardes.miseDeCote(save.label)}
        </p>
      )}
      <PeerCopyLine salon={salon} peerName={peerName} />
      {salon.setAside.length > 0 && (
        <button
          type="button"
          class="lien petit"
          data-testid="sauvegarde-copies"
          onClick={onOpenCopies}
        >
          {t.sauvegardes.ouvrirCopies(salon.setAside.length)}
        </button>
      )}
      {game.saves.help !== null && <p class="petit texte-second">{game.saves.help}</p>}
    </div>
  );
}

/** M-33: une partie neuve ne se lance pas d'un clic à côté. */
export function NewGameDialog({
  label,
  onClose,
}: {
  label: string;
  onClose: () => void;
}): JSX.Element {
  const texts = t.sauvegardes.fenetreNouvelle;
  return (
    <Dialog
      title={texts.titre}
      message="M-33"
      action={{
        label: texts.action,
        testId: 'nouvelle-partie-confirmer',
        onClick: () => {
          onClose();
          void send('salon:save-choice', { choice: 'new' });
        },
      }}
      back={{ label: texts.retour, testId: 'nouvelle-partie-retour', onClick: onClose }}
      focusBack
    >
      <p>{texts.texte(label)}</p>
    </Dialog>
  );
}

function CopyRow({
  copy,
  onRestore,
}: {
  copy: SaveCopyView;
  onRestore: (copy: SaveCopyView) => void;
}): JSX.Element {
  const label = copy.label === '' ? t.sauvegardes.sansNom : copy.label;
  const at = copy.writtenAt === null ? t.sauvegardes.sansDate : when(copy.writtenAt);
  return (
    <li class="copie-ligne" data-testid="copie-ligne" data-raison={copy.reason}>
      <span>
        <span class="libelle">{label}</span>
        <span class="petit texte-second copie-detail">
          {copy.label === '' ? at : `${at} · ${t.sauvegardes.raison[copy.reason]}`}
        </span>
      </span>
      <button
        type="button"
        class="bouton bouton-secondaire"
        aria-label={t.sauvegardes.reprendreNom(label, at)}
        data-testid="copie-reprendre"
        onClick={() => {
          onRestore(copy);
        }}
      >
        {t.sauvegardes.reprendre}
      </button>
    </li>
  );
}

/** Copies de secours: reprendre l'une met la partie en cours de côté à son tour. */
export function CopiesDialog({
  salon,
  onClose,
}: {
  salon: SalonView;
  onClose: () => void;
}): JSX.Element {
  const [failed, setFailed] = useState(false);
  const restore = (copy: SaveCopyView): void => {
    void send('salon:restore-save', { id: copy.id }).then((result) => {
      if (result.ok) onClose();
      else setFailed(true);
    });
  };
  return (
    <Dialog
      title={t.sauvegardes.fenetreCopies.titre}
      back={{
        label: t.sauvegardes.fenetreCopies.fermer,
        testId: 'copies-fermer',
        onClick: onClose,
      }}
    >
      <p>{t.sauvegardes.fenetreCopies.texte}</p>
      {failed && (
        <p class="texte-erreur" role="alert">
          <Icon name="warning" /> {t.sauvegardes.fenetreCopies.echec}
        </p>
      )}
      <ul class="copies-liste" data-testid="copies-liste">
        {salon.setAside.map((copy) => (
          <CopyRow key={copy.id} copy={copy} onRestore={restore} />
        ))}
      </ul>
    </Dialog>
  );
}
