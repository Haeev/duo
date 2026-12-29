// Sauvegarde dans le salon (E08): partie à continuer ou partie neuve (confirmée, M-33), état de
// la copie chez l'autre joueur (ADR 0030), ce que Duo a trouvé d'anormal (M-20, M-21, M-34), et
// les copies de secours que l'hôte peut reprendre.
import type { JSX, Ref } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type {
  SaveChoiceView,
  SaveCopyView,
  SaveNoteView,
  SaveSummary,
  SalonView,
} from '../../shared/state';
import { COMPARING, DISK_BUSY, SAVE_CHANGED, STILL_RUNNING } from '../../shared/ipc';
import { send } from '../bridge';
import { fr, percent, playedMinutes, sansEssai, t, when } from '../textes';
import { Dialog, Icon } from '../ui/components';

/** L'hôte ne peut pas lancer: comparaison en cours, ou partie d'une version plus récente du jeu. */
export function saveReason(salon: SalonView, peerName: string): string | null {
  if (salon.role !== 'host') {
    // Son « C'est parti » serait annulé par le choix de l'hôte: autant qu'il le sache avant.
    const { saveNote: note } = salon;
    const pending =
      note?.kind === 'choice' || (note?.kind === 'found' && !note.left && note.doubt !== 'date');
    return pending ? t.sauvegardes.choix.attendHote(peerName) : null;
  }
  if (salon.saveSyncing) return t.sauvegardes.comparaison;
  if (salon.saveNote?.kind === 'stuck') return t.sauvegardes.disqueMuet;
  if (
    salon.saveNote?.kind === 'choice' ||
    (salon.saveNote?.kind === 'found' && salon.saveNote.doubt !== 'date')
  )
    return t.sauvegardes.choix.court;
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

/** « Aubrune, jour 41 » (hier à 21 h 05): les guillemets n'entourent que le nom. */
function named(label: string, at: number | null): string {
  const name = label === '' ? t.sauvegardes.sansNom : label;
  return fr`« ${name} » (${at === null ? t.sauvegardes.sansDate : when(at)})`;
}

function quoted(label: string): string {
  return fr`« ${label === '' ? t.sauvegardes.sansNom : label} »`;
}

function foundText(
  note: Extract<SaveNoteView, { kind: 'found' }>,
  role: SalonView['role'],
  peerName: string,
): string {
  const texts =
    note.doubt === undefined
      ? t.sauvegardes.retrouvee
      : note.doubt === 'clock'
        ? t.sauvegardes.retrouveeHorloge
        : t.sauvegardes.retrouveeDoute;
  // Une date à laquelle on dit de ne pas se fier ne se montre pas.
  // Chez l'hôte, les deux lignes du dessous portent déjà les dates.
  const name = note.doubt === 'clock' || role === 'host' ? quoted : named;
  const [found, current] = [name(note.label, note.writtenAt), name(note.current, note.currentAt)];
  if (role === 'host')
    return note.where === 'here'
      ? texts.hote(found, current)
      : texts.enFace(peerName, found, current);
  return note.where === 'here'
    ? note.left
      ? texts.iciLaissee(peerName, found)
      : texts.iciInvite(peerName, found)
    : texts.invite(peerName, found);
}

/** Rien n'attend le choix de l'hôte: ce que lancer sans choisir fera, « Nouvelle partie » comprise. */
function freeText(salon: SalonView): string {
  const note = salon.saveNote;
  const { saveChoice, role } = salon;
  if (
    note?.kind === 'found' &&
    role === 'guest' &&
    note.where === 'there' &&
    saveChoice === 'new'
  ) {
    const current =
      note.doubt === 'clock' ? quoted(note.current) : named(note.current, note.currentAt);
    const free = note.doubt === 'date' ? ` ${t.sauvegardes.retrouveeDoute.libreNeuve}` : '';
    return ` ${t.sauvegardes.dejaLa(current)}${free}`;
  }
  if (note?.kind !== 'found' || note.doubt !== 'date' || note.left) return '';
  const texts = t.sauvegardes.retrouveeDoute;
  return ` ${salon.saveChoice === 'new' ? texts.libreNeuve : texts.libre}`;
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
      return foundText(note, role, peerName);
    case 'stuck':
      return note.where === 'there'
        ? t.sauvegardes.disqueMuetEnFace(peerName)
        : `${t.sauvegardes.disqueMuet} ${t.sauvegardes.disqueMuetSuite}`;
    case 'fallback':
      return t.sauvegardes.abimee(note.label);
    case 'unreadable':
      return t.sauvegardes.illisible;
    case 'newer':
      return t.sauvegardes.plusRecente(note.version);
    case 'unreceived':
      if (role === 'host' && note.refused === true) return missing.refusee(peerName);
      return role === 'host'
        ? missing.hote(dated(note.label, note.writtenAt), peerName, note.cause, note.other)
        : missing.invite(dated(note.label, note.writtenAt), peerName, note.cause);
    case 'undelivered':
      return note.without
        ? missing.laissee(dated(note.label, note.writtenAt), peerName, note.ahead === true)
        : missing.pasLivree(dated(note.label, note.writtenAt), peerName, note.cause);
  }
}

/** Un geste que le disque retarde n'est ni fait ni refusé: chaque cas a son texte. */
type Progress = 'idle' | 'changed' | 'busy' | 'late' | 'refused' | 'comparing' | 'failed';

const REFUSALS: Readonly<Record<string, Progress>> = {
  [STILL_RUNNING]: 'late',
  [DISK_BUSY]: 'refused',
  [COMPARING]: 'comparing',
  [SAVE_CHANGED]: 'changed',
};

function useSlowGesture(salon: SalonView): {
  readonly progress: Progress;
  /** Rien ne peut partir maintenant: geste en route, disque muet, ou comparaison en cours. */
  readonly waiting: boolean;
  readonly run: (gesture: ReturnType<typeof send>, onDone?: () => void) => void;
} {
  const [progress, setProgress] = useState<Progress>('idle');
  const held = salon.saveNote?.kind === 'stuck' || salon.saveSyncing;
  // Ce qui empêchait est passé: un vieux refus ne doit pas décourager un nouvel essai.
  useEffect(() => {
    if (!held) setProgress((now) => (now === 'busy' || now === 'late' ? now : 'idle'));
  }, [held]);
  return {
    // Bouton inerte: la raison se lit à côté, même si l'empêchement vient d'arriver.
    progress: progress !== 'idle' || !held ? progress : salon.saveSyncing ? 'comparing' : 'refused',
    waiting: held || progress === 'busy' || progress === 'late',
    run: (gesture, onDone) => {
      setProgress('busy');
      void gesture.then((result) => {
        setProgress(result.ok ? 'idle' : (REFUSALS[result.error] ?? 'failed'));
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
  const texts: Readonly<Record<Exclude<Progress, 'idle'>, string>> = {
    busy,
    late: t.sauvegardes.disqueMuet,
    refused: t.sauvegardes.disqueOccupe,
    comparing: t.sauvegardes.comparaison,
    changed: t.sauvegardes.change,
    failed,
  };
  return (
    <p
      class={`petit ${progress === 'failed' ? 'texte-erreur' : 'texte-second'}`}
      role={progress === 'busy' ? 'status' : 'alert'}
      data-testid="sauvegarde-geste"
      data-etat={progress}
    >
      <Icon name={progress === 'busy' ? 'info' : 'warning'} size="small" /> {texts[progress]}
    </p>
  );
}

/** Réessayer (les deux places) et, pour l'hôte, lancer sans la partie de l'autre (confirmé). */
function MissingActions({
  salon,
  peerName,
  onAskOlder,
}: {
  salon: SalonView;
  peerName: string;
  onAskOlder: () => void;
}): JSX.Element | null {
  const note = salon.saveNote;
  const absent = note?.kind === 'conflict' && note.absent === true;
  // « Jouer sans elle » est dit, et une retrouvée d'ici attend le choix: on peut encore y renoncer.
  const missing = note?.kind === 'found' ? note.missing?.cause : undefined;
  if (
    note?.kind !== 'unreceived' &&
    note?.kind !== 'undelivered' &&
    missing === undefined &&
    !absent
  )
    return null;
  const texts = t.sauvegardes.pasRecue;
  const host = salon.role === 'host' && (note?.kind === 'unreceived' || missing !== undefined);
  const accepted = missing !== undefined || (note?.kind === 'unreceived' && note.accepted);
  const cause =
    missing ??
    (note?.kind === 'unreceived' || note?.kind === 'undelivered' ? note.cause : undefined);
  const retry = cause === undefined || !sansEssai(cause);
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
          {texts.reessayer(peerName)}
        </button>
      )}
      {host && !accepted && (
        <button
          type="button"
          class="lien petit"
          data-testid="sauvegarde-sans-elle"
          onClick={onAskOlder}
        >
          {texts.lancerQuandMeme}
        </button>
      )}
      {host && accepted && (
        <button
          type="button"
          class="lien petit"
          data-testid="sauvegarde-attendre"
          onClick={() => {
            void send('salon:await-older', null);
          }}
        >
          {texts.attendre(peerName)}
        </button>
      )}
    </div>
  );
}

/** Sous une sauvegarde retrouvée: l'accord « Jouer sans elle », qui vaut pour une autre partie. */
function AlsoWithout({
  salon,
  peerName,
  onAskOlder,
}: {
  salon: SalonView;
  peerName: string;
  onAskOlder: () => void;
}): JSX.Element | null {
  const missing = salon.saveNote?.kind === 'found' ? salon.saveNote.missing : undefined;
  if (missing === undefined) return null;
  const texts = t.sauvegardes.pasRecue;
  const label = missing.label === '' ? '' : named(missing.label, missing.writtenAt);
  return (
    <>
      <p class="petit texte-second" data-testid="sauvegarde-aussi-sans">
        {salon.role === 'host'
          ? texts.aussiSans(peerName, label, missing.rank)
          : texts.aussiSansInvite(peerName, label, missing.rank)}
      </p>
      <MissingActions salon={salon} peerName={peerName} onAskOlder={onAskOlder} />
    </>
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
  testId = 'choix-continuer',
  dated = t.sauvegardes.choix.derniere,
}: {
  save: SaveChoiceView;
  where: string;
  onChoose: (() => void) | null;
  waiting: boolean;
  testId?: string;
  /** `null`: la date ne se montre pas. */
  dated?: ((at: string) => string) | null;
}): JSX.Element {
  const texts = t.sauvegardes.choix;
  const details = [
    where,
    ...(dated === null
      ? []
      : [save.writtenAt === null ? t.sauvegardes.sansDate : dated(when(save.writtenAt))]),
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
          data-testid={testId}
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
  salon,
  note,
  host,
  selfName,
  peerName,
}: {
  salon: SalonView;
  note: Extract<SaveNoteView, { kind: 'choice' }>;
  host: boolean;
  selfName: string;
  peerName: string;
}): JSX.Element {
  const { progress, waiting, run } = useSlowGesture(salon);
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

/** Sauvegarde retrouvée face à la partie proposée: l'hôte choisit avant « C'est parti ». */
function FoundList({
  salon,
  note,
  selfName,
  peerName,
}: {
  salon: SalonView;
  note: Extract<SaveNoteView, { kind: 'found' }>;
  selfName: string;
  peerName: string;
}): JSX.Element {
  const { progress, waiting, run } = useSlowGesture(salon);
  const texts = t.sauvegardes;
  const place = note.where === 'here' ? texts.choix.ici(selfName) : texts.choix.enFace(peerName);
  const where =
    note.doubt === 'clock'
      ? `${texts.retrouveeHorloge.ligne}, ${place}`
      : note.latest === true
        ? `${texts.retrouvee.plusRecente}, ${place}`
        : note.where === 'here'
          ? texts.retrouvee.sansRangIci(selfName)
          : texts.retrouvee.sansRang(peerName);
  // « Dernière » serait de trop: une autre, ailleurs, l'est peut-être.
  const dated =
    note.doubt === 'clock'
      ? null
      : note.latest === true
        ? texts.choix.derniere
        : texts.choix.enregistree;
  return (
    <>
      <GestureLine
        progress={progress}
        busy={texts.fenetreCopies.enCours}
        failed={texts.fenetreCopies.echec}
      />
      <ul class="copies-liste" data-testid="choix-parties">
        <ChoiceRow
          save={{
            label: note.label === '' ? texts.sansNom : note.label,
            writtenAt: note.writtenAt,
            progress: note.progress,
            durationMs: null,
          }}
          where={where}
          dated={dated}
          testId="sauvegarde-retrouvee"
          waiting={waiting}
          onChoose={
            note.where === 'here'
              ? () => {
                  run(send('salon:restore-save', { id: note.id }));
                }
              : null
          }
        />
        <ChoiceRow
          save={{
            label: note.current,
            writtenAt: note.currentAt,
            progress: note.currentProgress,
            durationMs: null,
          }}
          where={texts.retrouvee.proposee}
          dated={dated}
          testId="sauvegarde-garder"
          waiting={waiting}
          onChoose={() => {
            run(send('salon:keep-save', { id: note.id }));
          }}
        />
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
  choice,
}: {
  salon: SalonView;
  selfName: string;
  hostName: string;
  peerName: string;
  onAskNew: () => void;
  onOpenCopies: () => void;
  onAskOlder: () => void;
  /** Choix à lire avant de partir: le salon peut y amener le focus. */
  choice: Ref<HTMLDivElement>;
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
          id="sauvegarde-note"
          data-testid="sauvegarde-note"
          data-note={salon.saveNote.kind}
        >
          <Icon name="warning" size="small" /> {noteText(salon.saveNote, salon.role, peerName)}
          {freeText(salon)}
          {salon.saveNote.kind === 'unreceived' &&
            salon.saveNote.accepted &&
            ` ${t.sauvegardes.pasRecue.acceptee(peerName)}`}
        </p>
        {salon.saveNote.kind !== 'found' && (
          <MissingActions salon={salon} peerName={peerName} onAskOlder={onAskOlder} />
        )}
      </>
    );
  if (salon.saveNote?.kind === 'choice')
    return (
      <div class="choix-sauvegarde">
        {note}
        <ChoiceList
          salon={salon}
          note={salon.saveNote}
          host={salon.role === 'host'}
          selfName={selfName}
          peerName={peerName}
        />
      </div>
    );
  const listed = otherCopies(salon);
  const copies =
    listed.length > 0 || salon.moreCopies ? (
      <button
        type="button"
        class="lien petit"
        data-testid="sauvegarde-copies"
        aria-disabled={salon.saveNote?.kind === 'stuck'}
        onClick={() => {
          if (salon.saveNote?.kind !== 'stuck') onOpenCopies();
        }}
      >
        {t.sauvegardes.ouvrirCopies(listed.length)}
      </button>
    ) : null;
  if (salon.saveNote?.kind === 'found' && salon.role === 'host')
    return (
      <div
        class="choix-sauvegarde"
        role="group"
        aria-label={t.sauvegardes.choix.groupe}
        aria-describedby="sauvegarde-note"
        tabIndex={-1}
        ref={choice}
        data-testid="sauvegarde-choix"
      >
        {note}
        <FoundList salon={salon} note={salon.saveNote} selfName={selfName} peerName={peerName} />
        <AlsoWithout salon={salon} peerName={peerName} onAskOlder={onAskOlder} />
        {copies}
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
    // L'hôte a encore une sauvegarde retrouvée sous les yeux: rien n'est « choisi ».
    const pending = salon.saveNote?.kind === 'found' && !salon.saveNote.left;
    const clock = salon.saveNote?.kind === 'found' && salon.saveNote.doubt === 'clock';
    const detail =
      salon.saveChoice === 'continue' && save !== null
        ? clock
          ? save.label
          : `${save.label}, ${when(save.writtenAt)}`
        : t.salon.nouvellePartie;
    return (
      <>
        <p data-testid="salon-sauvegarde-invite">
          {pending ? t.salon.proposeePour(detail) : t.salon.choisiePar(hostName, detail)}
        </p>
        {!pending && progress}
        {note}
        {salon.saveNote?.kind === 'found' && (
          <AlsoWithout salon={salon} peerName={peerName} onAskOlder={onAskOlder} />
        )}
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
      {copies}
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

/** Ce que l'on lancera, dit près du bouton; `null`: ce jeu n'enregistre rien. */
export function launching(salon: SalonView): string | null {
  if (salon.game.saves === null) return null;
  if (salon.saveChoice === 'new' || salon.save === null) return t.salon.nouvellePartie;
  const { label, writtenAt } = salon.save;
  const note = salon.saveNote;
  return note?.kind === 'found' && note.doubt === 'clock' ? label : `${label} (${when(writtenAt)})`;
}

/** Les autres sauvegardes: celle que la note montre déjà n'en est pas une. */
function otherCopies(salon: SalonView): readonly SaveCopyView[] {
  const note = salon.saveNote;
  return note?.kind === 'found' && note.where === 'here'
    ? salon.setAside.filter((copy) => copy.id !== note.id)
    : salon.setAside;
}

/** Duo 0.4 n'a pas gardé son nom; reprise, elle porte celui que Duo lui donne. */
const unnamed = (copy: SaveCopyView): boolean =>
  copy.label === '' || copy.label === t.sauvegardes.sansNom;

/** Date montrée et lue; fausse ou inconnue, elle ne se donne pas pour vraie. */
function copyDate(copy: SaveCopyView): string {
  if (copy.clock === true) return t.sauvegardes.dateFaussee;
  return copy.writtenAt === null ? t.sauvegardes.sansDate : when(copy.writtenAt);
}

/** Des lignes au même nom ne se distinguent que par leur heure, ou par leur rang. */
function copyName(copy: SaveCopyView, rank: number): string {
  if (!unnamed(copy)) return copy.label;
  const texts = t.sauvegardes.fenetreCopies;
  return copy.writtenAt === null || copy.clock === true
    ? texts.sansNomNi(rank)
    : texts.sansNom(copyDate(copy));
}

/** Lignes sans nom montrées d'emblée: au-delà, elles noieraient les parties qui en ont un. */
const UNNAMED_SHOWN = 5;

/** « hier à 21 h 05 · avancement : 62 % · partie mise de côté ». */
function copyDetails(copy: SaveCopyView): string {
  return [
    ...(unnamed(copy) && copy.writtenAt !== null && copy.clock !== true ? [] : [copyDate(copy)]),
    ...(copy.progress === null ? [] : [t.salon.historique.avancement(percent(copy.progress))]),
    ...(unnamed(copy) ? [t.sauvegardes.origineSansNom] : []),
    // Sans nom, sa date est celle d'un fichier: rien ne la dit « plus ancienne ».
    t.sauvegardes.raison[
      copy.ahead ? 'ahead' : unnamed(copy) && copy.reason === 'archived' ? 'found' : copy.reason
    ],
    ...(copy.elsewhere ? [t.sauvegardes.fenetreCopies.ailleurs] : []),
    ...(copy.held ? [t.sauvegardes.tenue] : []),
  ].join(' · ');
}

function CopyRow({
  copy,
  name,
  onRestore,
}: {
  copy: SaveCopyView;
  name: string;
  onRestore: (copy: SaveCopyView) => void;
}): JSX.Element {
  return (
    <li class="copie-ligne" data-testid="copie-ligne" data-raison={copy.reason}>
      <span>
        <span class="libelle">{name}</span>
        <span class="petit texte-second copie-detail">{copyDetails(copy)}</span>
      </span>
      <button
        type="button"
        class="bouton bouton-secondaire"
        data-copie={copy.id}
        aria-label={t.sauvegardes.reprendreNom(name, copyDate(copy))}
        aria-disabled={copy.held}
        data-testid="copie-reprendre"
        onClick={() => {
          if (!copy.held) onRestore(copy);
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
  const [all, setAll] = useState(false);
  const last = useRef<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  // Retour de la confirmation, ou lignes découvertes: la liste reprend où le joueur l'avait quittée.
  // Ici et non dans la ligne: la fenêtre donne d'abord le focus à son propre bouton.
  useEffect(() => {
    if (chosen !== null || last.current === null) return;
    list.current?.querySelector<HTMLElement>(`[data-copie="${last.current}"]`)?.focus();
  }, [chosen, all]);
  const listed = otherCopies(salon);
  const nameless = listed.filter(unnamed);
  const nameOf = (copy: SaveCopyView): string => copyName(copy, nameless.indexOf(copy) + 1);
  const { progress, waiting, run } = useSlowGesture(salon);
  const texts = t.sauvegardes.fenetreCopies;
  const going = progress === 'busy' || progress === 'late';
  // Le disque a fini par répondre: une notification dit la suite, la fenêtre n'a plus rien à dire.
  const stuck = salon.saveNote?.kind === 'stuck';
  const wasStuck = useRef(false);
  useEffect(() => {
    if (progress === 'late' && wasStuck.current && !stuck) onClose();
    wasStuck.current = stuck;
  }, [stuck, progress]);
  if (chosen !== null) {
    const label = nameOf(chosen);
    const current = salon.save;
    const wrong = salon.saveNote?.kind === 'found' && salon.saveNote.doubt === 'clock';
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
          label: going ? texts.fermer : texts.retourListe,
          testId: 'copie-retour',
          onClick: going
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
        {current !== null && (
          <p>
            {texts.consequence(wrong ? current.label : dated(current.label, current.writtenAt))}
          </p>
        )}
        <GestureLine progress={progress} busy={texts.enCours} failed={texts.echec} />
      </Dialog>
    );
  }
  // La plus avancée ne se cache pas en bas, sous les parties rangées depuis longtemps.
  const first = (copy: SaveCopyView): boolean => copy.ahead || copy.reason === 'found';
  const old = (copy: SaveCopyView): boolean => copy.reason === 'archived' && !copy.ahead;
  const row = (copy: SaveCopyView): JSX.Element => (
    <CopyRow
      key={copy.id}
      copy={copy}
      name={nameOf(copy)}
      onRestore={(picked) => {
        last.current = picked.id;
        setChosen(picked);
      }}
    />
  );
  const hidden = all ? [] : nameless.slice(UNNAMED_SHOWN);
  const shown = listed.filter((copy) => !hidden.includes(copy));
  const archived = shown.filter(old);
  return (
    <Dialog
      key="liste"
      title={texts.titre}
      back={{ label: texts.fermer, testId: 'copies-fermer', onClick: onClose }}
    >
      <p>{texts.texte}</p>
      <ul class="copies-liste" data-testid="copies-liste" ref={list}>
        {shown.filter(first).map(row)}
        {shown.filter((copy) => !old(copy) && !first(copy)).map(row)}
        {archived.length > 0 && (
          <li class="surtitre" data-testid="copies-anciennes">
            {texts.anciennes}
          </li>
        )}
        {archived.map(row)}
      </ul>
      {hidden.length > 0 && (
        <button
          type="button"
          class="lien petit"
          data-testid="copies-sans-nom"
          onClick={() => {
            // Le bouton disparaît: le focus va à la première ligne qu'il découvre.
            last.current = hidden[0]?.id ?? null;
            setAll(true);
          }}
        >
          {texts.autresSansNom(hidden.length)}
        </button>
      )}
      {salon.moreCopies && (
        <p class="petit texte-second" data-testid="copies-davantage">
          {texts.davantage}
        </p>
      )}
    </Dialog>
  );
}
