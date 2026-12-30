// Bandeau de mise à jour d'un jeu (patch 0.3.1), sur sa carte et dans son salon:
// progression, installation, « À jour », ou échec avec « Réessayer » et
// « Jouer quand même ».
import type { JSX } from 'preact';
import { send } from '../bridge';
import { de, fr, percent } from '../textes';
import type { GameSummary } from '../../shared/state';
import {
  isOffline,
  launchGate,
  type GameUpdateView,
  type LaunchGate,
  type UpdateCheckView,
  type UpdateFailureReason,
} from '../../shared/updates';

export const majTextes = {
  progression: (game: string, version: string, value: number): string =>
    fr`Mise à jour ${de(game)} vers ${version} : ${percent(value)}`,
  attente: (game: string, version: string): string =>
    fr`Mise à jour ${de(game)} vers ${version} : en attente`,
  installation: (game: string, version: string): string =>
    fr`Mise à jour ${de(game)} vers ${version} : installation`,
  /** Jeu abîmé: la même version revient, ce n'est pas une mise à jour. */
  remise: (game: string, value: number): string =>
    fr`Téléchargement ${de(game)} : ${percent(value)}`,
  remiseAttente: (game: string): string => fr`Téléchargement ${de(game)} : en attente`,
  remiseInstallation: (game: string): string => fr`Installation ${de(game)}`,
  aJour: (game: string, version: string): string => fr`${game} est à jour (version ${version}).`,
  echec: (game: string, version: string): string =>
    fr`La mise à jour ${de(game)} vers ${version} n'a pas pu se faire. Vérifie la connexion à Internet, puis réessaie.`,
  /** Internet répond: le téléchargement s'est coupé, ou le fichier n'est pas disponible. */
  echecTelechargement: (game: string, version: string): string =>
    fr`Le téléchargement de la mise à jour ${de(game)} vers ${version} n'a pas abouti. Réessaie dans un moment.`,
  echecPourquoi: (game: string, version: string, why: UpdateFailureReason): string => {
    const what = fr`La mise à jour ${de(game)} vers ${version} n'a pas pu se faire`;
    switch (why) {
      case 'disk-full':
        return fr`${what} : il n'y a plus de place sur le disque. Libère un peu d'espace, puis réessaie.`;
      case 'held':
        return fr`${what} : un autre programme retient ses fichiers, souvent l'antivirus. Attends un instant, puis réessaie.`;
      case 'stuck':
        return fr`${what} : le disque ne répond pas. Redémarre l'ordinateur, puis relance Duo.`;
      case 'refused':
        return fr`${what} : le fichier reçu n'est pas bon. Réessaie plus tard.`;
      case 'unsupported':
        return fr`${what} : elle demande une version plus récente de Duo.`;
      case 'other':
        return fr`${what}. Réessaie ; si cela recommence, redémarre l'ordinateur.`;
    }
  },
  /** L'archive reçue ne correspond pas à l'empreinte du catalogue: rien n'a été installé. */
  echecIntegrite: (game: string, version: string, installed: string): string =>
    fr`Le fichier de la mise à jour ${de(game)} vers ${version} est arrivé abîmé : Duo ne l'a pas installé. Ta version ${installed} reste jouable ; tu peux réessayer le téléchargement.`,
  reessayer: 'Réessayer',
  maintenant: 'Mettre à jour maintenant',
  maintenantHorsLigne: fr`Cet ordinateur a besoin d'Internet pour mettre le jeu à jour, ou installe-le depuis un fichier.`,
  jouerQuandMeme: (version: string): string => fr`Jouer quand même (version ${version})`,
  raisonMaj: fr`Attends la fin de la mise à jour pour jouer.`,
  raisonEchec: fr`Réessaie la mise à jour, ou choisis de jouer quand même.`,
  raisonVerification: fr`Vérification des mises à jour...`,
  injoignable: fr`Impossible de vérifier les mises à jour.`,
};

export function gateFor(game: GameSummary, check: UpdateCheckView): LaunchGate {
  return launchGate(game.update, check);
}

/** Raison affichée sous un bouton désactivé, `null` si le jeu se lance. */
export function gateReason(gate: LaunchGate): string | null {
  switch (gate.kind) {
    case 'open':
      return null;
    case 'checking':
      return majTextes.raisonVerification;
    case 'updating':
      return majTextes.raisonMaj;
    case 'failed':
      return majTextes.raisonEchec;
  }
}

/** Ce que fait Duo, en une ligne. */
function progressLabel(
  name: string,
  update: Extract<GameUpdateView, { kind: 'available' | 'downloading' | 'installing' }>,
  mends: boolean,
): string {
  switch (update.kind) {
    case 'downloading':
      return mends
        ? majTextes.remise(name, update.progress)
        : majTextes.progression(name, update.version, update.progress);
    case 'installing':
      return mends
        ? majTextes.remiseInstallation(name)
        : majTextes.installation(name, update.version);
    case 'available':
      return mends ? majTextes.remiseAttente(name) : majTextes.attente(name, update.version);
  }
}

function failureText(
  game: Pick<GameSummary, 'name' | 'version'>,
  update: Extract<GameUpdateView, { kind: 'failed' }>,
  check: UpdateCheckView | null,
): string {
  if (update.cause === 'integrity')
    return majTextes.echecIntegrite(game.name, update.version, game.version);
  if (update.cause === 'install')
    return majTextes.echecPourquoi(game.name, update.version, update.why ?? 'other');
  return check !== null && isOffline(check)
    ? majTextes.echec(game.name, update.version)
    : majTextes.echecTelechargement(game.name, update.version);
}

/**
 * Au salon, quand c'est à ce jeu de se mettre à jour: le geste reste là quoi qu'on ait répondu avant à un
 * échec, sinon la phrase demande une chose que l'écran ne permet pas.
 */
export function UpdateNow({
  game,
  check,
}: {
  game: Pick<GameSummary, 'id' | 'name' | 'version' | 'update'>;
  check: UpdateCheckView;
}): JSX.Element {
  const { update } = game;
  const working =
    check.kind === 'checking' ||
    (update !== null && update.kind !== 'failed' && update.kind !== 'done');
  // Un échec pas encore accepté est déjà dit par le bandeau.
  const failed = update?.kind === 'failed' && update.playAnyway ? update : null;
  const offline = isOffline(check);
  const reason = `maj-maintenant-${game.id}-raison`;
  return (
    <div class="bandeau-maj-actions" data-testid="salon-maj">
      {(offline || failed !== null) && (
        <p id={reason} class="petit" role="status" data-testid="salon-maj-raison">
          {offline
            ? majTextes.maintenantHorsLigne
            : failed !== null && failureText(game, failed, check)}
        </p>
      )}
      <button
        type="button"
        class="bouton bouton-secondaire"
        data-testid="salon-maj-maintenant"
        aria-disabled={working}
        aria-describedby={offline || failed !== null ? reason : undefined}
        onClick={() => {
          if (!working) void send('update:retry', null);
        }}
      >
        {majTextes.maintenant}
      </button>
    </div>
  );
}

export function UpdateBanner({
  game,
  check = null,
  mends = false,
}: {
  game: Pick<GameSummary, 'id' | 'name' | 'version' | 'update'>;
  /** Dernière recherche: elle seule dit si Internet manque. */
  check?: UpdateCheckView | null;
  mends?: boolean;
}): JSX.Element | null {
  const update = game.update;
  if (update === null) return null;
  const testId = `maj-${game.id}`;
  switch (update.kind) {
    case 'available':
    case 'downloading':
    case 'installing': {
      const value =
        update.kind === 'downloading' ? update.progress : update.kind === 'installing' ? 1 : 0;
      const label = progressLabel(game.name, update, mends);
      return (
        <div class="bandeau-maj" role="status" data-testid={testId} data-etat={update.kind}>
          <p class="petit">{label}</p>
          <div
            class="barre-maj"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(value * 100)}
          >
            <span
              class={`barre-maj-plein${update.kind === 'installing' ? ' barre-maj-installation' : ''}`}
              style={{ width: `${Math.round(value * 100)}%` }}
            />
          </div>
        </div>
      );
    }
    case 'done':
      return (
        <div class="bandeau-maj bandeau-maj-ok" role="status" data-testid={testId} data-etat="done">
          <p class="petit">{majTextes.aJour(game.name, update.version)}</p>
        </div>
      );
    case 'failed':
      if (update.playAnyway) return null;
      return (
        <div
          class="bandeau-maj bandeau-maj-echec"
          role="alert"
          data-testid={testId}
          data-etat="failed"
        >
          <p class="petit">{failureText(game, update, check)}</p>
          <div class="bandeau-maj-actions">
            <button
              type="button"
              class="bouton bouton-principal"
              data-testid={`${testId}-reessayer`}
              onClick={() => {
                void send('update:retry', null);
              }}
            >
              {majTextes.reessayer}
            </button>
            <button
              type="button"
              class="bouton bouton-secondaire"
              data-testid={`${testId}-jouer`}
              onClick={() => {
                void send('update:play-anyway', { gameId: game.id });
              }}
            >
              {majTextes.jouerQuandMeme(game.version)}
            </button>
          </div>
        </div>
      );
  }
}
