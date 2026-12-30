/**
 * La voix d'un écran qui se redessine en entier (carnet, boutique, atelier, fin de chapitre): une
 * zone d'annonce posée hors de lui, qui ne dit que ce qui vient de changer. À l'ouverture, tout;
 * ensuite la case visée et sa fiche, la quantité, la réponse du commerçant. L'écran ne porte ni
 * `aria-live` ni `role="status"`: refaits à chaque dessin, ils se tairaient ou reliraient tout.
 */
import { closed, createSpokenZone } from './zone-dite';

/** `context`: ce dont parle la phrase; la même se redit quand il change (« Dans ton sac : 2 »). */
export type SpokenLine = readonly [context: string, text: string];

export interface ScreenVoice {
  readonly node: HTMLElement;
  /** Les phrases vraies à ce dessin, dans l'ordre: seules les nouvelles se disent. */
  say(lines: readonly SpokenLine[]): void;
  /** Cette phrase vient d'être redite (un second refus): elle s'entendra de nouveau. */
  again(context: string, text: string): void;
  /** À chaque image. */
  tick(): void;
  /** Un menu passe devant: la zone se vide, mais rien ne se redira en revenant. */
  pause(): void;
  /** L'écran se ferme. */
  clear(): void;
}

export function createScreenVoice(className: string): ScreenVoice {
  const zone = createSpokenZone(className);
  let before = new Map<string, string>();
  let pending = '';
  return {
    node: zone.node,
    say(lines) {
      const now = new Map(
        lines.filter(([, text]) => text !== '').map(([c, text]) => [`${c}|${text}`, text]),
      );
      const fresh = [...now].filter(([key]) => !before.has(key)).map(([, text]) => closed(text));
      before = now;
      if (fresh.length === 0) return;
      const text = [...new Set(fresh)].join(' ');
      // Le même texte ne s'entendrait pas: la zone se vide, et il revient à l'image suivante.
      if (text === zone.node.textContent) {
        zone.say('');
        pending = text;
      } else {
        zone.say(text);
        pending = '';
      }
    },
    again(context, text) {
      before.delete(`${context}|${text}`);
    },
    tick() {
      if (pending === '') return;
      zone.say(pending);
      pending = '';
    },
    pause() {
      pending = '';
      zone.say('');
    },
    clear() {
      before = new Map();
      pending = '';
      zone.say('');
    },
  };
}

const BLOCKS = new Set(
  'ADDRESS ARTICLE ASIDE BUTTON DIV DL DD DT FIGURE FOOTER H1 H2 H3 H4 HEADER LI MAIN OL P SECTION UL'.split(
    ' ',
  ),
);

const isElement = (node: Node): node is HTMLElement => 'getAttribute' in node;
const children = (node: HTMLElement): HTMLElement[] => [...node.childNodes].filter(isElement);
const isKey = (node: HTMLElement): boolean => node.classList.contains('key');

/** Rien à lire: décoratif, caché, un bouton ou un rappel de touches (`spokenKeys`). */
function silent(node: HTMLElement): boolean {
  return (
    node.getAttribute('aria-hidden') === 'true' ||
    node.hidden === true ||
    node.tagName.toUpperCase() === 'BUTTON' ||
    node.classList.contains('provisoire') ||
    children(node).some(isKey)
  );
}

function inline(node: HTMLElement): string {
  return [...node.childNodes]
    .map((child) => {
      if (!isElement(child)) return child.textContent ?? '';
      if (silent(child)) return '';
      const label = child.getAttribute('aria-label');
      // Des pastilles côte à côte: chacune la sienne.
      return label === null ? ` ${inline(child)} ` : ` ${label}, `;
    })
    .join('')
    .replace(/[ \n]+/gu, ' ')
    .replace(/[ ,]+$/u, '')
    .trim();
}

const holdsBlock = (node: HTMLElement): boolean =>
  children(node).some((child) => BLOCKS.has(child.tagName.toUpperCase()) || holdsBlock(child));

/** Ce que montre ce morceau d'écran, une phrase par bloc; l'étiquette d'un élément le remplace. */
export function spokenLines(node: HTMLElement): string[] {
  if (silent(node)) return [];
  const label = node.getAttribute('aria-label');
  if (label !== null) return [label];
  if (!holdsBlock(node)) return [inline(node)].filter((text) => text !== '');
  return children(node).flatMap(spokenLines);
}

/** Les touches rappelées dans ce morceau d'écran: « Entrée : Manger ». */
export function spokenKeys(node: HTMLElement): string[] {
  const inside = children(node);
  const keys = inside.filter(isKey);
  if (keys.length === 0) return inside.flatMap(spokenKeys);
  const does = [...node.childNodes]
    .filter((child) => !(isElement(child) && (isKey(child) || silent(child))))
    .map((child) => child.textContent ?? '')
    .join(' ')
    .replace(/[ \n]+/gu, ' ')
    .trim();
  return does === '' ? [] : [`${keys.map((k) => k.textContent).join(' ')}\u00a0: ${does}`];
}
