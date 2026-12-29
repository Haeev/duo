/**
 * « Déjà raconté » et la ligne « Étape franchie » sont un lot à part, hors du démarrage. Il se
 * charge après la première image, ou à l'ouverture du carnet. Un échec ne casse rien: le carnet se
 * passe du bouton « Relire », la ligne attend, et l'on réessaie un peu plus tard.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld } from '../../etat/monde';
import type { Intent } from '../../simulation/noyau/entrees';
import type { StepDone, StepLine } from '../etape-franchie';
import { UI_TUNING } from '../reglages';
import { noticeTime } from '../temps-avis';
import type { TabDeps } from './onglet';
import type { StoryReader } from './recits';
import type * as Recits from './recits-lot';

type Lot = typeof Recits;

/** Délai avant de retenter un chargement qui a échoué (ms). */
const RETRY_MS = 5000;

export interface StoryLot {
  get(): Lot | null;
  /** Charge le lot s'il ne l'est pas; sans effet pendant un chargement ou juste après un échec. */
  load(): void;
}

export function createStoryLot(
  read: () => Promise<Lot> = () => import('./recits-lot'),
  now: () => number = () => performance.now(),
): StoryLot {
  let lot: Lot | null = null;
  let loading = false;
  let retryAt = Number.NEGATIVE_INFINITY;
  return {
    get: () => lot,
    load() {
      if (lot !== null || loading || now() < retryAt) return;
      loading = true;
      read().then(
        (loaded) => {
          lot = loaded;
          loading = false;
        },
        () => {
          loading = false;
          retryAt = now() + RETRY_MS;
        },
      );
    },
  };
}

/** Un seul lot pour la séance, partagé par le carnet et la ligne d'étape. */
export const storyLot = createStoryLot();

/** La page de relecture; tant que le lot manque, aucune suite n'a rien à relire. */
export function createStoryReaderOnDemand(
  deps: TabDeps,
  content: Content,
  send: (intent: Intent) => void,
  lot: StoryLot = storyLot,
): StoryReader {
  let reader: StoryReader | null = null;
  const ready = (): StoryReader | null => {
    if (reader !== null) return reader;
    lot.load();
    return (reader = lot.get()?.createStoryReader(deps, content, send) ?? null);
  };
  return {
    isOpen: () => reader?.isOpen() ?? false,
    counts: (world, local, quest) =>
      ready()?.counts(world, local, quest) ?? { all: 0, missed: 0, recent: 0 },
    takeAnnounced: (world, local) => ready()?.takeAnnounced(world, local) ?? null,
    open(world, local, quest) {
      ready()?.open(world, local, quest);
    },
    close() {
      reader?.close();
    },
    render: (world, local, title) =>
      ready()?.render(world, local, title) ?? { left: [], right: [null], full: false },
    // L'arrivée du lot redessine la page: le bouton « Relire » paraît carnet ouvert.
    signature: (world) => (ready() === null ? 'attente' : (reader?.signature(world) ?? '')),
    key: (code, world) => reader?.key(code, world) ?? false,
    hints: () => reader?.hints() ?? [],
  };
}

/** Une ligne prête pour la file du HUD: son texte s'écrit quand elle paraît (`Hud.queueNotice`). */
export interface ReadyLine {
  readonly text: () => string;
  readonly extraMs: () => number;
}

export interface StepLines {
  onEvent(event: StepDone): void;
  /** Une image: la ligne à mettre dans la file maintenant, `null`: aucune. */
  frame(world: ReadonlyWorld, me: PlayerIndex): ReadyLine | null;
}

export interface StepLinesOptions {
  /** L'horloge du HUD (ms): elle s'arrête pendant la pause, une ligne n'y vieillit pas. */
  readonly now: () => number;
  /** Libellé de la touche du carnet, selon le clavier réel. */
  readonly notebookKey: () => string;
  readonly lot?: StoryLot;
}

/**
 * Lignes « Étape franchie » en attente. Chez l'invité, l'événement arrive avant la progression qui
 * porte l'étape et qui a entendu quoi: la ligne attend cet état, et le lot qui sait l'écrire.
 *
 * Le HUD n'en a jamais plus d'une d'avance: c'est en paraissant qu'elle s'écrit, d'après l'état du
 * moment (rien « à lire » qui l'ait déjà été), qu'elle dit au carnet quel récit D ouvrira, et
 * qu'elle résume les autres s'il y en a trop, ou si elles attendent depuis longtemps.
 */
export function createStepLines(content: Content, options: StepLinesOptions): StepLines {
  const { now, notebookKey, lot = storyLot } = options;
  const waiting: StepDone[] = [];
  /** `again`: une ligne groupée l'a déjà comptée sans la dire; elle se lit seule, sans se recompter. */
  let ready: { readonly event: StepDone; readonly at: number; readonly again?: true }[] = [];
  let given = false;
  let last: { readonly world: ReadonlyWorld; readonly me: PlayerIndex } | null = null;
  let begun = false;
  /** Lignes parues et pas encore lues; `gone`: elle a cédé la place. */
  let shown: { readonly text: unknown; readonly gone: () => void }[] = [];
  /** Lignes lues dont la touche du carnet sert encore, jusqu'à `until`; `back`: elle a servi. */
  let served: { readonly until: number; readonly back: () => boolean }[] = [];
  /** Étapes qui ont annoncé un récit: lu depuis, elles n'ont plus rien à dire. */
  const missed = new Set<StepDone>();

  function next(lines: Lot): ReadyLine {
    let taken: readonly StepDone[] | null = null;
    /** Récits que la ligne a annoncés en paraissant, `null`: pas encore parue. */
    let told: StepLine['stories'] | null = null;
    /** Étapes de cette ligne que son texte a dites. */
    let cited: readonly StepDone[] = [];
    /** La touche du carnet a mené à l'une des conversations de cette ligne. */
    const opened = (lines: Lot): boolean => (told ?? []).some((s) => !lines.stillAnnounced(s));
    /** Coupée avant d'avoir été assez vue: ce qu'elle a dit n'est pas lu. */
    let unread = false;
    /**
     * Ce qui reste à dire. Une étape a servi si son récit est lu, ou si le texte l'a dite et qu'il
     * a été lu, ou que la touche du carnet a mené à sa suite.
     */
    const left = (lines: Lot): StepDone[] => {
      const quests = (told ?? []).filter((s) => !lines.stillAnnounced(s)).map((s) => s.quest);
      return (taken ?? []).filter(
        (e) => !(cited.includes(e) && (!unread || quests.includes(e.quest))) && !readSince(e),
      );
    };
    const storiesOf = (event: StepDone): StepLine['stories'] =>
      last === null
        ? []
        : (lines.stepLine(last.world, content, last.me, event, notebookKey())?.stories ?? []);
    const readSince = (e: StepDone): boolean => missed.has(e) && storiesOf(e).length === 0;
    const write = (): StepLine | null => {
      if (last === null) return null;
      const { world, me } = last;
      if (taken === null) {
        ready = ready.filter((r) => !readSince(r.event));
        const { maxLines, staleMs } = UI_TUNING.stepLine;
        const fresh = ready.filter((r) => r.again === undefined);
        const old = now() - (fresh[0]?.at ?? now()) > staleMs;
        const textOf = (event: StepDone): string | undefined =>
          lines.stepLine(world, content, me, event, notebookKey())?.text;
        const [head] = ready;
        const first = head === undefined ? undefined : textOf(head.event);
        // Deux étapes d'une suite se diraient pareil: une ligne pour les deux, avec leur nombre.
        const goes = (r: (typeof ready)[number]): boolean =>
          r === head ||
          (head?.again === undefined &&
            r.again === undefined &&
            (fresh.length > maxLines || old || textOf(r.event) === first));
        taken = ready.filter(goes).map((r) => r.event);
        ready = ready.filter((r) => !goes(r));
        given = false;
      }
      const events = new Map<StepLine, StepDone>();
      for (const event of taken) {
        const one = lines.stepLine(world, content, me, event, notebookKey());
        if (one !== null) events.set(one, event);
      }
      const line = lines.stepsLine([...events.keys()], notebookKey());
      cited = (line?.cited ?? [...events.keys()]).flatMap((l) => events.get(l) ?? []);
      return line;
    };
    // Quittée pour le carnet qu'elle ouvrait, assez vue ou non, ou lue sans que sa touche ait encore
    // servi: les étapes qu'elle n'a pas dites reprennent leur tour quand la touche sert.
    const back = (): boolean => {
      if (!opened(lines)) return false;
      ready = [
        ...left(lines).map((event) => ({ event, at: now(), again: true as const })),
        ...ready,
      ];
      return true;
    };
    const gone = (): void => {
      if (!back()) served.push({ until: noticeTime.ms + UI_TUNING.storyOpenMs, back });
      lines.startStoryDelay(told ?? []);
    };
    const made: ReadyLine = {
      text() {
        // Elle revient à l'écran: ce qui a servi s'en va, le reste se relit. Le carnet qu'elle
        // annonçait s'est ouvert: elle a fini, `gone` rend leur tour aux étapes qu'elle n'a pas dites.
        if (told === null) shown.push({ text: made.text, gone });
        else {
          unread = true;
          if (opened(lines)) return '';
          taken = left(lines);
          unread = false;
        }
        const line = write();
        const stories = [...(line?.stories ?? [])];
        for (const event of taken ?? []) if (storiesOf(event).length > 0) missed.add(event);
        told = stories;
        // La première suite de la ligne en dernier: c'est elle que le carnet ouvre.
        for (const story of [...stories].reverse()) lines.announceStory(story);
        return line?.text ?? '';
      },
      extraMs: () => write()?.extraMs ?? 0,
    };
    return made;
  }

  return {
    onEvent(event) {
      waiting.push(event);
    },
    frame(world, me) {
      last = { world, me };
      const lines = lot.get();
      if (lines === null) {
        lot.load();
        return null;
      }
      if (!begun) lines.forgetAnnounced();
      begun = true;
      const over = shown.filter((s) => noticeTime.current !== s.text);
      shown = shown.filter((s) => noticeTime.current === s.text);
      served = served.filter((s) => !s.back() && noticeTime.ms < s.until);
      for (const s of over) s.gone();
      for (const event of waiting.splice(0)) {
        if (world.progress.quests[event.quest]?.passed?.includes(event.step) !== true)
          waiting.push(event);
        else if (lines.stepLine(world, content, me, event, notebookKey()) !== null)
          ready.push({ event, at: now() });
      }
      if (given || ready.length === 0) return null;
      given = true;
      return next(lines);
    },
  };
}
