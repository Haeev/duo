// Bibliothèque des jeux: lecture, réparation, recherche en ligne et import, branchés ensemble. Sans
// Electron, pour que les essais éprouvent ce branchement-ci et non une copie.
import path from 'node:path';
import { compareVersions, type TrustedKey } from '@duo/paquet';
import type { WriteFailure } from '../data/safe-write';
import type { Journal } from '../journal';
import { scanGames, type Catalog, type GameEntry, type GameRoot } from './catalog';
import { GameInstaller, type InstallOutcome } from './installer';
import { ReturnLog } from './returns';
import { GameShelf } from './shelf';
import { GameUpdater, type UpdatesSnapshot, type UpdaterDeps } from './updater';

type Installed = Extract<InstallOutcome, { ok: true }>;

/**
 * Pourquoi un jeu abîmé l'est encore. `no-copy`: aucune archive ici. `taken`: remis en place, et aussitôt
 * repris. `refused`: paquet reçu, et mauvais. `unsupported`: il faut un Duo plus récent. `not-found`:
 * le catalogue n'a rien pour lui. `download`: connexion perdue en route. Le reste: ce que le système a
 * répondu.
 */
export type BrokenCause =
  WriteFailure | 'no-copy' | 'taken' | 'refused' | 'unsupported' | 'not-found' | 'download';

/** Jeu qu'Internet seul peut remettre. */
const NETWORK_ONLY: ReadonlySet<BrokenCause> = new Set(['no-copy', 'download']);

export interface BrokenGame {
  readonly id: string;
  readonly name: string;
  /** Une réparation locale est en cours ou va se tenter. */
  readonly mending: boolean;
  readonly cause: BrokenCause | null;
  /** Ses fichiers sont retenus par un autre programme: rien ne dit qu'ils sont abîmés. */
  readonly held?: true;
}

/** Jeu que la bibliothèque ne montre pas: ce qu'on en sait. */
export interface MissingGame {
  /** Ses fichiers, ou ceux de la bibliothèque, ne se sont pas encore lus. */
  readonly reading: boolean;
  /** Nom au catalogue, ou celui sous lequel il s'est déjà montré. */
  readonly name: string | null;
  /** Le catalogue, lu, ne permet pas de l'installer. */
  readonly unavailable: boolean;
  /** Ce qui l'empêche, quand un fichier n'y changerait rien. */
  readonly why?: 'disk-full' | 'held' | 'stuck' | 'unsupported';
}

/** Ce que la bibliothèque attend de la plateforme. */
export interface LibraryHost {
  gameVersion(id: string): string | null;
  setGames(games: readonly GameEntry[]): Promise<void>;
  setUpdates(snapshot: UpdatesSnapshot): void;
  announceInstalled(outcome: Installed): void;
  announceRepaired(name: string, version: string): void;
  announceUnreadable(name: string, held?: boolean): void;
  /** Retenu par un autre programme, il s'ouvre de nouveau. */
  announceReleased?(id: string, name: string): void;
  /** Un fichier choisi par le joueur se contrôle et se pose. */
  setImporting?(working: boolean): void;
  /** Posé, mais tenu par un autre programme: il se montrera de lui-même. */
  announceSettling?(name: string, version: string): void;
  /** Jeu installé, sans copie de secours pour le réparer sans Internet. */
  announceNoArchive?(name: string): void;
  /** Ce que la bibliothèque dit des jeux abîmés a changé. */
  publish?(): void;
  /** Ni partie, ni décompte: les fichiers d'un jeu peuvent changer. */
  mayReplaceGames(): boolean;
  /** Ce jeu s'installe: aucune partie n'en démarre d'ici là. */
  setInstalling(id: string, version: string, working: boolean): void;
  canUpdate(): boolean;
  /** Au repos, et sans salon ouvert: la bibliothèque peut changer. */
  canRereadGames(): boolean;
}

export interface LibraryDeps {
  readonly roots: readonly GameRoot[];
  /** `<données>/games`. */
  readonly gamesDir: string;
  readonly trustedKeys: readonly TrustedKey[];
  readonly host: () => LibraryHost;
  readonly journal: Journal;
  /** `null`: aucune recherche en ligne. */
  readonly online: Pick<
    UpdaterDeps,
    'catalogueUrl' | 'fetch' | 'allowUrl' | 'retryDelaysMs' | 'awaitingMs' | 'downloadStallMs'
  > | null;
  /** Relectures et réparations (essais). */
  readonly delayMs?: number;
  readonly patienceMs?: number;
  readonly stallMs?: number;
}

export interface GameLibrary {
  readonly updater: GameUpdater | null;
  /** Première lecture, au lancement. */
  first(limitMs: number): Promise<Catalog>;
  /** La plateforme est là. */
  start(): void;
  stop(): void;
  /** Dossier servi pour ce jeu. */
  rootOf(id: string): string | null;
  /** Fichier choisi par le joueur; `null` si la bibliothèque dira elle-même la suite. */
  importFile(file: string): Promise<InstallOutcome | null>;
  /** Plus de partie ni de décompte: ce qui avait dû attendre reprend. */
  resume(): void;
  /** « Réessayer »: réparation locale, puis en ligne. */
  retry(): void;
  /** Un jeu a échoué en cours de route: ses fichiers se relisent dès que Duo est au repos. */
  recheck(id?: string, deep?: boolean): void;
  /** Le joueur préfère l'ancienne, saine, à la récente abîmée: le dernier fichier refusé se pose. */
  installOlder(): Promise<InstallOutcome | null>;
  missing(id: string): MissingGame;
  /** Le catalogue a mieux, pour un Duo plus récent seulement. */
  needsNewerDuo(id: string): boolean;
  offeredVersion(id: string): string | null | undefined;
  settlingVersion(id: string): string | null;
  /** Version récente abîmée plusieurs fois: elle ne revient que par « Réessayer ». */
  parkedVersion(id: string): string | null;
  /** « Réessayer » l'a redemandée, et elle n'est pas encore revenue. */
  isReturnAsked(id: string): boolean;
  /** Une archive d'ici se contrôle, ou se pose, pour la remettre. */
  isReturning(id: string): boolean;
  /** Le dossier entier des jeux ne se lit pas: pas encore, ou plus du tout. */
  folder(): 'reading' | 'unreadable' | null;
  brokenGames(): ReturnType<GameShelf['brokenGames']>;
  /** Les mêmes, avec de quoi le dire au joueur. */
  brokenDetails(): readonly BrokenGame[];
  /** Dernière raison d'un échec d'installation ou de réparation, par jeu. */
  causeOf(id: string): BrokenCause | null;
}

export function createGameLibrary(deps: LibraryDeps): GameLibrary {
  const { journal, host } = deps;
  let roots = new Map<string, string>();
  const causes = new Map<string, BrokenCause>();
  const returns = new ReturnLog(deps.gamesDir, journal);
  const note = (id: string, outcome: InstallOutcome | null): void => {
    // Relu sain, il n'est plus abîmé: cette cause-là ne se montre jamais.
    if (outcome?.ok === true) causes.set(id, 'taken');
    else if (outcome?.reason === 'io') causes.set(id, outcome.cause ?? 'other');
    else if (outcome?.reason === 'invalid') causes.set(id, 'refused');
    else if (outcome?.reason === 'unsupported') causes.set(id, 'unsupported');
    // Le catalogue ne propose que plus ancien que ce qui est là. Sain, il n'a besoin de rien.
    else if (outcome?.reason === 'not-newer') {
      if (shelf.isBroken(id)) causes.set(id, 'not-found');
    } else if (outcome === null && !causes.has(id)) causes.set(id, 'no-copy');
  };
  const localCause = (id: string): BrokenCause => causes.get(id) ?? 'no-copy';
  /** Recherches lancées pour réparer: les seules que la carte montre. */
  let seeking = 0;
  const seek = async (search: Promise<unknown> | undefined): Promise<void> => {
    if (search === undefined) return;
    seeking += 1;
    try {
      await search;
    } finally {
      seeking -= 1;
      host().publish?.();
    }
  };

  const scan = async (condemned: ReadonlySet<string>): Promise<Catalog> => {
    const scanned = await scanGames(deps.roots, deps.patienceMs, deps.trustedKeys, condemned);
    for (const problem of scanned.problems)
      journal.write('warn', 'games', 'manifest-invalid', {
        folder: problem.folder,
        problems: problem.problems,
      });
    journal.write('info', 'games', 'catalog', {
      games: scanned.games.map(
        (game) => `${game.manifest.id}@${game.manifest.version} (${game.source})`,
      ),
    });
    return scanned;
  };
  /** Les dossiers servis suivent ce que la bibliothèque montre, jamais une lecture encore en cours. */
  const serve = (read: Catalog): void => {
    roots = new Map(read.games.map((game) => [game.manifest.id, game.root]));
  };

  /** Jeux posés, pas encore relus: aucune partie n'en démarre sur l'ancien dossier. */
  const placed = new Map<string, string>();
  const release = (id?: string): void => {
    for (const [game, version] of [...placed]) {
      if (id !== undefined && id !== game) continue;
      placed.delete(game);
      host().setInstalling(game, version, false);
    }
  };

  const installer = new GameInstaller({
    gamesDir: deps.gamesDir,
    trustedKeys: deps.trustedKeys,
    effectiveVersion: (id) => host().gameVersion(id),
    isBroken: (id) => shelf.isBroken(id) || shelf.isCondemned(id),
    aside: (id) => returns.aside(id),
    mayReplace: () => host().mayReplaceGames(),
    onWork: (id, version, working) => {
      if (working) host().setInstalling(id, version, true);
      else placed.set(id, version);
    },
    keepsOld: true,
    onNoArchive: (name) => {
      host().announceNoArchive?.(name);
    },
    ...(deps.stallMs === undefined ? {} : { stallMs: deps.stallMs }),
    journal,
  });
  const unswept = new Map<string, string>();
  /** Posés, et pas encore montrés: un antivirus peut tenir un fichier neuf plusieurs relectures. */
  const unshown = new Map<string, Installed>();
  const isShown = ({ id, version }: Installed): boolean =>
    !shelf.isBroken(id) && host().gameVersion(id) === version;
  const mended = (id: string, version: string): void => {
    causes.delete(id);
    updater?.settled(id, version);
  };
  /** Rien n'efface le jeu qui marchait avant que le neuf soit relu sain. */
  const sweep = (id: string, version: string): void => {
    if (shelf.isBroken(id) || host().gameVersion(id) !== version) return;
    // Elle s'est déjà abîmée: l'ancienne reste, tant que la suite n'a pas montré que celle-ci tient.
    if (returns.onTrial(id, version)) return;
    // Une partie a pu commencer entre-temps: l'ancienne version attendra la prochaine accalmie.
    if (host().mayReplaceGames()) void installer.sweep(id, version);
    else unswept.set(id, version);
  };

  /** Restes d'une fermeture en plein ménage: une fois par jeu et par lancement, dès qu'il est lu sain. */
  const tidied = new Set<string>();
  const tidy = (): void => {
    for (const { manifest } of shelf.healthy()) {
      if (tidied.has(manifest.id)) continue;
      tidied.add(manifest.id);
      installer.adopt(manifest.id, manifest.version);
      sweep(manifest.id, manifest.version);
    }
  };

  const outdone = new Set<string>();
  /** Copies fausses, sans effet tant que Duo fournit le jeu: remises en état une fois, sans rien dire. */
  const mendOutdone = async (): Promise<void> => {
    for (const id of shelf.outdone()) {
      const served = host().gameVersion(id);
      if (!host().canRereadGames() || served === null || outdone.has(id)) continue;
      outdone.add(id);
      try {
        const outcome = await installer.tryRepair(id);
        if (outcome?.ok !== true && !(await installer.retire(id, served))) {
          // Une partie a commencé: au prochain repos.
          outdone.delete(id);
          continue;
        }
        shelf.absolve(id);
        await shelf.refresh();
      } catch (error) {
        // Elle reste écartée jusqu'à la fermeture de Duo; le contrôle suivant la reverra.
        journal.write('warn', 'games', 'altered-copy-kept', {
          id,
          message: error instanceof Error ? error.message : String(error),
        });
      } finally {
        release(id);
      }
    }
  };

  /** Jeux dits retenus par un autre programme: leur retour se dit une fois. */
  const retained = new Set<string>();
  /** Dits débloqués, et pas abîmés depuis: les remettre en place n'est pas les réparer. */
  const released = new Set<string>();
  const announce = (outcome: Installed): void => {
    if (outcome.previous !== outcome.version || !released.has(outcome.id))
      host().announceInstalled(outcome);
  };
  const tellReleased = (): void => {
    for (const { id } of shelf.brokenGames()) {
      if (shelf.isRetained(id)) retained.add(id);
      // Ses fichiers se lisent, et ne valent rien: il est vraiment abîmé.
      else if (!shelf.isHeldNow(id)) {
        retained.delete(id);
        released.delete(id);
      }
    }
    for (const { manifest } of shelf.healthy()) {
      if (!retained.delete(manifest.id)) continue;
      released.add(manifest.id);
      host().announceReleased?.(manifest.id, manifest.name);
    }
  };

  const shelf: GameShelf = new GameShelf({
    scan,
    show: (read) => {
      serve(read);
      return host().setGames(read.games);
    },
    // Salon ouvert, un jeu retiré le fermerait sous les joueurs.
    idle: () => host().canRereadGames(),
    // Un salon ouvert laisse relire, pas un décompte: la partie partirait pendant l'échange.
    unplayed: () => host().mayReplaceGames(),
    repair: async (id, final) => {
      unshown.delete(id);
      const outcome = await installer.tryRepair(id, undefined, final);
      if (outcome?.ok !== true) release(id);
      note(id, outcome);
      if (outcome?.ok !== true) return outcome === null ? false : 'again';
      // Le compte reste: repris aussitôt, il est abîmé, et non à relire encore une minute et demie.
      shelf.absolve(id);
      await returns.placed(id, outcome.version);
      journal.write('info', 'games', 'game-repaired', { id, version: outcome.version });
      return { version: outcome.version };
    },
    repaired: ({ manifest }) => {
      mended(manifest.id, manifest.version);
      sweep(manifest.id, manifest.version);
      // « Débloqué » vient de se dire: rien n'était abîmé.
      if (!released.has(manifest.id)) host().announceRepaired(manifest.name, manifest.version);
      // Écarté de la recherche en ligne le temps de sa réparation: une version neuve l'attend peut-être.
      void updater?.checkAnew();
    },
    settled: () => {
      release();
      tellReleased();
      for (const [id, outcome] of [...unshown]) {
        if (!isShown(outcome)) continue;
        unshown.delete(id);
        mended(id, outcome.version);
        sweep(id, outcome.version);
        announce(outcome);
      }
      tidy();
      void mendOutdone();
    },
    changed: () => {
      host().publish?.();
    },
    broken: ([name = '']) => {
      host().announceUnreadable(
        name,
        shelf.brokenGames().some(({ id }) => shelf.nameOf(id) === name && shelf.isRetained(id)),
      );
      void seek(updater?.checkAnew());
    },
    journal,
    ...(deps.delayMs === undefined ? {} : { delayMs: deps.delayMs }),
  });

  /** Vrai si la bibliothèque montre ce qui vient d'être posé. */
  const afterInstall = async (outcome: InstallOutcome): Promise<boolean> => {
    if (outcome.ok) {
      await returns.placed(outcome.id, outcome.version);
      shelf.renew(outcome.id);
      await shelf.refresh();
      if (isShown(outcome)) {
        mended(outcome.id, outcome.version);
        sweep(outcome.id, outcome.version);
        return true;
      }
      if (!shelf.isBroken(outcome.id)) unshown.set(outcome.id, outcome);
    } else if (outcome.reason === 'not-newer') await shelf.present(outcome.id, outcome.version);
    return false;
  };

  /** Versions récentes qu'une plus ancienne remplace en attendant, au choix du joueur. */
  const owed = new Map<string, string>();
  const owesNewer = (): boolean =>
    [...owed].some(([id, version]) => {
      const current = host().gameVersion(id);
      return (
        current !== null && compareVersions(current, version) < 0 && returns.parked(id) !== version
      );
    });

  const updater =
    deps.online === null
      ? null
      : new GameUpdater({
          ...deps.online,
          incomingDir: path.join(deps.gamesDir, '.incoming'),
          install: async (request) => {
            const outcome = await installer.install(request);
            if (!outcome.ok) release();
            if (request.expected !== undefined) note(request.expected.id, outcome);
            return outcome;
          },
          effectiveVersion: (id) => host().gameVersion(id),
          // Sans rien d'autre à jouer, elle a sa chance.
          isParked: (id, version) =>
            host().gameVersion(id) !== null && returns.parked(id) === version,
          localReturns: () => returning,
          isIdle: () => host().canUpdate(),
          isHeld: (id) => shelf.isHeld(id),
          isBroken: (id) => shelf.isBroken(id),
          onPresent: (id, version) => shelf.present(id, version),
          onStatus: (snapshot) => {
            host().setUpdates(snapshot);
          },
          onFailed: (id, cause) => {
            // Coupé en route, il reste ce qui empêche la réparation d'ici.
            if (cause !== 'download' || NETWORK_ONLY.has(localCause(id))) causes.set(id, cause);
          },
          awaitsNetwork: () =>
            owesNewer() ||
            shelf
              .brokenGames()
              .some(({ id, mending }) => !mending && NETWORK_ONLY.has(localCause(id))),
          onInstalled: async (outcome) => {
            if (await afterInstall(outcome)) announce(outcome);
          },
          journal,
        });

  const acquit = async (id: string): Promise<void> => {
    if ((await installer.contentOf(id)) !== 'same') return;
    shelf.absolve(id);
    await shelf.refresh();
  };

  /** Archive plus récente gardée ici après un retour en arrière: une tentative par lancement. */
  let returning: Promise<void> = Promise.resolve();
  let returned: () => void = () => undefined;
  let bringing = 0;
  const bringBack = async (): Promise<void> => {
    bringing += 1;
    try {
      await bringEach();
    } finally {
      bringing -= 1;
      host().publish?.();
    }
  };
  const bringEach = async (): Promise<void> => {
    for (const { manifest } of shelf.healthy()) {
      if (returns.parked(manifest.id) !== null) continue;
      const outcome = await installer.tryRepair(manifest.id, manifest.version);
      if (outcome?.ok !== true) release(manifest.id);
      else if (await afterInstall(outcome)) announce(outcome);
    }
  };

  /** Fichier plus ancien que le jeu abîmé, refusé tant que le joueur ne l'a pas choisi. */
  let olderFile: { readonly file: string; readonly broken: string } | null = null;
  const importFile = async (
    file: string,
    /** Version abîmée que ce fichier plus ancien remplace. */
    broken: string | null = null,
  ): Promise<InstallOutcome | null> => {
    const older = broken !== null;
    host().setImporting?.(true);
    try {
      const outcome = await installer.install({ archive: file, move: false, again: true, older });
      if (!outcome.ok) release();
      journal.write(outcome.ok ? 'info' : 'warn', 'games', 'import', {
        ok: outcome.ok,
        ...(outcome.ok
          ? { id: outcome.id, version: outcome.version }
          : { reason: outcome.reason, ...('detail' in outcome ? { detail: outcome.detail } : {}) }),
      });
      olderFile =
        !outcome.ok && outcome.reason === 'not-newer' ? { file, broken: outcome.version } : null;
      if (outcome.ok && broken !== null) {
        owed.set(outcome.id, broken);
        updater?.owes(outcome.id, broken);
        await returns.replaced(outcome.id, broken);
      }
      // Condamné sur ses empreintes: relu juste, il n'a plus à reculer.
      if (!outcome.ok && outcome.reason === 'not-newer' && shelf.isCondemned(outcome.id))
        await acquit(outcome.id);
      // Une nouvelle pose vaut une nouvelle chance, et un nouvel avis si l'antivirus la reprend.
      if (outcome.ok) shelf.forget(outcome.id);
      const seen = await afterInstall(outcome);
      if (!outcome.ok || seen) return outcome;
      if (unshown.has(outcome.id)) host().announceSettling?.(outcome.name, outcome.version);
      return null;
    } finally {
      host().setImporting?.(false);
    }
  };

  const obstacle = (
    id: string,
    offer: ReturnType<GameUpdater['offer']>,
  ): Pick<MissingGame, 'why'> => {
    if (offer?.usable === false && offer.name !== null) return { why: 'unsupported' };
    const cause = causes.get(id);
    if (cause === 'disk-full' || cause === 'stuck') return { why: cause };
    return cause === 'locked' || cause === 'taken' ? { why: 'held' } : {};
  };

  return {
    updater,
    first: async (limitMs) => {
      const [catalog] = await Promise.all([shelf.first(limitMs), returns.load()]);
      await returns.seenHealthy(shelf.healthy().map(({ manifest }) => manifest));
      // La recherche en ligne attend: l'archive d'ici peut suffire, sans rien télécharger.
      if (shelf.healthy().some(({ manifest: { id } }) => returns.aside(id) !== null))
        returning = new Promise((resolve) => {
          returned = resolve;
        });
      serve(catalog);
      return catalog;
    },
    start: () => {
      tidy();
      shelf.start();
      void bringBack().finally(returned);
    },
    stop: () => {
      returned();
      shelf.stop();
      updater?.stop();
      installer.close();
    },
    rootOf: (id) => roots.get(id) ?? null,
    importFile: (file) => importFile(file),
    resume: () => {
      for (const [id, version] of [...unswept]) {
        unswept.delete(id);
        sweep(id, version);
      }
      void mendOutdone();
      updater?.resume();
    },
    retry: () => {
      // D'abord: elle oublie les paquets écartés, et laisse de côté ce qui se répare d'ici.
      causes.clear();
      returns.waive();
      // Elle revient peut-être d'une archive d'ici: la recherche en ligne attend de le savoir.
      returning = bringBack().catch(() => undefined);
      void seek(updater?.retry());
      shelf.retry();
    },
    recheck: (id, deep = false) => {
      shelf.recheck();
      if (id === undefined || !deep) return;
      // Même taille, autre contenu: seule l'empreinte le voit, et elle coûte une lecture entière.
      void installer.contentOf(id).then((content) => {
        if (content !== 'altered') return;
        journal.write('error', 'games', 'game-files-altered', { id });
        shelf.condemn(id);
        shelf.recheck();
      });
    },
    installOlder: async () => {
      const chosen = olderFile;
      olderFile = null;
      return chosen === null ? null : importFile(chosen.file, chosen.broken);
    },
    missing: (id) => {
      const offer = updater?.offer(id) ?? null;
      const known = shelf.nameOf(id);
      return {
        reading: shelf.isReading(id),
        name: known === id ? (offer?.name ?? null) : known,
        unavailable:
          offer !== null && (!offer.usable || (causes.has(id) && causes.get(id) !== 'download')),
        ...obstacle(id, offer),
      };
    },
    needsNewerDuo: (id) => {
      const offer = updater?.offer(id) ?? null;
      return offer?.usable === false && offer.name !== null;
    },
    offeredVersion: (id) => updater?.offer(id)?.version,
    settlingVersion: (id) => unshown.get(id)?.version ?? null,
    parkedVersion: (id) => returns.tired(id),
    isReturnAsked: (id) => returns.isWaived(id),
    isReturning: (id) => bringing > 0 && returns.isWaived(id),
    folder: () =>
      shelf.isBroken('*')
        ? 'unreadable'
        : shelf.isReading('*') || shelf.isWaiting()
          ? 'reading'
          : null,
    brokenGames: () => shelf.brokenGames(),
    brokenDetails: () =>
      shelf.brokenGames().map(({ id, mending }) => {
        const online = updater?.isOnline() === true;
        const offer = updater?.offer(id) ?? null;
        const noted = causes.get(id) ?? null;
        // Rien d'autre n'a échoué: c'est bien qu'un programme le tient.
        const local =
          shelf.isHeldNow(id) && NETWORK_ONLY.has(noted ?? 'no-copy') ? 'locked' : noted;
        // Le catalogue a répondu: ce n'est plus Internet qui manque.
        const cause: BrokenCause | null =
          !online || !NETWORK_ONLY.has(local ?? 'no-copy')
            ? local
            : offer?.name === null
              ? 'not-found'
              : offer?.usable === false
                ? 'unsupported'
                : local;
        return {
          id,
          name: shelf.nameOf(id) === id ? (offer?.name ?? id) : shelf.nameOf(id),
          mending: mending || (seeking > 0 && updater?.snapshot().check.kind === 'checking'),
          cause,
          ...(shelf.isRetained(id) ? { held: true as const } : {}),
        };
      }),
    causeOf: (id) => causes.get(id) ?? null,
  };
}
