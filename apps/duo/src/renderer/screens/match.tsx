// Pendant une partie (UX sections 2 et 3): chargement (E09), indice « Échap :
// pause » (E10), superpositions de pause (E11) et de connexion perdue (E12), et
// panneau local ouvert par le menu du jeu (ADR 0025: réglages, quitter la partie).
// La vue plateforme est transparente: le jeu reste visible sous le voile.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import type { AppState, MatchView, Profile } from '../../shared/state';
import { send } from '../bridge';
import { clock, lossText, percent, saveTroubleText, t } from '../textes';
import {
  ActionList,
  Chip,
  Dialog,
  Icon,
  PlayerSymbol,
  useCountdown,
  useNow,
} from '../ui/components';
import { FullscreenSetting } from '../ui/fullscreen-setting';
import { useEscape, useInitialFocus } from '../ui/keyboard';

function peerProfile(state: AppState): Profile | null {
  return state.peer.status === 'unknown' ? null : state.peer.profile;
}

function Loading({ state, match }: { state: AppState; match: MatchView }): JSX.Element {
  const now = useNow(true);
  const peer = peerProfile(state);
  const long = now - match.loadingSince > 20_000;
  return (
    <main class="scene scene-opaque">
      <section class="ecran-centre" data-testid="ecran-chargement" aria-live="polite">
        <h1 class="titre-1">{t.chargement.titre(match.game.name)}</h1>
        <div class="attente-orbite">
          <span class="orbite" aria-hidden="true">
            <span class="orbite-astre" />
          </span>
          <span>
            {t.chargement.toi(percent(match.selfLoading))}
            {peer !== null &&
              match.peerLoading !== null &&
              ` · ${t.chargement.autre(peer.pseudo, percent(match.peerLoading))}`}
          </span>
        </div>
        {long && peer !== null && <p class="texte-second">{t.chargement.long(peer.pseudo)}</p>}
        <div class="carte">
          <h2 class="surtitre">{t.salon.commandes}</h2>
          <ActionList actions={match.game.actions} escapeOwned={match.escapeOwned} />
        </div>
      </section>
    </main>
  );
}

/** M-22, par-dessus le jeu: l'écriture a échoué (ou remarche); la partie continue. */
function SaveBand({ match, peerName }: { match: MatchView; peerName: string }): JSX.Element {
  const trouble = match.saveBand === 'failed' ? match.saveTrouble : null;
  const unread = match.saveBand === 'settings-unread';
  return (
    <div class="indice-partie" data-testid="bandeau-sauvegarde" data-message="M-22" role="alert">
      <span
        class={`bandeau-sauvegarde ${trouble === null && !unread ? 'bandeau-succes' : 'bandeau-echec'}`}
      >
        <Icon name={trouble === null && !unread ? 'success' : 'warning'} />
        <span>
          {unread
            ? t.sauvegardes.reglagesNonLus
            : trouble === null
              ? t.sauvegardes.retablie
              : saveTroubleText(trouble, peerName)}
        </span>
      </span>
    </div>
  );
}

function Hint({ escapeOwned }: { escapeOwned: boolean }): JSX.Element {
  return (
    <div class="indice-partie" data-testid="indice-pause">
      <span class="capsule-indice">
        <Icon name="pause" size="small" />
        {escapeOwned ? t.partie.indiceMenu : t.partie.indice}
      </span>
    </div>
  );
}

function StopDialog({
  match,
  onBack,
  waiting,
  leave = null,
}: {
  match: MatchView;
  onBack: () => void;
  waiting: boolean;
  /** « Quitter la partie » du menu du jeu (ADR 0025): nom de l'autre joueur, s'il est connu. */
  leave?: { readonly peer: string | null } | null;
}): JSX.Element {
  const loss = lossText(match.saveTrouble);
  const text = loss ?? match.game.saves?.help ?? t.arret.texteParDefaut;
  const peerName = leave?.peer ?? null;
  return (
    <Dialog
      title={leave === null ? t.arret.titre : t.quitterPartie.titre}
      action={{
        label: leave === null ? t.arret.action : t.quitterPartie.action,
        testId: 'arret-confirmer',
        onClick: () => {
          onBack();
          void send('match:stop', null);
        },
      }}
      back={{
        label:
          leave !== null
            ? t.quitterPartie.continuer
            : waiting
              ? t.arret.continuerAttendre
              : t.arret.continuer,
        testId: 'arret-retour',
        onClick: onBack,
      }}
      focusBack
    >
      <p class={loss === null ? undefined : 'note-sauvegarde'} data-testid="arret-texte">
        {text}
      </p>
      {peerName !== null && <p class="texte-second">{t.quitterPartie.autre(peerName)}</p>}
    </Dialog>
  );
}

/**
 * Panneau local ouvert par le menu du jeu (ADR 0025, A, point 4), sur cette machine seulement:
 * la partie continue dessous. Échap ou Retour le ferment et rendent la main au jeu, dont le
 * menu est toujours ouvert.
 */
function LocalPanel({
  state,
  match,
  panel,
}: {
  state: AppState;
  match: MatchView;
  panel: 'settings' | 'leave';
}): JSX.Element {
  const close = (): void => {
    void send('match:panel-close', null);
  };
  const back = useInitialFocus<HTMLButtonElement>(panel);
  useEscape(panel === 'settings' ? close : null);
  if (panel === 'leave') {
    return (
      <div class="panneau-quitter" data-testid="panneau-quitter">
        <StopDialog
          match={match}
          waiting={false}
          leave={{ peer: peerProfile(state)?.pseudo ?? null }}
          onBack={close}
        />
      </div>
    );
  }
  return (
    <div class="voile superposition" data-testid="panneau-reglages">
      <div class="panneau panneau-pause" role="dialog" aria-labelledby="panneau-local-titre">
        <h1 id="panneau-local-titre" class="titre-2">
          <Icon name="keyboard" /> {t.panneauLocal.reglagesTitre}
        </h1>
        <p class="petit texte-second">{t.panneauLocal.aide}</p>
        <h2 class="surtitre">{t.panneauLocal.commandes}</h2>
        <ActionList actions={match.game.actions} escapeOwned={match.escapeOwned} />
        <h2 class="surtitre">{t.panneauLocal.affichage}</h2>
        <FullscreenSetting state={state} />
        <button
          type="button"
          class="bouton bouton-principal"
          ref={back}
          data-testid="panneau-retour"
          onClick={close}
        >
          {t.panneauLocal.retour}
        </button>
      </div>
    </div>
  );
}

function PauseOverlay({
  state,
  match,
  profile,
}: {
  state: AppState;
  match: MatchView;
  profile: Profile;
}): JSX.Element {
  const peer = peerProfile(state);
  const [panel, setPanel] = useState<'menu' | 'commands'>('menu');
  const [confirmStop, setConfirmStop] = useState(false);
  const seconds = useCountdown(match.phase === 'resuming' ? match.resumeEndsAt : null);
  const resume = useInitialFocus<HTMLButtonElement>(`${panel}:${match.phase}`);
  const back = useInitialFocus<HTMLButtonElement>(panel);

  useEscape(
    confirmStop
      ? null
      : panel === 'commands'
        ? () => {
            setPanel('menu');
          }
        : match.phase === 'resuming'
          ? () => {
              void send('match:pause', null);
            }
          : () => {
              void send('match:resume', null);
            },
  );

  const subtitle =
    match.peerBack && peer !== null
      ? t.pause.retourAutre(peer.pseudo)
      : match.pausedBy.self && match.pausedBy.peer && peer !== null
        ? t.pause.parDeux(profile.pseudo, peer.pseudo)
        : match.pausedBy.peer && peer !== null
          ? t.pause.parAutre(peer.pseudo)
          : match.pausedBy.self
            ? t.pause.parToi
            : '';

  const chip = (wants: boolean): JSX.Element =>
    wants ? (
      <Chip kind="wants-resume" label={t.pause.puces.veutReprendre} />
    ) : (
      <Chip kind="paused" label={t.pause.puces.enPause} />
    );

  return (
    <div class="voile superposition" data-testid="superposition-pause">
      <div class="panneau panneau-pause" role="dialog" aria-labelledby="pause-titre">
        {panel === 'menu' ? (
          <>
            <h1 id="pause-titre" class="titre-2">
              <Icon name="pause" /> {t.pause.titre}
            </h1>
            {subtitle !== '' && <p class="texte-second">{subtitle}</p>}
            {match.saveTrouble !== null && (
              <p class="petit ligne-icone note-sauvegarde" data-testid="pause-sauvegarde">
                <Icon name="warning" size="small" />{' '}
                {saveTroubleText(match.saveTrouble, peerProfile(state)?.pseudo ?? '')}
              </p>
            )}
            {match.settingsUnread && (
              <p class="petit ligne-icone" data-testid="pause-reglages">
                <Icon name="info" size="small" /> {t.sauvegardes.reglagesNonLus}
              </p>
            )}
            {seconds !== null ? (
              <p class="reprise" role="status" data-testid="reprise-decompte">
                {t.pause.reprise(seconds)}
              </p>
            ) : (
              <div class="menu-pause">
                <button
                  type="button"
                  class={`bouton ${match.resumeReady.self ? 'bouton-secondaire' : 'bouton-principal'}`}
                  ref={resume}
                  disabled={match.resumeReady.self}
                  data-testid="pause-reprendre"
                  onClick={() => {
                    void send('match:resume', null);
                  }}
                >
                  <Icon name="resume" /> {t.pause.reprendre}
                </button>
                <button
                  type="button"
                  class="bouton bouton-secondaire"
                  data-testid="pause-commandes"
                  onClick={() => {
                    setPanel('commands');
                  }}
                >
                  <Icon name="keyboard" /> {t.pause.commandes}
                </button>
                <button
                  type="button"
                  class="bouton bouton-secondaire"
                  data-testid="pause-retour-salon"
                  onClick={() => {
                    setConfirmStop(true);
                  }}
                >
                  <Icon name="back" /> {t.pause.retourSalon}
                </button>
              </div>
            )}
            <div class="paire-puces">
              <span class="joueur-puce">
                <PlayerSymbol color={profile.color} /> {profile.pseudo}{' '}
                {chip(match.resumeReady.self)}
              </span>
              {peer !== null && (
                <span class="joueur-puce">
                  <PlayerSymbol color={peer.color} /> {peer.pseudo} {chip(match.resumeReady.peer)}
                </span>
              )}
            </div>
            <p class="petit texte-second">{t.pause.aide}</p>
          </>
        ) : (
          <>
            <h1 id="pause-titre" class="titre-2">
              <Icon name="keyboard" /> {t.pause.commandes}
            </h1>
            <ActionList actions={match.game.actions} escapeOwned={match.escapeOwned} />
            <button
              type="button"
              class="bouton bouton-secondaire"
              ref={back}
              data-testid="commandes-retour"
              onClick={() => {
                setPanel('menu');
              }}
            >
              {t.pause.retourCommandes}
            </button>
          </>
        )}
      </div>
      {confirmStop && (
        <StopDialog
          match={match}
          waiting={false}
          onBack={() => {
            setConfirmStop(false);
          }}
        />
      )}
    </div>
  );
}

function LinkLostOverlay({ state, match }: { state: AppState; match: MatchView }): JSX.Element {
  const peer = peerProfile(state);
  const name = peer?.pseudo ?? '';
  const now = useNow(true);
  const [confirmStop, setConfirmStop] = useState(false);
  const stop = useInitialFocus<HTMLButtonElement>('coupure');
  const since = match.linkLostSince ?? now;
  const elapsed = now - since;
  return (
    <div class="voile superposition" data-testid="superposition-coupure" data-message="M-17">
      <div class="panneau panneau-pause" role="dialog" aria-labelledby="coupure-titre">
        <h1 id="coupure-titre" class="titre-2">
          <Icon name="warning" /> {t.coupure.titre(name)}
        </h1>
        <p>{t.coupure.texte(name)}</p>
        <p class="texte-second" role="status">
          {t.coupure.statut(clock(elapsed))}
        </p>
        {elapsed >= 30_000 && <p class="texte-second">{t.coupure.apres30s(name)}</p>}
        {elapsed >= 60_000 && (match.game.saves?.help ?? null) !== null && (
          <p class="texte-second">{match.game.saves?.help}</p>
        )}
        <button
          type="button"
          class="bouton bouton-secondaire"
          ref={stop}
          data-testid="coupure-arreter"
          onClick={() => {
            setConfirmStop(true);
          }}
        >
          {t.coupure.arreter}
        </button>
      </div>
      {confirmStop && (
        <StopDialog
          match={match}
          waiting
          onBack={() => {
            setConfirmStop(false);
          }}
        />
      )}
    </div>
  );
}

export function MatchLayer({
  state,
  match,
  profile,
}: {
  state: AppState;
  match: MatchView;
  profile: Profile;
}): JSX.Element | null {
  const now = useNow(match.hintUntil !== null);
  switch (match.phase) {
    case 'loading':
      return <Loading state={state} match={match} />;
    case 'playing':
      if (match.localPanel !== null) {
        return <LocalPanel state={state} match={match} panel={match.localPanel} />;
      }
      if (match.saveBand !== null)
        return <SaveBand match={match} peerName={peerProfile(state)?.pseudo ?? ''} />;
      return match.hintUntil !== null && now < match.hintUntil ? (
        <Hint escapeOwned={match.escapeOwned} />
      ) : null;
    case 'paused':
    case 'resuming':
      return <PauseOverlay state={state} match={match} profile={profile} />;
    case 'link-lost':
      return <LinkLostOverlay state={state} match={match} />;
  }
}
