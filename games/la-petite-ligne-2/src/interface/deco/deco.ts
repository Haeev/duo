/**
 * Mode déco (maquette 4.1, `docs/jeux/jeu-1/refonte/maquettes/mode-deco/mode-deco.md`): la vraie
 * pièce au rendu du jeu, caméra au-dessus et penchée (`rendu/deco/`), les vrais meubles saisis à
 * la souris (clic puis clic, ou glisser), le meuble tenu qui suit le curseur aimanté à la grille de
 * pose, tourné à la molette ou au clavier, posé, rangé dans l'inventaire de la maison, ressorti.
 * Les refus viennent des règles de pose des familles et se disent en clair. À deux, l'hôte fait
 * foi: un meuble tenu est verrouillé pour l'autre, qui voit son fantôme. Tout se fait aussi au
 * clavier seul.
 *
 * Cette couche HTML ne dessine que des étiquettes, la bulle et les panneaux: le fantôme, la grille
 * et les contours sont dans le rendu 3D (`DecoScene`), pour un coût de quelques pixels.
 */
import type { GameAction } from '../../actions';
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { HousingDef } from '../../donnees/schemas/logement';
import type { Hold } from '../../etat/logement';
import type { ReadonlyWorld } from '../../etat/monde';
import type { DecoMark } from '../../rendu/deco/geometrie';
import { DECO_VIEW } from '../../rendu/deco/reglages';
import { DECOR_MANIFEST } from '../../rendu/lieu/decors-manifeste';
import { housingAt } from '../../simulation/logement/etat';
import {
  autoFacing,
  boxOf,
  housingPart,
  placementVerdict,
  propsOnTop,
  snapCandidate,
  type Box,
  type Candidate,
  type PlacementVerdict,
  type Rect,
} from '../../simulation/logement/pose';
import { HOUSING_TUNING } from '../../simulation/logement/reglages';
import type { Intent } from '../../simulation/noyau/entrees';
import type { GameEvent } from '../../simulation/noyau/evenements';
import {
  catchUpHand,
  frameRooms,
  groundPoint,
  pickAlong,
  pickHeights,
  refusalBubble,
  screenAxis,
  stockInTab,
  stockTabs,
  type Pickable,
  type Ray,
} from './modele';
import { itemThumb, thumbUrl } from '../pictos';
import { decoPicto } from './pictos';
import { DECO_UI } from './reglages';
import { DECO_TEXTS } from './textes';
import { isBack } from '../touches';
import './deco.css';

/** Ce que le mode déco demande au rendu 3D (`GameRenderer`), `null` sans rendu (démonstration). */
export interface DecoRenderPort {
  setDeco(scene: DecoSceneOut | null): void;
  pointerRay(clientX: number, clientY: number): Ray | null;
  projectToScreen(x: number, y: number, height?: number): { x: number; y: number } | null;
  cameraYaw(): number;
}

/** La scène du mode déco telle que le rendu la lit (`DecoScene` de `rendu/moteur.ts`). */
export interface DecoSceneOut {
  focus: { x: number; y: number };
  width: number;
  ghost: Hold | null;
  grid: { x: number; y: number } | null;
  marks: readonly DecoMark[];
  hover: string | null;
  clip: Box | null;
}

export interface DecoOptions {
  readonly layer: HTMLElement;
  readonly content: Content;
  readonly world: () => ReadonlyWorld | null;
  readonly localIndex: () => PlayerIndex | null;
  readonly send: (intent: Intent) => void;
  readonly keyLabel: (code: string) => string;
  /** Touches d'une action du manifeste (`duo.input.keysOf`); absentes: celles du manifeste livré. */
  readonly keysOf?: (action: GameAction) => readonly string[];
  readonly render?: DecoRenderPort | null;
  /** Mémoire de la machine (carte d'accueil déjà vue); absente: montrée à chaque ouverture. */
  readonly storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
}

export interface DecoMode {
  open(housing: string): void;
  close(): void;
  isOpen(): boolean;
  /** Une touche; `repeat`: répétition d'une touche tenue (seules les flèches répètent). */
  key(event: {
    readonly code: string;
    readonly shiftKey?: boolean;
    readonly repeat?: boolean;
  }): boolean;
  /** Un événement de la simulation; vrai s'il est dit ici (le HUD n'a pas à le redire). */
  onEvent(event: GameEvent, me: PlayerIndex): boolean;
  frame(): void;
  dispose(): void;
}

/** Touches du manifeste livré (`duo-game.json`), quand le SDK n'en donne pas. */
const DEFAULT_KEYS: Partial<Record<GameAction, readonly string[]>> = {
  act: ['Space'],
  confirm: ['Enter'],
  back: ['Backspace'],
  'slot-next': ['Tab'],
  'camera-left': ['KeyQ'],
  'camera-right': ['KeyE'],
  up: ['KeyW'],
  down: ['KeyS'],
  left: ['KeyA'],
  right: ['KeyD'],
  'deco-turn-left': ['KeyZ'],
  'deco-turn-right': ['KeyX'],
  'deco-store': ['Delete'],
  deco: ['KeyB'],
};

function fill(text: string, values: Readonly<Record<string, string>>): string {
  return text.replace(/\{(\w+)\}/g, (_m, k: string) => values[k] ?? '');
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${String(c.charCodeAt(0))};`);
}

const EMPTY_MARKS: readonly DecoMark[] = [];

export function createDecoMode(options: DecoOptions): DecoMode {
  const { content, send } = options;
  const keysOf = (action: GameAction): readonly string[] =>
    options.keysOf?.(action) ?? DEFAULT_KEYS[action] ?? [];
  const firstKey = (action: GameAction): string => options.keyLabel(keysOf(action)[0] ?? '');
  const root = document.createElement('div');
  root.className = 'lpl-deco';
  root.hidden = true;
  root.innerHTML = `
    <div class="lpl-deco__pointer"></div>
    <header class="lpl-deco__banner">${decoPicto('house')}<div><b></b><span class="lpl-deco__comfort"></span></div></header>
    <aside class="lpl-deco__stock" aria-label="${DECO_TEXTS.stock}">
      <div class="lpl-deco__stock-head"><h2>${DECO_TEXTS.stock}</h2><span class="lpl-deco__count"></span></div>
      <div class="lpl-deco__tabs" role="tablist" aria-label="${DECO_TEXTS.tabsLabel}" hidden></div>
      <p class="lpl-deco__tabhint" hidden></p>
      <div class="lpl-deco__tiles" role="listbox" aria-label="${DECO_TEXTS.stock}"></div>
      <p class="lpl-deco__help"></p>
      <p class="lpl-deco__stowed" role="status" hidden></p>
    </aside>
    <div class="lpl-deco__top">
      <div class="lpl-deco__presence" hidden></div>
      <div class="lpl-deco__buttons">
        <button type="button" class="lpl-deco__btn" data-act="help" aria-label="${DECO_TEXTS.help}">${decoPicto('help')}</button>
        <button type="button" class="lpl-deco__btn" data-act="exit">${decoPicto('exit')}<span>${DECO_TEXTS.exit}</span><kbd class="lpl-deco__key"></kbd></button>
      </div>
    </div>
    <div class="lpl-deco__tag" hidden></div>
    <div class="lpl-deco__token" hidden></div>
    <div class="lpl-deco__bubble" role="status" hidden></div>
    <footer class="lpl-deco__hints"></footer>
    <div class="lpl-deco__welcome" role="dialog" aria-labelledby="lpl-deco-welcome" hidden></div>`;
  options.layer.append(root);
  function q<T extends Element>(sel: string, kind: new () => T): T {
    const el = root.querySelector(sel);
    if (!(el instanceof kind)) throw new Error(`mode déco: ${sel} absent`);
    return el;
  }
  const pointerLayer = q('.lpl-deco__pointer', HTMLDivElement);
  const stockEl = q('.lpl-deco__stock', HTMLElement);
  const tilesEl = q('.lpl-deco__tiles', HTMLDivElement);
  const tabsEl = q('.lpl-deco__tabs', HTMLDivElement);
  const tabHintEl = q('.lpl-deco__tabhint', HTMLParagraphElement);
  const countEl = q('.lpl-deco__count', HTMLSpanElement);
  const helpEl = q('.lpl-deco__help', HTMLParagraphElement);
  const stowedEl = q('.lpl-deco__stowed', HTMLParagraphElement);
  const comfortEl = q('.lpl-deco__comfort', HTMLSpanElement);
  const presenceEl = q('.lpl-deco__presence', HTMLDivElement);
  const tagEl = q('.lpl-deco__tag', HTMLDivElement);
  const tokenEl = q('.lpl-deco__token', HTMLDivElement);
  const bubbleEl = q('.lpl-deco__bubble', HTMLDivElement);
  const hintsEl = q('.lpl-deco__hints', HTMLElement);
  const welcomeEl = q('.lpl-deco__welcome', HTMLDivElement);
  q('.lpl-deco__banner b', HTMLElement).textContent = DECO_TEXTS.title;
  q('.lpl-deco__btn[data-act=exit] kbd', HTMLElement).textContent = firstKey('back');
  helpEl.textContent = DECO_TEXTS.stockHelp;

  let housingId: string | null = null;
  /** Meuble que je tiens, à la place voulue (en avance sur l'état reçu de l'hôte). */
  let local: Hold | null = null;
  /** Saisie envoyée, pas encore vue dans l'état: date limite (ms). */
  let pendingUntil = 0;
  let lastSent = 0;
  let sentKey = '';
  let stockIndex = 0;
  let stockKey = '';
  /** Onglet de l'inventaire (`all` ou un groupe de `DECO_UI.tabs`), remis à « Tout » à l'ouverture. */
  let stockTab = 'all';
  /** Morceau du logement montré (fixé à l'ouverture) et lacet de la vue (quart de tour). */
  let zone: readonly Rect[] = [];
  let yaw = 0;
  let frameKey = '';
  const scene: DecoSceneOut = {
    focus: { x: 0, y: 0 },
    width: DECO_VIEW.minWidth,
    ghost: null,
    grid: null,
    marks: EMPTY_MARKS,
    hover: null,
    clip: null,
  };
  /** Pointeur: dernière position (px), bouton tenu, glisser commencé. */
  const pointer = { x: 0, y: 0, moved: false, inside: false };
  let press: { x: number; y: number; grabbed: boolean } | null = null;
  let dragging = false;
  let mouseHover: string | null = null;
  let keyFocus: string | null = null;
  /** Le dernier geste dit qui désigne: la souris ou le clavier. */
  let byKeyboard = false;
  /** Avis passager dans la bulle (refus de l'hôte, meuble verrouillé), jusqu'à la date (ms). */
  let note: { title: string; advice: string; kind: 'no' | 'lock'; until: number } | null = null;
  /** Verdict du fantôme, gardé tant que sa place et le lieu ne changent pas. */
  let verdictKey = '';
  let verdict: PlacementVerdict | null = null;
  /** Le meuble tel qu'il sera posé: tourné vers sa table si c'est un siège, sinon comme tenu. */
  let shownHold: Hold | null = null;
  /** Le joueur a tourné le meuble en main lui-même: la pose respecte son choix. */
  let handTurned = false;
  let marksKey = '';
  let lastBubble = '';
  let stowed: string[] = [];
  /** Après un geste qui lâche le meuble (annuler, ranger), l'état d'avant ne le remet pas en main. */
  let releasedUntil = 0;
  /** La main suit l'état de l'hôte (reprise après une saisie restée sans réponse): rien à lui renvoyer. */
  let following = false;

  function housing(): { def: HousingDef; world: ReadonlyWorld; me: PlayerIndex } | null {
    const world = options.world();
    const me = options.localIndex();
    const def =
      housingId === null
        ? undefined
        : content.places[world?.common.place ?? '']?.housings[housingId];
    if (world === null || me === null || def === undefined) return null;
    return { def, world, me };
  }

  function hstate(world: ReadonlyWorld, def: HousingDef) {
    return world.places[world.common.place]?.housing?.[def.id];
  }

  function placeState(world: ReadonlyWorld) {
    return world.places[world.common.place];
  }

  function stockTypes(world: ReadonlyWorld, def: HousingDef): [string, number][] {
    return Object.entries(hstate(world, def)?.stock ?? {}).sort(([a], [b]) => {
      const na = content.props[a]?.name ?? a;
      const nb = content.props[b]?.name ?? b;
      return na.localeCompare(nb, 'fr');
    });
  }

  /** L'inventaire tel que l'écran le montre: onglets présents, onglet actif, types sous cet onglet. */
  function stockView(
    world: ReadonlyWorld,
    def: HousingDef,
  ): { tabs: string[]; tab: string; shown: [string, number][] } {
    const all = stockTypes(world, def);
    const tabs = stockTabs(
      content,
      all.map(([t]) => t),
    );
    const tab = tabs.includes(stockTab) ? stockTab : 'all';
    return { tabs, tab, shown: tabs.length === 0 ? all : stockInTab(content, all, tab) };
  }

  /** Change d'onglet (`step`: précédent ou suivant, en boucle) ou saute à `id`. */
  function selectTab(id: string | number): void {
    const h = housing();
    if (h === null) return;
    const { tabs, tab } = stockView(h.world, h.def);
    if (tabs.length === 0) return;
    const i = tabs.indexOf(tab);
    stockTab = typeof id === 'string' ? id : (tabs[(i + id + tabs.length) % tabs.length] ?? 'all');
    stockIndex = 0;
    stockKey = '';
  }

  function inZone(b: Box): boolean {
    return zone.some(
      (r) =>
        b.x0 >= r.x - 1e-6 &&
        b.x1 <= r.x + r.w + 1e-6 &&
        b.y0 >= r.y - 1e-6 &&
        b.y1 <= r.y + r.h + 1e-6,
    );
  }

  /** Meubles des joueurs dans le morceau montré: ceux que l'on peut saisir. */
  function movable(world: ReadonlyWorld): { id: string; type: string; box: Box }[] {
    const out: { id: string; type: string; box: Box }[] = [];
    const held = housingId === null ? undefined : placeState(world)?.housing?.[housingId]?.held;
    for (const p of placeState(world)?.placed ?? []) {
      const def = content.props[p.type];
      if (def === undefined) continue;
      // Un meuble tenu se pointe là où on le voit: dans la main de celui qui le tient.
      const shown = held?.find((h) => h !== null && h.prop === p.id) ?? p;
      const box = boxOf(def, shown);
      if (inZone(box)) out.push({ id: p.id, type: p.type, box });
    }
    // Dans l'ordre de lecture de l'écran (haut en bas, gauche à droite), pour Tab.
    const down = screenAxis(yaw, 0, -1);
    const right = screenAxis(yaw, 1, 0);
    const rank = (b: Box): number => {
      const cx = (b.x0 + b.x1) / 2;
      const cy = (b.y0 + b.y1) / 2;
      return (cx * down.x + cy * down.y) * 1000 + (cx * right.x + cy * right.y);
    };
    return out.sort((a, b) => rank(a.box) - rank(b.box));
  }

  function myHold(): Hold | null {
    const h = housing();
    return h === null ? null : (hstate(h.world, h.def)?.held[h.me] ?? null);
  }

  function otherIndex(me: PlayerIndex): PlayerIndex {
    return me === 0 ? 1 : 0;
  }

  /**
   * Envoie la place du meuble en main, au plus tous les `dragSendMs` pendant un glissé; `frame`
   * renvoie la dernière place si elle n'est pas partie (le geste finit toujours chez l'hôte).
   */
  function sendMove(force: boolean): void {
    if (local === null || housingId === null) return;
    const now = performance.now();
    const key = `${String(local.x)},${String(local.y)},${String(local.rotation)}`;
    if (key === sentKey && !force) return;
    if (!force && now - lastSent < HOUSING_TUNING.dragSendMs) return;
    lastSent = now;
    sentKey = key;
    send({
      type: 'deco_move',
      housing: housingId,
      x: local.x,
      y: local.y,
      rotation: local.rotation,
    });
  }

  function setLocal(c: Candidate, prop: string | null): Hold {
    const at = snapCandidate(content, c);
    const held: Hold = { prop, type: at.type, x: at.x, y: at.y, rotation: at.rotation };
    local = held;
    following = false;
    return held;
  }

  function closeWelcome(): void {
    if (welcomeEl.hidden) return;
    welcomeEl.hidden = true;
    options.storage?.setItem(DECO_UI.welcomeKey, '1');
  }

  function showWelcome(): void {
    const k = (code: string): string =>
      `<kbd class="lpl-deco__key">${escapeHtml(options.keyLabel(code))}</kbd>`;
    const keys = {
      w: k(keysOf('deco-turn-left')[0] ?? ''),
      x: k(keysOf('deco-turn-right')[0] ?? ''),
      tab: k(keysOf('slot-next')[0] ?? ''),
      espace: k(keysOf('act')[0] ?? ''),
    };
    const w = DECO_TEXTS.welcome;
    welcomeEl.innerHTML = `<h2 id="lpl-deco-welcome">${w.title}</h2>
      <ul>
        <li>${decoPicto('hand')}<span>${w.take}</span></li>
        <li>${decoPicto('turn')}<span>${fill(w.turn, keys)}</span></li>
        <li>${decoPicto('store')}<span>${w.store}</span></li>
      </ul>
      <div class="lpl-deco__row"><span>${fill(w.keyboard, keys)}</span><button type="button" class="lpl-deco__btn lpl-deco__btn--primary" data-act="welcome">${k(keysOf('confirm')[0] ?? '')}<span>${w.ok}</span></button></div>`;
    welcomeEl.hidden = false;
  }

  function rotate(step: 1 | -1): void {
    if (local === null) return;
    closeWelcome();
    handTurned = true;
    setLocal(
      { ...local, rotation: ((local.rotation + step + 4) % 4) as 0 | 1 | 2 | 3 },
      local.prop,
    );
    sendMove(true);
  }

  function grab(id: string): boolean {
    const h = housing();
    if (h === null || housingId === null || local !== null) return false;
    closeWelcome();
    const p = placeState(h.world)?.placed.find((x) => x.id === id);
    if (p === undefined) return false;
    const other = otherIndex(h.me);
    if (hstate(h.world, h.def)?.held[other]?.prop === id) {
      const nom = h.world.players[other].name;
      note = {
        title: fill(DECO_TEXTS.heldBy, { nom }),
        advice: fill(DECO_TEXTS.heldByAdvice, { nom }),
        kind: 'lock',
        until: performance.now() + DECO_UI.noteMs,
      };
      return false;
    }
    send({ type: 'deco_grab', housing: housingId, prop: id });
    handTurned = false;
    local = { prop: id, type: p.type, x: p.x, y: p.y, rotation: p.rotation };
    following = false;
    releasedUntil = 0;
    pendingUntil = performance.now() + DECO_UI.pendingMs;
    keyFocus = id;
    return true;
  }

  /** Le point du sol au milieu de la partie libre de l'écran (où sort un meuble de l'inventaire). */
  function viewCentre(): { x: number; y: number } {
    const zoom = Number(options.layer.style.zoom) || 1;
    const pad = DECO_UI.framePadding;
    const left = DECO_UI.panelWidth * zoom;
    const px = left + (window.innerWidth - left - pad.right) / 2;
    const py = pad.top + (window.innerHeight - pad.top - pad.bottom) / 2;
    const ray = options.render?.pointerRay(px, py) ?? null;
    return (ray === null ? null : groundPoint(ray)) ?? scene.focus;
  }

  function take(type: string): void {
    if (housingId === null || local !== null || myHold() !== null) return;
    closeWelcome();
    const at = viewCentre();
    handTurned = false;
    const held = setLocal({ type, x: at.x, y: at.y, rotation: 0 }, null);
    send({ type: 'deco_take', housing: housingId, prop: type, x: held.x, y: held.y, rotation: 0 });
    releasedUntil = 0;
    pendingUntil = performance.now() + DECO_UI.pendingMs;
    pointer.moved = false;
  }

  function drop(): void {
    if (housingId === null || local === null) return;
    if (verdict !== null) {
      // Refusé: rien ne se pose, la bulle reste et le dit (elle tremble une fois).
      bubbleEl.classList.remove('is-shaking');
      // Relire la mise en page relance l'animation même si la classe était déjà là.
      bubbleEl.getBoundingClientRect();
      bubbleEl.classList.add('is-shaking');
      return;
    }
    sendMove(true);
    send({ type: 'deco_drop', housing: housingId });
    dragging = false;
  }

  function store(id: string | null): void {
    if (housingId === null) return;
    closeWelcome();
    const h = housing();
    if (id !== null && h !== null && hstate(h.world, h.def)?.held[otherIndex(h.me)]?.prop === id) {
      grab(id);
      return;
    }
    send({ type: 'deco_store', housing: housingId, prop: id });
    if (id === null || id === local?.prop) {
      local = null;
      releasedUntil = performance.now() + DECO_UI.pendingMs;
    }
    dragging = false;
  }

  function cancel(): void {
    if (housingId === null || local === null) return;
    send({ type: 'deco_cancel', housing: housingId });
    local = null;
    releasedUntil = performance.now() + DECO_UI.pendingMs;
    dragging = false;
  }

  // --- Souris ---

  const onPointerMove = (ev: MouseEvent): void => {
    pointer.x = ev.clientX;
    pointer.y = ev.clientY;
    pointer.moved = true;
    byKeyboard = false;
    if (press !== null && !dragging && local !== null) {
      if (Math.hypot(ev.clientX - press.x, ev.clientY - press.y) > DECO_UI.dragPixels) {
        dragging = true;
        stockEl.classList.add('is-target');
      }
    }
  };
  const onDown = (ev: MouseEvent): void => {
    if (housingId === null) return;
    ev.preventDefault();
    pointer.x = ev.clientX;
    pointer.y = ev.clientY;
    if (ev.button === 2) {
      if (local !== null) store(null);
      else if (mouseHover !== null) store(mouseHover);
      return;
    }
    if (ev.button !== 0) return;
    if (local !== null) {
      drop();
      return;
    }
    if (mouseHover !== null && grab(mouseHover))
      press = { x: ev.clientX, y: ev.clientY, grabbed: true };
  };
  const onUp = (ev: MouseEvent): void => {
    if (ev.button !== 0) return;
    const overStock = ev.target instanceof Node && stockEl.contains(ev.target);
    if (dragging && local !== null) {
      if (overStock) store(null);
      else drop();
    }
    dragging = false;
    press = null;
    stockEl.classList.remove('is-target');
  };
  const onWheel = (ev: WheelEvent): void => {
    if (housingId === null || local === null) return;
    ev.preventDefault();
    rotate(ev.deltaY < 0 ? -1 : 1);
  };
  const noMenu = (ev: Event): void => {
    ev.preventDefault();
  };
  pointerLayer.addEventListener('mousedown', onDown);
  pointerLayer.addEventListener('wheel', onWheel, { passive: false });
  root.addEventListener('contextmenu', noMenu);
  window.addEventListener('mousemove', onPointerMove);
  window.addEventListener('mouseup', onUp);
  // Pas de `mouseenter`: Chromium le rejoue sous une souris immobile (tests/survol.test.ts).
  pointerLayer.addEventListener('mousemove', () => {
    pointer.inside = true;
  });
  pointerLayer.addEventListener('mouseleave', () => {
    pointer.inside = false;
  });
  root.addEventListener('click', (ev) => {
    const target =
      ev.target instanceof Element
        ? ev.target.closest<HTMLElement>('[data-act],[data-prop],[data-tab]')
        : null;
    if (target?.dataset.tab !== undefined) {
      selectTab(target.dataset.tab);
      return;
    }
    if (target === null) {
      // Un clic sur le panneau, meuble en main: il y est rangé.
      if (local !== null && ev.target instanceof Node && stockEl.contains(ev.target) && !dragging)
        store(null);
      return;
    }
    const act = target.dataset.act;
    if (act === 'exit') mode.close();
    else if (act === 'help') showWelcome();
    else if (act === 'welcome') closeWelcome();
    else if (target.dataset.prop !== undefined) {
      if (local !== null) store(null);
      else take(target.dataset.prop);
    }
  });

  // --- Image ---

  function renderStock(world: ReadonlyWorld, def: HousingDef): void {
    const { tabs, tab, shown } = stockView(world, def);
    const types = shown;
    if (stockIndex >= types.length) stockIndex = Math.max(0, types.length - 1);
    const key = `${types.map(([t, n]) => `${t}:${String(n)}`).join(',')}|${String(stockIndex)}|${tab}|${tabs.join(',')}`;
    if (key === stockKey) return;
    stockKey = key;
    const total = stockTypes(world, def).reduce((sum, [, n]) => sum + n, 0);
    countEl.textContent = String(total);
    tabsEl.hidden = tabs.length === 0;
    tabHintEl.hidden = tabs.length === 0;
    tabsEl.innerHTML = tabs
      .map(
        (id) =>
          `<button type="button" role="tab" class="lpl-deco__tab" data-tab="${id}" aria-selected="${String(id === tab)}" tabindex="${id === tab ? '0' : '-1'}">${escapeHtml(DECO_TEXTS.tabs[id] ?? id)}</button>`,
      )
      .join('');
    if (tabs.length > 0) {
      const k = (action: GameAction): string =>
        `<kbd class="lpl-deco__key">${escapeHtml(firstKey(action))}</kbd>`;
      tabHintEl.innerHTML = fill(DECO_TEXTS.tabsHint, {
        maj: `<kbd class="lpl-deco__key">${DECO_TEXTS.keys.maj}</kbd>`,
        a: k('camera-left'),
        e: k('camera-right'),
      });
    }
    tilesEl.innerHTML =
      types.length === 0
        ? `<p class="lpl-deco__empty">${DECO_TEXTS.empty}</p>`
        : types
            .map(([type, n], i) => {
              const name = escapeHtml(content.props[type]?.name ?? type);
              // La vignette dessinée du meuble (celle du sac et du carnet); sans elle, son initiale.
              const picture =
                thumbUrl(type) === null
                  ? `<span class="lpl-deco__glyph" aria-hidden="true">${escapeHtml(name.slice(0, 1))}</span>`
                  : `<span class="lpl-deco__thumb" aria-hidden="true">${itemThumb(type, name)}</span>`;
              return `<button type="button" role="option" class="lpl-deco__tile" data-prop="${type}" aria-selected="${String(i === stockIndex)}">${picture}<span>${name}</span><b class="lpl-deco__nb">${String(n)}</b></button>`;
            })
            .join('');
  }

  function renderHints(holding: boolean): void {
    const k = (code: string): string =>
      `<kbd class="lpl-deco__key">${escapeHtml(options.keyLabel(code))}</kbd>`;
    const m = (label: string): string =>
      `<kbd class="lpl-deco__key lpl-deco__key--mouse">${label}</kbd>`;
    const values: Record<string, string> = {
      clic: m(DECO_TEXTS.keys.clic),
      clicDroit: m(DECO_TEXTS.keys.clicDroit),
      molette: m(DECO_TEXTS.keys.molette),
      tab: k(keysOf('slot-next')[0] ?? ''),
      a: k(keysOf('camera-left')[0] ?? ''),
      e: k(keysOf('camera-right')[0] ?? ''),
      w: k(keysOf('deco-turn-left')[0] ?? ''),
      x: k(keysOf('deco-turn-right')[0] ?? ''),
      suppr: k(keysOf('deco-store')[0] ?? ''),
      retour: k(keysOf('back')[0] ?? ''),
    };
    const rows = holding ? DECO_TEXTS.hints.holding : DECO_TEXTS.hints.idle;
    const html = rows
      .map(([keys, label]) => `<span>${fill(keys, values)} ${label}</span>`)
      .join('');
    if (hintsEl.innerHTML !== html) hintsEl.innerHTML = html;
  }

  function place(el: HTMLElement, x: number, y: number, centred = false): void {
    const zoom = Number(options.layer.style.zoom) || 1;
    const shift = centred ? ' translate(-50%, -100%)' : '';
    el.style.transform = `translate(${String(Math.round(x / zoom))}px, ${String(Math.round(y / zoom))}px)${shift}`;
  }

  /** Le dessus d'un meuble à l'écran (milieu de l'emprise, à hauteur de tête), pour son étiquette. */
  function topOf(b: Box): { x: number; y: number } | null {
    const s = options.render?.projectToScreen((b.x0 + b.x1) / 2, b.y0, DECO_UI.tagHeight) ?? null;
    return s === null ? null : { x: s.x, y: s.y };
  }

  /** Coin haut droit d'une emprise à l'écran (px de la fenêtre), pour y accrocher bulle et jeton. */
  function anchorOf(b: Box): { x: number; y: number } | null {
    const render = options.render;
    if (render === null || render === undefined) return null;
    let best: { x: number; y: number } | null = null;
    for (const [x, y] of [
      [b.x0, b.y0],
      [b.x1, b.y0],
      [b.x0, b.y1],
      [b.x1, b.y1],
    ] as const) {
      const s = render.projectToScreen(x, y, 0.9);
      if (s === null) continue;
      if (best === null || s.x - s.y > best.x - best.y) best = { x: s.x, y: s.y };
    }
    return best;
  }

  function updateFrame(def: HousingDef, world: ReadonlyWorld, me: PlayerIndex): void {
    if (zone.length === 0) {
      const { x, y } = world.players[me].body;
      zone = housingPart(def, hstate(world, def), x, y);
    }
    const zoom = Number(options.layer.style.zoom) || 1;
    const key = `${String(window.innerWidth)}x${String(window.innerHeight)}@${String(zoom)}`;
    if (key === frameKey || zone.length === 0) return;
    frameKey = key;
    scene.clip = {
      x0: Math.min(...zone.map((r) => r.x)),
      y0: Math.min(...zone.map((r) => r.y)),
      x1: Math.max(...zone.map((r) => r.x + r.w)),
      y1: Math.max(...zone.map((r) => r.y + r.h)),
    };
    const framed = frameRooms(
      zone,
      { width: window.innerWidth, height: window.innerHeight },
      yaw,
      (DECO_VIEW.pitchDeg * Math.PI) / 180,
      { margin: DECO_VIEW.margin, min: DECO_VIEW.minWidth, max: DECO_VIEW.maxWidth },
    );
    scene.focus.x = framed.x;
    scene.focus.y = framed.y;
    scene.width = framed.width;
  }

  function pickables(world: ReadonlyWorld): Pickable[] {
    return movable(world).flatMap((m) => {
      const def = content.props[m.type];
      if (def === undefined) return [];
      const h = DECOR_MANIFEST.models[def.model]?.size.h ?? null;
      return [{ id: m.id, box: m.box, ...pickHeights(def, h) }];
    });
  }

  function computeVerdict(
    world: ReadonlyWorld,
    def: HousingDef,
    hold: Hold,
  ): PlacementVerdict | null {
    const place = content.places[world.common.place];
    const state = placeState(world);
    if (place === undefined || state === undefined) {
      shownHold = hold;
      return { code: 'outside', blocker: null };
    }
    const key = `${hold.type},${String(hold.x)},${String(hold.y)},${String(hold.rotation)},${hold.prop ?? ''},${String(handTurned || hold.turned === true)}|${String(state.placed.length)},${String(state.nextPlacedId)}`;
    if (key === verdictKey) return verdict;
    verdictKey = key;
    const exclude = new Set<string>();
    if (hold.prop !== null) {
      exclude.add(hold.prop);
      const p = state.placed.find((x) => x.id === hold.prop);
      if (p !== undefined) for (const t of propsOnTop(content, state, p)) exclude.add(t.id);
    }
    const query = { content, place, state, world, housing: def, exclude };
    // Même règle que la pose chez l'hôte: le fantôme se montre déjà tourné vers la table.
    shownHold =
      handTurned || hold.turned === true
        ? hold
        : { ...hold, ...autoFacing({ ...query, candidate: hold }) };
    return placementVerdict({ ...query, candidate: shownHold });
  }

  function bubbleHtml(
    kind: 'ok' | 'no' | 'lock',
    title: string,
    advice: string,
    extra = '',
  ): string {
    const icon =
      kind === 'ok' ? decoPicto('ok') : kind === 'lock' ? decoPicto('lock') : decoPicto('no');
    return `<span class="lpl-deco__bubble-ic">${icon}</span><span class="lpl-deco__bubble-text"><b>${escapeHtml(title)}</b><span>${escapeHtml(advice)}</span>${extra}</span>`;
  }

  function draw(def: HousingDef, world: ReadonlyWorld, me: PlayerIndex): void {
    const hs = hstate(world, def);
    const state = placeState(world);
    const render = options.render ?? null;
    const now = performance.now();
    const mine = hs?.held[me] ?? null;
    // L'état rattrape la main: saisie confirmée, ou relâchée (posé, rangé, refusé chez l'hôte).
    if (mine !== null) pendingUntil = 0;
    const synced = catchUpHand(mine, { local, following }, now, pendingUntil, releasedUntil);
    local = synced.local;
    following = synced.following;

    // Le pointeur: le meuble tenu suit le sol sous la souris; sinon, le meuble pointé.
    const ray = render !== null && pointer.inside ? render.pointerRay(pointer.x, pointer.y) : null;
    if (local !== null && ray !== null && pointer.moved && !byKeyboard) {
      const at = groundPoint(ray);
      if (at !== null) {
        const before = `${String(local.x)},${String(local.y)}`;
        setLocal({ ...local, x: at.x, y: at.y }, local.prop);
        if (`${String(local.x)},${String(local.y)}` !== before) sendMove(false);
      }
    }
    pointer.moved = false;
    // La dernière place d'un glissé, retenue par la cadence d'envoi, part dès qu'elle le peut.
    if (local !== null && !following && (mine !== null || now > pendingUntil)) sendMove(false);
    mouseHover = local === null && ray !== null ? pickAlong(ray, pickables(world)) : null;
    const hover = local !== null ? null : byKeyboard ? keyFocus : (mouseHover ?? null);

    verdict = local === null ? null : computeVerdict(world, def, local);
    const shown = local === null ? null : (shownHold ?? local);
    const other = otherIndex(me);
    const theirs = hs?.held[other] ?? null;
    const otherName = world.players[other].name;

    // Contours au sol: mon fantôme, ce qui le gêne, le meuble tenu par l'autre.
    const marks: DecoMark[] = [];
    const localDef = shown === null ? undefined : content.props[shown.type];
    const localBox = shown === null || localDef === undefined ? null : boxOf(localDef, shown);
    if (shown !== null && localBox !== null)
      marks.push({
        box: localBox,
        rotation: shown.rotation,
        look: verdict === null ? 'ok' : 'refused',
      });
    const blocker = verdict?.blocker ?? null;
    const blockerDef = blocker === null ? undefined : content.props[blocker.type];
    if (blocker !== null && blockerDef !== undefined)
      marks.push({ box: boxOf(blockerDef, blocker), rotation: null, look: 'blocker' });
    const theirDef = theirs === null ? undefined : content.props[theirs.type];
    const theirBox = theirs === null || theirDef === undefined ? null : boxOf(theirDef, theirs);
    if (theirs !== null && theirBox !== null)
      marks.push({ box: theirBox, rotation: theirs.rotation, look: 'other' });
    // Le meuble survolé ou choisi au clavier: l'anneau de focus au sol, en plus du liseré.
    const focused = hover === null ? undefined : state?.placed.find((p) => p.id === hover);
    const focusedDef = focused === undefined ? undefined : content.props[focused.type];
    if (focused !== undefined && focusedDef !== undefined)
      marks.push({ box: boxOf(focusedDef, focused), rotation: null, look: 'focus' });
    const key = marks
      .map(
        (m) =>
          `${m.look}${String(m.box.x0)},${String(m.box.y0)},${String(m.box.x1)},${String(m.box.y1)},${String(m.rotation)}`,
      )
      .join(';');
    if (key !== marksKey) {
      marksKey = key;
      scene.marks = marks;
    }
    scene.ghost = shown;
    scene.grid = shown === null ? null : { x: shown.x, y: shown.y };
    scene.hover = hover;
    render?.setDeco(scene);
    root.classList.toggle('is-holding', local !== null);
    root.classList.toggle('is-pointing', local === null && mouseHover !== null);

    // Étiquette du meuble survolé (nom, objets posés dessus).
    const hovered = hover === null ? undefined : state?.placed.find((p) => p.id === hover);
    const hoveredDef = hovered === undefined ? undefined : content.props[hovered.type];
    const hoveredAt =
      hovered === undefined || hoveredDef === undefined ? null : topOf(boxOf(hoveredDef, hovered));
    if (
      hovered !== undefined &&
      hoveredDef !== undefined &&
      hoveredAt !== null &&
      state !== undefined
    ) {
      const n = propsOnTop(content, state, hovered).length;
      const extra = n === 0 ? '' : fill(DECO_TEXTS.onTop[Math.min(n, 2)] ?? '', { n: String(n) });
      const lockedByOther = theirs?.prop === hovered.id;
      const html = `${lockedByOther ? decoPicto('lock') : ''}<b>${escapeHtml(hoveredDef.name)}</b>${extra === '' ? '' : `<small>${escapeHtml(extra)}</small>`}`;
      if (tagEl.innerHTML !== html) tagEl.innerHTML = html;
      tagEl.hidden = false;
      place(tagEl, hoveredAt.x, hoveredAt.y - 8, true);
    } else tagEl.hidden = true;

    // Jeton de l'autre joueur (losange, son prénom) sur le meuble qu'il tient.
    const theirAt = theirBox === null ? null : anchorOf(theirBox);
    if (theirAt !== null) {
      const html = `<span class="lpl-deco__diamond" aria-hidden="true"></span>${escapeHtml(otherName)}`;
      if (tokenEl.innerHTML !== html) tokenEl.innerHTML = html;
      tokenEl.hidden = false;
      place(tokenEl, theirAt.x + 6, theirAt.y + 6);
    } else tokenEl.hidden = true;

    // La bulle: avis passager, puis l'état du fantôme.
    if (note !== null && now > note.until) note = null;
    let html = '';
    let kind: 'ok' | 'no' | 'lock' | '' = '';
    let anchor: { x: number; y: number } | null = null;
    if (note !== null) {
      kind = note.kind;
      html = bubbleHtml(note.kind, note.title, note.advice);
      // Sans meuble en main ni pointé (vignette de l'inventaire), l'avis se lit au milieu de l'écran.
      anchor = (localBox !== null ? anchorOf(localBox) : hoveredAt) ?? {
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
      };
    } else if (local !== null && localBox !== null) {
      const name = localDef?.name ?? local.type;
      if (verdict === null) {
        kind = 'ok';
        const turn = `<span class="lpl-deco__rot"><kbd class="lpl-deco__key">${decoPicto('turn')}${escapeHtml(firstKey('deco-turn-left'))}</kbd><kbd class="lpl-deco__key">${decoPicto('turn')}${escapeHtml(firstKey('deco-turn-right'))}</kbd></span>`;
        html = bubbleHtml(
          'ok',
          name,
          byKeyboard ? fill(DECO_TEXTS.okKeys, { espace: firstKey('act') }) : DECO_TEXTS.ok,
          turn,
        );
      } else {
        kind = 'no';
        const text = refusalBubble(content, def, local.type, verdict);
        html = bubbleHtml('no', text.title, text.advice);
      }
      anchor = anchorOf(localBox);
    }
    if (html === '' || anchor === null) bubbleEl.hidden = true;
    else {
      if (html !== lastBubble) {
        bubbleEl.innerHTML = html;
        lastBubble = html;
      }
      bubbleEl.dataset.kind = kind;
      bubbleEl.hidden = false;
      // À droite du meuble, sauf au bord de l'écran: alors à sa gauche.
      const zoom = Number(options.layer.style.zoom) || 1;
      const width = bubbleEl.offsetWidth * zoom;
      const right = anchor.x + 18;
      const x = right + width > window.innerWidth - 8 ? anchor.x - width - 90 * zoom : right;
      place(bubbleEl, Math.max(8, x), anchor.y - 12);
    }

    // Bandeau, présence, inventaire, barre des gestes.
    const level = hs?.level ?? 0;
    comfortEl.textContent = fill(DECO_TEXTS.comfort, {
      niveau: DECO_TEXTS.levels[Math.min(level, DECO_TEXTS.levels.length - 1)] ?? '',
    });
    const together = hs?.decorating[other] === true;
    presenceEl.hidden = !together;
    if (together) {
      const p = `<span class="lpl-deco__diamond" aria-hidden="true"></span>${escapeHtml(fill(DECO_TEXTS.presence, { nom: otherName }))}`;
      if (presenceEl.innerHTML !== p) presenceEl.innerHTML = p;
    }
    renderStock(world, def);
    renderHints(local !== null);
  }

  // --- Clavier ---

  function nudge(right: number, up: number): void {
    if (local === null) return;
    const d = screenAxis(yaw, right, up);
    const step = HOUSING_TUNING.gridStep;
    byKeyboard = true;
    setLocal({ ...local, x: local.x + d.x * step, y: local.y + d.y * step }, local.prop);
    sendMove(true);
  }

  function cycleFocus(back: boolean): void {
    const h = housing();
    if (h === null) return;
    const ids = movable(h.world).map((m) => m.id);
    if (ids.length === 0) return;
    const i = keyFocus === null ? -1 : ids.indexOf(keyFocus);
    const next = back ? (i <= 0 ? ids.length - 1 : i - 1) : (i + 1) % ids.length;
    keyFocus = ids[next] ?? null;
    byKeyboard = true;
  }

  const is = (action: GameAction, code: string): boolean =>
    action === 'back' ? isBack(code, keysOf) : keysOf(action).includes(code);

  const mode: DecoMode = {
    open(id) {
      housingId = id;
      root.hidden = false;
      stockKey = '';
      stockTab = 'all';
      stockIndex = 0;
      frameKey = '';
      zone = [];
      local = null;
      note = null;
      verdictKey = '';
      marksKey = '';
      keyFocus = null;
      stowed = [];
      stowedEl.hidden = true;
      scene.marks = EMPTY_MARKS;
      const quarter = Math.PI / 2;
      yaw = Math.round((options.render?.cameraYaw() ?? 0) / quarter) * quarter;
      send({ type: 'deco_mode', housing: id, on: true });
      lastBubble = '';
      if (options.storage?.getItem(DECO_UI.welcomeKey) === '1') welcomeEl.hidden = true;
      else showWelcome();
    },
    close() {
      if (housingId !== null) send({ type: 'deco_mode', housing: housingId, on: false });
      housingId = null;
      local = null;
      dragging = false;
      press = null;
      root.hidden = true;
      options.render?.setDeco(null);
    },
    isOpen() {
      return housingId !== null;
    },
    key(event) {
      if (housingId === null) return false;
      const code = event.code;
      const arrow =
        code.startsWith('Arrow') ||
        is('up', code) ||
        is('down', code) ||
        is('left', code) ||
        is('right', code);
      // Une touche tenue se répète: B ou Retour arrière tenus ne referment pas le mode aussitôt ouvert.
      if (event.repeat === true && !arrow) return true;
      if (!welcomeEl.hidden && (is('confirm', code) || is('back', code))) {
        closeWelcome();
        return true;
      }
      const h = housing();
      if (h === null) return false;
      const types = stockView(h.world, h.def).shown;
      if (is('back', code) || is('deco', code)) {
        if (local !== null) cancel();
        else mode.close();
        return true;
      }
      if (is('deco-turn-left', code)) {
        rotate(-1);
        return true;
      }
      if (is('deco-turn-right', code)) {
        rotate(1);
        return true;
      }
      if (is('camera-left', code) || is('camera-right', code)) {
        // Maj + A ou E: la famille d'avant ou d'après (l'inventaire n'a des onglets qu'au-delà d'une dizaine de types).
        if (event.shiftKey === true) {
          selectTab(is('camera-left', code) ? -1 : 1);
          return true;
        }
        const n = Math.max(1, types.length);
        stockIndex = (stockIndex + (is('camera-left', code) ? n - 1 : 1)) % n;
        return true;
      }
      if (is('confirm', code)) {
        const type = types[stockIndex]?.[0];
        if (type !== undefined && local === null) {
          byKeyboard = true;
          take(type);
        }
        return true;
      }
      if (is('slot-next', code)) {
        if (local === null) cycleFocus(event.shiftKey === true);
        return true;
      }
      if (is('act', code)) {
        byKeyboard = true;
        if (local !== null) drop();
        else if (keyFocus !== null) grab(keyFocus);
        else cycleFocus(false);
        return true;
      }
      if (is('deco-store', code)) {
        store(local !== null ? null : keyFocus);
        return true;
      }
      if (code === 'ArrowUp' || is('up', code)) nudge(0, 1);
      else if (code === 'ArrowDown' || is('down', code)) nudge(0, -1);
      else if (code === 'ArrowLeft' || is('left', code)) nudge(-1, 0);
      else if (code === 'ArrowRight' || is('right', code)) nudge(1, 0);
      else return false;
      return true;
    },
    onEvent(event, me) {
      if (housingId === null) return false;
      if (event.type === 'furniture_stowed' && event.player === me) {
        stowed.push(content.props[event.prop]?.name ?? event.prop);
        stowedEl.textContent = fill(DECO_TEXTS.stowedList, { meubles: stowed.join(', ') });
        stowedEl.hidden = false;
        return true;
      }
      if (event.type !== 'refused' || event.player !== me || !event.reason.startsWith('deco-'))
        return false;
      const world = options.world();
      const other = otherIndex(me);
      const nom = world?.players[other].name ?? '';
      if (event.reason === 'deco-held-by-other')
        note = {
          title: fill(DECO_TEXTS.heldBy, { nom }),
          advice: fill(DECO_TEXTS.heldByAdvice, { nom }),
          kind: 'lock',
          until: performance.now() + DECO_UI.noteMs,
        };
      else if (event.reason === 'deco-in-use')
        note = {
          title: DECO_TEXTS.inUse,
          advice: DECO_TEXTS.inUseAdvice,
          kind: 'no',
          until: performance.now() + DECO_UI.noteMs,
        };
      else if (event.reason === 'deco-house-full') {
        note = {
          title: DECO_TEXTS.houseFull,
          advice: DECO_TEXTS.houseFullAdvice,
          kind: 'no',
          until: performance.now() + DECO_UI.noteMs,
        };
        // Refusé dès la sortie de l'inventaire: le fantôme n'a rien derrière lui, il s'efface.
        if (myHold() === null) {
          local = null;
          pendingUntil = 0;
        }
      }
      return true;
    },
    frame() {
      const h = housing();
      if (h === null) return;
      // Le joueur n'est plus chez lui (téléporté, scène): le mode se ferme de lui-même.
      if (h.world.common.place !== '' && decoHousingFor(content, h.world, h.me) === null) {
        mode.close();
        return;
      }
      updateFrame(h.def, h.world, h.me);
      draw(h.def, h.world, h.me);
    },
    dispose() {
      pointerLayer.removeEventListener('mousedown', onDown);
      pointerLayer.removeEventListener('wheel', onWheel);
      root.removeEventListener('contextmenu', noMenu);
      window.removeEventListener('mousemove', onPointerMove);
      window.removeEventListener('mouseup', onUp);
      options.render?.setDeco(null);
      root.remove();
    },
  };
  return mode;
}

/** Le logement où se tient ce joueur (pièce ou jardin), `null`: pas chez lui. */
export function decoHousingFor(
  content: Content,
  world: ReadonlyWorld | null,
  player: PlayerIndex | null,
): string | null {
  if (world === null || player === null) return null;
  const place = content.places[world.common.place];
  const state = world.places[world.common.place];
  if (place === undefined || state === undefined) return null;
  const { x, y } = world.players[player].body;
  return housingAt(place, state, x, y)?.id ?? null;
}
