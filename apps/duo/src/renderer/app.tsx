// Choix de l'écran (ADR 0012, point 2): l'état du principal décide, sans routeur.
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { CLOSING_MAX_SECONDS } from '../shared/closing';
import type {
  AppState,
  EndView,
  NoticeView,
  Profile,
  SaveFateView,
  SaveTroubleView,
} from '../shared/state';
import { appState, send } from './bridge';
import { FirstLaunch } from './screens/first-launch';
import { Launcher } from './screens/home';
import { MatchLayer } from './screens/match';
import { PairingDialog } from './screens/pairing-dialog';
import { Salon } from './screens/salon';
import { lossText, playedDuration, t, when } from './textes';
import { Dialog, Icon, IconSprite, PlayerCard, Sky, Toasts } from './ui/components';
import { explain } from './ui/broken-game';
import { installKeyboardGuards, useEscape, useInitialFocus } from './ui/keyboard';

installKeyboardGuards();

function endTitle(end: EndView): string {
  switch (end.outcome) {
    case 'won':
      return t.fin.gagne;
    case 'lost':
      return end.winner === null ? t.fin.titrePartie : t.fin.gagnePar(end.winner);
    case 'draw':
      return t.fin.egalite;
    case 'success':
      return t.fin.reussite;
    case 'failure':
      return t.fin.echec;
    case null:
      return end.kind === 'session' ? t.fin.titreSeance : t.fin.titrePartie;
  }
}

/** Ce qu'est devenue la dernière sauvegarde: même règle pour la fin et pour un plantage. */
function SaveFate({
  view,
  prefix,
  peerName,
}: {
  view: SaveFateView;
  prefix: 'fin' | 'arret-jeu';
  peerName: string;
}): JSX.Element | null {
  const last =
    view.lastSavedAt === null
      ? t.sauvegardes.finRien
      : t.sauvegardes.finDerniere(when(view.lastSavedAt));
  switch (view.fate) {
    case 'none':
      return null;
    case 'pending':
      return (
        <p class="texte-second" role="status" data-testid={`${prefix}-en-cours`}>
          {t.sauvegardes.finEnCours}
        </p>
      );
    case 'saved':
      return (
        <p class="texte-succes" data-testid={`${prefix}-enregistree`}>
          {t.fin.progression}
        </p>
      );
    case 'unconfirmed':
      return (
        <p class="texte-second" role="status" data-testid={`${prefix}-inconnue`}>
          {t.sauvegardes.finInconnue(peerName)}
        </p>
      );
    case 'lost':
      return view.saveTrouble === null ? (
        <p class="texte-second" data-testid={`${prefix}-derniere`}>
          {last}
        </p>
      ) : (
        <p
          class="ligne-icone note-sauvegarde"
          role="alert"
          data-testid={`${prefix}-non-enregistree`}
        >
          <Icon name="warning" size="small" /> {t.sauvegardes.finEchec(view.saveTrouble, peerName)}{' '}
          {last}
        </p>
      );
  }
}

function EndScreen({
  end,
  state,
  profile,
}: {
  end: EndView;
  state: AppState;
  profile: Profile;
}): JSX.Element {
  const button = useInitialFocus<HTMLButtonElement>('fin');
  const dismiss = (): void => {
    void send('end:dismiss', null);
  };
  useEscape(dismiss);
  const peer = state.peer.status === 'unknown' ? null : state.peer.profile;
  return (
    <main class="scene scene-ciel">
      <Sky />
      <section class="ecran-centre" data-testid="ecran-fin">
        <h1 class="display">{endTitle(end)}</h1>
        <p class="corps-grand texte-second">
          {t.fin.sousTitre(end.game.name, playedDuration(end.durationMs))}
        </p>
        <div class="paire-joueurs">
          <PlayerCard profile={profile} self testId="fin-carte-toi" />
          {peer !== null && <PlayerCard profile={peer} self={false} testId="fin-carte-autre" />}
        </div>
        {end.stats.length > 0 && (
          <dl class="statistiques" data-testid="fin-statistiques">
            {end.stats.map((stat) => (
              <div class="statistique" key={stat.label}>
                <dt class="petit texte-second">{stat.label}</dt>
                <dd class="chiffre">{stat.value}</dd>
              </div>
            ))}
          </dl>
        )}
        <SaveFate view={end} prefix="fin" peerName={peer?.pseudo ?? ''} />
        <button
          type="button"
          class="bouton bouton-principal bouton-grand"
          ref={button}
          data-testid="fin-retour-salon"
          onClick={dismiss}
        >
          {state.salon === null ? t.fin.retourAccueil : t.fin.retourSalon}
        </button>
      </section>
    </main>
  );
}

function StudioDetail({ text }: { text: string | undefined }): JSX.Element | null {
  if (text === undefined) return null;
  return (
    <details class="petit texte-second" data-testid="detail-studio">
      <summary tabIndex={0}>{t.arretJeu.detail}</summary>
      <p class="detail-studio">{text}</p>
    </details>
  );
}

function NoticeDialog({ notice, state }: { notice: NoticeView; state: AppState }): JSX.Element {
  const peerName = state.peer.status === 'unknown' ? null : state.peer.profile.pseudo;
  const dismiss = (): void => {
    void send('notice:dismiss', null);
  };
  if (notice.kind === 'save-refused') {
    return (
      <Dialog
        title={t.sauvegardes.refusee.titre}
        message="M-20"
        back={{ label: t.arretJeu.compris, testId: 'sauvegarde-refusee-compris', onClick: dismiss }}
      >
        <p>{notice.message ?? t.sauvegardes.refusee.illisible}</p>
        <p class="texte-second">{t.sauvegardes.refusee.suite}</p>
      </Dialog>
    );
  }
  if (notice.kind === 'save-not-received') {
    return (
      <Dialog
        title={t.sauvegardes.refusee.titre}
        message="M-21"
        back={{ label: t.arretJeu.compris, testId: 'sauvegarde-refusee-compris', onClick: dismiss }}
      >
        <p>{t.sauvegardes.refusee.pasRecue(notice.cause)}</p>
        <p class="texte-second">{t.sauvegardes.refusee.pasRecueSuite(notice.cause)}</p>
      </Dialog>
    );
  }
  if (notice.kind === 'peer-save-refused') {
    return (
      <Dialog
        title={t.sauvegardes.refusee.titre}
        message="M-20"
        back={{ label: t.arretJeu.compris, testId: 'sauvegarde-refusee-compris', onClick: dismiss }}
      >
        <p>
          {notice.stuck
            ? t.sauvegardes.refusee.chezHoteMuet(peerName ?? '')
            : t.sauvegardes.refusee.chezHote(peerName ?? '')}
        </p>
      </Dialog>
    );
  }
  if (notice.kind === 'unsaved-end') {
    const texts = t.sauvegardes.perdue;
    const { cause, how } = notice;
    const what =
      how === 'sudden'
        ? texts.arret(notice.gameName)
        : how === 'unconfirmed'
          ? texts.inconnue(notice.gameName, peerName ?? '')
          : notice.where === 'here'
            ? texts.ici(notice.gameName, cause === null ? null : t.sauvegardes.cause[cause])
            : texts.enFace(
                notice.gameName,
                peerName,
                cause === null ? null : t.sauvegardes.causeHote[cause],
              );
    return (
      <Dialog
        title={
          how === 'sudden'
            ? notice.where === 'here'
              ? texts.titreArret
              : texts.titreArretHote(peerName ?? '')
            : how === 'unconfirmed'
              ? texts.titreInconnue
              : texts.titre
        }
        message="M-22"
        back={{ label: t.arretJeu.compris, testId: 'fin-perdue-compris', onClick: dismiss }}
      >
        <p data-testid="fin-perdue">{what}</p>
        {how !== 'unconfirmed' && (
          <p class="texte-second" data-testid="fin-perdue-suite">
            {notice.found
              ? texts.retrouvee
              : notice.lastSavedAt === null
                ? t.sauvegardes.finRien
                : texts.suite(when(notice.lastSavedAt))}
          </p>
        )}
      </Dialog>
    );
  }
  if (notice.kind === 'older-package') {
    const texts = t.arretJeu.ancienne;
    return (
      <Dialog
        title={texts.titre}
        action={{
          label: texts.remettre(notice.version),
          testId: 'ancienne-remettre',
          onClick: () => {
            void send('library:install-older', null);
          },
        }}
        back={{ label: texts.laisser, testId: 'ancienne-laisser', onClick: dismiss }}
        // Versions différentes: ce retour empêcherait de jouer ensemble.
        focusBack={notice.peer !== null && notice.peer.version !== notice.version}
      >
        <p data-testid="ancienne-texte">
          {texts.texte(notice.gameName, notice.broken, notice.version)}
        </p>
        <p data-testid="ancienne-ensemble">
          {notice.peer === null
            ? texts.versionInconnue(notice.version)
            : notice.peer.version === notice.version
              ? texts.memeVersion(notice.peer.name, notice.version)
              : notice.peer.version === notice.playing
                ? texts.dejaEnsemble(notice.peer.name, notice.peer.version, notice.version)
                : texts.autreVersion(notice.peer.name, notice.peer.version, notice.version)}
        </p>
        <p class="texte-second">
          {texts.suite} {t.abime.sauvegardes}
        </p>
      </Dialog>
    );
  }
  const broken = state.brokenGames?.find(({ name }) => name === notice.gameName);
  return (
    <Dialog
      title={
        notice.kind === 'versions-differ'
          ? t.arretJeu.titreVersions
          : notice.kind === 'game-broken'
            ? notice.held === true
              ? t.arretJeu.titreTenu
              : t.arretJeu.titreAbime
            : t.arretJeu.titre
      }
      message="M-14"
      back={{ label: t.arretJeu.compris, testId: 'arret-jeu-compris', onClick: dismiss }}
    >
      {notice.kind === 'game-crashed' ? (
        <>
          <p>{t.arretJeu.texte(notice.gameName)}</p>
          <SaveFate view={notice} prefix="arret-jeu" peerName={peerName ?? ''} />
          {notice.salonClosed === true && (
            <p data-testid="arret-jeu-abime">
              {notice.held === true ? (
                t.arretJeu.tenuFerme(notice.gameName)
              ) : (
                <>
                  {t.arretJeu.abimeFerme(notice.gameName)} {broken !== undefined && explain(broken)}
                </>
              )}
            </p>
          )}
          <StudioDetail text={notice.detail} />
        </>
      ) : notice.kind === 'versions-differ' ? (
        <p data-testid="versions-differentes">{t.arretJeu.versions}</p>
      ) : notice.kind === 'game-broken' ? (
        <p data-testid="jeu-trouve-abime">
          {notice.held === true
            ? t.arretJeu.tenuFerme(notice.gameName)
            : broken === undefined
              ? t.arretJeu.abime(notice.gameName)
              : `${t.arretJeu.abimeFerme(notice.gameName)} ${explain(broken)}`}{' '}
          {t.abime.sauvegardes}
        </p>
      ) : (
        <>
          <p>
            {t.arretJeu.echecChargement(notice.gameName, notice.where === 'peer' ? peerName : null)}
          </p>
          <StudioDetail text={notice.detail} />
        </>
      )}
    </Dialog>
  );
}

function QuitDialog({ trouble }: { trouble: SaveTroubleView | null }): JSX.Element {
  const loss = lossText(trouble);
  return (
    <Dialog
      title={t.quitter.titre}
      message="M-15"
      action={{
        label: t.quitter.action,
        testId: 'quitter-confirmer',
        onClick: () => {
          void send('app:quit-confirm', null);
        },
      }}
      back={{
        label: t.quitter.continuer,
        testId: 'quitter-retour',
        onClick: () => {
          void send('app:quit-cancel', null);
        },
      }}
      focusBack
    >
      <p>{t.quitter.texte}</p>
      {loss !== null && (
        <p class="note-sauvegarde" data-testid="quitter-perte">
          {loss}
        </p>
      )}
    </Dialog>
  );
}

function Scene({ state }: { state: AppState }): JSX.Element | null {
  const profile = state.profile;
  if (profile === null || !state.setup.done) return <FirstLaunch state={state} />;
  if (state.match !== null)
    return <MatchLayer state={state} match={state.match} profile={profile} />;
  if (state.end !== null) return <EndScreen end={state.end} state={state} profile={profile} />;
  if (state.salon !== null) return <Salon state={state} salon={state.salon} profile={profile} />;
  return <Launcher state={state} profile={profile} />;
}

/** Quelques secondes: la séance s'enregistre et s'inscrit chez les deux avant la fermeture. */
function ClosingScreen({ trouble }: { trouble: SaveTroubleView | null }): JSX.Element {
  return (
    <main class="scene scene-ciel">
      <Sky />
      <section class="ecran-centre" data-testid="ecran-fermeture">
        <p class="corps-grand" role="status">
          {trouble === null ? t.quitter.enCours : t.quitter.enCoursPerte}
        </p>
        <p class="texte-second">{t.quitter.auPlus(CLOSING_MAX_SECONDS)}</p>
      </section>
    </main>
  );
}

function useRootAttributes(state: AppState | null): void {
  useEffect(() => {
    const root = document.documentElement;
    const systemReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const reduced = state?.settings.reducedMotion ?? systemReduced;
    root.dataset.motion = reduced ? 'reduced' : 'normal';
    root.style.fontSize = `${16 * (state?.settings.uiScale ?? 1)}px`;
    const inMatch =
      state?.match !== null &&
      state?.match !== undefined &&
      state.match.phase !== 'loading' &&
      !state.closing;
    root.dataset.scene = inMatch ? 'partie' : 'lanceur';
    root.dataset.platform = state?.platform ?? 'linux';
  }, [state]);
}

export function App(): JSX.Element | null {
  const state = appState.value;
  useRootAttributes(state);
  if (state === null) return null;
  if (state.closing) return <ClosingScreen trouble={state.closingTrouble} />;
  return (
    <>
      <IconSprite />
      <Scene state={state} />
      {state.notice !== null && <NoticeDialog notice={state.notice} state={state} />}
      {state.pairing?.open === true && state.match === null && state.notice === null && (
        <PairingDialog request={state.pairing} />
      )}
      {state.quitConfirm && <QuitDialog trouble={state.match?.saveTrouble ?? null} />}
      <Toasts toasts={state.toasts} />
    </>
  );
}
