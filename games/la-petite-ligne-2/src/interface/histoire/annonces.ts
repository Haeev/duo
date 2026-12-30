/**
 * Les annonces brèves de l'histoire (congé, dernier appel d'une scène rangée, scène abandonnée):
 * une seule case à l'écran, donc une file. Chacune a son temps de lecture entier: ce qui la cache
 * (un écran ouvert, une réplique) l'arrête, et elle reprend ensuite. Une annonce retenue laisse passer
 * les suivantes.
 */

export interface Notice {
  /** Son texte maintenant (`late`: elle a attendu); `null` ou vide: elle ne vaut plus rien. */
  readonly text: (late: boolean) => string | null;
  readonly ms: number;
  /** Doit-elle attendre en ce moment ? */
  readonly held: () => boolean;
  /** Ce qui la distingue des autres (`waits`). */
  readonly key?: string;
  /** Elle vient de paraître à l'écran. */
  readonly onShown?: () => void;
}

export interface Notices {
  push(notice: Notice, now: number): void;
  empty(): boolean;
  /** Une annonce de cette clé est-elle dans la file ? */
  waits(key: string): boolean;
  /** À chaque image: le texte à montrer, `null`: rien. */
  frame(now: number): string | null;
}

interface Waiting {
  readonly notice: Notice;
  readonly at: number;
  /** Temps déjà lu (ms). */
  seen: number;
}

export function createNotices(): Notices {
  const queue: Waiting[] = [];
  /** Celle qui est à l'écran, et son texte. */
  let shown: Waiting | null = null;
  let text = '';
  let last = 0;

  function drop(item: Waiting): void {
    queue.splice(queue.indexOf(item), 1);
    if (shown === item) shown = null;
  }

  return {
    push(notice, now) {
      queue.push({ notice, at: now, seen: 0 });
    },
    empty: () => queue.length === 0,
    waits: (key) => queue.some((item) => item.notice.key === key),
    frame(now) {
      if (shown !== null) {
        shown.seen += now - last;
        if (shown.seen >= shown.notice.ms) drop(shown);
        else if (shown.notice.held()) shown = null;
      }
      last = now;
      if (shown !== null) return text;
      // La première qui peut se lire: une annonce retenue ne bloque pas les suivantes.
      for (const item of [...queue]) {
        if (item.notice.held()) continue;
        // Le texte se fige à l'écran, et se relit après une attente: le train a pu partir.
        text = item.notice.text(item.seen > 0 || now > item.at) ?? '';
        if (text === '') {
          drop(item);
          continue;
        }
        shown = item;
        item.notice.onShown?.();
        return text;
      }
      return null;
    },
  };
}
