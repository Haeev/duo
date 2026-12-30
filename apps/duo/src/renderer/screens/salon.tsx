// Salon (E08), hôte et invité: les deux joueurs, le jeu, la sauvegarde, le départ
// quand c'est dit des deux côtés, puis le compte à rebours (UX section 2).
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { AppState, Profile, SalonNews, SalonView } from '../../shared/state';
import { send } from '../bridge';
import { durationRange, fr, t } from '../textes';
import { ActionList, Chip, Dialog, Icon, PlayerCard, Sky, useCountdown } from '../ui/components';
import { markScreenChange, useEscape, useFocusKeeper } from '../ui/keyboard';
import { FullHistoryDialog, HistoryBlock } from './history-block';
import { ClockGap } from './clock-gap';
import {
  CopiesDialog,
  NewGameDialog,
  OlderGameDialog,
  SaveBlock,
  saveReason,
  launching,
} from './save-block';
import { UpdateBanner, UpdateNow, gateFor, gateReason } from '../ui/update-banner';

function versionGapText(gap: NonNullable<SalonView['versionGap']>, peer: string): string {
  switch (gap.kind) {
    case 'self-older':
      if (gap.needsDuo === true)
        return fr`Tu as la version ${gap.selfVersion}, ${peer} a la version ${gap.peerVersion}, qui demande une version plus récente de Duo. Mets Duo à jour pour jouer ensemble.`;
      return fr`Tu as la version ${gap.selfVersion}, ${peer} a la version ${gap.peerVersion}. Mets ton jeu à jour pour jouer ensemble.`;
    case 'peer-older':
      return fr`Tu as la version ${gap.selfVersion}, ${peer} a la version ${gap.peerVersion}. ${peer} doit mettre son jeu à jour pour jouer ensemble.`;
  }
}

/** « Mets Duo à jour »: le geste, ou ce qui l'empêche. */
function UpdateDuo({
  update,
  latest,
}: {
  update: AppState['appUpdate'];
  latest: boolean;
}): JSX.Element {
  const texts = t.versionDuo;
  if (update === null || update.kind === 'unsupported')
    return (
      <p class="petit" role="status" data-testid="salon-duo-raison">
        {update === null
          ? latest
            ? texts.aucune
            : texts.cherche
          : texts.tropAncien(update.system, update.minimum)}
      </p>
    );
  return (
    <div class="bandeau-maj-actions" data-testid="salon-duo">
      <button
        type="button"
        class="bouton bouton-secondaire"
        aria-describedby="salon-duo-raison"
        data-testid="salon-duo-mettre-a-jour"
        onClick={() => {
          void send('app-update:download', null);
        }}
      >
        {texts.mettreAJour}
      </button>
      <p id="salon-duo-raison" class="petit texte-second" data-testid="salon-duo-raison">
        {texts.navigateur}
      </p>
    </div>
  );
}

function readyChip(ready: boolean): JSX.Element {
  return ready ? (
    <Chip kind="ready" label={t.salon.puces.cestParti} />
  ) : (
    <Chip kind="not-yet" label={t.salon.puces.pasEncore} />
  );
}

function peerChip(salon: SalonView): JSX.Element {
  switch (salon.peerSeat) {
    case 'waiting':
      return <Chip kind="waiting" label={t.salon.puces.enAttente} />;
    case 'lost':
      return <Chip kind="lost" label={t.salon.puces.connexionPerdue} />;
    case 'joined':
      return readyChip(salon.peerReady);
  }
}

// Encadré discret sous la sauvegarde: la version installée ici, le `whatsNew` du
// manifeste et, si le jeu fournit ses notes, le lien vers leur liste complète.
function NewsBlock({
  news,
  onOpenNotes,
}: {
  news: SalonNews;
  onOpenNotes: () => void;
}): JSX.Element | null {
  const summary = news.whatsNew !== '' ? news.whatsNew : (news.notes?.[0]?.title ?? '');
  return (
    <div class="carte carte-nouveautes" data-testid="salon-nouveautes">
      <div class="nouveautes-entete">
        <h2 class="surtitre">{t.salon.nouveautes.titre}</h2>
        {news.isNew && (
          <span class="pastille-nouveau" data-testid="salon-nouveau">
            {t.salon.nouveautes.nouveau}
          </span>
        )}
      </div>
      <p class="petit texte-second">{t.salon.nouveautes.version(news.version)}</p>
      {summary !== '' && <p class="petit">{summary}</p>}
      {news.notes !== null && news.notes.length > 0 && (
        <button
          type="button"
          class="lien petit"
          data-testid="salon-toutes-les-notes"
          onClick={onOpenNotes}
        >
          {t.salon.nouveautes.toutesLesNotes}
        </button>
      )}
    </div>
  );
}

function NotesDialog({
  game,
  news,
  onClose,
}: {
  game: string;
  news: SalonNews;
  onClose: () => void;
}): JSX.Element {
  return (
    <Dialog
      title={t.salon.nouveautes.fenetreTitre(game)}
      back={{ label: t.salon.nouveautes.fermer, testId: 'notes-fermer', onClick: onClose }}
    >
      <div class="notes-liste" data-testid="notes-liste" tabIndex={0}>
        {(news.notes ?? []).map((note) => (
          <section key={note.version} class="note-version">
            <h3 class="titre-3">{t.salon.nouveautes.versionTitre(note.version, note.title)}</h3>
            <ul>
              {note.changes.map((change, index) => (
                <li key={index}>{change}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Dialog>
  );
}

export function Salon({
  state,
  salon,
  profile,
}: {
  state: AppState;
  salon: SalonView;
  profile: Profile;
}): JSX.Element {
  const peer = state.peer.status === 'unknown' ? null : state.peer.profile;
  const peerName = peer?.pseudo ?? '';
  const host = salon.role === 'host';
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [saveDialog, setSaveDialog] = useState<'new' | 'copies' | 'older' | null>(null);
  const seconds = useCountdown(salon.countdownEndsAt);
  const gap = salon.versionGap;
  /** C'est à ce jeu-ci de se mettre à jour, et ce Duo le peut. */
  const updatesHere = gap?.kind === 'self-older' && gap.needsDuo !== true;
  const reason = gateReason(gateFor(salon.game, state.updateCheck)) ?? saveReason(salon, peerName);
  const blocked = reason !== null || gap !== null;
  const launch = launching(salon);
  const main = useRef<HTMLButtonElement>(null);
  /** « Pas encore » du décompte: sa propre référence, sinon son retrait viderait celle du salon. */
  const wait = useRef<HTMLButtonElement>(null);
  const counting = seconds !== null;
  useEffect(() => {
    markScreenChange();
    (wait.current ?? main.current)?.focus();
  }, [salon.game.id, counting]);

  // Fenêtre vraiment à l'écran: sa raison d'être peut disparaître sans que personne ne la ferme
  // (l'autre joueur réessaie, le compte à rebours part). Échap doit alors répondre au salon.
  const saveWindow =
    seconds !== null ||
    (saveDialog === 'new' && salon.save === null) ||
    (saveDialog === 'older' && salon.saveNote?.kind !== 'unreceived') ||
    (saveDialog === 'copies' && !host)
      ? null
      : saveDialog;
  useEffect(() => {
    if (saveWindow === null) setSaveDialog(null);
  }, [saveWindow]);

  // Même chose pour les gestes de la mise à jour, à gauche.
  const left = useRef<HTMLDivElement>(null);
  useFocusKeeper(
    () => left.current,
    () => main.current,
  );

  // Le bouton qui avait le focus a disparu avec sa note (partie choisie, partie arrivée).
  const noteKind = salon.saveNote?.kind ?? null;
  const accepted = salon.saveNote?.kind === 'unreceived' && salon.saveNote.accepted;
  useEffect(() => {
    if (document.activeElement === document.body) main.current?.focus();
  }, [noteKind, accepted, saveWindow, salon.saveSyncing]);

  // Départ libre malgré un choix à lire: un « Entrée » donné par habitude ne doit pas le sauter.
  // Le focus va au choix, qui ne répond pas à Entrée; « C'est parti » reste à une touche de là.
  const choice = useRef<HTMLDivElement>(null);
  const shown = useRef<string | null>(null);
  const optional =
    host &&
    seconds === null &&
    !salon.selfReady &&
    salon.saveNote?.kind === 'found' &&
    salon.saveNote.doubt === 'date'
      ? salon.saveNote.id
      : null;
  useEffect(() => {
    const at = document.activeElement;
    // Une fois par choix: après « Pas encore », le focus reste où le joueur l'a laissé.
    if (optional === null || shown.current === optional) return;
    shown.current = optional;
    const block = choice.current;
    if (block === null || (at !== main.current && at !== document.body)) return;
    // Cadre visible quel que soit le geste d'avant; un clic du joueur dans le bloc n'en dessine pas.
    block.dataset.amene = '';
    block.addEventListener('blur', () => delete block.dataset.amene, { once: true });
    block.focus();
  }, [optional]);

  const leave = (): void => {
    if (host) void send('salon:close', null);
    else void send('salon:leave', null);
  };
  const askLeave = (): void => {
    if (host && salon.peerSeat === 'waiting') leave();
    else setConfirmLeave(true);
  };
  useEscape(
    confirmLeave
      ? null
      : seconds !== null
        ? () => {
            void send('salon:ready', { ready: false });
          }
        : notesOpen || saveWindow !== null || salon.fullHistory !== null
          ? null
          : askLeave,
  );

  const selfCard = (
    <PlayerCard
      profile={profile}
      self
      role={host ? t.joueurs.heberge : undefined}
      chip={readyChip(salon.selfReady)}
      testId="salon-carte-toi"
    />
  );
  const peerCard =
    peer === null ? null : (
      <PlayerCard
        profile={peer}
        self={false}
        role={
          host
            ? salon.peerSeat === 'joined'
              ? t.joueurs.aRejointSalon
              : undefined
            : t.joueurs.heberge
        }
        chip={peerChip(salon)}
        testId="salon-carte-autre"
      />
    );

  return (
    <div class="scene scene-ciel">
      <Sky />
      <header class="barre-haut barre-salon">
        <button
          type="button"
          class="bouton bouton-secondaire"
          data-testid="salon-sortir"
          onClick={askLeave}
        >
          <Icon name="back" />
          {host ? t.salon.fermer : t.salon.quitter}
          <kbd class="touche">{t.salon.echap}</kbd>
        </button>
        <h1 class="titre-2">{t.salon.entete(salon.game.name)}</h1>
      </header>
      <main class="contenu salon" data-testid={host ? 'ecran-salon-hote' : 'ecran-salon-invite'}>
        <div class="salon-gauche" ref={left}>
          <div class="paire-joueurs">
            {selfCard}
            {peerCard}
          </div>
          <ClockGap state={state} />
          {salon.peerSeat === 'waiting' && (
            <p class="texte-second" data-testid="salon-attente">
              {peer === null ? t.salon.attenteSansNom : t.salon.attente(peerName)}
            </p>
          )}
          {salon.peerSeat === 'lost' && (
            <p class="texte-erreur">
              <Icon name="warning" /> {t.salon.connexionPerdue(peerName)}
            </p>
          )}
          {!(updatesHere && salon.game.update?.kind === 'failed') && (
            <UpdateBanner game={salon.game} check={state.updateCheck} />
          )}
          {gap !== null && (
            <p id="salon-versions" class="texte-erreur" data-testid="salon-versions">
              <Icon name="warning" /> {versionGapText(gap, peerName)}
            </p>
          )}
          {gap?.needsDuo === true && (
            <UpdateDuo update={state.appUpdate} latest={state.duoIsLatest === true} />
          )}
          {updatesHere && (
            <UpdateNow game={salon.game} gap={gap} check={state.updateCheck} host={host} />
          )}
          <button
            type="button"
            class={`bouton bouton-grand ${salon.selfReady ? 'bouton-secondaire' : 'bouton-principal'}`}
            ref={main}
            aria-pressed={salon.selfReady}
            aria-disabled={blocked && !salon.selfReady}
            aria-describedby={gap !== null ? 'salon-versions' : 'salon-aide'}
            data-testid="salon-pret"
            onClick={() => {
              if (blocked && !salon.selfReady) return;
              void send('salon:ready', { ready: !salon.selfReady });
            }}
          >
            {salon.selfReady ? t.salon.pasEncore : t.salon.cestParti}
          </button>
          <p id="salon-aide" class="texte-second" data-testid="salon-aide">
            {(gap === null ? reason : null) ??
              (host || !salon.selfReady ? t.salon.aide : t.salon.aideInvite(peerName))}
          </p>
          {reason === null && launch !== null && (
            <p class="texte-second" data-testid="salon-partie">
              {t.salon.lancera(launch)}
            </p>
          )}
          <div class="carte">
            <h2 class="surtitre">{t.salon.commandes}</h2>
            <ActionList actions={salon.game.actions} />
          </div>
        </div>
        <aside class="salon-droite">
          <div class="carte carte-jeu">
            <img class="vignette-image" src={salon.game.thumbnailUrl} alt="" aria-hidden="true" />
            <div>
              <h2 class="titre-3">{salon.game.name}</h2>
              <p class="texte-second">
                {t.jeu.mode(salon.game.mode)} · {durationRange(salon.game.durationMinutes)}
              </p>
            </div>
          </div>
          <div class="carte">
            <h2 class="surtitre">{t.salon.sauvegarde}</h2>
            <SaveBlock
              salon={salon}
              selfName={profile.pseudo}
              hostName={host ? profile.pseudo : peerName}
              choice={choice}
              peerName={peerName}
              onAskNew={() => {
                setSaveDialog('new');
              }}
              onOpenCopies={() => {
                setSaveDialog('copies');
              }}
              onAskOlder={() => {
                setSaveDialog('older');
              }}
            />
          </div>
          <NewsBlock
            news={salon.news}
            onOpenNotes={() => {
              setNotesOpen(true);
            }}
          />
          <HistoryBlock salon={salon} />
        </aside>
      </main>
      {seconds !== null && (
        <div class="voile decompte" role="status" data-testid="decompte">
          <p class="corps-grand">{t.salon.decompte(seconds)}</p>
          <p class="chiffre-decompte" key={seconds} aria-hidden="true">
            {seconds}
          </p>
          <button
            type="button"
            class="bouton bouton-secondaire"
            ref={wait}
            data-testid="decompte-pas-encore"
            onClick={() => {
              void send('salon:ready', { ready: false });
            }}
          >
            {t.salon.pasEncore} <kbd class="touche">{t.salon.echap}</kbd>
          </button>
        </div>
      )}
      {notesOpen && seconds === null && (
        <NotesDialog
          game={salon.game.name}
          news={salon.news}
          onClose={() => {
            setNotesOpen(false);
          }}
        />
      )}
      {saveWindow === 'new' && salon.save !== null && (
        <NewGameDialog
          label={salon.save.label}
          onClose={() => {
            setSaveDialog(null);
          }}
        />
      )}
      {saveWindow === 'older' && salon.saveNote?.kind === 'unreceived' && (
        <OlderGameDialog
          label={salon.saveNote.label}
          writtenAt={salon.saveNote.writtenAt}
          playing={salon.saveChoice === 'new' ? null : salon.save}
          peerName={peerName}
          onClose={() => {
            setSaveDialog(null);
          }}
        />
      )}
      {saveWindow === 'copies' && (
        <CopiesDialog
          salon={salon}
          onClose={() => {
            setSaveDialog(null);
          }}
        />
      )}
      {salon.fullHistory !== null && seconds === null && (
        <FullHistoryDialog items={salon.fullHistory} salon={salon} />
      )}
      {confirmLeave && (
        <Dialog
          title={host ? t.salon.fenetreFermer.titre : t.salon.fenetreQuitter.titre}
          action={{
            label: host ? t.salon.fenetreFermer.action : t.salon.fenetreQuitter.action,
            testId: 'fenetre-action',
            onClick: () => {
              setConfirmLeave(false);
              leave();
            },
          }}
          back={{
            label: host ? t.salon.fenetreFermer.retour : t.salon.fenetreQuitter.retour,
            testId: 'fenetre-retour',
            onClick: () => {
              setConfirmLeave(false);
            },
          }}
          focusBack
        >
          <p>
            {host ? t.salon.fenetreFermer.texte(peerName) : t.salon.fenetreQuitter.texte(peerName)}
          </p>
        </Dialog>
      )}
    </div>
  );
}
