/**
 * Ce joueur a-t-il ce dossier sous les yeux ? Chez l'invité, l'état d'un dossier conclu (il n'y est
 * plus) arrive avant ses événements: sans cette mémoire, l'écran se fermerait sans la dernière carte
 * ni la conclusion. Pur, un par machine.
 */

/** On attend encore les événements d'un dossier qui vient de quitter l'écran (s). */
export const LATE_S = 3;

export interface ReadingMemory {
  /** À chaque image: le dossier sous les yeux, `null`: aucun. */
  see(id: string | null, dt: number): void;
  reads(id: string): boolean;
}

export function createReadingMemory(): ReadingMemory {
  let last: { readonly id: string; away: number } | null = null;
  return {
    see(id, dt) {
      if (id !== null) last = { id, away: 0 };
      else if (last !== null) last.away += dt;
    },
    reads: (id) => last?.id === id && last.away < LATE_S,
  };
}
