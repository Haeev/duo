/**
 * Onglet Enquête: le Tableau des dossiers d'archives du lieu courant (`simulation/rapprochements/`),
 * une page par dossier, le plus récent d'abord. Le signet ne paraît qu'au premier dossier entamé.
 */
import type { Content } from '../../donnees/charger';
import type { ReadonlyWorld } from '../../etat/monde';
import { boardPages } from '../../simulation/rapprochements/lecture';
import { el } from '../dom';
import { boardPageHtml } from '../rapprochements/tableau';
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
      const nodes = pages.map((page) => {
        const node = el('div', { class: 'enquete' });
        node.innerHTML = boardPageHtml(page);
        return node;
      });
      return {
        left: nodes.slice(first, first + 1),
        right: nodes.filter((_, i) => i !== first),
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
