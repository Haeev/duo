/**
 * Les programmes de la carte graphique (GLSL) sont du texte: la réduction du code ne touche pas à
 * leurs commentaires, qui partaient donc avec le jeu (28 Ko au démarrage, relevé du 2026-12-30). Ils
 * restent dans les sources et sont ôtés de la fabrication seulement (ADR 0029).
 */
import { parseSync } from 'vite';

/** À quoi se reconnaît un morceau de programme, dans un texte entre accents graves. */
const SHADER = /\b(?:void main|vec[234]|float|uniform|mediump|highp)\b/;
/** Un commentaire, jusqu'au bout de sa ligne; sans fin de ligne ici, il finit dans une expression: on le laisse. */
const NOTE = /[ \t]*\/\/[^\n]*(?=\n)/g;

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
  if (!code.includes('//') || !SHADER.test(code)) return null;
  const templates: Quasi[][] = [];
  collect(parseSync('module.js', code).program, templates);
  const cuts: { start: number; end: number; text: string }[] = [];
  for (const quasis of templates) {
    if (!SHADER.test(quasis.map((q) => code.slice(q.start, q.end)).join(' '))) continue;
    for (const { start, end } of quasis) {
      const text = code.slice(start, end);
      const light = text.replace(NOTE, '').replace(/\n(?:[ \t]*\n)+/g, '\n');
      if (light !== text) cuts.push({ start, end, text: light });
    }
  }
  if (cuts.length === 0) return null;
  let out = code;
  for (const cut of cuts.sort((a, b) => b.start - a.start))
    out = out.slice(0, cut.start) + cut.text + out.slice(cut.end);
  return out;
}
