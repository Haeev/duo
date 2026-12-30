// Les commentaires des programmes de la carte graphique restent au studio (ADR 0029): la fabrication
// les ôte, et le programme livré est le même, jeton pour jeton.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseSync, transformWithOxc } from 'vite';
import { describe, expect, it } from 'vitest';
import { stripShaderNotes } from '../outils/notes-de-nuanceur';

const SRC = path.join(import.meta.dirname, '../src');

const program = (code: string): unknown => parseSync('module.js', code).program;

/** Les morceaux de texte entre accents graves d'un module, dans l'ordre. */
function pieces(node: unknown, found: string[] = []): string[] {
  if (Array.isArray(node)) for (const item of node) pieces(item, found);
  else if (typeof node === 'object' && node !== null) {
    const { type, value } = node as { type?: unknown; value?: { raw?: string } };
    if (type === 'TemplateElement') found.push(value?.raw ?? '');
    for (const child of Object.values(node)) pieces(child, found);
  }
  return found;
}

/** Les jetons du programme, sans ses commentaires. Une directive tient sur sa ligne: sa fin compte. */
function tokens(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split('\n')) {
    const code = line.replace(/\/\/.*$/, '').trim();
    out.push(...(code.match(/[A-Za-z_]\w*|[\d.]+\w*|\S/g) ?? []));
    if (code.startsWith('#')) out.push('<fin de directive>');
  }
  return out;
}

const modules = await Promise.all(
  readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.d.ts'))
    .map(async (file) => {
      const full = path.join(SRC, file);
      const { code } = await transformWithOxc(readFileSync(full, 'utf8'), full);
      return { file, code, light: stripShaderNotes(code) };
    }),
);
const lightened = modules.flatMap(({ file, code, light }) =>
  light === null ? [] : [{ file, code, light }],
);

describe('commentaires des programmes de la carte graphique', () => {
  it('partent de la fabrication, et eux seuls: mêmes jetons, mêmes directives', () => {
    expect(lightened.map((m) => m.file)).toContain(path.join('rendu', 'encre', 'matiere.ts'));
    for (const { file, code, light } of lightened) {
      const [before, after] = [pieces(program(code)), pieces(program(light))];
      expect(after.length, file).toBe(before.length);
      before.forEach((text, i) => {
        expect(tokens(after[i] ?? ''), `${file}, morceau ${String(i)}`).toEqual(tokens(text));
      });
    }
  });

  it('ne laissent rien derrière eux: plus un commentaire dans un programme', () => {
    const left = lightened.flatMap(({ file, light }) =>
      pieces(program(light))
        .filter((text) => /\b(?:void main|vec[234]|uniform)\b/.test(text))
        .flatMap((text) => text.split('\n').slice(0, -1))
        .filter((line) => line.includes('//'))
        .map((line) => `${file}: ${line.trim()}`),
    );
    expect(left).toEqual([]);
  });

  it('gardent les directives, les expressions, et tout texte qui n’est pas un programme', () => {
    const shader =
      'const a = `// tête\n#include <common>\n#define N 3 // trois\nvoid main() {\n\n  float x = ${n}; // ${n}\n}\n`;';
    expect(stripShaderNotes(shader)).toBe(
      'const a = `\n#include <common>\n#define N 3\nvoid main() {\n  float x = ${n}; // ${n}\n}\n`;',
    );
    expect(stripShaderNotes('const u = `https://exemple\n${x}`; // void main')).toBeNull();
    expect(stripShaderNotes('const a = `void main() {}`; // dehors')).toBeNull();
  });
});
