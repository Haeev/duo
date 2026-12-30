// Les écrans de musique et de décoration remplissent leurs textes avec la règle commune d'élision.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { fillText, MUSIC_TEXTS } from '../src/interface/musique/textes';

describe('musique: la voix de l’autre', () => {
  it.each([
    ['Élise', 'La voix d’Élise'],
    ['Camille', 'La voix de Camille'],
  ])('%s', (nom, attendu) => {
    expect(fillText(MUSIC_TEXTS.partner, { nom })).toBe(attendu);
  });
});

describe('décoration', () => {
  // L'écran demande une page: sans elle, on contrôle qu'il n'a plus de remplissage à lui.
  it('remplit ses textes avec la règle commune', () => {
    const file = fileURLToPath(new URL('../src/interface/deco/deco.ts', import.meta.url));
    const source = readFileSync(file, 'utf8');
    expect(source).toContain("import { fill } from '../../elision';");
    expect(source).not.toMatch(/function fill\(/);
  });
});
