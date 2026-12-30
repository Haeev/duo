/**
 * L'hôte fait autorité (ADR 0007): il simule, applique les intentions des deux joueurs dans leur
 * ordre d'arrivée et envoie à l'invité, à chaque pas, les événements, le canal rapide et les
 * tranches qui ont changé (« joueurs » au pas même, « lieu » et « progression » à leur cadence).
 * La file des commandes de l'invité (coussin, rattrapage, commande devinée) est dans
 * `file-commandes.ts`; la progression (canal 8, `progression.ts`) et l'état lent du lieu (canal 5,
 * `etat-lieu.ts`) partent par différences et par morceaux, par la même méthode (`par-cles.ts`).
 */
import type { Logger, Net, NetChannel, PauseReason } from '@duo/sdk';
import type { PlayerIndex } from '../donnees/schemas/communs';
import type { PlaceSlow } from '../etat/lieu';
import { SLICES, type Slice } from '../etat/monde';
import type { Intent, StepInput } from '../simulation/noyau/entrees';
import { RULES } from '../simulation/regles/reglages';
import type { GameEvent } from '../simulation/noyau/evenements';
import { interruptForPause, step, type AuthoredIntent, type Sim } from '../simulation/noyau/pas';
import {
  BUDGET_BYTES,
  CHANNEL,
  CommonWireSchema,
  EventsSchema,
  FastSchema,
  GuestInputSchema,
  SDK_MESSAGE_BYTES,
  SERVICE_HANDS,
  SLICE_EVERY_TICKS,
  SLICE_KEEPALIVE_TICKS,
  SLICE_SCHEMAS,
  type CommonWire,
  type SliceMessage,
} from './canaux';
import { createCommandQueue } from './file-commandes';
import {
  PROGRESS_PART_CHANNEL,
  PROGRESS_TARGET,
  ProgressPartSchema,
  progressDoc,
} from './progression';
import { PLACE_PART_CHANNEL, PlacePartSchema } from './etat-lieu';
import { cloneDoc, keyedParts, MAX_PARTS } from './par-cles';
import { NET_SETTINGS, type NetSettings } from './reglages';
import { byteLength, fastMessage, packCommon, sliceMessage } from './tranches';

/** Changement de lieu vu par une machine: le jeu montre l'attente, puis charge le lieu. */
export interface PlaceSwitch {
  readonly from: string;
  readonly to: string;
  /** Pas de l'hôte où le lieu courant a changé. */
  readonly tick: number;
}

export interface Host {
  /** Intention du joueur de cette machine (appliquée au prochain pas, à son rang d'arrivée). */
  queueLocal(intent: Intent): void;
  /** Un pas: commandes du joueur local, simulation, envois. Renvoie les événements du pas. */
  step(local: StepInput): readonly GameEvent[];
  /** Envoie tout l'état tout de suite (départ). */
  sendAll(): void;
  /**
   * Reprise de la liaison (événement `resume` de la plateforme): oublie les commandes en attente
   * de l'invité et renvoie tout, progression complète comprise.
   */
  resume(): void;
  /**
   * Pause de la plateforme (Échap, liaison perdue): chaque système annule ce qui ne peut pas
   * attendre (règle des coupures, `GameSystem.interrupt`). Renvoie les événements à jouer sur
   * cette machine: `session_paused`, puis ceux des annulations, qui partent aussi chez l'invité
   * (tout de suite, ou au retour de la liaison).
   */
  pause(reason: PauseReason): readonly GameEvent[];
  /** Le lieu courant vient de changer (au pas même, avant l'envoi de ses tranches). */
  onPlaceSwitch(listener: (change: PlaceSwitch) => void): () => void;
  /** Mesures: commandes de l'invité en attente, plus gros message de chaque canal depuis le départ. */
  stats(): HostStats;
  dispose(): void;
}

export interface HostStats {
  readonly queued: number;
  readonly ack: number;
  readonly largest: Readonly<Record<string, number>>;
}

export interface HostOptions {
  /**
   * Pas de simulation (par défaut celui du noyau). Les tests y branchent un pas factice; la
   * simulation y appelle aussi `Predictor.walk` pour les deux joueurs.
   */
  readonly advance?: (
    sim: Sim,
    inputs: readonly [StepInput, StepInput],
    intents: readonly AuthoredIntent[],
  ) => void;
  readonly settings?: NetSettings;
}

interface SliceChannels {
  readonly common: NetChannel<CommonWire>;
  readonly players: NetChannel<SliceMessage<'players'>>;
}
type Budgeted = keyof typeof BUDGET_BYTES;

export function createHost(
  sim: Sim,
  net: Net,
  log: Logger,
  local: PlayerIndex,
  options: HostOptions = {},
): Host {
  const settings = options.settings ?? NET_SETTINGS;
  const advance = options.advance ?? step;
  const remote: PlayerIndex = local === 0 ? 1 : 0;
  const input = net.channel(CHANNEL.guestInput, { mode: 'reliable', schema: GuestInputSchema });
  const fast = net.channel(CHANNEL.fast, { mode: 'latest', schema: FastSchema });
  const events = net.channel(CHANNEL.events, { mode: 'reliable', schema: EventsSchema });
  const slices: SliceChannels = {
    common: net.channel(CHANNEL.common, { mode: 'latest', schema: CommonWireSchema }),
    players: net.channel(CHANNEL.players, { mode: 'latest', schema: SLICE_SCHEMAS.players }),
  };
  const placeChannel = net.channel(PLACE_PART_CHANNEL, {
    mode: 'reliable',
    schema: PlacePartSchema,
  });
  const progressChannel = net.channel(PROGRESS_PART_CHANNEL, {
    mode: 'reliable',
    schema: ProgressPartSchema,
  });
  const sent: Record<Slice, { revision: number; tick: number }> = {
    common: { revision: -1, tick: 0 },
    players: { revision: -1, tick: 0 },
    progress: { revision: -1, tick: 0 },
    place: { revision: -1, tick: 0 },
  };
  /**
   * Intentions à jouer. `seq`: la commande de l'invité avec laquelle elle est partie; elle se joue
   * avec elle (les pas d'avant sont faits), ou dès que cette commande est passée, jouée ou non. -1:
   * au prochain pas (l'hôte, ou une commande oubliée à la reprise).
   */
  let pending: (AuthoredIntent & { readonly seq: number })[] = [];
  const queue = createCommandQueue(settings.input);
  const switchListeners = new Set<(change: PlaceSwitch) => void>();
  const largest: Record<string, number> = {};
  /**
   * Canaux dont le dernier message dépassait son budget, et s'il est parti quand même: chaque
   * changement se journalise, pas chaque pas.
   */
  const over = new Map<Budgeted, boolean>();
  /** Progression (à plat, `progressDoc`) telle que l'invité la connaît après la dernière révision envoyée. */
  let sentProgress: Record<string, unknown> | null = null;
  let progressRev = -1;
  let progressFullTick = 0;
  /** Ce que le journal a déjà dit de la mémoire: 0 rien, 1 proche du seuil, 2 au-delà. */
  let memoryTold = 0;
  /** Ce que le journal a déjà dit des morceaux d'une révision, par cible (la progression, chaque lieu): 1 proche du nombre permis, 2 au-delà. */
  const partsTold = new Map<string, number>();
  /** État du lieu tel que l'invité le connaît après la dernière révision envoyée, et son lieu. */
  let sentPlace: { readonly id: string; readonly state: PlaceSlow } | null = null;
  let placeRev = -1;
  let placeFullTick = 0;
  let place = sim.world.common.place;

  const unsubscribe = input.onMessage((message) => {
    queue.push(message.inputs);
    const seq = message.inputs.at(-1)?.seq ?? -1;
    for (const intent of message.intents) pending.push({ player: remote, intent, seq });
  });

  /**
   * Jamais d'exception pour une taille. Hors budget, un message est journalisé et part quand même:
   * retenu, il laissait l'invité sur un état ancien, et sans état du tout à la reconnexion. Seul un
   * message au-delà de la limite du SDK (il arrêterait la partie des deux côtés) est refusé.
   */
  function fits(channel: Budgeted, message: unknown): boolean {
    const bytes = byteLength(message);
    const budget = BUDGET_BYTES[channel];
    largest[channel] = Math.max(largest[channel] ?? 0, bytes);
    const sendable = bytes <= SDK_MESSAGE_BYTES;
    if (bytes > budget) {
      if (over.get(channel) !== sendable)
        log.error('message hors budget', { channel, bytes, budget, sendable });
      over.set(channel, sendable);
      return sendable;
    }
    over.delete(channel);
    if (bytes > budget * settings.warnShare)
      log.warn('message proche de son budget', { channel, bytes, budget });
    return true;
  }

  /**
   * La mémoire approche de son seuil d'oubli, puis le dépasse: une ligne au journal pour chacun, une
   * fois par séance, avec le compte par famille de faits.
   */
  function watchMemory(): void {
    const { maxFacts, warnShare } = RULES.memory;
    const keys = Object.keys(sim.world.progress.memory);
    const reached = keys.length > maxFacts ? 2 : keys.length >= maxFacts * warnShare ? 1 : 0;
    if (reached <= memoryTold) return;
    memoryTold = reached;
    const families: Record<string, number> = {};
    for (const key of keys) {
      const family = key.split('.')[0] ?? key;
      families[family] = (families[family] ?? 0) + 1;
    }
    const data = { facts: keys.length, threshold: maxFacts, families };
    if (reached === 2) log.warn('mémoire des faits au-delà de son seuil', data);
    else log.warn('mémoire des faits proche de son seuil', data);
  }

  /**
   * Au-delà de `MAX_PARTS` morceaux, l'invité refuse la révision et reste figé sans le savoir: une
   * ligne au journal avant, une erreur après, une fois par séance chacune, pour la progression et pour chaque lieu.
   */
  function watchParts(target: string, parts: number): void {
    const near = Math.ceil(MAX_PARTS * settings.partsWarnShare);
    const reached = parts > MAX_PARTS ? 2 : parts >= near ? 1 : 0;
    if (reached <= (partsTold.get(target) ?? 0)) return;
    partsTold.set(target, reached);
    const data = { target, parts, max: MAX_PARTS };
    if (reached === 2) log.error('révision en trop de morceaux: l’invité ne la recevra pas', data);
    else log.warn('révision proche de son nombre de morceaux', data);
  }

  /**
   * Progression: différence depuis la dernière révision, ou complète (`full`, premier envoi,
   * reprise, filet). Tous ses champs partent, sans liste écrite ici (`progression.ts`).
   */
  function sendProgress(full: boolean): boolean {
    watchMemory();
    const current = progressDoc(sim.world.progress, sim.content);
    const base = full ? null : sentProgress;
    const head = {
      target: PROGRESS_TARGET,
      rev: progressRev + 1,
      baseRev: progressRev,
      tick: sim.world.tick,
    };
    const revision = keyedParts(base, current, head, settings.progress.partBytes);
    // Une différence vide n'a rien à dire; une révision complète part toujours (reprise, filet).
    if (revision.empty && !revision.full) return true;
    watchParts(PROGRESS_TARGET, revision.parts.length);
    for (const part of revision.parts)
      if (!fits('progressPart', part)) {
        // Un morceau refusé casserait la révision: la prochaine part complète.
        sentProgress = null;
        return false;
      }
    for (const part of revision.parts) progressChannel.send(part);
    progressRev += 1;
    sentProgress = cloneDoc(current);
    if (revision.full) progressFullTick = sim.world.tick;
    return true;
  }

  /**
   * État lent du lieu: différence depuis la dernière révision, ou complète (`full`, premier envoi,
   * reprise, changement de lieu). Seules les entités modifiées partent.
   */
  function sendPlace(full: boolean): boolean {
    const { id, place: current } = sliceMessage(sim.world, 'place');
    const base = full || sentPlace?.id !== id ? null : sentPlace.state;
    const head = { target: id, rev: placeRev + 1, baseRev: placeRev, tick: sim.world.tick };
    const revision = keyedParts(base, current, head, settings.place.partBytes);
    if (revision.empty && !revision.full) return true;
    watchParts(id, revision.parts.length);
    for (const part of revision.parts)
      if (!fits('placePart', part)) {
        // Un morceau refusé casserait la révision: la prochaine part complète.
        sentPlace = null;
        return false;
      }
    for (const part of revision.parts) placeChannel.send(part);
    placeRev += 1;
    sentPlace = { id, state: cloneDoc(current) };
    if (revision.full) placeFullTick = sim.world.tick;
    return true;
  }

  /**
   * Les mains d'un joueur ont changé dans le service (Midi pile) depuis le dernier envoi du lieu: il
   * part au pas même. L'invité perdait sinon ses appuis jusqu'à 0,17 s après la fin d'un geste.
   */
  function handsMoved(): boolean {
    const now = sim.world.places[sim.world.common.place]?.service;
    const known = sentPlace?.state.service;
    return SERVICE_HANDS.some((f) => JSON.stringify(now?.[f]) !== JSON.stringify(known?.[f]));
  }

  /** Envoie une tranche; faux: rien n'est parti (message au-delà de la limite du SDK). */
  function trySlice(slice: Slice, full: boolean): boolean {
    // Un cas par tranche: chaque canal garde le type exact de son message.
    switch (slice) {
      case 'common': {
        const message = packCommon(sliceMessage(sim.world, 'common'), sim.content);
        if (!fits(slice, message)) return false;
        slices.common.send(message);
        return true;
      }
      case 'players': {
        const message = sliceMessage(sim.world, 'players');
        if (!fits(slice, message)) return false;
        slices.players.send(message);
        return true;
      }
      case 'progress':
        return sendProgress(full || sentProgress === null);
      case 'place':
        return sendPlace(full);
    }
  }

  function sendSlice(slice: Slice, full = false): void {
    // Rien n'est parti: aucune révision n'est tenue pour envoyée, la tranche repart à sa cadence.
    const revision = trySlice(slice, full) ? sim.revisions[slice] : -1;
    sent[slice] = { revision, tick: sim.world.tick };
  }

  /**
   * Le lieu et la progression, sur un canal fiable et ordonné, ne repartent complets qu'à leur
   * filet (toutes les 30 s): avant, la progression entière repartait toutes les 5 s sans raison.
   * « commun » et « joueurs » sont de petites tranches entières: leur filet est le rappel même.
   */
  function fullDue(slice: Slice, tick: number): boolean {
    if (slice === 'place') return tick - placeFullTick >= settings.place.fullEveryTicks;
    if (slice === 'progress') return tick - progressFullTick >= settings.progress.fullEveryTicks;
    return true;
  }

  function sendFast(): void {
    const message = fastMessage(sim.world, sim.content, queue.ack());
    if (fits('fast', message)) fast.send(message);
  }

  function sendAll(): void {
    sendFast();
    for (const slice of SLICES) sendSlice(slice, true);
  }

  return {
    queueLocal(intent) {
      pending.push({ player: local, intent, seq: -1 });
    },
    step(localInput) {
      const guest = queue.next();
      const inputs: [StepInput, StepInput] =
        local === 0 ? [localInput, guest] : [guest, localInput];
      const played = queue.ack();
      const due = pending.filter((p) => p.seq <= played);
      if (due.length > 0) pending = pending.filter((p) => p.seq > played);
      advance(sim, inputs, due);
      const tick = sim.world.tick;
      if (sim.events.length > 0) {
        const message = { tick, events: [...sim.events] };
        if (fits('events', message)) events.send(message);
      }
      const now = sim.world.common.place;
      if (now !== place) {
        // Bascule: « commun » et « lieu » partent au pas même, le rapide ensuite. L'invité écarte
        // tout instantané rapide d'avant ce pas (il décrit l'ancien lieu).
        const change: PlaceSwitch = { from: place, to: now, tick };
        place = now;
        sendSlice('common');
        sendSlice('place');
        for (const listener of switchListeners) listener(change);
      }
      sendFast();
      for (const slice of SLICES) {
        const due = tick - sent[slice].tick;
        const changed = sim.revisions[slice] !== sent[slice].revision;
        if (due >= SLICE_KEEPALIVE_TICKS) sendSlice(slice, fullDue(slice, tick));
        else if (
          changed &&
          (due >= SLICE_EVERY_TICKS[slice] || (slice === 'place' && handsMoved()))
        )
          sendSlice(slice);
      }
      return sim.events;
    },
    sendAll,
    resume() {
      queue.reset();
      pending = pending.map((p) => ({ ...p, seq: -1 }));
      sentProgress = null;
      sentPlace = null;
      sendAll();
    },
    pause(reason) {
      const born = interruptForPause(sim);
      if (born.length > 0) {
        const message = { tick: sim.world.tick, events: born };
        if (fits('events', message)) events.send(message);
      }
      // Plus un pas d'ici la reprise: ce qui attendait la cadence de sa tranche part maintenant.
      for (const slice of SLICES)
        if (sim.revisions[slice] !== sent[slice].revision) sendSlice(slice);
      return [{ type: 'session_paused', reason }, ...born];
    },
    onPlaceSwitch(listener) {
      switchListeners.add(listener);
      return () => {
        switchListeners.delete(listener);
      };
    },
    stats() {
      return { queued: queue.size(), ack: queue.ack(), largest: { ...largest } };
    },
    dispose() {
      unsubscribe();
      switchListeners.clear();
    },
  };
}
