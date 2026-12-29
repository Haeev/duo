/**
 * DOM d'essai, sans navigateur: juste ce que l'interface du jeu demande (éléments, attributs,
 * classes, styles, `innerHTML` de balisage bien formé, sélecteurs simples), pour faire tourner la
 * vraie interface dans Vitest et lui presser des touches. Ni mise en page ni peinture: ce qui se
 * voit se contrôle dans un navigateur (`tests/e2e/`).
 */
import { vi } from 'vitest';
import { screenLot } from '../src/interface/ecrans-tardifs';

// Le lot des écrans est déjà là, comme après la première image: les essais d'écrans restent
// directs. Son absence s'essaie à part (`ecrans-tardifs.test.ts`), par `screenLot` des options.
await screenLot.load();

const VOID = new Set(['br', 'hr', 'img', 'input']);

export class FakeNode extends EventTarget {
  parentNode: FakeElement | null = null;
  get textContent(): string {
    return '';
  }
  set textContent(_value: string) {
    /* redéfini par les nœuds qui portent du texte */
  }
  replaceWith(...nodes: FakeNode[]): void {
    const parent = this.parentNode;
    if (parent === null) return;
    for (const node of nodes) parent.insertBefore(node, this);
    this.remove();
  }
  remove(): void {
    const parent = this.parentNode;
    if (parent === null) return;
    parent.childNodes.splice(parent.childNodes.indexOf(this), 1);
    this.parentNode = null;
  }
}

class FakeText extends FakeNode {
  constructor(private value: string) {
    super();
  }
  override get textContent(): string {
    return this.value;
  }
  override set textContent(value: string) {
    this.value = value;
  }
}

export class FakeElement extends FakeNode {
  readonly childNodes: FakeNode[] = [];
  readonly attributes = new Map<string, string>();
  readonly style: Record<string, unknown>;
  readonly dataset: Record<string, string | undefined>;
  scrollTop = 0;
  scrollHeight = 0;
  clientHeight = 0;
  clientWidth = 0;
  offsetWidth = 0;
  offsetHeight = 0;
  offsetTop = 0;
  value = '';
  disabled = false;

  constructor(readonly localName: string) {
    super();
    const vars = new Map<string, string>();
    this.style = {
      setProperty: (name: string, value: string) => void vars.set(name, value),
      removeProperty: (name: string) => void vars.delete(name),
      getPropertyValue: (name: string) => vars.get(name) ?? '',
    };
    const attributes = this.attributes;
    const key = (name: string): string =>
      `data-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
    this.dataset = new Proxy(
      {},
      {
        get: (_t, name) => attributes.get(key(String(name))),
        set: (_t, name, value) => {
          attributes.set(key(String(name)), String(value));
          return true;
        },
        deleteProperty: (_t, name) => {
          attributes.delete(key(String(name)));
          return true;
        },
      },
    );
  }

  get tagName(): string {
    return this.localName.toUpperCase();
  }
  get children(): FakeElement[] {
    return this.childNodes.filter((n): n is FakeElement => n instanceof FakeElement);
  }
  get firstElementChild(): FakeElement | null {
    return this.children[0] ?? null;
  }
  get lastElementChild(): FakeElement | null {
    return this.children.at(-1) ?? null;
  }
  get parentElement(): FakeElement | null {
    return this.parentNode;
  }
  get id(): string {
    return this.attributes.get('id') ?? '';
  }
  get className(): string {
    return this.attributes.get('class') ?? '';
  }
  set className(value: string) {
    this.attributes.set('class', value);
  }
  get title(): string {
    return this.attributes.get('title') ?? '';
  }
  set title(value: string) {
    this.attributes.set('title', value);
  }
  get hidden(): boolean {
    return this.attributes.has('hidden');
  }
  set hidden(on: boolean) {
    if (on) this.attributes.set('hidden', '');
    else this.attributes.delete('hidden');
  }
  get classList(): {
    add(...names: string[]): void;
    remove(...names: string[]): void;
    toggle(name: string, on?: boolean): boolean;
    contains(name: string): boolean;
  } {
    const read = (): Set<string> => new Set(this.className.split(/\s+/).filter(Boolean));
    const write = (set: Set<string>): void => {
      this.className = [...set].join(' ');
    };
    return {
      add: (...names) => {
        write(new Set([...read(), ...names]));
      },
      remove: (...names) => {
        write(new Set([...read()].filter((n) => !names.includes(n))));
      },
      toggle: (name, on) => {
        const set = read();
        const next = on ?? !set.has(name);
        if (next) set.add(name);
        else set.delete(name);
        write(set);
        return next;
      },
      contains: (name) => read().has(name),
    };
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }
  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }

  append(...nodes: (FakeNode | string)[]): void {
    for (const node of nodes) {
      const child = typeof node === 'string' ? new FakeText(node) : node;
      child.remove();
      child.parentNode = this;
      this.childNodes.push(child);
    }
  }
  appendChild(node: FakeNode): FakeNode {
    this.append(node);
    return node;
  }
  prepend(...nodes: (FakeNode | string)[]): void {
    const rest = [...this.childNodes];
    this.append(...nodes, ...rest);
  }
  insertBefore(node: FakeNode, before: FakeNode | null): FakeNode {
    node.remove();
    const at = before === null ? this.childNodes.length : this.childNodes.indexOf(before);
    node.parentNode = this;
    this.childNodes.splice(at, 0, node);
    return node;
  }
  replaceChildren(...nodes: (FakeNode | string)[]): void {
    for (const child of [...this.childNodes]) child.remove();
    this.append(...nodes);
  }
  contains(node: unknown): boolean {
    for (let n = node as FakeNode | null; n !== null; n = n.parentNode) if (n === this) return true;
    return false;
  }

  override get textContent(): string {
    return this.childNodes.map((n) => n.textContent).join('');
  }
  override set textContent(value: string) {
    this.replaceChildren(...(value === '' ? [] : [value]));
  }
  get innerHTML(): string {
    return this.textContent;
  }
  set innerHTML(html: string) {
    this.replaceChildren();
    parseInto(this, html);
  }
  insertAdjacentHTML(_where: string, html: string): void {
    parseInto(this, html);
  }

  matches(selector: string): boolean {
    return selector.split(',').some((one) => matchChain(this, one.trim().split(/\s+/)));
  }
  closest(selector: string): FakeElement | null {
    return this.matches(selector) ? this : (this.parentNode?.closest(selector) ?? null);
  }
  querySelectorAll(selector: string): FakeElement[] {
    const out: FakeElement[] = [];
    const visit = (node: FakeElement): void => {
      for (const child of node.children) {
        if (child.matches(selector)) out.push(child);
        visit(child);
      }
    };
    visit(this);
    return out;
  }
  querySelector(selector: string): FakeElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  /** Sans feuille de style, seul `hidden` cache; `visibility` d'un style en ligne compte aussi. */
  checkVisibility(): boolean {
    if (this.hidden || this.style.visibility === 'hidden') return false;
    return this.parentNode?.checkVisibility() ?? true;
  }
  getBoundingClientRect(): Record<string, number> {
    return { x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  }
  scrollBy(): void {
    /* aucune mise en page */
  }
  scrollIntoView(): void {
    /* aucune mise en page */
  }
  focus(): void {
    fakeDocument.activeElement = this;
  }
  blur(): void {
    if (fakeDocument.activeElement === this) fakeDocument.activeElement = null;
  }
  click(): void {
    this.dispatchEvent(new Event('click'));
  }
}

function matchOne(node: FakeElement, simple: string): boolean {
  const tokens = simple.match(/^[a-z][a-z0-9]*|\.[\w-]+|#[\w-]+|\[[^\]]+\]/gi) ?? [];
  if (tokens.join('') !== simple)
    throw new Error(`sélecteur non géré par le DOM d'essai: ${simple}`);
  return tokens.every((t) => {
    if (t.startsWith('.')) return node.classList.contains(t.slice(1));
    if (t.startsWith('#')) return node.id === t.slice(1);
    if (t.startsWith('[')) {
      const [, name = '', value] = /^\[([\w-]+)(?:="?([^"\]]*)"?)?\]$/.exec(t) ?? [];
      return value === undefined ? node.hasAttribute(name) : node.getAttribute(name) === value;
    }
    return node.localName === t.toLowerCase();
  });
}

function matchChain(node: FakeElement, chain: readonly string[]): boolean {
  const last = chain.at(-1);
  if (last === undefined || !matchOne(node, last)) return false;
  const rest = chain.slice(0, -1);
  if (rest.length === 0) return true;
  for (let up = node.parentNode; up !== null; up = up.parentNode)
    if (matchChain(up, rest)) return true;
  return false;
}

class FakeHtml extends FakeElement {}
class FakeButton extends FakeHtml {}
class FakeInput extends FakeHtml {}
class FakeCanvas extends FakeHtml {
  getContext(): null {
    return null;
  }
}
class FakeSvg extends FakeElement {}
class FakeSvgRoot extends FakeSvg {}

function make(tag: string, svg: boolean): FakeElement {
  if (tag === 'svg') return new FakeSvgRoot(tag);
  if (svg) return new FakeSvg(tag);
  if (tag === 'button') return new FakeButton(tag);
  if (tag === 'input') return new FakeInput(tag);
  if (tag === 'canvas') return new FakeCanvas(tag);
  return new FakeHtml(tag);
}

/** Balisage bien formé écrit par le jeu (pas un analyseur HTML général). */
function parseInto(root: FakeElement, html: string): void {
  let at = root;
  for (const [, text, close, tag, attrs, self] of html.matchAll(
    /([^<]+)|<(\/)?([a-zA-Z][\w-]*)((?:\s+[\w:-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>/]+))?)*)\s*(\/)?>|<!--[\s\S]*?-->/g,
  )) {
    if (text !== undefined) {
      if (text.trim() !== '') at.append(text);
      continue;
    }
    if (tag === undefined) continue;
    if (close !== undefined) {
      if (at.localName !== tag) throw new Error(`balise ${tag} fermée dans ${at.localName}`);
      at = at.parentNode ?? root;
      continue;
    }
    const node = make(tag, at instanceof FakeSvg);
    for (const [, name, a, b, c] of (attrs ?? '').matchAll(
      /([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+)))?/g,
    ))
      if (name !== undefined) node.setAttribute(name, a ?? b ?? c ?? '');
    at.append(node);
    if (self === undefined && !VOID.has(tag)) at = node;
  }
}

class FakeKeyboardEvent extends Event {
  readonly code: string;
  readonly key: string;
  readonly repeat: boolean;
  readonly shiftKey: boolean;
  constructor(type: string, init: { code?: string; repeat?: boolean; shiftKey?: boolean } = {}) {
    super(type, { cancelable: true, bubbles: true });
    this.code = init.code ?? '';
    this.key = '';
    this.repeat = init.repeat ?? false;
    this.shiftKey = init.shiftKey ?? false;
  }
}

const fakeDocument = Object.assign(new EventTarget(), {
  activeElement: null as FakeElement | null,
  visibilityState: 'visible',
  body: null as unknown as FakeElement,
  documentElement: null as unknown as FakeElement,
  /** Ce qui est devant, à tout point de la page: les essais l'écrivent (aucune mise en page). */
  front: null as FakeElement | null,
  elementFromPoint: () => fakeDocument.front,
  /** La fenêtre du jeu a la main. */
  focused: true,
  hasFocus: () => fakeDocument.focused,
  createElement: (tag: string) => make(tag, false),
  createElementNS: (_ns: string, tag: string) => make(tag, true),
  createComment: () => new FakeNode(),
  createTextNode: (text: string) => new FakeText(text),
  querySelector: (selector: string) => fakeDocument.body.querySelector(selector),
  querySelectorAll: (selector: string) => fakeDocument.body.querySelectorAll(selector),
});

export interface FakePage {
  readonly body: FakeElement;
  readonly window: EventTarget;
  /** Met cet élément devant tous les autres, `null`: plus rien. */
  cover(node: FakeElement | null): void;
  /** Le joueur est dans le jeu, ou dans une autre fenêtre. */
  focus(on: boolean): void;
  /** Une touche enfoncée ou relâchée, reçue par `window` comme dans la page du jeu. */
  key(type: 'keydown' | 'keyup', code: string, repeat?: boolean): void;
}

/** Pose le DOM d'essai (à défaire par `vi.unstubAllGlobals`). */
export function installDom(): FakePage {
  const window = Object.assign(new EventTarget(), {
    innerWidth: 1536,
    innerHeight: 864,
    devicePixelRatio: 1,
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => undefined,
  });
  fakeDocument.body = make('body', false);
  fakeDocument.documentElement = make('html', false);
  fakeDocument.activeElement = null;
  fakeDocument.front = null;
  fakeDocument.focused = true;
  const globals: Record<string, unknown> = {
    window,
    document: fakeDocument,
    Node: FakeNode,
    Element: FakeElement,
    HTMLElement: FakeHtml,
    HTMLButtonElement: FakeButton,
    HTMLInputElement: FakeInput,
    HTMLCanvasElement: FakeCanvas,
    SVGElement: FakeSvg,
    SVGSVGElement: FakeSvgRoot,
    KeyboardEvent: FakeKeyboardEvent,
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
  };
  for (const tag of ['Div', 'Span', 'Paragraph', 'Heading', 'UList', 'LI', 'Image', 'Select'])
    globals[`HTML${tag}Element`] = FakeHtml;
  for (const tag of ['G', 'Path', 'Line', 'Rect', 'Ellipse', 'Circle', 'Text'])
    globals[`SVG${tag}Element`] = FakeSvg;
  for (const [name, value] of Object.entries(globals)) vi.stubGlobal(name, value);
  return {
    body: fakeDocument.body,
    window,
    focus(on) {
      fakeDocument.focused = on;
    },
    cover(node) {
      fakeDocument.front = node;
    },
    key(type, code, repeat = false) {
      window.dispatchEvent(new FakeKeyboardEvent(type, { code, repeat }));
    },
  };
}
