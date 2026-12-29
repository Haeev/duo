/**
 * Les annonces brèves de l'histoire (congé, dernier appel d'une scène rangée, scène abandonnée):
 * une seule case à l'écran, donc une file. Chacune a son temps de lecture entier: ce qui la cache
 * (un écran ouvert, une réplique) l'arrête, et elle reprend ensuite.
 */

export interface Notice {
  /** Son texte maintenant (`late`: elle a attendu); `null` ou vide: elle ne vaut plus rien. */
  readonly text: (late: boolean) => string | null;
  readonly ms: number;
  /** Doit-elle attendre en ce moment ? */
  readonly held: () => boolean;
}

export interface Notices {
  push(notice: Notice, now: number): void;
  empty(): boolean;
  /** À chaque image: le texte à montrer, `null`: rien. */
  frame(now: number): string | null;
}

export function createNotices(): Notices {
  const queue: { readonly notice: Notice; readonly at: number }[] = [];
  /** Temps déjà lu (ms) de la première, `null`: pas encore montrée. */
  let seen: number | null = null;
  let visible = false;
  let last = 0;
  let text = '';

  return {
    push(notice, now) {
      queue.push({ notice, at: now });
    },
    empty: () => queue.length === 0,
    frame(now) {
      if (visible && seen !== null) seen += now - last;
      last = now;
      for (let first = queue[0]; first !== undefined; first = queue[0]) {
        const { notice, at } = first;
        if (seen === null || seen < notice.ms) {
          if (notice.held()) {
            visible = false;
            return null;
          }
          // Le texte se fige à l'écran, et se relit après une attente: le train a pu partir.
          if (!visible || seen === null) text = notice.text(seen !== null || now > at) ?? '';
          if (text !== '') {
            seen ??= 0;
            visible = true;
            return text;
          }
        }
        queue.shift();
        seen = null;
        visible = false;
      }
      return null;
    },
  };
}
