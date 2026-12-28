/**
 * Onglet Enquête: le Tableau des dossiers d'archives du lieu courant (`simulation/rapprochements/`),
 * une page par dossier, le plus récent d'abord. Le signet ne paraît qu'au premier dossier entamé.
 */
import type { Content } from '../../donnees/charger';
import type { ReadonlyWorld } from '../../etat/monde';
import { boardPages } from '../../simulation/rapprochements/lecture';
import { el } from '../dom';
import { boardPageHtml, conclusionHtml } from '../rapprochements/tableau';
import type { Tab } from './onglet';

export function hasBoard(content: Content, world: ReadonlyWorld): boolean {
  return boardPages({ content, world }).length > 0;
}

export function createBoardTab(content: Content): Tab {
  return {
    render(world) {
      const pages = boardPages({ content, world });
      // Le dossier en cours à gauche, sinon le dernier conclu; les autres en face.
      const open = pages.findIndex((p) => !p.closed);
      const first = open >= 0 ? open : pages.length - 1;
      const page = pages[first];
      const node = (html: string): HTMLElement => {
        const box = el('div', { class: 'enquete' });
        box.innerHTML = html;
        return box;
      };
      if (page === undefined) return { left: [], right: [], full: false };
      const end = conclusionHtml(page);
      const others = pages.filter((p) => p !== page).map((p) => node(boardPageHtml(p)));
      return {
        left: [node(boardPageHtml(page, false))],
        right: end === '' ? others : [node(end), ...others],
        full: false,
      };
    },
    signature: (world) => JSON.stringify(boardPages({ content, world })),
    key: () => false,
    hints: () => [],
    closed() {
      // Rien à mémoriser: tout est dans l'état partagé.
    },
  };
}
