/**
 * Une séance de jeu sur cette machine: hôte (simulation, sauvegardes) ou invité (état reçu),
 * derrière la même `GameView`. Sans DOM: testable dans Node avec `startLocalDuo` du faux hôte.
 */
import type { DuoContext, SaveSnapshot, SaveStatus } from '@duo/sdk';
import type { GameAction } from './actions';
import type { Content } from './donnees/charger';
import type { PlaceLoader } from './donnees/lieux-a-la-demande';
import type { PlayerIndex } from './donnees/schemas/communs';
import type { ReadonlyWorld, WorldState } from './etat/monde';
import { fill } from './elision';
import {
  compatText,
  COMPAT_TEXTS,
  createCompatCheck,
  localHello,
  type CompatHello,
} from './reseau/compatibilite';
import { guardNet } from './reseau/garde';
import { createGuest, type Guest } from './reseau/invite';
import { createHostView } from './reseau/tranches';
import { createHost, type Host } from './reseau/hote';
import { createSaveTrigger, type SaveTrigger } from './sauvegarde/declencheur';
import { createSaveNotice } from './sauvegarde/avis';
import { createWeightWatch } from './sauvegarde/poids';
import { restoreWorld, snapshotOf, type ResumeNotice } from './sauvegarde/sauvegarde';
import { provideSessionSummary } from './sauvegarde/seance';
import { SAVE_TEXTS } from './sauvegarde/textes';
import type { Aim } from './simulation/briques/types';
import { aimOf } from './simulation/briques/visee';
import { bindSessionClock } from './simulation/noyau/heure-session';
import type { Intent, StepInput } from './simulation/noyau/entrees';
import type { GameEvent } from './simulation/noyau/evenements';
import { createWorld, type Member } from './simulation/noyau/monde';
import { createSim, step, type Sim } from './simulation/noyau/pas';
import { createPredictor } from './simulation/noyau/prediction';
import { foreseenPlaces } from './simulation/voyage/index';

/** Ce que le rendu, l'interface, le son et les entrées voient du jeu, sur les deux machines. */
export interface GameView {
  readonly content: Content;
  readonly role: 'host' | 'guest';
  /** L'état à afficher, `null` chez l'invité avant le premier état complet. */
  world(): ReadonlyWorld | null;
  /**
   * L'état d'où le joueur de cette machine agit: chez l'hôte, `world()`; chez l'invité, lui-même à la
   * place prédite (`Guest.predicted`). La visée en part. Absent (démonstrations): `world()`.
   */
  look?(): ReadonlyWorld | null;
  /**
   * L'état à dessiner pour cette image: chez l'invité, les autres interpolés derrière le coussin
   * de gigue, soi-même et son geste prédits. `alpha`: avancement entre deux pas (`FrameInfo`).
   * Le rendu lit ceci, jamais `world()` (qui reste l'état logique, pour les règles et la visée).
   */
  frame(alpha: number): ReadonlyWorld | null;
  /** Personnage du joueur de cette machine. */
  localIndex(): PlayerIndex | null;
  /**
   * La cible de la touche d'action d'un joueur et son verbe, à montrer avant l'appui (`null`:
   * aucune). Même calcul chez l'hôte et chez l'invité, d'où que ce joueur agisse (`look`).
   */
  aim(player: PlayerIndex): Aim | null;
  /** Demande ponctuelle du joueur local (validée et appliquée par l'hôte). */
  send(intent: Intent): void;
  onEvent(listener: (event: GameEvent) => void): () => void;
}

export interface SessionOptions {
  readonly duo: DuoContext<GameAction>;
  readonly content: Content;
  /** Chargement des lieux à lots (ADR 0029); absent si `content` est entier (tests). */
  readonly places?: PlaceLoader;
  /** Horloge locale en millisecondes (`performance.now` par défaut; les tests donnent la leur). */
  readonly now?: () => number;
  /** Carte d'identité de ce jeu (tests: simuler un autre jeu en face). */
  readonly hello?: CompatHello;
  /** Pas d'attente de la carte de l'autre (`COMPAT_WAIT_STEPS` par défaut). */
  readonly compatWaitSteps?: number;
}

/**
 * Ce que le joueur doit savoir tout de suite: jeux incompatibles (partie arrêtée), message refusé,
 * ou sauvegarde impossible quand Duo ne le dit pas lui-même (`save`).
 */
export interface SessionAlert {
  readonly kind: 'incompatible' | 'rejected' | 'save';
  readonly text: string;
}

export interface Session {
  readonly view: GameView;
  /** Un pas de la boucle à pas fixe, avec les commandes tenues du joueur local. */
  step(input: StepInput): void;
  ready(): boolean;
  /** Remarque de la reprise à montrer aux joueurs (partie neuve après refus, remplaçant), `null` sinon. */
  readonly notice: ResumeNotice | null;
  /** Alerte à montrer (l'écouteur reçoit aussi celle déjà levée); `save` se répète à chaque échec. */
  onAlert(listener: (alert: SessionAlert) => void): () => void;
  /** Les deux jeux sont incompatibles: plus aucun pas, rien n'est envoyé ni enregistré. */
  blocked(): boolean;
  /**
   * La plateforme tient la partie en pause: les pas sont arrêtés, mais la page dessine encore.
   * L'interface arrête alors ses horloges (mini-jeux joués sur cette machine), comme les pas.
   */
  paused(): boolean;
  /** Sauvegarde sur demande (hôte); chez l'invité: `refused`. */
  saveNow(): Promise<SaveStatus>;
  /** Simulation de l'hôte (tests et outils), `null` chez l'invité. */
  hostSim(): Sim | null;
  dispose(): void;
}

export function createSession(options: SessionOptions): Session {
  const { duo, content, places } = options;
  const listeners = new Set<(event: GameEvent) => void>();
  /** Horloge locale: la même pour l'arrivée des instantanés et pour l'image affichée. */
  const now = options.now ?? ((): number => performance.now());
  let host: Host | null = null;
  let guest: Guest | null = null;
  let sim: Sim | null = null;
  let local: PlayerIndex = 0;
  let notice: ResumeNotice | null = null;
  let saves: SaveTrigger | null = null;
  let paused = false;
  /** Sauvegarde refusée: `returned` si Duo ramène au salon, `unsaved` si la partie neuve ne s'écrit pas. */
  let refusal: 'returned' | 'unsaved' | null = null;

  // Compatibilité des deux jeux et messages refusés (ADR 0006, MA2 de la revue du 2026-11-11).
  const peerName = duo.remotePlayer.name;
  const alertListeners = new Set<(alert: SessionAlert) => void>();
  let alert: SessionAlert | null = null;
  let raisedRejected = false;
  const raise = (next: SessionAlert): void => {
    if (alert?.kind === 'incompatible') return;
    // Un message refusé se dit une fois; une sauvegarde en échec, à chaque échec: le bandeau a pu
    // être fermé depuis, et une écriture réussir entre-temps.
    if (next.kind === 'rejected' && raisedRejected) return;
    raisedRejected ||= next.kind === 'rejected';
    alert = next;
    for (const listener of alertListeners) listener(next);
  };
  const net = guardNet(duo.net, (rejection) => {
    if (rejection.count === 1) duo.log.warn('réseau: message refusé par son schéma', rejection);
    raise({ kind: 'rejected', text: fill(COMPAT_TEXTS.rejected, { nom: peerName }) });
  });
  const saveNotice = createSaveNotice(net, (message) => {
    if (message.kind === 'failed') {
      // Les deux Duo se parlent des sauvegardes: leur bandeau l'a déjà dit.
      if (message.guarded && duo.role === 'guest' && duo.savesGuarded) return;
      raise({ kind: 'save', text: fill(SAVE_TEXTS.failedAtHost, { nom: peerName }) });
      return;
    }
    raise({
      kind: 'save',
      text: message.kind === 'resumed' ? message.text : SAVE_TEXTS[message.kind],
    });
  });
  const compat = createCompatCheck(
    duo.net,
    options.hello ?? localHello(duo.manifest.id, duo.manifest.version),
    options.compatWaitSteps,
  );
  const offVerdict = compat.onVerdict((verdict) => {
    const text = compatText(verdict, peerName);
    if (text === null) return;
    duo.log.warn('réseau: jeux incompatibles, partie arrêtée', verdict);
    raise({ kind: 'incompatible', text });
  });
  const blocked = (): boolean => {
    if (refusal === 'returned') return true;
    const kind = compat.verdict().kind;
    return kind !== 'waiting' && kind !== 'ok';
  };

  if (duo.role === 'host') {
    const members: [Member, Member] = [
      { id: duo.host.id, name: duo.host.name },
      { id: duo.guest.id, name: duo.guest.name },
    ];
    let world: WorldState | null = null;
    const loaded = duo.saves.loaded;
    if (loaded !== null) {
      const restored = restoreWorld(content, loaded, members);
      notice = restored.notice;
      if (restored.ok) {
        world = restored.world;
        if (restored.lost.length > 0)
          duo.log.warn('sauvegarde: service en cours retiré', { services: restored.lost });
      } else {
        // Jamais d'écriture par-dessus une sauvegarde qu'on n'a pas su lire: le salon de Duo
        // laisse choisir; un Duo plus ancien joue une partie neuve, dite et non enregistrée.
        refusal = duo.saves.refuse(restored.notice.message) ? 'returned' : 'unsaved';
        if (refusal === 'unsaved')
          notice = {
            kind: 'refused',
            message: `${restored.notice.message} ${SAVE_TEXTS.refusedAnyway}`,
          };
        duo.log.warn('sauvegarde non reprise', {
          reason: restored.reason,
          dataSchema: loaded.dataSchema,
          then: refusal,
        });
      }
    }
    const hostSim = createSim(content, world ?? createWorld(content, duo.seed, members));
    sim = hostSim;
    // Musique, pêche et quilles jugent sur l'heure de session, celle des écrans et du son.
    bindSessionClock(hostSim.world, () => net.sessionTimeMs());
    local = hostSim.world.players[0].member === duo.localPlayer.id ? 0 : 1;
    host = createHost(hostSim, net, duo.log, local, { advance: step });
    provideSessionSummary(duo.results, content, () => hostSim.world);
    if (refusal === null) {
      const saveFailed = (): void => {
        // D'abord l'invité, même quand Duo le dit ici: le sien est peut-être trop ancien pour
        // l'entendre, et un bandeau qui casse chez l'hôte ne doit pas l'en priver.
        saveNotice.tellFailure(duo.saves.guarded);
        if (!duo.saves.guarded) raise({ kind: 'save', text: SAVE_TEXTS.failed });
      };
      const weighed = createWeightWatch({
        max: duo.manifest.saves?.maxBytes,
        warn: (message, details) => {
          duo.log.warn(message, details);
        },
        tell: () => {
          saveNotice.announce('heavy');
        },
      });
      const snapshot = (): SaveSnapshot => ({ ...snapshotOf(hostSim.world, content), weighed });
      // Partie arrêtée pour versions incompatibles: rien de joué, rien à écrire par-dessus.
      duo.saves.provide(() => (blocked() ? null : snapshot()));
      duo.saves.onFailure(saveFailed);
      saves = createSaveTrigger({
        target: {
          write: (moment, taken) =>
            blocked() ? Promise.resolve('refused') : duo.saves.write(moment, taken),
        },
        snapshot,
        warn: (message, details) => {
          duo.log.warn(message, details);
        },
        failed: () => {
          saveNotice.announce('unprepared');
        },
      });
    }
    host.sendAll();
  } else {
    const g = createGuest(content, net, duo.localPlayer.id, {
      predictor: createPredictor(content),
      now,
      onPlacesNeeded: (needed) => {
        places?.request(needed);
      },
    });
    guest = g;
    g.onEvent((event) => {
      for (const listener of listeners) listener(event);
    });
  }

  /**
   * Cibles déjà calculées, que le rendu et l'interface lisent à chaque image: refaites à chaque pas
   * local (la place prédite avance) et à chaque état reçu.
   */
  let localSteps = 0;
  const aims: {
    step: number;
    known: ReadonlyWorld | null;
    tick: number;
    value: [Aim | null, Aim | null];
  } = { step: -1, known: null, tick: -1, value: [null, null] };

  const shown = sim === null ? null : createHostView(sim.world);
  const view: GameView = {
    content,
    role: duo.role,
    world() {
      return shown !== null ? shown() : (guest?.world() ?? null);
    },
    look() {
      return shown !== null ? shown() : (guest?.predicted() ?? null);
    },
    frame(alpha) {
      return shown !== null ? shown() : (guest?.render(now(), alpha) ?? null);
    },
    aim(player) {
      const known = view.world();
      if (known === null) return null;
      if (aims.step !== localSteps || aims.known !== known || aims.tick !== known.tick) {
        const look = { content, world: view.look?.() ?? known };
        aims.value = [aimOf(look, 0), aimOf(look, 1)];
        Object.assign(aims, { step: localSteps, known, tick: known.tick });
      }
      return aims.value[player];
    },
    localIndex() {
      return guest === null ? local : guest.localIndex();
    },
    send(intent) {
      if (host !== null) host.queueLocal(intent);
      else guest?.queueIntent(intent);
    },
    onEvent(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };

  // Reprise après une pause ou une coupure: commandes en attente, instantanés et prédiction oubliés.
  // Départ commun des deux machines: l'invité écoute enfin; tout repart complet (le lieu compris,
  // dont la première complète, envoyée avant que l'invité ne soit prêt, s'est perdue).
  const offStart = duo.on('start', () => {
    compat.resend();
    host?.resume();
    if (refusal === 'unsaved') saveNotice.announce('unsaved');
    // Personnage à recréer: l'invité, souvent le premier concerné, le lit aussi.
    else if (host !== null && notice?.kind === 'info') saveNotice.tellGuest(notice.message);
  });
  const offResume = duo.on('resume', () => {
    paused = false;
    compat.resend();
    host?.resume();
    guest?.resume();
  });
  // Pause (Échap, liaison perdue): règle des coupures. L'hôte annule ce qui ne peut pas attendre;
  // chaque machine prévient son interface, sans attendre l'autre (`session_paused`).
  const offPause = duo.on('pause', ({ reason }) => {
    paused = true;
    if (blocked()) return;
    if (refusal === 'unsaved') saveNotice.announce('unsaved');
    if (host !== null) {
      const events = host.pause(reason);
      saves?.notify(events);
      for (const event of events) for (const listener of listeners) listener(event);
    } else guest?.pause(reason);
  });

  return {
    view,
    step(input) {
      compat.step();
      if (blocked()) return;
      if (places !== undefined) {
        places.check();
        const world = view.world();
        if (world !== null) places.request(foreseenPlaces(content, world));
      }
      if (host !== null) {
        const events = host.step(input);
        saves?.notify(events);
        for (const event of events) for (const listener of listeners) listener(event);
      } else guest?.step(input);
      localSteps += 1;
    },
    ready() {
      if (blocked()) return false;
      places?.check();
      return guest === null ? true : guest.ready();
    },
    notice,
    onAlert(listener) {
      alertListeners.add(listener);
      if (alert !== null) listener(alert);
      return () => {
        alertListeners.delete(listener);
      };
    },
    blocked,
    paused: () => paused,
    saveNow() {
      if (blocked()) return Promise.resolve('refused');
      return saves?.saveNow() ?? Promise.resolve('refused');
    },
    hostSim() {
      return sim;
    },
    dispose() {
      offPause();
      offResume();
      offStart();
      offVerdict();
      compat.dispose();
      saveNotice.dispose();
      alertListeners.clear();
      saves?.dispose();
      host?.dispose();
      guest?.dispose();
      listeners.clear();
    },
  };
}
