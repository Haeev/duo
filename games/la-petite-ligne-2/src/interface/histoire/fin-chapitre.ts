/**
 * L'écran de fin de chapitre (`page-de-fin.ts`) est un lot à part, comme l'écran du service: il se
 * charge à la première scène jouée, bien avant la fin d'un chapitre, ou à la fin elle-même quand
 * la partie s'ouvre dessus.
 */
import type { Content } from '../../donnees/charger';
import type { Intent } from '../../simulation/noyau/entrees';
import { chapterEndModel } from './modele';
import type { ChapterEndScreen } from './page-de-fin';

export function createChapterEnd(
  root: HTMLElement,
  content: Content,
  send: (intent: Intent) => void,
  keyLabel: (code: string) => string,
  onContinue: () => void,
): ChapterEndScreen {
  let screen: ChapterEndScreen | null = null;
  let loading = false;
  let disposed = false;

  async function load(): Promise<void> {
    loading = true;
    const { createChapterEndPage } = await import('./ecrans');
    if (disposed) return;
    screen = createChapterEndPage(
      root,
      (world, me) => chapterEndModel(world, content, me),
      send,
      keyLabel,
      onContinue,
    );
  }

  return {
    frame(world, me, now) {
      if (screen !== null) {
        screen.frame(world, me, now);
        return;
      }
      const story = world.common.story;
      const near = (story?.scene ?? null) !== null || story?.ending !== undefined;
      if (near && !loading) void load();
    },
    isOpen: () => screen?.isOpen() ?? false,
    key: (code, now) => screen?.key(code, now) ?? false,
    onEvent: (event, now) => screen?.onEvent(event, now),
    dispose() {
      disposed = true;
      screen?.dispose();
    },
  };
}
