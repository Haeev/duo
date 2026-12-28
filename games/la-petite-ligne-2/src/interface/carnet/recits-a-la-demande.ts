/**
 * « Déjà raconté » et la ligne « Étape franchie » sont un lot à part, hors du démarrage. Il se
 * charge après la première image, ou à l'ouverture du carnet. Un échec ne casse rien: le carnet se
 * passe du bouton « Relire », la ligne attend, et l'on réessaie un peu plus tard.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld } from '../../etat/monde';
import type { Intent } from '../../simulation/noyau/entrees';
import type { GameEvent } from '../../simulation/noyau/evenements';
import type { StepLine } from '../etape-franchie';
import type { TabDeps } from './onglet';
import type { StoryReader } from './recits';
import type * as Recits from './recits-lot';

type Lot = typeof Recits;
type StepDone = Extract<GameEvent, { type: 'quest_step_done' }>;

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
    counts: (world, local, quest) => ready()?.counts(world, local, quest) ?? { all: 0, missed: 0 },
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

export interface StepLines {
  onEvent(event: StepDone): void;
  /** Une image: la ligne à montrer maintenant, `null`: aucune. */
  frame(world: ReadonlyWorld, me: PlayerIndex): StepLine | null;
}

/**
 * Lignes « Étape franchie » en attente. Chez l'invité, l'événement arrive avant la progression qui
 * porte l'étape et qui a entendu quoi: la ligne attend cet état, et le lot qui sait l'écrire.
 */
export function createStepLines(content: Content, lot: StoryLot = storyLot): StepLines {
  const waiting: StepDone[] = [];
  return {
    onEvent(event) {
      waiting.push(event);
    },
    frame(world, me) {
      const { stepLine } = lot.get() ?? {};
      if (stepLine === undefined) {
        lot.load();
        return null;
      }
      const at = waiting.findIndex(
        (e) => world.progress.quests[e.quest]?.passed?.includes(e.step) === true,
      );
      const [event] = at < 0 ? [] : waiting.splice(at, 1);
      return event === undefined ? null : stepLine(world, content, me, event);
    },
  };
}
