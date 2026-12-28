/**
 * Écran de la basse-cour (interface.md 5.5, maquette `maquettes/basse-cour.html`): l'abri vu en
 * coupe, trois zones de gauche à droite (la mangeoire et ses jours de réserve, les bêtes, le nid
 * et ses œufs), une carte par bête (nom, cœurs, « a pondu », « ?? »), un seul geste par zone.
 * Q et D (ou les flèches) passent d'une zone à l'autre, puis à la place libre (acheter), Espace
 * fait le geste, R renomme la bête qui a le focus, Retour sort.
 *
 * PROVISOIRE: la scène est dessinée en 2D (SVG), d'après l'état; elle deviendra la vue 3D du
 * poulailler (caméra de menu, interface.md 5.5). Pastilles, bulle et cartes resteront.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld } from '../../etat/monde';
import type { Content } from '../../donnees/charger';
import { ANIMAL_NAME_MAX } from '../../simulation/elevage/intentions';
import type { Intent } from '../../simulation/noyau/entrees';
import type { GameEvent } from '../../simulation/noyau/evenements';
import { boardMarkup, namingAt } from './gabarit';
import {
  coopModel,
  createPurchase,
  renameDraft,
  stopIndex,
  type CoopFocus,
  type CoopModel,
} from './modele';
import { COOP_TUNING } from './reglages';
import { COOP_TEXTS } from './textes';
import { isBack, MENU_ESCAPE, type KeysOf } from '../touches';
import './basse-cour.css';

export interface CoopScreenView {
  readonly content: Content;
  world(): ReadonlyWorld | null;
  localIndex(): PlayerIndex | null;
}

export interface CoopScreen {
  onEvent(event: GameEvent): void;
  isOpen(): boolean;
  frame(dtMs: number): void;
  dispose(): void;
}

const NAV: Readonly<Record<string, number>> = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1 };

export function createCoopScreen(
  layer: HTMLElement,
  view: CoopScreenView,
  send: (intent: Intent) => void,
  keyLabel: (code: string) => string,
  keyTarget: Pick<Window, 'addEventListener' | 'removeEventListener'>,
  openGuardMs = 250,
  keysOf?: KeysOf,
): CoopScreen {
  const root = document.createElement('div');
  root.className = 'lpl-coop';
  root.hidden = true;
  // Le tableau se réécrit d'un bloc; la saisie vit à côté et garde son texte et son curseur.
  const board = document.createElement('div');
  const overlay = document.createElement('div');
  overlay.className = 'lpl-coop-stage still';
  const naming = document.createElement('label');
  naming.className = 'lpl-coop-rename';
  naming.hidden = true;
  const title = document.createElement('span');
  title.textContent = COOP_TEXTS.naming.label;
  const input = document.createElement('input');
  input.type = 'text';
  input.maxLength = ANIMAL_NAME_MAX;
  input.autocomplete = 'off';
  input.spellcheck = false;
  const complaint = document.createElement('small');
  complaint.setAttribute('role', 'alert');
  naming.append(title, input, complaint);
  overlay.append(naming);
  root.append(board, overlay);
  layer.append(root);

  let target: string | null = null;
  let focus: CoopFocus = { kind: 'feeder' };
  let now = 0;
  /** Avant cette heure, ni geste ni sortie: l'appui qui a ouvert l'écran ou fini la saisie. */
  let quietUntil = 0;
  /** Bête en train d'être renommée. */
  let renaming: number | null = null;
  /** Dernier geste: cœur qui monte, picorage, œufs qui volent (rejoué par la classe). */
  let flash: { kind: 'pet' | 'fill' | 'collect' | 'refused'; at: number } | null = null;
  let lastHtml = '';
  const purchase = createPurchase(COOP_TUNING.buyWaitMs);

  function look(): { content: Content; world: ReadonlyWorld } | null {
    const world = view.world();
    return world === null ? null : { content: view.content, world };
  }

  function model(): CoopModel | null {
    const seen = look();
    const me = view.localIndex();
    if (target === null || seen === null || me === null) return null;
    const first = coopModel(seen, me, target, 0);
    if (first === null) return null;
    // La bête achetée prend le focus, sauf si le joueur est déjà passé à autre chose.
    const arrived = purchase.arrival(first.view);
    if (arrived !== null && focus.kind === 'free') focus = arrived;
    return coopModel(seen, me, target, stopIndex(first.view, focus));
  }

  function render(): void {
    const m = target === null ? null : model();
    root.hidden = m === null;
    if (m === null) {
      stopNaming();
      lastHtml = '';
      return;
    }
    if (renaming !== null && !m.view.animals.some((one) => one.id === renaming)) stopNaming();
    const html = boardMarkup(m, {
      key: keyLabel,
      back: keysOf?.('back')[0] ?? 'Backspace',
      flash: flash !== null && now - flash.at < COOP_TUNING.flashMs ? flash.kind : null,
      buying: purchase.waiting(now),
      naming: renaming !== null,
    });
    if (html !== lastHtml) {
      board.innerHTML = html;
      lastHtml = html;
    }
    const at = renaming === null ? null : namingAt(m);
    if (at !== null) Object.assign(naming.style, at);
  }

  function startNaming(m: CoopModel): void {
    const animal = m.view.animals.find(
      (one) => m.focus.kind === 'animal' && one.id === m.focus.animal,
    );
    if (animal === undefined) return;
    renaming = animal.id;
    input.value = animal.name;
    complaint.textContent = '';
    naming.hidden = false;
    input.focus();
    input.select();
  }

  function stopNaming(): void {
    if (renaming === null) return;
    renaming = null;
    naming.hidden = true;
    input.blur();
    quietUntil = now + COOP_TUNING.afterRenameMs;
  }

  function submitName(): void {
    const seen = look();
    if (seen === null || target === null || renaming === null) return;
    const draft = renameDraft(seen, target, renaming, input.value);
    if (draft.kind === 'refused') {
      complaint.textContent = COOP_TEXTS.refusals[draft.reason] ?? '';
      return;
    }
    if (draft.kind === 'send') send(draft.intent);
    stopNaming();
  }

  function close(): void {
    stopNaming();
    target = null;
    flash = null;
    purchase.reset();
    render();
  }

  function buy(m: CoopModel, shelter: string): void {
    const intent = purchase.press(m, shelter, now);
    if (intent !== null) send(intent);
  }

  function act(): void {
    const m = model();
    if (m === null || target === null) return;
    if (m.refusal !== null) {
      flash = { kind: 'refused', at: now };
      return;
    }
    if (m.focus.kind === 'feeder') send({ type: 'shelter_fill', target });
    else if (m.focus.kind === 'nest') send({ type: 'shelter_collect', target });
    else if (m.focus.kind === 'animal')
      send({ type: 'animal_pet', target, animal: m.focus.animal });
    else buy(m, target);
  }

  /** Touches de la saisie: tout s'écrit, rien ne sort du champ (ni l'écran dessous, ni le jeu). */
  const onInputKey = (event: KeyboardEvent): void => {
    event.stopPropagation();
    if (event.isComposing) return;
    const leave =
      event.code === MENU_ESCAPE ||
      (event.code === 'Backspace' && input.value === '' && !event.repeat);
    if (leave) stopNaming();
    else if (event.code === 'Enter' || event.code === 'NumpadEnter') {
      if (!event.repeat) submitName();
    } else return;
    event.preventDefault();
    render();
  };
  input.addEventListener('keydown', onInputKey);
  input.addEventListener('input', () => {
    complaint.textContent = '';
  });
  // Un clic à côté ne vole pas le clavier à la saisie.
  root.addEventListener('mousedown', (event) => {
    if (renaming !== null && event.target !== input) event.preventDefault();
  });

  const onDown = (raw: Event): void => {
    if (!(raw instanceof KeyboardEvent) || target === null) return;
    if (renaming !== null) {
      // Échap rendue par la plateforme, ou touche arrivée hors du champ: elle reste à la saisie.
      if (raw.code === MENU_ESCAPE) stopNaming();
      else input.focus();
      raw.stopImmediatePropagation();
      render();
      return;
    }
    const step = NAV[raw.code];
    if (step !== undefined) {
      const m = model();
      if (m !== null) focus = m.stops[m.index + step] ?? m.focus;
    } else if (raw.code === 'Space' || raw.code === 'Enter') {
      if (!raw.repeat && now >= quietUntil) act();
    } else if (isBack(raw.code, keysOf)) {
      if (raw.code === MENU_ESCAPE || now >= quietUntil) close();
    } else if (raw.code === COOP_TUNING.renameKey && !raw.ctrlKey && !raw.metaKey && !raw.altKey) {
      const m = raw.repeat ? null : model();
      if (m !== null) startNaming(m);
    } else return;
    raw.preventDefault();
    raw.stopImmediatePropagation();
    render();
  };
  keyTarget.addEventListener('keydown', onDown);

  return {
    onEvent(event) {
      const me = view.localIndex();
      if (me === null) return;
      if (target !== null) purchase.onEvent(event, me, target);
      if (event.type === 'shelter_opened') {
        if (event.player !== me) return;
        target = event.target;
        focus = { kind: 'feeder' };
        purchase.reset();
        quietUntil = now + openGuardMs;
      } else if (target === null || !('target' in event) || event.target !== target) return;
      else if (event.type === 'shelter_filled') flash = { kind: 'fill', at: now };
      else if (event.type === 'shelter_collected') flash = { kind: 'collect', at: now };
      else if (event.type === 'animal_petted') flash = { kind: 'pet', at: now };
      else if (event.type === 'refused' && event.player === me)
        flash = { kind: 'refused', at: now };
    },
    isOpen() {
      return target !== null;
    },
    frame(dtMs) {
      now += dtMs;
      render();
    },
    dispose() {
      keyTarget.removeEventListener('keydown', onDown);
      root.remove();
    },
  };
}
