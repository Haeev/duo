/** L'écran d'un joueur: la pièce, et les seuls mots de la fiche. Le même code pour les deux. */
import type { CableView } from '../../simulation/cable/lecture';
import { TEXTS } from '../../simulation/cable/textes';
import { drawRoom } from './piece';

export interface KeyNames {
  readonly hold: string;
  readonly pull: string;
}

export interface CableScreen {
  show(view: CableView, clock: number): void;
}

export function createScreen(root: HTMLElement, keys: KeyNames): CableScreen {
  const add = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    name: string,
    parent: HTMLElement = root,
  ): HTMLElementTagNameMap[K] => {
    const node = document.createElement(tag);
    node.className = name;
    parent.append(node);
    return node;
  };
  const canvas = add('canvas', 'piece');
  const feel = add('div', 'ressenti');
  const gauge = add('div', 'jauge');
  const load = add('div', 'charge', gauge);
  const actions = add('div', 'gestes');
  const horn = add('div', 'bandeau');

  const write = (node: HTMLElement, text: string | null): void => {
    if (node.textContent !== (text ?? '')) node.textContent = text ?? '';
    node.classList.toggle('vide', text === null);
  };
  /** Une ligne par geste possible: la touche, le mot, et l'avancée si on la maintient. */
  const action = (key: string, text: string, progress: number): HTMLElement => {
    const node = document.createElement('div');
    node.className = 'geste';
    const cap = document.createElement('kbd');
    cap.textContent = key;
    const bar = document.createElement('i');
    bar.style.width = `${String(100 * progress)}%`;
    node.append(cap, text, bar);
    return node;
  };

  return {
    show(view, clock) {
      drawRoom(canvas, view, clock);
      write(feel, view.feel);
      write(horn, view.horn);
      const tension = view.hand?.tension ?? 0;
      gauge.classList.toggle('vide', tension < 0.01);
      load.style.height = `${String(100 * tension)}%`;
      const lines: HTMLElement[] = [];
      if (view.offer !== null)
        lines.push(
          action(
            `${keys.hold} (maintenir)`,
            view.offer.task === 'poignee' ? TEXTS.take : TEXTS.place,
            view.offer.progress,
          ),
        );
      if (view.choice?.pull === true)
        lines.push(action(keys.pull, TEXTS.pull, view.choice.pressed ? 1 : 0));
      if (view.choice?.release === true)
        lines.push(action(`${keys.hold} (relâcher)`, TEXTS.release, 0));
      actions.replaceChildren(...lines);
      root.classList.toggle('fini', view.over);
    },
  };
}
