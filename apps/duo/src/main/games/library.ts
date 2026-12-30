// Bibliothèque des jeux: lecture, réparation, recherche en ligne et import, branchés ensemble. Sans
// Electron, pour que les essais éprouvent ce branchement-ci et non une copie.
import path from 'node:path';
import type { TrustedKey } from '@duo/paquet';
import type { WriteFailure } from '../data/safe-write';
import type { Journal } from '../journal';
import { scanGames, type Catalog, type GameEntry, type GameRoot } from './catalog';
import { GameInstaller, type InstallOutcome } from './installer';
import { GameShelf } from './shelf';
import { GameUpdater, type UpdatesSnapshot, type UpdaterDeps } from './updater';

type Installed = Extract<InstallOutcome, { ok: true }>;

/**
 * Pourquoi un jeu abîmé l'est encore. `no-copy`: aucune archive ici. `taken`: remis en place, et aussitôt
 * repris. Le reste: ce que le système a répondu.
 */
export type BrokenCause = WriteFailure | 'no-copy' | 'taken';

export interface BrokenGame {
  readonly id: string;
  readonly name: string;
  /** Une réparation locale est en cours ou va se tenter. */
  readonly mending: boolean;
  readonly cause: BrokenCause | null;
}

/** Ce que la bibliothèque attend de la plateforme. */
export interface LibraryHost {
  gameVersion(id: string): string | null;
  setGames(games: readonly GameEntry[]): Promise<void>;
  setUpdates(snapshot: UpdatesSnapshot): void;
  announceInstalled(outcome: Installed): void;
  announceRepaired(name: string, version: string): void;
  announceUnreadable(name: string): void;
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
    'catalogueUrl' | 'fetch' | 'allowUrl' | 'retryDelaysMs'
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
  const note = (id: string, outcome: InstallOutcome | null): void => {
    // Relu sain, il n'est plus abîmé: cette cause-là ne se montre jamais.
    if (outcome?.ok === true) causes.set(id, 'taken');
    else if (outcome?.reason === 'io') causes.set(id, outcome.cause ?? 'other');
    else if (outcome === null && !causes.has(id)) causes.set(id, 'no-copy');
  };

  const scan = async (): Promise<Catalog> => {
    const scanned = await scanGames(deps.roots, deps.patienceMs, deps.trustedKeys);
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
    isBroken: (id) => shelf.isBroken(id),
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
  /** Rien n'efface le jeu qui marchait avant que le neuf soit relu sain. */
  const sweep = (id: string, version: string): void => {
    if (shelf.isBroken(id) || host().gameVersion(id) !== version) return;
    // Une partie a pu commencer entre-temps: l'ancienne version attendra la prochaine accalmie.
    if (host().mayReplaceGames()) void installer.sweep(id, version);
    else unswept.set(id, version);
  };

  const shelf: GameShelf = new GameShelf({
    scan,
    show: (read) => {
      serve(read);
      return host().setGames(read.games);
    },
    // Salon ouvert, un jeu retiré le fermerait sous les joueurs.
    idle: () => host().canRereadGames(),
    repair: async (id) => {
      const outcome = await installer.tryRepair(id);
      if (outcome?.ok !== true) release(id);
      note(id, outcome);
      if (outcome?.ok !== true) return outcome === null ? false : 'again';
      journal.write('info', 'games', 'game-repaired', { id, version: outcome.version });
      return true;
    },
    repaired: ({ manifest }) => {
      sweep(manifest.id, manifest.version);
      host().announceRepaired(manifest.name, manifest.version);
      // Écarté de la recherche en ligne le temps de sa réparation: une version neuve l'attend peut-être.
      void updater?.checkAnew();
    },
    settled: () => {
      release();
    },
    changed: () => {
      host().publish?.();
    },
    broken: ([name = '']) => {
      host().announceUnreadable(name);
      void updater?.checkAnew();
    },
    journal,
    ...(deps.delayMs === undefined ? {} : { delayMs: deps.delayMs }),
  });

  const afterInstall = async (outcome: InstallOutcome): Promise<void> => {
    if (outcome.ok) {
      await shelf.refresh();
      sweep(outcome.id, outcome.version);
    } else if (outcome.reason === 'not-newer') await shelf.present(outcome.id, outcome.version);
  };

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
          isIdle: () => host().canUpdate(),
          isHeld: (id) => shelf.isHeld(id),
          isBroken: (id) => shelf.isBroken(id),
          onPresent: (id, version) => shelf.present(id, version),
          onStatus: (snapshot) => {
            host().setUpdates(snapshot);
          },
          onInstalled: async (outcome) => {
            await afterInstall(outcome);
            if (!shelf.isBroken(outcome.id)) host().announceInstalled(outcome);
          },
          journal,
        });

  return {
    updater,
    first: async (limitMs) => {
      const catalog = await shelf.first(limitMs);
      serve(catalog);
      return catalog;
    },
    start: () => {
      shelf.start();
    },
    stop: () => {
      shelf.stop();
      updater?.stop();
      installer.close();
    },
    rootOf: (id) => roots.get(id) ?? null,
    importFile: async (file) => {
      const outcome = await installer.install({ archive: file, move: false, again: true });
      if (!outcome.ok) release();
      journal.write(outcome.ok ? 'info' : 'warn', 'games', 'import', {
        ok: outcome.ok,
        ...(outcome.ok
          ? { id: outcome.id, version: outcome.version }
          : { reason: outcome.reason, ...('detail' in outcome ? { detail: outcome.detail } : {}) }),
      });
      // Une nouvelle pose vaut une nouvelle chance, et un nouvel avis si l'antivirus la reprend.
      if (outcome.ok) shelf.forget(outcome.id);
      await afterInstall(outcome);
      return outcome.ok && shelf.isBroken(outcome.id) ? null : outcome;
    },
    resume: () => {
      for (const [id, version] of [...unswept]) {
        unswept.delete(id);
        sweep(id, version);
      }
      updater?.resume();
    },
    retry: () => {
      // D'abord: elle oublie les paquets écartés, et laisse de côté ce qui se répare d'ici.
      causes.clear();
      void updater?.retry();
      shelf.retry();
    },
    brokenGames: () => shelf.brokenGames(),
    brokenDetails: () =>
      shelf.brokenGames().map(({ id, mending }) => ({
        id,
        name: shelf.nameOf(id),
        mending,
        cause: causes.get(id) ?? null,
      })),
    causeOf: (id) => causes.get(id) ?? null,
  };
}
