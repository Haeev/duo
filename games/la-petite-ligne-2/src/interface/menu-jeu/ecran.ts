/**
 * Menu du jeu (Échap, ADR 0025 partie A, interface.md section 16). Écran de l'interface comme les
 * autres, local à cette machine: il ne fige pas la partie (la simulation tourne), il retient
 * seulement les entrées de déplacement du joueur local tant qu'il est ouvert (`capturing()`).
 * Les boutons appellent la plateforme: Pause (commune), Réglages et touches (cette machine),
 * Quitter la partie (confirmation dessinée par Duo). Les libellés de touches viennent du manifeste.
 */
import type { PlatformMenu } from '@duo/sdk';
import { el, onPointerHover } from '../dom';
import { createKeyReader, type KeysOf } from '../touches';
import { GAME_MENU_TEXTS as T } from './textes';
import './menu-jeu.css';

export type GameMenuAction = 'resume' | 'pause' | 'settings' | 'leave';

const ORDER: readonly GameMenuAction[] = ['resume', 'pause', 'settings', 'leave'];

export type GameMenuPlatform = Pick<PlatformMenu, 'requestPause' | 'openSettings' | 'leave'>;

export interface GameMenu {
  isOpen(): boolean;
  open(now: number): void;
  close(): void;
  /** Vrai si la touche a servi (le menu est modal: il ne lit que ses touches). */
  key(code: string, now: number): boolean;
  dispose(): void;
}

export function createGameMenu(
  root: HTMLElement,
  platform: GameMenuPlatform,
  keyLabel: (code: string) => string,
  openGuardMs: number,
  keysOf?: KeysOf,
  onCue?: (cue: string) => void,
): GameMenu {
  const pad = createKeyReader(keysOf, keyLabel);
  const layer = el('div', { class: 'lpl-gmenu-layer' });
  layer.hidden = true;
  root.append(layer);
  layer.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
  });

  let open = false;
  let openedAt = 0;

  function close(): void {
    if (!open) return;
    open = false;
    layer.hidden = true;
    // Le focus retourne au jeu: plus aucun bouton ne garde Entrée ou Espace.
    const active = document.activeElement;
    if (active instanceof HTMLElement && layer.contains(active)) active.blur();
    onCue?.('carnet-ferme');
  }

  function choose(action: GameMenuAction): void {
    if (!open) return;
    if (action === 'resume') close();
    else if (action === 'pause') {
      close();
      platform.requestPause();
    } else if (action === 'settings') {
      close();
      platform.openSettings();
    } else platform.leave();
  }

  const buttons = ORDER.map((action) => {
    const text = T.entries[action];
    const button = el(
      'button',
      {
        type: 'button',
        class: `lpl-gmenu-entry lpl-gmenu-entry--${action}`,
        'data-action': action,
      },
      [text.label, text.help === null ? null : el('small', { text: text.help })],
    );
    onPointerHover(button, () => {
      button.focus();
    });
    button.addEventListener('click', () => {
      choose(action);
    });
    return button;
  });
  const keyChip = (label: string): HTMLElement => el('span', { class: 'key', text: label });
  layer.append(
    el('div', { class: 'lpl-gmenu', role: 'dialog', 'aria-modal': 'true', 'aria-label': T.title }, [
      el('h2', { class: 'lpl-gmenu-title', text: T.title }),
      el(
        'ul',
        {},
        buttons.map((b) => el('li', {}, [b])),
      ),
      el('p', { class: 'lpl-gmenu-help' }, [
        el('span', {}, [keyChip('↑'), keyChip('↓'), T.keys.choose]),
        el('span', {}, [keyChip(pad.label('confirm')), T.keys.validate]),
        el('span', {}, [keyChip(T.keys.escape), T.keys.close]),
      ]),
    ]),
  );

  function focusAt(index: number): void {
    buttons[(index + buttons.length) % buttons.length]?.focus();
  }

  function current(): number {
    return Math.max(
      0,
      buttons.findIndex((b) => b === document.activeElement),
    );
  }

  return {
    isOpen: () => open,
    open(now) {
      if (open) return;
      open = true;
      openedAt = now;
      layer.hidden = false;
      focusAt(0);
      onCue?.('carnet-ouvre');
    },
    close,
    key(code, now) {
      if (!open) return false;
      if (code === 'ArrowDown' || pad.is('down', code)) focusAt(current() + 1);
      else if (code === 'ArrowUp' || pad.is('up', code)) focusAt(current() - 1);
      else if (pad.is('back', code)) close();
      else if (code === 'Enter' || pad.is('confirm', code) || pad.is('act', code)) {
        // Anti-double-appui: la touche qui a ouvert ne valide pas aussitôt.
        const action = now - openedAt >= openGuardMs ? ORDER[current()] : undefined;
        if (action !== undefined) choose(action);
      } else return false;
      return true;
    },
    dispose() {
      layer.remove();
    },
  };
}
