/**
 * Régie de la musique (Web Audio). Elle ne connaît aucun morceau par son nom: elle lit la table
 * (`donnees/musique.json`), demande à `choix.ts` ce qui doit jouer, à l'état quand se taire (`simulation/ambiance/`, chez l'hôte),
 * et fait les fondus.
 *
 * Graphe: tiges (mono, panoramique, niveau par rôle) -> gain du morceau (fondu enchaîné) -> somme
 * -> passe-bas (couches « feutré ») -> gain des couches -> recul sous les jingles -> niveau du joueur
 * (le sien, par le volume général du carnet, `../general.ts`) -> bus `music` du SDK. Les jingles rejoignent le niveau du joueur sans passer par le recul.
 * Boucles par `AudioBufferSourceNode` avec `loopStart` et `loopEnd`: les fichiers portent une amorce
 * de chaque côté de la boucle (le codage ne marque pas le raccord), toutes les tiges d'un morceau
 * démarrent au même instant. Les morceaux sont décodés à la demande, à la fréquence de la table.
 */
import type { AudioBus } from '@duo/sdk';
import type { RandomSource } from '@duo/sdk/sim';
import type { GameView } from '../../session';
import type { GameEvent } from '../../simulation/noyau/evenements';
import { dbToGain } from '../espace';
import { changedFields, keepFields } from '../../plateforme/champs-valides';
import { generalVolumeOf } from '../general';
import { createSoundReader } from '../lecture';
import { isCalm, loopPosition } from './calme';
import {
  choose,
  isAboard,
  jingleForEvent,
  stillTolling,
  tollSeconds,
  type MusicChoice,
  type MusicContext,
} from './choix';
import { ContextReader, LISTENING } from './contexte';
import { loadMusicSettings, type MusicSettings } from './reglages';
import type { MusicTable } from './schemas';
import { heardAt, ZoneFollower } from './zones';

export interface MusicHost {
  readonly context: BaseAudioContext;
  bus(name: AudioBus): AudioNode;
}

export interface MusicOptions {
  readonly host: MusicHost;
  readonly view: GameView;
  readonly table: MusicTable;
  /** Adresse servie d'un fichier sous `assets/commun/son/`, `null` s'il manque. */
  readonly assetUrl: (file: string) => string | null;
  /** N'est plus lu depuis que l'hôte annonce les silences; `main.ts` le donne encore. */
  readonly random: RandomSource;
  readonly storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  /** Heure de session commune aux deux machines (ms): la position des airs et les silences s'y calent. */
  readonly sessionNow: () => number;
  /** Duo tient la partie en pause (les images continuent): un thème en attente ne part pas sans l'autre. */
  readonly paused?: () => boolean;
  /** L'image de cette machine est éclairée: le thème d'arrivée ne sonne pas sur un écran noir. */
  readonly lit?: () => boolean;
  readonly warn?: (message: string, data?: unknown) => void;
  /** Arrivée dans un lieu (et au début de la partie). */
  readonly onPlace?: (place: string) => void;
  /** Charge un fichier (tests: tampon fabriqué). Par défaut `fetch` puis décodage à `decodeRate`. */
  readonly load?: (url: string) => Promise<AudioBuffer>;
}

export interface MusicState {
  /** Morceau entendu (ou en fondu d'entrée), `null` pendant un silence. */
  readonly track: string | null;
  readonly rule: string | null;
  readonly quiet: boolean;
  readonly modifiers: readonly string[];
  readonly lowpassHz: number | null;
  readonly decoded: readonly string[];
  /** Air écouté depuis le carnet (`listen`), `null`: aucun. */
  readonly listening: string | null;
}

export interface MusicDirector {
  /** À appeler à chaque image de rendu (le temps écoulé en secondes). */
  frame(dt: number): void;
  settings(): MusicSettings;
  setSettings(patch: Partial<MusicSettings>): void;
  state(): MusicState;
  /** Joue un jingle de la table (cartes de diagnostic, tests). */
  playJingle(id: string, own?: boolean): void;
  /** Résolu quand les jingles sont décodés. */
  ready(): Promise<void>;
  /** Le même, borné par `timing.openingWaitSeconds`: à attendre avant la première image. */
  readyToOpen(): Promise<void>;
  /** Ce morceau existe-t-il dans la table (un air du carnet qui a son enregistrement) ? */
  listenable(trackId: string): boolean;
  /**
   * Écoute d'un air, pour ce joueur seulement (bouton « Écouter » du carnet): la musique
   * d'ambiance s'efface, l'air passe une fois en entier, sans les couches de météo, puis
   * l'ambiance revient. Un second appel remplace l'air. `false`: morceau inconnu, ou `waits` (ce
   * qui sonne alors arrête aussi une écoute en cours).
   */
  listen(trackId: string): boolean;
  /** Arrête l'écoute (fermer le carnet, « Arrêter »); l'ambiance revient. Sans écoute: rien. */
  stopListening(): void;
  /**
   * Des coups de cloche à nu, le thème d'un lieu où l'on descend, ou un instrument à portée:
   * `listen` ne lance rien d'ici leur fin.
   */
  waits(): boolean;
  /** Air écouté, `null`: aucun (l'écoute finie d'elle-même revient à `null`). */
  listening(): string | null;
  /**
   * La musique du lieu se tait (`true`) le temps que les joueurs jouent eux-mêmes un air à
   * l'instrument, puis revient (`false`). Les jingles passent toujours.
   */
  hush(on: boolean): void;
  /**
   * Entrée au niveau du joueur (volume de la musique, coupure): une source jouée en plus des
   * morceaux de la table s'y branche, comme l'air joué à l'instrument (`scene.ts`).
   */
  input(): AudioNode;
  dispose(): void;
}

interface BodyAt {
  readonly x: number;
  readonly y: number;
  readonly speed: number;
}

interface Loaded {
  readonly stems: ReadonlyMap<string, AudioBuffer>;
}

interface Voice {
  readonly track: string;
  readonly gain: GainNode;
  /** Départ sur l'horloge du contexte, et position dans la boucle à ce moment (s). */
  readonly startedAt: number;
  readonly from: number;
  readonly stems: ReadonlyMap<
    string,
    { readonly gain: GainNode; readonly source: AudioBufferSourceNode }
  >;
}

const OPEN_HZ = 20000;
const REMOVED_DB = -60;
/** Marge avant un départ (s): toutes les tiges partent au même instant. */
const START_DELAY = 0.05;
/** Un fondu de sortie est éteint après ce multiple de sa durée. */
const RELEASE_STRETCH = 1.5;

export function createMusicDirector(options: MusicOptions): MusicDirector {
  const { host, view, table } = options;
  const ctx = host.context;
  const warn = options.warn ?? ((): void => undefined);
  const paused = options.paused ?? ((): boolean => false);
  const lit = options.lit ?? ((): boolean => true);
  const storage = options.storage ?? null;
  const timing = table.timing;
  let settings = loadMusicSettings(table, storage);
  let disposed = false;

  // --- Graphe --------------------------------------------------------------------------------
  const sum = ctx.createGain();
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = OPEN_HZ;
  tone.Q.value = 0.5;
  const shade = ctx.createGain();
  const duck = ctx.createGain();
  const level = ctx.createGain();
  sum.connect(tone);
  tone.connect(shade);
  shade.connect(duck);
  duck.connect(level);
  level.connect(host.bus('music'));
  const jingleBus = ctx.createGain();
  jingleBus.connect(level);

  const general = generalVolumeOf(host);
  function applySettings(): void {
    const own = settings.muted ? 0 : settings.music * dbToGain(table.defaults.levelDb);
    level.gain.setTargetAtTime(own * general.get(), ctx.currentTime, 0.05);
  }
  applySettings();
  const unfollow = general.onChange(applySettings);

  // --- Fichiers ------------------------------------------------------------------------------
  const load =
    options.load ??
    (async (url: string): Promise<AudioBuffer> => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url}: ${String(response.status)}`);
      const decoder = new OfflineAudioContext(1, 1, timing.decodeRate);
      return decoder.decodeAudioData(await response.arrayBuffer());
    });

  /** Fichiers d'abord ratés, enfin là: le prochain chargement de leur air les prend. */
  const rescued = new Map<string, AudioBuffer>();
  const files = createSoundReader({
    family: 'musique',
    assetUrl: options.assetUrl,
    load,
    warn,
    recovered,
  });

  async function loadFile(file: string): Promise<AudioBuffer | null> {
    const buffer = rescued.get(file);
    if (buffer === undefined) return files.read(file);
    rescued.delete(file);
    return buffer;
  }

  const tracks = new Map<string, Promise<Loaded | null>>();
  const decoded: string[] = [];
  const jingles = new Map<string, AudioBuffer>();

  function loadTrack(id: string): Promise<Loaded | null> {
    const known = tracks.get(id);
    if (known !== undefined) return known;
    const def = table.tracks[id];
    if (def === undefined) return Promise.resolve(null);
    const pending = Promise.all(
      Object.entries(def.stems).map(
        async ([role, stem]) => [role, await loadFile(stem.file)] as const,
      ),
    ).then((entries): Loaded | null => {
      const stems = new Map<string, AudioBuffer>();
      for (const [role, buffer] of entries) if (buffer !== null) stems.set(role, buffer);
      if (stems.size === 0) return null;
      decoded.push(id);
      return { stems };
    });
    tracks.set(id, pending);
    return pending;
  }

  /** Un fichier raté est enfin là: son air se recharge, et reprend entier s'il joue ou devrait jouer. */
  function recovered(file: string, buffer: AudioBuffer): void {
    if (disposed) return;
    for (const [id, def] of Object.entries(table.jingles))
      if (def.file === file) jingles.set(id, buffer);
    for (const [id, def] of Object.entries(table.tracks)) {
      if (!Object.values(def.stems).some((stem) => stem.file === file)) continue;
      tracks.delete(id);
      const index = decoded.indexOf(id);
      if (index >= 0) decoded.splice(index, 1);
      if (pacerTrackNow() !== id) continue;
      rescued.set(file, buffer);
      if (active?.track === id) {
        // Il jouait sans cette tige: il repart au même endroit, avec elle.
        release(active, timing.resyncFadeSeconds);
        active = null;
        resyncing = true;
      }
      follow(id);
    }
  }

  /** Libère les morceaux décodés les plus anciens (jamais celui qui joue ou s'éteint). */
  function evict(): void {
    const inUse = new Set(
      [active?.track, listened?.track, ...leaving.map((v) => v.track)].filter(
        (id) => id !== undefined,
      ),
    );
    while (decoded.length > timing.residentTracks + inUse.size) {
      const index = decoded.findIndex((id) => !inUse.has(id));
      if (index < 0) return;
      const [id] = decoded.splice(index, 1);
      if (id !== undefined) tracks.delete(id);
    }
  }

  const ready = Promise.all(
    Object.entries(table.jingles).map(async ([id, def]) => {
      const buffer = await loadFile(def.file);
      if (buffer !== null) jingles.set(id, buffer);
    }),
  ).then(() => undefined);

  // --- Voix ----------------------------------------------------------------------------------
  let active: Voice | null = null;
  const leaving: Voice[] = [];
  const starting = new Set<string>();
  /**
   * Écoute d'un air du carnet: la voix (nulle pendant le décodage) et l'instant de fin, sur
   * l'horloge des images. Elle passe après le recul des jingles, avant le niveau du joueur, sans
   * passe-bas ni couches: on écoute l'air tel qu'il est.
   */
  const listenFade = timing.listenFadeSeconds ?? 1;
  let listened: { readonly track: string; voice: Voice | null; endsAt: number } | null = null;
  /** Les joueurs jouent eux-mêmes: la musique du lieu se tait. */
  let hushed = false;

  function startVoice(
    id: string,
    loaded: Loaded,
    fadeSeconds: number,
    out: AudioNode = sum,
    from = 0,
  ): Voice | null {
    const def = table.tracks[id];
    if (def === undefined) return null;
    const t = ctx.currentTime + START_DELAY;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.setTargetAtTime(1, t, fadeSeconds / 3);
    gain.connect(out);
    const stems = new Map<string, { gain: GainNode; source: AudioBufferSourceNode }>();
    for (const [role, stem] of Object.entries(def.stems)) {
      const buffer = loaded.stems.get(role);
      if (buffer === undefined) continue;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = timing.preroll;
      source.loopEnd = timing.preroll + def.seconds;
      const stemGain = ctx.createGain();
      stemGain.gain.value = dbToGain(stem.volumeDb);
      const panner = ctx.createStereoPanner();
      panner.pan.value = stem.pan;
      source.connect(stemGain);
      stemGain.connect(panner);
      panner.connect(gain);
      source.start(t, timing.preroll + from);
      stems.set(role, { gain: stemGain, source });
    }
    return { track: id, gain, startedAt: t, from, stems };
  }

  /** Où en est ce morceau d'après l'heure de session (s dans la boucle), à `ahead` s d'ici. */
  function sessionPosition(id: string, ahead = 0): number {
    return loopPosition(table, id, options.sessionNow() / 1000 + ahead);
  }

  let driftFor = 0;
  /** L'air s'est écarté de l'heure de session (une pause a suspendu le son): il se recale. */
  function drifted(voice: Voice, dt: number): boolean {
    const seconds = table.tracks[voice.track]?.seconds;
    if (seconds === undefined) return false;
    const played = voice.from + Math.max(0, ctx.currentTime - voice.startedAt);
    const gap = Math.abs(sessionPosition(voice.track) - (played % seconds));
    const apart =
      ctx.currentTime > voice.startedAt && Math.min(gap, seconds - gap) > timing.resyncSeconds;
    driftFor = apart ? driftFor + dt : 0;
    return apart && driftFor >= timing.resyncHoldSeconds;
  }

  function fadeOut(voice: Voice, seconds: number): void {
    const t = ctx.currentTime;
    voice.gain.gain.cancelScheduledValues(t);
    voice.gain.gain.setTargetAtTime(0, t, seconds / 3);
    for (const { source } of voice.stems.values()) source.stop(t + seconds * RELEASE_STRETCH);
  }

  function release(voice: Voice, seconds: number): void {
    fadeOut(voice, seconds);
    leaving.push(voice);
    const source = voice.stems.values().next().value?.source;
    if (source === undefined) return;
    source.onended = (): void => {
      voice.gain.disconnect();
      const index = leaving.indexOf(voice);
      if (index >= 0) leaving.splice(index, 1);
      evict();
    };
  }

  function stemTargets(voice: Voice, choice: MusicChoice): void {
    const def = table.tracks[voice.track];
    if (def === undefined) return;
    const t = ctx.currentTime;
    for (const [role, stem] of Object.entries(def.stems)) {
      const node = voice.stems.get(role);
      if (node === undefined) continue;
      const db = stem.volumeDb + (choice.stemsDb[role] ?? 0);
      node.gain.gain.setTargetAtTime(db <= REMOVED_DB ? 0 : dbToGain(db), t, 1.5);
    }
  }

  // --- Jingles -------------------------------------------------------------------------------
  const lastJingle = new Map<string, number>();
  const ranks = new Map(Object.keys(table.jingles).map((id, rank) => [id, rank]));
  const rankOf = (id: string): number => ranks.get(id) ?? Number.POSITIVE_INFINITY;
  /** Le dernier parti: un plus important, né juste après, prend sa place. */
  let recent: {
    readonly id: string;
    readonly own: boolean;
    readonly at: number;
    /** Fin de son fichier (horloge des images). */
    readonly until: number;
    /** Le fait taire en tant de secondes. */
    readonly fade: (seconds: number) => void;
    readonly undo: () => void;
  } | null = null;
  interface Queued {
    readonly id: string;
    readonly own: boolean;
    readonly at: number;
  }
  /** Il laisse à un plus important le temps de naître (`yields`). */
  let yielding: Queued | null = null;
  /** Des coups de cloche sonnent: le plus important attend leur fin, la récompense n'est pas perdue. */
  let waitingJingle: Queued | null = null;
  /** Thème du lieu où l'on descend, et l'instant à partir duquel il peut sonner. */
  let theme: Queued | null = null;
  /** Fin des coups que le dernier événement a fait partir; l'état le dit aussi, parfois plus tard. */
  let tollEnds = Number.NEGATIVE_INFINITY;
  const best = (a: Queued | null, b: Queued): Queued =>
    a === null || rankOf(b.id) < rankOf(a.id) ? b : a;
  let clock = 0;

  /** Vrai: il part, `late` secondes après son début s'il est pris en marche. */
  function playJingle(id: string, own = true, late = 0): boolean {
    if (disposed) return false;
    const def = table.jingles[id];
    const buffer = jingles.get(id);
    if (def === undefined || buffer === undefined) return false;
    const last = lastJingle.get(id);
    if (last !== undefined && clock - last < timing.jingleCooldownSeconds) return false;
    if (recent !== null && clock - recent.at < timing.jingleGroupSeconds) {
      if (rankOf(recent.id) <= rankOf(id)) return false;
      recent.fade(clock === recent.at ? 0 : timing.jingleCutSeconds);
    }
    lastJingle.set(id, clock);
    const t = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    const level = dbToGain(def.volumeDb + (own ? 0 : timing.otherPlayerDb));
    gain.gain.value = late > 0 ? 0 : level;
    // Pris au milieu d'une note, il entre sans claquer.
    if (late > 0) gain.gain.setTargetAtTime(level, t, timing.resyncFadeSeconds / 3);
    source.connect(gain);
    gain.connect(jingleBus);
    source.onended = (): void => {
      source.disconnect();
      gain.disconnect();
    };
    source.start(t, late);
    const left = def.seconds - late;
    // La musique recule sous le jingle (attaque rapide) et revient doucement à sa fin.
    duck.gain.cancelScheduledValues(t);
    duck.gain.setTargetAtTime(dbToGain(def.duckDb), t, 0.08);
    duck.gain.setTargetAtTime(1, t + left, 0.6);
    recent = {
      id,
      own,
      at: clock,
      until: clock + left,
      fade: (seconds) => {
        const now = ctx.currentTime;
        gain.gain.setTargetAtTime(0, now, seconds / 3);
        source.stop(now + seconds);
      },
      undo: () => {
        if (last === undefined) lastJingle.delete(id);
        else lastJingle.set(id, last);
      },
    };
    return true;
  }

  /** Un jingle né d'un événement: tout de suite, ou après ce qui passe avant lui. */
  function announce(id: string, own: boolean): void {
    const mine = { id, own, at: clock + timing.jingleGroupSeconds };
    if (tolling()) {
      waitingJingle = best(waitingJingle, mine);
      return;
    }
    if (table.jingles[id]?.yields === true) {
      const grouped = recent !== null && clock - recent.at < timing.jingleGroupSeconds;
      if (!grouped || rankOf(id) < rankOf(recent?.id ?? '')) yielding = best(yielding, mine);
      return;
    }
    if (yielding !== null && rankOf(id) < rankOf(yielding.id)) yielding = null;
    playJingle(id, own);
  }

  /** Depuis combien de temps (s) un thème prêt à sonner attend l'image; borné, sinon la musique ne viendrait plus. */
  let darkFor = 0;
  /** Images de ce noir: la première a chargé le lieu, elle ne compte pas; la première longue, en partie. */
  let darkFrames: 'none' | 'counted' | 'stalled' = 'none';
  /** Heure de départ annoncée avant une pause: passée, elle ne vaut plus, l'hôte en redira une. */
  let staleTheme = 0;
  /** Ce que l'hôte annonce (`simulation/ambiance/theme.ts`); absent: chaque machine décide seule. */
  function hostTheme(): number | undefined {
    const world = view.world();
    return world?.places[world.common.place]?.theme;
  }
  /** Est-ce l'heure du thème ? Celle de l'hôte, la même pour les deux; sinon, l'image d'ici revenue. */
  function themeDue({ at }: Queued): boolean {
    const told = hostTheme();
    const most = LISTENING.table.darkWaitSeconds;
    if (told === undefined) return clock >= at && (lit() || darkFor >= most);
    // L'hôte a sa propre borne; celle-ci ne sert que si son annonce ne vient jamais.
    if (told === 0 || told === staleTheme) return clock >= at + 2 * most;
    return options.sessionNow() / 1000 >= told;
  }
  /** Heure de session (s) à l'image d'avant. */
  let seenAt = Number.POSITIVE_INFINITY;
  /**
   * De combien (s) l'heure annoncée est passée pendant une image trop longue d'ici: l'autre machine,
   * elle, était à l'heure. Un thème retenu par autre chose (coups, petit air) n'a rien manqué.
   */
  function missed(): number {
    const told = hostTheme() ?? 0;
    const late = options.sessionNow() / 1000 - told;
    const froze = told > 0 && told !== staleTheme && seenAt < told;
    return froze && late > timing.resyncSeconds ? late : 0;
  }
  function countDark(dt: number): void {
    if (theme === null || lit() || hostTheme() !== undefined) {
      darkFor = 0;
      darkFrames = 'none';
      return;
    }
    const { darkWaitSeconds: most, longestFrameSeconds: longest } = LISTENING.table;
    const before = darkFrames;
    if (before !== 'stalled')
      darkFrames = before === 'counted' && dt > longest ? 'stalled' : 'counted';
    if (!paused() && clock >= theme.at) {
      const counted = before === 'none' ? 0 : before === 'stalled' ? dt : Math.min(dt, longest);
      if (darkFor < most && darkFor + counted >= most)
        warn(`musique: image noire depuis ${String(most)} s, le thème part quand même`);
      darkFor += counted;
    }
  }

  /** À chaque image: ce qui attendait son tour. */
  function playQueued(): void {
    if (tolling()) {
      if (yielding !== null) waitingJingle = best(waitingJingle, yielding);
      yielding = null;
      return;
    }
    if (yielding !== null && clock >= yielding.at) {
      const { id, own } = yielding;
      yielding = null;
      playJingle(id, own);
    }
    if (waitingJingle !== null) {
      const { id, own } = waitingJingle;
      waitingJingle = null;
      playJingle(id, own);
    }
    // Le thème passe après un petit air commencé: jamais deux mélodies à la fois.
    if (theme !== null && !paused() && themeDue(theme) && clock >= (recent?.until ?? 0)) {
      const { id } = theme;
      const late = missed();
      theme = null;
      // Un thème fini chez l'autre, ou pas encore décodé, ne part pas et ne fait pas attendre la musique.
      if (late < (table.jingles[id]?.seconds ?? 0) && playJingle(id, true, late))
        holdUntil = clock + Math.max(0, timing.arrivalHoldSeconds - late);
    }
  }

  /** Des coups partent: rien de commencé ne les couvre. */
  function startToll(seconds: number): void {
    tollEnds = clock + seconds;
    const clear = lastChoice.clearSeconds ?? timing.resyncFadeSeconds;
    clearAir(clear);
    if (recent === null || clock >= recent.until) return;
    // À peine parti, il attend avec les autres; entamé, il a été entendu.
    if (clock - recent.at < timing.jingleGroupSeconds) {
      const { id, own, at } = recent;
      recent.undo();
      waitingJingle = best(waitingJingle, { id, own, at });
      recent.fade(clock === at ? 0 : clear);
    } else recent.fade(clear);
    recent = null;
  }

  const unsubscribe = view.onEvent((event: GameEvent) => {
    if (event.type === 'scene_beat') {
      tickSlot = Number.NaN;
      // Ses coups de cloche partent avec l'événement, avant que l'état ne le dise.
      const seconds = tollSeconds(table, event.scene, event.beat);
      if (seconds > 0) startToll(seconds);
    }
    const hit = jingleForEvent(table, event, view.localIndex());
    if (hit !== null) announce(hit.jingle, hit.own);
  });

  // --- Contexte, choix, rythme -----------------------------------------------------------------
  let lastPlace: string | null = null;
  /** Dernier lieu où le duo a posé le pied: au départ du train, `place` est déjà celui d'arrivée. */
  let arrivedPlace: string | null = null;
  let riding = false;
  /** L'air du trajet, tant qu'une pause retient le thème: l'autre machine peut rouler encore. */
  let rideTrack: string | null = null;
  /** Partie rejointe en cours (jeu relancé): on y entre en pause, avant d'avoir le moindre état. */
  let joining = false;
  let holdUntil = 0;
  let lastChoice: MusicChoice = choose(table, {
    place: '',
    zone: null,
    hour: 12,
    weather: 'clear',
    season: 'spring',
    phase: 'day',
    scene: null,
    events: [],
  });
  let quiet = false;
  let heard: MusicContext | null = null;
  /** Des coups de cloche sonnent. L'air, lui, se tait dès le début de leur scène (`clearSeconds`). */
  const tolling = (): boolean => clock < tollEnds || (heard !== null && stillTolling(table, heard));
  /** Le thème d'arrivée attend son tour, ou sonne: la musique du lieu ne vient qu'après. */
  const welcoming = (): boolean => theme !== null || clock < holdUntil;
  /** « Écouter » attend: des coups de cloche, le thème, un instrument joué à portée passent d'abord. */
  const waits = (): boolean => tolling() || welcoming() || hushed;
  /** Le prochain départ est un recalage, ou l'ouverture d'une soirée: son fondu en dépend. */
  let resyncing = false;
  let opening = false;
  let tickClock = 0;
  let tickSlot = Number.NaN;
  const reader = new ContextReader(table, view.content);

  const follower = new ZoneFollower(timing);

  /** Zone du joueur de cette machine, du nom que la table lui donne. */
  function zoneNow(dt: number, place: string, at: BodyAt | null): string | null {
    const here = view.content.places[place];
    const heard =
      at === null || here === undefined
        ? { zone: null, indoor: false }
        : heardAt(here, table.zones[place] ?? {}, at.x, at.y);
    return follower.update(dt, place, heard, at?.speed ?? 0);
  }

  function contextNow(dt: number): MusicContext | null {
    const world = view.world();
    if (world === null) return null;
    const local = view.localIndex();
    const at = local === null ? null : world.players[local].body;
    return reader.read(world, zoneNow(dt, world.common.place, at), clock);
  }

  function tick(dt: number): void {
    const now = contextNow(dt);
    if (now === null) return;
    if (now.place !== lastPlace) {
      lastPlace = now.place;
      options.onPlace?.(now.place);
    }
    const rode = riding;
    riding = isAboard(now.phase);
    // Rejoint en route: on descendra avec l'autre, le thème est pour les deux.
    if (now.phase === 'travel') joining = false;
    if (now.place !== arrivedPlace && !riding) {
      // On y descend: le train s'arrête, son thème court sonne, puis la musique reprend.
      arrivedPlace = now.place;
      const id = joining ? undefined : table.arrivals[now.place];
      joining = false;
      if (id !== undefined)
        theme = { id, own: true, at: clock + (rode ? timing.trainStopSeconds : 0) };
      if (!rode) rideTrack = null;
      // Un air écouté pendant le trajet ne couvre ni le freinage ni le thème.
      if (rode || id !== undefined) stopListening(false);
    }
    heard = now;
    const before = lastChoice.rule;
    lastChoice = choose(table, now);
    if (lastChoice.rule !== before) {
      if (lastChoice.entrance) opening = true;
      if (lastChoice.clearSeconds !== null) clearAir(lastChoice.clearSeconds);
    }
    playQueued();
    if (riding) rideTrack = lastChoice.track;
    const held = welcoming();
    const wanted = held ? waitingTrack() : lastChoice.track;
    quiet = !held && silent(now.place, lastChoice);
    if (active !== null && drifted(active, dt)) {
      release(active, timing.resyncFadeSeconds);
      active = null;
      resyncing = true;
    }
    // Pendant une écoute, l'ambiance se tait; le calendrier des silences continue.
    follow(listened === null && !hushed && !quiet ? wanted : null);
    const t = ctx.currentTime;
    tone.frequency.setTargetAtTime(lastChoice.lowpassHz ?? OPEN_HZ, t, 2);
    shade.gain.setTargetAtTime(dbToGain(lastChoice.gainDb), t, 2);
    if (active !== null) stemTargets(active, lastChoice);
  }

  /** L'hôte annonce-t-il un silence, pour un air qui en a ? La même réponse sur les deux machines. */
  function silent(place: string, { track, pacing }: MusicChoice): boolean {
    if (track === null || (table.pacings[pacing] ?? null) === null) return false;
    const calm = view.world()?.places[place]?.calm ?? [];
    return isCalm(calm, options.sessionNow() / 1000);
  }

  /** Fait taire vite l'air en cours, l'air écouté et ceux qui s'éteignent encore: des coups vont sonner. */
  function clearAir(seconds: number): void {
    const heard = listened?.voice ?? null;
    if (heard !== null) release(heard, seconds);
    listened = null;
    for (const voice of leaving) fadeOut(voice, seconds);
    if (active !== null) release(active, seconds);
    active = null;
  }

  /** Fondu d'entrée d'un morceau: court pour un recalage, franc pour l'ouverture d'une soirée. */
  function fadeIn(previous: Voice | null): number {
    if (resyncing) return timing.resyncFadeSeconds;
    if (opening) return timing.entranceFadeSeconds;
    return previous === null ? timing.fadeSeconds : timing.crossfadeSeconds;
  }

  /** Amène la voix en cours au morceau voulu: fondu enchaîné, ou fondu de sortie vers un silence. */
  function follow(wanted: string | null): void {
    if (wanted === null) {
      if (active !== null) {
        release(active, timing.fadeSeconds);
        active = null;
      }
      return;
    }
    if (active?.track === wanted || starting.has(wanted)) return;
    starting.add(wanted);
    void loadTrack(wanted).then((loaded) => {
      starting.delete(wanted);
      if (disposed || loaded === null) return;
      // Les règles ont pu changer pendant le décodage: on ne démarre que ce qui est encore voulu.
      if (pacerTrackNow() !== wanted) return;
      const previous = active;
      const seconds = fadeIn(previous);
      resyncing = false;
      opening = false;
      const voice = startVoice(wanted, loaded, seconds, sum, sessionPosition(wanted, START_DELAY));
      if (voice === null) return;
      if (previous !== null) release(previous, seconds);
      active = voice;
      stemTargets(voice, lastChoice);
      evict();
    });
  }

  /** Pendant une pause, le thème attend la reprise: l'air du trajet continue plutôt qu'un long vide. */
  function waitingTrack(): string | null {
    return theme !== null && paused() ? rideTrack : null;
  }

  function pacerTrackNow(): string | null {
    if (quiet || listened !== null || hushed) return null;
    return welcoming() ? waitingTrack() : lastChoice.track;
  }

  function listen(trackId: string): boolean {
    const def = table.tracks[trackId];
    if (disposed || def === undefined || waits()) return false;
    stopListening(false);
    if (active !== null) {
      release(active, listenFade);
      active = null;
    }
    const mine = { track: trackId, voice: null as Voice | null, endsAt: Infinity };
    listened = mine;
    void loadTrack(trackId).then((loaded) => {
      // Arrêtée ou remplacée pendant le décodage: rien ne part.
      if (disposed || listened !== mine) return;
      if (loaded === null) {
        listened = null;
        return;
      }
      mine.voice = startVoice(trackId, loaded, listenFade, duck);
      // L'air passe une fois: sa sortie s'achève quand la boucle reviendrait au début.
      mine.endsAt = clock + Math.max(listenFade, def.seconds - listenFade);
    });
    return true;
  }

  function stopListening(resume = true): void {
    if (listened === null) return;
    if (listened.voice !== null) release(listened.voice, listenFade);
    listened = null;
    // L'ambiance revient tout de suite, sans attendre le prochain tick.
    if (resume) follow(pacerTrackNow());
  }

  function frame(dt: number): void {
    if (disposed) return;
    clock += dt;
    files.frame(dt);
    if (paused()) {
      if (view.world() === null) joining = true;
      if (theme !== null) staleTheme = hostTheme() ?? 0;
      // À la reprise, l'air du trajet a le temps de s'éteindre avant lui.
      if (theme !== null)
        theme = {
          ...theme,
          at: Math.max(theme.at + dt, active === null ? 0 : clock + timing.fadeSeconds),
        };
    }
    countDark(dt);
    playQueued();
    if (listened !== null && clock >= listened.endsAt) stopListening();
    tickClock += dt;
    // Les deux machines regardent aux mêmes instants de la session, sauf si son heure n'avance pas.
    const slot = Math.floor(options.sessionNow() / 1000 / timing.tickSeconds);
    if (slot !== tickSlot || tickClock >= 2 * timing.tickSeconds) {
      tickSlot = slot;
      const elapsed = tickClock;
      tickClock = 0;
      tick(elapsed);
    }
    seenAt = options.sessionNow() / 1000;
  }

  return {
    frame,
    settings: () => settings,
    setSettings(patch) {
      const changed = changedFields(settings, patch);
      settings = { ...settings, ...changed };
      applySettings();
      keepFields(storage, table.storageKey, changed);
    },
    state: () => ({
      track: active?.track ?? null,
      rule: lastChoice.rule,
      quiet,
      modifiers: lastChoice.modifiers,
      lowpassHz: lastChoice.lowpassHz,
      decoded: [...decoded],
      listening: listened?.track ?? null,
    }),
    playJingle: (id, own) => {
      playJingle(id, own);
    },
    ready: () => ready,
    async readyToOpen() {
      const late = Symbol('late');
      const wait = timing.openingWaitSeconds;
      const first = await Promise.race([
        ready,
        new Promise<symbol>((resolve) => {
          setTimeout(() => {
            resolve(late);
          }, wait * 1000);
        }),
      ]);
      if (first === late)
        warn(`musique: thèmes pas prêts après ${String(wait)} s, la partie s'ouvre sans eux`);
    },
    listenable: (trackId) => table.tracks[trackId] !== undefined,
    listen,
    stopListening: () => {
      stopListening();
    },
    waits,
    listening: () => listened?.track ?? null,
    hush(on) {
      if (disposed || hushed === on) return;
      if (on) stopListening(false);
      hushed = on;
      if (!on) follow(pacerTrackNow());
      else if (active !== null) {
        release(active, listenFade);
        active = null;
      }
    },
    input: () => level,
    dispose() {
      disposed = true;
      unsubscribe();
      unfollow();
      const heard = listened?.voice ?? null;
      listened = null;
      for (const voice of [
        ...(active === null ? [] : [active]),
        ...(heard === null ? [] : [heard]),
        ...leaving,
      ]) {
        for (const { source } of voice.stems.values()) {
          try {
            source.stop();
          } catch {
            // Déjà arrêtée.
          }
        }
        voice.gain.disconnect();
      }
      active = null;
      leaving.length = 0;
      level.disconnect();
      jingleBus.disconnect();
    },
  };
}
