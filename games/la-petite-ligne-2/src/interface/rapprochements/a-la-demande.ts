/**
 * L'écran des papiers (`index.ts`, ses polices et sa feuille) est un lot à part: il se charge en
 * entrant dans un lieu qui a des dossiers d'archives. Les événements reçus d'ici là sont rejoués.
 */
import { archivesAt } from '../../simulation/rapprochements/lecture';
import type { GameEvent } from '../../simulation/noyau/evenements';
import type { ArchiveScreen, ArchiveScreenOptions } from './index';

export function createArchiveScreenOnDemand(options: ArchiveScreenOptions): ArchiveScreen {
  let screen: ArchiveScreen | null = null;
  let loading = false;
  let disposed = false;
  const early: GameEvent[] = [];

  async function load(): Promise<void> {
    loading = true;
    const { createArchiveScreen } = await import('./index');
    if (disposed) return;
    screen = createArchiveScreen(options);
    for (const event of early.splice(0)) screen.onEvent(event);
  }

  return {
    frame(dtMs) {
      if (screen !== null) {
        screen.frame(dtMs);
        return;
      }
      const place = options.world()?.common.place;
      if (loading || place === undefined) return;
      if (Object.keys(archivesAt(options.content, place).cases).length > 0) void load();
    },
    onEvent(event) {
      if (screen !== null) screen.onEvent(event);
      else if (event.type.startsWith('archive_')) early.push(event);
    },
    isOpen: () => screen?.isOpen() ?? false,
    dispose() {
      disposed = true;
      screen?.dispose();
    },
  };
}
