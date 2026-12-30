/**
 * Les programmes de la carte graphique (GLSL) sont du texte: la réduction du code ne touche pas à
 * leurs commentaires, qui partaient donc avec le jeu (28 Ko au démarrage, relevé du 2026-12-30). Ils
 * restent dans les sources et sont ôtés de la fabrication seulement (ADR 0029).
 */
import { parseSync } from 'vite';

/** À quoi se reconnaît un morceau de programme, dans un texte entre accents graves. */
const SHADER = /\b(?:void main|vec[234]|float|uniform|mediump|highp)\b/;
/**
 * Un commentaire. Un bloc se lit d'un trait, même s'il contient deux barres; il vaut une espace, comme
 * le veut le langage. Une ligne va jusqu'à sa fin; sans fin ici, elle finit dans une expression, et un
 * bloc sans fin aussi: on les laisse, avec tout ce qui les suit.
 */
const NOTE = /\/\*[^]*?(?:\*\/|$)|[ \t]*\/\/[^\n]*(?:\n|$)/g;
/** Ce qui reste d'un commentaire: ses fins de ligne tiennent les directives (`#define`) à leur place. */
function leftOf(note: string): string {
  if (note.startsWith('/*'))
    return note.endsWith('*/') && note.length > 3 ? (note.includes('\n') ? '\n' : ' ') : note;
  return note.endsWith('\n') ? '\n' : note;
}

interface Quasi {
  readonly start: number;
  readonly end: number;
}

function collect(node: unknown, found: Quasi[][]): void {
  if (Array.isArray(node)) {
    for (const item of node) collect(item, found);
    return;
  }
  if (typeof node !== 'object' || node === null) return;
  const { type, quasis } = node as { type?: unknown; quasis?: Quasi[] };
  if (type === 'TemplateLiteral' && quasis !== undefined) found.push(quasis);
  for (const value of Object.values(node)) collect(value, found);
}

/** Le module JavaScript `code`, ses programmes sans leurs commentaires; `null` s'il n'y en a pas. */
export function stripShaderNotes(code: string): string | null {
  if (!/\/[/*]/.test(code) || !SHADER.test(code)) return null;
  const templates: Quasi[][] = [];
  collect(parseSync('module.js', code).program, templates);
  const cuts: { start: number; end: number; text: string }[] = [];
  for (const quasis of templates) {
    if (!SHADER.test(quasis.map((q) => code.slice(q.start, q.end)).join(' '))) continue;
    for (const { start, end } of quasis) {
      const text = code.slice(start, end);
      const light = text.replace(NOTE, leftOf).replace(/\n(?:[ \t]*\n)+/g, '\n');
      if (light !== text) cuts.push({ start, end, text: light });
    }
  }
  if (cuts.length === 0) return null;
  let out = code;
  for (const cut of cuts.sort((a, b) => b.start - a.start))
    out = out.slice(0, cut.start) + cut.text + out.slice(cut.end);
  return out;
}
