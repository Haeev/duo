// Accueil (E05), bibliothèque (E07) et bandeau d'invitation (E06), UX section 2.
import { signal } from '@preact/signals';
import type { JSX, Ref } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type {
  AppState,
  BlockedInvitationView,
  GameSummary,
  InvitationView,
  Profile,
} from '../../shared/state';
import { isOffline, type UpdateCheckView } from '../../shared/updates';
import { send } from '../bridge';
import { durationRange, t, when } from '../textes';
import { Icon, Logo, PlayerName, PlayerSymbol, Sky } from '../ui/components';
import { FullscreenSetting } from '../ui/fullscreen-setting';
import {
  markScreenChange,
  useEscape,
  useFocusKeeper,
  useFocusReturn,
  useInitialFocus,
} from '../ui/keyboard';
import { AppUpdateBanner } from '../ui/app-update-banner';
import { BrokenGameCard, explain } from '../ui/broken-game';
import { UpdateBanner, gateFor, gateReason, majTextes } from '../ui/update-banner';
import { ClockGap } from './clock-gap';
import { PairingReminder } from './pairing-dialog';

/** Rejoindre n'attend pas la fin d'une recherche: seulement une mise à jour qu'elle a trouvée. */
function joinReason(game: GameSummary, check: UpdateCheckView): string | null {
  const gate = gateFor(game, check);
  return gate.kind === 'checking' ? null : gateReason(gate);
}

export type Tab = 'home' | 'library' | 'settings';

const TABS: readonly { readonly name: Tab; readonly label: string; readonly testId: string }[] = [
  { name: 'home', label: t.nav.accueil, testId: 'onglet-accueil' },
  { name: 'library', label: t.nav.bibliotheque, testId: 'onglet-bibliotheque' },
  { name: 'settings', label: t.nav.reglages, testId: 'onglet-reglages' },
];
export const tab = signal<Tab>('home');

/** Invitation mise de côté par « Plus tard »: elle reste dans le bloc Rejoindre. */
const dismissedInvitation = signal<string | null>(null);

function invitationKey(invitation: InvitationView): string {
  return `${invitation.from.pseudo}:${invitation.game.id}`;
}

function peerName(state: AppState): string | null {
  return state.peer.status === 'unknown' ? null : state.peer.profile.pseudo;
}

function gameDetail(game: GameSummary): string {
  return `${t.jeu.mode(game.mode)} · ${durationRange(game.durationMinutes)}`;
}

function TopBar({ state, profile }: { state: AppState; profile: Profile }): JSX.Element {
  const select = (next: Tab): void => {
    markScreenChange();
    tab.value = next;
  };
  return (
    <header class="barre-haut">
      <Logo />
      <nav class="onglets" aria-label={t.nav.principale}>
        {TABS.map(({ name, label, testId }) => (
          <button
            key={name}
            type="button"
            class={`onglet${tab.value === name ? ' onglet-actif' : ''}`}
            aria-current={tab.value === name ? 'page' : undefined}
            data-testid={testId}
            onClick={() => {
              select(name);
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      <div class="barre-droite">
        {state.peer.status !== 'unknown' && (
          <span class="presence-courte" data-testid="presence-barre" data-message="M-30">
            <PlayerSymbol color={state.peer.profile.color} size={20} />
            {state.peer.status === 'present'
              ? t.presence.la(state.peer.profile.pseudo)
              : t.presence.absent(state.peer.profile.pseudo)}
          </span>
        )}
        <span class="pastille-profil" data-testid="profil-barre">
          <PlayerSymbol color={profile.color} size={20} />
          {profile.pseudo}
        </span>
      </div>
    </header>
  );
}

function PresenceCard({ state, profile }: { state: AppState; profile: Profile }): JSX.Element {
  const peer = state.peer;
  return (
    <div class="carte carte-presence" data-testid="presence" data-message="M-30">
      <span class="presence-joueurs">
        <PlayerName profile={profile} self />
        {peer.status !== 'unknown' && (
          <>
            <span class="texte-second">{t.joueurs.et}</span>
            <PlayerName profile={peer.profile} self={false} />
          </>
        )}
      </span>
      <span class={`presence-etat presence-${peer.status}`}>
        <Icon name={peer.status === 'present' ? 'success' : 'warning'} />
        <span>
          <strong>
            {peer.status === 'present'
              ? t.presence.la(peer.profile.pseudo)
              : peer.status === 'absent'
                ? t.presence.absent(peer.profile.pseudo)
                : t.presence.personne}
          </strong>
          {peer.status === 'present' && (
            <span class="texte-second"> {t.presence.jouerEnsemble}</span>
          )}
        </span>
      </span>
    </div>
  );
}

function Home({ state, profile }: { state: AppState; profile: Profile }): JSX.Element {
  const invitation = state.invitation;
  const held = invitation === null ? null : joinReason(invitation.game, state.updateCheck);
  const dismissed = invitation !== null && dismissedInvitation.value === invitationKey(invitation);
  /** Bandeau d'invitation fermé par « Plus tard »: la raison et les gestes se lisent ici. */
  const later = held !== null && dismissed;
  // Focus par défaut: Héberger, ou Rejoindre si une invitation attend (UX 10).
  const hostButton = useInitialFocus<HTMLButtonElement>(
    invitation === null ? 'heberger' : 'rejoindre',
  );
  const block = useRef<HTMLDivElement>(null);
  useFocusKeeper(
    () => block.current,
    () => hostButton.current,
  );
  const name = peerName(state);
  return (
    <section class="accueil" data-testid="ecran-accueil">
      <PresenceCard state={state} profile={profile} />
      <ClockGap state={state} />
      {state.pairing !== null && !state.pairing.open && <PairingReminder request={state.pairing} />}
      <div class="accueil-actions">
        <div class="carte carte-action">
          <h2 class="titre-3">
            <Icon name="host" /> {t.accueil.heberger}
          </h2>
          <p class="texte-second">{t.accueil.hebergerTexte(name)}</p>
          <button
            type="button"
            class={`bouton ${invitation === null ? 'bouton-principal' : 'bouton-secondaire'} bouton-grand`}
            ref={invitation === null ? hostButton : null}
            data-testid="accueil-heberger"
            onClick={() => {
              markScreenChange();
              tab.value = 'library';
            }}
          >
            {t.accueil.hebergerBouton}
          </button>
        </div>
        <div class="carte carte-action" ref={block}>
          <h2 class="titre-3">
            <Icon name="join" /> {t.accueil.rejoindre}
          </h2>
          {invitation === null ? (
            <p class="texte-second" data-testid="rejoindre-vide">
              {state.blockedInvitation
                ? blockedReason(state.blockedInvitation)
                : t.accueil.rejoindreVide(name)}
            </p>
          ) : (
            <>
              <p data-testid="rejoindre-salon">
                <strong>{t.accueil.salonTrouve(invitation.from.pseudo)}</strong>
                <span class="texte-second">
                  {' · '}
                  {invitation.game.name} ·{' '}
                  {invitation.save === null ? t.invitation.nouvellePartie : invitation.save.label}
                </span>
              </p>
              <button
                type="button"
                class="bouton bouton-principal bouton-grand"
                ref={hostButton}
                data-testid="accueil-rejoindre"
                aria-disabled={held !== null}
                aria-describedby={
                  held === null
                    ? undefined
                    : dismissed
                      ? 'accueil-rejoindre-raison'
                      : 'invitation-raison'
                }
                onClick={() => {
                  if (held === null) void send('salon:join', null);
                }}
              >
                {t.accueil.rejoindreBouton}
              </button>
              {later && (
                <>
                  <UpdateBanner game={invitation.game} check={state.updateCheck} />
                  <p
                    id="accueil-rejoindre-raison"
                    class="petit texte-second"
                    data-testid="accueil-rejoindre-raison"
                  >
                    {held}
                  </p>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function newerText(game: GameSummary, playable: boolean, mending: boolean): string {
  const failed = game.update?.kind === 'failed';
  if (game.newerHeld === true) {
    const held = t.abime.recenteTenue(game.name);
    if (playable) return `${held} ${t.abime.enAttendant(game.version)}`;
    return failed ? `${held} ${t.abime.malgreTout(game.version)}` : held;
  }
  if (playable) return t.abime.recente(game.name, game.version, mending);
  return failed
    ? t.abime.recenteManquee(game.name, game.version)
    : t.abime.recenteEnRoute(game.name);
}

/** La récente est abîmée: ce que Duo fait, pourquoi il n'y arrive pas, et le geste qui reste. */
function NewerBroken({
  game,
  playable,
}: {
  game: GameSummary;
  playable: boolean;
}): JSX.Element | null {
  if (game.newerBroken === undefined) return null;
  const mending = game.newerBroken === 'mending';
  const id = `recente-abimee-${game.id}`;
  return (
    <>
      <p id={id} class="petit" role="status" data-testid={id}>
        {newerText(game, playable, mending)} {t.abime.sauvegardes}
        {game.newerView !== undefined &&
          game.newerHeld !== true &&
          playable &&
          ` ${explain(game.newerView)}`}
      </p>
      {!mending && game.update === null && (
        <div class="bandeau-maj-actions">
          <button
            type="button"
            class="bouton bouton-secondaire"
            aria-describedby={id}
            data-testid={`${id}-reessayer`}
            onClick={() => {
              void send('update:retry', null);
            }}
          >
            {t.abime.reessayer}
          </button>
        </div>
      )}
    </>
  );
}

/** La récente s'est abîmée à chaque retour: elle ne revient plus que si le joueur la redemande. */
function NewerParked({
  game,
  check,
}: {
  game: GameSummary;
  check: UpdateCheckView;
}): JSX.Element | null {
  const { update } = game;
  // Échec: le bandeau du jeu dit pourquoi, avec son « Réessayer ».
  if (game.parkedVersion === undefined || update?.kind === 'failed') return null;
  // Annoncée, et le catalogue ne se lit plus: personne ne travaille. Une autre version n'est pas elle.
  const placing =
    update?.version === game.parkedVersion &&
    (update.kind === 'downloading' ||
      update.kind === 'installing' ||
      (update.kind === 'available' && check.kind !== 'unreachable'));
  const coming =
    placing ||
    game.returning === true ||
    (game.returnAsked === true && update === null && check.kind === 'checking');
  const id = `recente-en-attente-${game.id}`;
  return (
    <>
      <p id={id} class="petit" role="status" data-testid={id}>
        {coming
          ? t.abime.recenteRevient(game.name, game.parkedVersion)
          : game.returnAsked === true && isOffline(check)
            ? t.abime.recenteRedemandee(game.name, game.parkedVersion)
            : t.abime.recenteEnAttente(game.name, game.parkedVersion)}
      </p>
      <div class="bandeau-maj-actions">
        <button
          type="button"
          class="bouton bouton-secondaire"
          aria-describedby={id}
          aria-disabled={coming}
          data-testid={`${id}-reessayer`}
          onClick={() => {
            if (!coming) void send('update:retry', null);
          }}
        >
          {t.abime.reessayer}
        </button>
      </div>
    </>
  );
}

function Library({ state }: { state: AppState }): JSX.Element {
  const first = useInitialFocus<HTMLElement>('bibliotheque');
  useEffect(() => {
    void send('library:opened', null);
  }, []);
  const grid = useRef<HTMLDivElement>(null);
  // Le jeu lui-même reprend le focus; encore grisé, un bouton de sa carte, ou lui à l'état suivant.
  useFocusKeeper(
    () => grid.current,
    (card) => {
      if (card === null) return null;
      const place = grid.current?.querySelector(`[data-carte="${CSS.escape(card)}"]`);
      return place?.querySelector<HTMLElement>('.vignette:not(:disabled), .bouton') ?? null;
    },
  );
  useEscape(() => {
    markScreenChange();
    tab.value = 'home';
  });
  const broken = state.brokenGames ?? [];
  const name = peerName(state);
  const subtitle =
    state.peer.status === 'absent'
      ? t.bibliotheque.sousTitreAbsent(state.peer.profile.pseudo)
      : t.bibliotheque.sousTitre(name);
  const onArrow = (event: KeyboardEvent): void => {
    const items = Array.from(grid.current?.querySelectorAll<HTMLElement>('.vignette') ?? []);
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (index === -1) return;
    const delta =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0;
    if (delta === 0) return;
    event.preventDefault();
    items[(index + delta + items.length) % items.length]?.focus();
  };
  return (
    <section class="bibliotheque" data-testid="ecran-bibliotheque">
      <h1 class="titre-1">{t.bibliotheque.titre}</h1>
      {(state.games.length > 0 || broken.length === 0) && (
        <p class="corps-grand texte-second">{subtitle}</p>
      )}
      <AppUpdateBanner update={state.appUpdate} />
      {state.games.length === 0 && broken.length === 0 ? (
        <p class="carte" data-testid="bibliotheque-vide">
          {state.gamesFolder === 'unreadable'
            ? t.bibliotheque.illisible
            : state.gamesFolder === 'reading'
              ? t.bibliotheque.enLecture
              : t.bibliotheque.vide}
        </p>
      ) : (
        <div class="grille-jeux" ref={grid} onKeyDown={onArrow}>
          {state.games.map((game, index) => {
            const reason = gateReason(gateFor(game, state.updateCheck));
            return (
              <div key={game.id} class="vignette-cadre" data-carte={game.id}>
                <button
                  type="button"
                  class="vignette"
                  ref={index === 0 ? (first as Ref<HTMLButtonElement>) : null}
                  data-testid={`jeu-${game.id}`}
                  aria-label={`${game.name}, ${gameDetail(game)}`}
                  disabled={reason !== null}
                  onClick={() => {
                    void send('salon:open', { gameId: game.id });
                  }}
                >
                  <img class="vignette-image" src={game.thumbnailUrl} alt="" aria-hidden="true" />
                  <span class="vignette-nom">{game.name}</span>
                  <span class="petit texte-second">{gameDetail(game)}</span>
                  <span class="petit texte-second vignette-description">{game.description}</span>
                </button>
                <UpdateBanner game={game} check={state.updateCheck} />
                <NewerBroken game={game} playable={reason === null} />
                <NewerParked game={game} check={state.updateCheck} />
                {reason !== null && (
                  <p class="petit texte-second" data-testid={`raison-${game.id}`}>
                    {reason}
                  </p>
                )}
              </div>
            );
          })}
          {broken.map((game, index) => (
            <BrokenGameCard
              key={game.id}
              game={game}
              focusRef={index === 0 && state.games.length === 0 ? first : null}
            />
          ))}
        </div>
      )}
      {state.gamesFolder && state.games.length + broken.length > 0 && (
        <p class="petit" role="status" data-testid="dossier-des-jeux">
          {state.gamesFolder === 'unreadable' ? t.bibliotheque.illisible : t.bibliotheque.enLecture}
        </p>
      )}
      {state.updateCheck.kind === 'unreachable' && (
        <p class="petit texte-second" data-testid="maj-injoignable">
          {majTextes.injoignable}
        </p>
      )}
      <div class="bibliotheque-actions">
        {/* Recours sans Internet (ADR 0010, point 7): même vérification qu'un téléchargement. */}
        <button
          type="button"
          class="bouton bouton-secondaire"
          data-testid="installer-fichier"
          aria-disabled={state.importing === true}
          aria-describedby={state.importing === true ? 'import-en-cours' : undefined}
          onClick={() => {
            if (state.importing !== true) void send('library:install-file', null);
          }}
        >
          {t.bibliotheque.installerFichier}
        </button>
        {state.importing === true && (
          <p id="import-en-cours" class="petit" role="status" data-testid="import-en-cours">
            {t.bibliotheque.controle}
          </p>
        )}
      </div>
    </section>
  );
}

// Réglages (E16), réduits pour l'instant à l'affichage: la case suit l'état réel de la
// fenêtre, que le changement vienne d'ici, de F11 ou du menu de macOS.
function SettingsScreen({ state }: { state: AppState }): JSX.Element {
  const box = useInitialFocus<HTMLInputElement>('reglages');
  useEscape(() => {
    markScreenChange();
    tab.value = 'home';
  });
  return (
    <section class="reglages" data-testid="ecran-reglages">
      <h1 class="titre-1">{t.reglages.titre}</h1>
      <div class="carte">
        <h2 class="surtitre">{t.reglages.affichage}</h2>
        <FullscreenSetting state={state} inputRef={box} />
      </div>
      <div class="carte">
        <h2 class="surtitre">{t.reglages.aPropos}</h2>
        <p data-testid="version-duo">{t.reglages.version(state.appVersion)}</p>
      </div>
    </section>
  );
}

export function InvitationBanner({
  invitation,
  check,
}: {
  invitation: InvitationView;
  check: UpdateCheckView;
}): JSX.Element | null {
  const reason = joinReason(invitation.game, check);
  const key = invitationKey(invitation);
  useFocusReturn(dismissedInvitation.value !== key);
  const join = useInitialFocus<HTMLButtonElement>(key);
  const banner = useRef<HTMLDivElement>(null);
  useFocusKeeper(
    () => banner.current,
    () => join.current,
  );
  useEscape(
    dismissedInvitation.value === key
      ? null
      : () => {
          dismissedInvitation.value = key;
        },
  );
  if (dismissedInvitation.value === key) return null;
  const saveText =
    invitation.save === null
      ? t.invitation.nouvellePartie
      : `${invitation.save.label}, ${when(invitation.save.writtenAt)}`;
  return (
    <div
      class="bandeau-invitation panneau"
      role="dialog"
      aria-labelledby="invitation-titre"
      data-testid="invitation"
      ref={banner}
    >
      <PlayerSymbol color={invitation.from.color} size={48} />
      <div class="bandeau-texte">
        <h2 id="invitation-titre" class="titre-3">
          {t.invitation.titre(invitation.from.pseudo)}
        </h2>
        <p class="texte-second">
          {invitation.game.name} · {gameDetail(invitation.game)}
        </p>
        <p class="petit texte-second">{t.invitation.sauvegarde(saveText)}</p>
        <UpdateBanner game={invitation.game} check={check} />
        {reason !== null && (
          <p id="invitation-raison" class="petit texte-second" data-testid="invitation-raison">
            {reason}
          </p>
        )}
      </div>
      <div class="bandeau-actions">
        <button
          type="button"
          class="bouton bouton-principal"
          ref={join}
          data-testid="invitation-rejoindre"
          aria-disabled={reason !== null}
          aria-describedby={reason === null ? undefined : 'invitation-raison'}
          onClick={() => {
            if (reason === null) void send('salon:join', null);
          }}
        >
          {t.invitation.rejoindre}
        </button>
        <button
          type="button"
          class="bouton bouton-secondaire"
          data-testid="invitation-plus-tard"
          onClick={() => {
            dismissedInvitation.value = key;
          }}
        >
          {t.invitation.plusTard}
        </button>
      </div>
    </div>
  );
}

/** Salon d'en face que cet ordinateur ne peut pas rejoindre: dire pourquoi, et où le régler. */
function BlockedInvitationBanner({
  invitation,
}: {
  invitation: BlockedInvitationView;
}): JSX.Element | null {
  const key = `bloquee:${invitation.from.pseudo}:${invitation.gameId}`;
  useFocusReturn(dismissedInvitation.value !== key);
  const see = useInitialFocus<HTMLButtonElement>(key);
  const dismiss = (): void => {
    dismissedInvitation.value = key;
  };
  useEscape(dismissedInvitation.value === key ? null : dismiss);
  if (dismissedInvitation.value === key) return null;
  return (
    <div
      class="bandeau-invitation bandeau-bloque panneau"
      role="dialog"
      aria-labelledby="invitation-titre"
      aria-describedby="invitation-raison"
      data-testid="invitation-bloquee"
    >
      <PlayerSymbol color={invitation.from.color} size={48} />
      <div class="bandeau-texte">
        <h2 id="invitation-titre" class="titre-3">
          {t.invitation.titre(invitation.from.pseudo)}
        </h2>
        <p id="invitation-raison" data-testid="invitation-bloquee-raison">
          {blockedReason(invitation)}
        </p>
      </div>
      <div class="bandeau-actions">
        <button
          type="button"
          class="bouton bouton-principal"
          ref={see}
          data-testid="invitation-bibliotheque"
          onClick={() => {
            dismiss();
            markScreenChange();
            tab.value = 'library';
          }}
        >
          {t.abime.voir}
        </button>
        <button
          type="button"
          class="bouton bouton-secondaire"
          disabled
          aria-describedby="invitation-raison"
          data-testid="invitation-rejoindre"
        >
          {t.invitation.rejoindre}
        </button>
        {(invitation.why === 'disk-full' || invitation.why === 'held') && (
          <button
            type="button"
            class="bouton bouton-secondaire"
            aria-describedby="invitation-raison"
            data-testid="invitation-reessayer"
            onClick={() => {
              void send('update:retry', null);
            }}
          >
            {t.abime.reessayer}
          </button>
        )}
        <button
          type="button"
          class="bouton bouton-secondaire"
          data-testid="invitation-plus-tard"
          onClick={dismiss}
        >
          {t.invitation.plusTard}
        </button>
      </div>
    </div>
  );
}

function blockedReason({
  broken,
  held,
  reason,
  why,
  gameName,
  from,
}: BlockedInvitationView): string {
  if (broken && held === true && gameName !== null)
    return `${t.abime.invitationTenu(gameName, from.pseudo)} ${t.abime.sauvegardes}`;
  if (broken && gameName !== null) {
    const text = reason === 'mending' ? t.abime.invitationRepare : t.abime.invitation;
    return `${text(gameName, from.pseudo)} ${t.abime.sauvegardes}`;
  }
  switch (reason) {
    case 'reading':
      return t.abime.enLecture(from.pseudo);
    case 'downloading':
      return t.abime.enRoute(gameName, from.pseudo);
    case 'unavailable':
      switch (why) {
        case 'disk-full':
          return t.abime.sansPlace;
        case 'held':
          return t.abime.absentTenu;
        case 'stuck':
          return t.abime.absentMuet;
        case 'unsupported':
          return t.abime.absentDuo(from.pseudo);
        case undefined:
          break;
      }
      return t.abime.indisponible;
    case 'absent':
    case 'broken':
    case 'mending':
    case undefined:
      break;
  }
  return t.abime.absent;
}

export function Launcher({ state, profile }: { state: AppState; profile: Profile }): JSX.Element {
  return (
    <div class="scene scene-ciel">
      <Sky />
      <TopBar state={state} profile={profile} />
      <main class="contenu">
        {tab.value === 'home' ? (
          <Home state={state} profile={profile} />
        ) : tab.value === 'library' ? (
          <Library state={state} />
        ) : (
          <SettingsScreen state={state} />
        )}
      </main>
      {state.invitation !== null && (
        <InvitationBanner invitation={state.invitation} check={state.updateCheck} />
      )}
      {state.blockedInvitation && <BlockedInvitationBanner invitation={state.blockedInvitation} />}
    </div>
  );
}
