/**
 * L'écran de fin de chapitre (`page-de-fin.ts`) est dans un lot à part (`charge.ts`): il se
 * charge à la première scène jouée, bien avant la fin d'un chapitre, ou à la fin elle-même quand
 * la partie s'ouvre dessus.
 */
import type { Content } from '../../donnees/charger';
import type { Intent } from '../../simulation/noyau/entrees';
import { screensLot, type ScreensLot } from './charge';
import { chapterEndModel } from './modele';
import type { ChapterEndScreen } from './page-de-fin';

export function createChapterEnd(
  root: HTMLElement,
  content: Content,
  send: (intent: Intent) => void,
  keyLabel: (code: string) => string,
  onContinue: () => void,
  lot: ScreensLot = screensLot,
): ChapterEndScreen {
  let screen: ChapterEndScreen | null = null;

  return {
    frame(world, me, now) {
      if (screen === null) {
        const story = world.common.story;
        if ((story?.scene ?? null) === null && story?.ending === undefined) return;
        lot.load();
        screen =
          lot
            .get()
            ?.createChapterEndPage(
              root,
              (w, player) => chapterEndModel(w, content, player),
              send,
              keyLabel,
              onContinue,
            ) ?? null;
      }
      screen?.frame(world, me, now);
    },
    isOpen: () => screen?.isOpen() ?? false,
    key: (code, now) => screen?.key(code, now) ?? false,
    onEvent: (event, now) => screen?.onEvent(event, now),
    dispose() {
      screen?.dispose();
    },
  };
}
