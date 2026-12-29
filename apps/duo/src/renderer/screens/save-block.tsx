// Sauvegarde dans le salon (E08): partie à continuer ou partie neuve (confirmée, M-33), état de
// la copie chez l'autre joueur (ADR 0030), ce que Duo a trouvé d'anormal (M-20, M-21, M-34), et
// les copies de secours que l'hôte peut reprendre.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type {
  SaveChoiceView,
  SaveCopyView,
  SaveNoteView,
  SaveSummary,
  SalonView,
} from '../../shared/state';
import { STILL_RUNNING } from '../../shared/ipc';
import { send } from '../bridge';
import { percent, playedMinutes, sansEssai, t, when } from '../textes';
import { Dialog, Icon } from '../ui/components';

/** L'hôte ne peut pas lancer: comparaison en cours, ou partie d'une version plus récente du jeu. */
export function saveReason(salon: SalonView): string | null {
  if (salon.role !== 'host') return null;
  if (salon.saveSyncing) return t.sauvegardes.comparaison;
  if (salon.saveNote?.kind === 'stuck') return t.sauvegardes.disqueMuet;
  if (salon.saveNote?.kind === 'choice') return t.sauvegardes.choix.court;
  if (salon.saveChoice === 'continue' && salon.saveNote?.kind === 'newer')
    return t.sauvegardes.plusRecenteCourt;
  if (salon.saveNote?.kind === 'unreceived' && !salon.saveNote.accepted)
    return t.sauvegardes.pasRecue.court(salon.saveNote.cause);
  return null;
}

/** Nom d'une partie et sa vraie date: l'heure du nom est souvent celle du jeu. */
function dated(label: string, at: number | null): string {
  return label === '' || at === null
    ? label
    : `${label}, ${t.sauvegardes.choix.derniere(when(at))}`;
}

function noteText(note: SaveNoteView, role: SalonView['role'], peerName: string): string {
  const missing = t.sauvegardes.pasRecue;
  switch (note.kind) {
    case 'conflict':
      if (note.absent === true)
        return t.sauvegardes.divergenceAbsente(
          dated(note.kept, note.keptAt),
          dated(note.other, note.otherAt),
          peerName,
        );
      return note.foreign === true
        ? t.sauvegardes.divergenceAilleurs(
            dated(note.kept, note.keptAt),
            dated(note.other, note.otherAt),
          )
        : t.sauvegardes.divergence(dated(note.kept, note.keptAt), dated(note.other, note.otherAt));
    case 'elsewhere': {
      const texts = t.sauvegardes.ailleurs;
      if (note.where === 'here')
        return role === 'host' ? texts.ici(peerName) : texts.iciInvite(peerName);
      return note.where !== 'there-aside' ? enFace(role, peerName) : texts.enFaceDeCote(peerName);
    }
    case 'choice':
      return role === 'host' ? t.sauvegardes.choix.hote : t.sauvegardes.choix.invite(peerName);
    case 'found':
      return t.sauvegardes.retrouvee(
        dated(note.label === '' ? t.sauvegardes.sansNom : note.label, note.writtenAt),
        dated(note.current, note.currentAt),
      );
    case 'stuck':
      return t.sauvegardes.disqueMuet;
    case 'fallback':
      return t.sauvegardes.abimee(note.label);
    case 'unreadable':
      return t.sauvegardes.illisible;
    case 'newer':
      return t.sauvegardes.plusRecente(note.version);
    case 'unreceived':
      return role === 'host'
        ? missing.hote(dated(note.label, note.writtenAt), peerName, note.cause, note.other)
        : missing.invite(dated(note.label, note.writtenAt), peerName, note.cause);
    case 'undelivered':
      return note.without
        ? missing.laissee(dated(note.label, note.writtenAt), peerName)
        : missing.pasLivree(dated(note.label, note.writtenAt), peerName, note.cause);
  }
}

/** Un geste que le disque retarde n'est ni fait ni refusé: chaque cas a son texte. */
type Progress = 'idle' | 'busy' | 'late' | 'failed';

function useSlowGesture(): {
  readonly progress: Progress;
  readonly run: (gesture: ReturnType<typeof send>, onDone?: () => void) => void;
} {
  const [progress, setProgress] = useState<Progress>('idle');
  return {
    progress,
    run: (gesture, onDone) => {
      setProgress('busy');
      void gesture.then((result) => {
        setProgress(result.ok ? 'idle' : result.error === STILL_RUNNING ? 'late' : 'failed');
        if (result.ok) onDone?.();
      });
    },
  };
}

function GestureLine({
  progress,
  busy,
  failed,
}: {
  progress: Progress;
  busy: string;
  failed: string;
}): JSX.Element | null {
  if (progress === 'idle') return null;
  return (
    <p
      class={`petit ${progress === 'failed' ? 'texte-erreur' : 'texte-second'}`}
      role={progress === 'busy' ? 'status' : 'alert'}
      data-testid="sauvegarde-geste"
      data-etat={progress}
    >
      <Icon name={progress === 'busy' ? 'info' : 'warning'} size="small" />{' '}
      {progress === 'busy' ? busy : progress === 'late' ? t.sauvegardes.disqueMuet : failed}
    </p>
  );
}

/** Sauvegarde retrouvée, plus récente que la courante: nommée au-dessus, reprise d'un geste. */
function FoundActions({ id }: { id: string }): JSX.Element {
  const { progress, run } = useSlowGesture();
  const waiting = progress === 'busy' || progress === 'late';
  return (
    <>
      <div class="ligne-actions">
        <button
          type="button"
          class="bouton bouton-secondaire"
          data-testid="sauvegarde-retrouvee"
          aria-disabled={waiting}
          onClick={() => {
            if (!waiting) run(send('salon:restore-save', { id }));
          }}
        >
          {t.sauvegardes.reprendreRetrouvee}
        </button>
      </div>
      <GestureLine
        progress={progress}
        busy={t.sauvegardes.fenetreCopies.enCours}
        failed={t.sauvegardes.fenetreCopies.echec}
      />
    </>
  );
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
  const absent = note?.kind === 'conflict' && note.absent === true;
  if (note?.kind !== 'unreceived' && note?.kind !== 'undelivered' && !absent) return null;
  const texts = t.sauvegardes.pasRecue;
  const host = salon.role === 'host' && note.kind === 'unreceived';
  const retry = note.kind === 'conflict' || !sansEssai(note.cause);
  return (
    <div class="ligne-actions">
      {retry && (
        <button
          type="button"
          class="bouton bouton-secondaire"
          data-testid="sauvegarde-reessayer"
          aria-disabled={salon.saveSyncing}
          onClick={() => {
            if (salon.saveSyncing) return;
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
      {host && note.accepted && (
        <button
          type="button"
          class="lien petit"
          data-testid="sauvegarde-attendre"
          onClick={() => {
            void send('salon:await-older', null);
          }}
        >
          {texts.attendre}
        </button>
      )}
    </div>
  );
}

/** Jouer sans la partie de l'autre se confirme: elle ne sera pas continuée. */
export function OlderGameDialog({
  label,
  writtenAt,
  playing,
  peerName,
  onClose,
}: {
  label: string;
  writtenAt: number | null;
  /** Partie jouée à la place; `null`: une neuve. */
  playing: SaveSummary | null;
  peerName: string;
  onClose: () => void;
}): JSX.Element {
  const texts = t.sauvegardes.pasRecue.fenetre;
  return (
    <Dialog
      title={texts.titre(peerName)}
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
      <dl class="parties-comparees">
        {label !== '' && (
          <>
            <dt class="petit texte-second">{texts.aLaisser}</dt>
            <dd data-testid="sans-elle-laissee">{dated(label, writtenAt)}</dd>
          </>
        )}
        <dt class="petit texte-second">{texts.aJouer}</dt>
        <dd data-testid="sans-elle-jouee">
          {playing === null ? texts.partieNeuve : dated(playing.label, playing.writtenAt)}
        </dd>
      </dl>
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
        {salon.localSave === null
          ? texts.ancienInvite(peerName)
          : texts.ancienInvitePartie(
              peerName,
              salon.localSave.label,
              when(salon.localSave.writtenAt),
            )}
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
  const line = (
    <p
      class={`petit ligne-icone ${good ? 'texte-succes' : 'texte-second'}`}
      data-testid="sauvegarde-copie"
      data-etat={salon.peerCopy}
    >
      <Icon name={good ? 'success' : 'info'} size="small" /> {text}
    </p>
  );
  // Une note qui porte déjà « Réessayer » le propose pour les deux sens.
  if (salon.peerCopy !== 'failed' || salon.saveNote?.kind === 'undelivered') return line;
  return (
    <>
      {line}
      <div class="ligne-actions">
        <button
          type="button"
          class="bouton bouton-secondaire"
          data-testid="copie-reessayer"
          onClick={() => {
            void send('salon:retry-saves', null);
          }}
        >
          {t.sauvegardes.pasRecue.reessayer}
        </button>
      </div>
    </>
  );
}

function ChoiceRow({
  save,
  where,
  onChoose,
  waiting,
}: {
  save: SaveChoiceView;
  where: string;
  onChoose: (() => void) | null;
  waiting: boolean;
}): JSX.Element {
  const texts = t.sauvegardes.choix;
  const details = [
    where,
    texts.derniere(when(save.writtenAt)),
    ...(save.durationMs === null ? [] : [texts.seance(playedMinutes(save.durationMs))]),
    ...(save.progress === null ? [] : [t.salon.historique.avancement(percent(save.progress))]),
  ];
  return (
    <li class="copie-ligne" data-testid="choix-partie">
      <span>
        <span class="libelle">{save.label}</span>
        {details.map((detail) => (
          <span class="petit texte-second copie-detail" key={detail}>
            {detail}
          </span>
        ))}
      </span>
      {onChoose !== null && (
        <button
          type="button"
          class="bouton bouton-secondaire"
          aria-label={texts.continuerNom(save.label, where)}
          data-testid="choix-continuer"
          aria-disabled={waiting}
          onClick={() => {
            if (!waiting) onChoose();
          }}
        >
          {texts.continuer}
        </button>
      )}
    </li>
  );
}

/** Deux parties que rien ne départage: montrées aux deux joueurs, l'hôte choisit. */
function ChoiceList({
  note,
  host,
  selfName,
  peerName,
}: {
  note: Extract<SaveNoteView, { kind: 'choice' }>;
  host: boolean;
  selfName: string;
  peerName: string;
}): JSX.Element {
  const { progress, run } = useSlowGesture();
  const waiting = progress === 'busy' || progress === 'late';
  const texts = t.sauvegardes.choix;
  const choose = (keep: 'here' | 'there') => (): void => {
    run(send('salon:choose-save', { keep }));
  };
  const here = (
    <ChoiceRow
      key="here"
      save={note.here}
      where={texts.ici(selfName)}
      onChoose={host ? choose('here') : null}
      waiting={waiting}
    />
  );
  const there = (
    <ChoiceRow
      key="there"
      save={note.there}
      where={texts.enFace(peerName)}
      onChoose={host ? choose('there') : null}
      waiting={waiting}
    />
  );
  // Celle de l'hôte d'abord, sur les deux écrans: « prends la première » désigne la même.
  return (
    <>
      <GestureLine progress={progress} busy={texts.enCours} failed={texts.echec} />
      <ul class="copies-liste" data-testid="choix-parties">
        {host ? [here, there] : [there, here]}
      </ul>
    </>
  );
}

/** Vu de l'invité, « depuis ici » serait faux: c'est chez l'hôte que l'on joue. */
function enFace(role: SalonView['role'], peerName: string): string {
  const texts = t.sauvegardes.ailleurs;
  return role === 'host' ? texts.enFace(peerName) : texts.enFaceInvite(peerName);
}

export function SaveBlock({
  salon,
  selfName,
  hostName,
  peerName,
  onAskNew,
  onOpenCopies,
  onAskOlder,
}: {
  salon: SalonView;
  selfName: string;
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
          class={`petit ligne-icone ${['conflict', 'elsewhere', 'choice', 'found'].includes(salon.saveNote.kind) ? '' : 'note-sauvegarde'}`}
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
        {salon.saveNote.kind === 'found' && <FoundActions id={salon.saveNote.id} />}
      </>
    );
  if (salon.saveNote?.kind === 'choice')
    return (
      <div class="choix-sauvegarde">
        {note}
        <ChoiceList
          note={salon.saveNote}
          host={salon.role === 'host'}
          selfName={selfName}
          peerName={peerName}
        />
      </div>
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

/** « hier à 21 h 05 · avancement : 62 % · partie mise de côté ». */
function copyDetails(copy: SaveCopyView): string {
  const at = copy.writtenAt === null ? t.sauvegardes.sansDate : when(copy.writtenAt);
  return [
    at,
    ...(copy.progress === null ? [] : [t.salon.historique.avancement(percent(copy.progress))]),
    ...(copy.label === '' ? [] : [t.sauvegardes.raison[copy.reason]]),
    ...(copy.elsewhere ? [t.sauvegardes.fenetreCopies.ailleurs] : []),
    ...(copy.held ? [t.sauvegardes.tenue] : []),
  ].join(' · ');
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
        <span class="petit texte-second copie-detail">{copyDetails(copy)}</span>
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

/** Copies de secours: reprendre l'une, confirmée par son nom, met la partie en cours de côté. */
export function CopiesDialog({
  salon,
  onClose,
}: {
  salon: SalonView;
  onClose: () => void;
}): JSX.Element {
  const [chosen, setChosen] = useState<SaveCopyView | null>(null);
  const { progress, run } = useSlowGesture();
  const texts = t.sauvegardes.fenetreCopies;
  const waiting = progress === 'busy' || progress === 'late';
  // Le disque a fini par répondre: une notification dit la suite, la fenêtre n'a plus rien à dire.
  const stuck = salon.saveNote?.kind === 'stuck';
  const wasStuck = useRef(false);
  useEffect(() => {
    if (progress === 'late' && wasStuck.current && !stuck) onClose();
    wasStuck.current = stuck;
  }, [stuck, progress]);
  if (chosen !== null) {
    const label = chosen.label === '' ? t.sauvegardes.sansNom : chosen.label;
    return (
      <Dialog
        key="confirmer"
        title={texts.confirmer(label)}
        action={{
          label: t.sauvegardes.reprendre,
          testId: 'copie-confirmer',
          disabled: waiting,
          onClick: () => {
            run(send('salon:restore-save', { id: chosen.id }), onClose);
          },
        }}
        back={{
          // La reprise ira à son terme: revenir à la liste laisserait croire qu'elle s'annule.
          label: waiting ? texts.fermer : texts.retourListe,
          testId: 'copie-retour',
          onClick: waiting
            ? onClose
            : () => {
                setChosen(null);
              },
        }}
        focusBack
      >
        <p class="petit texte-second" data-testid="copie-choisie">
          {copyDetails(chosen)}
        </p>
        {salon.save !== null && (
          <p>{texts.consequence(dated(salon.save.label, salon.save.writtenAt))}</p>
        )}
        <GestureLine progress={progress} busy={texts.enCours} failed={texts.echec} />
      </Dialog>
    );
  }
  const old = (copy: SaveCopyView): boolean => copy.reason === 'archived';
  const row = (copy: SaveCopyView): JSX.Element => (
    <CopyRow key={copy.id} copy={copy} onRestore={setChosen} />
  );
  const archived = salon.setAside.filter(old);
  return (
    <Dialog
      key="liste"
      title={texts.titre}
      back={{ label: texts.fermer, testId: 'copies-fermer', onClick: onClose }}
    >
      <p>{texts.texte}</p>
      <ul class="copies-liste" data-testid="copies-liste">
        {salon.setAside.filter((copy) => !old(copy)).map(row)}
        {archived.length > 0 && (
          <li class="surtitre" data-testid="copies-anciennes">
            {texts.anciennes}
          </li>
        )}
        {archived.map(row)}
      </ul>
      {salon.moreCopies && (
        <p class="petit texte-second" data-testid="copies-davantage">
          {texts.davantage}
        </p>
      )}
    </Dialog>
  );
}
