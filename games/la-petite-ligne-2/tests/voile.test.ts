// Au noir (ouverture, départ, arrivée), l'interface attend, et le dit si le noir dure (JT03, JV03).
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createVeil } from '../src/interface/voile';
import { installDom } from './aides-dom';

beforeEach(() => {
  installDom();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it('retient l’interface tant que l’image est au noir, et n’en dit mot qu’au bout d’un instant', () => {
  const veil = createVeil(document.body);
  const sign = document.body.lastElementChild as HTMLElement;
  expect(veil.frame(true, 0.3)).toBe(true);
  expect(sign.hidden).toBe(true);
  veil.frame(true, 0.2);
  expect(sign.hidden).toBe(false);
  expect(sign.textContent).toContain('décor');
  expect(veil.frame(false, 0.1)).toBe(false);
  expect(sign.hidden).toBe(true);
  veil.frame(true, 0.3);
  expect(sign.hidden).toBe(true);
});

it('a sa propre classe, avec le style du signe d’attente des écrans: les deux ne se confondent pas', () => {
  createVeil(document.body);
  const layer = document.body.lastElementChild as HTMLElement;
  expect(layer.querySelector('.lpl-voile')?.textContent).toContain('décor');
  expect(layer.querySelector('.lpl-attente')).toBeNull();
  const css = readFileSync(new URL('../src/interface/interface.css', import.meta.url), 'utf8');
  expect(css).toMatch(/\.lpl-ui \.lpl-attente,\s*\.lpl-ui \.lpl-voile \{/);
});

it('ajoute une ligne quand une touche est notée, et l’ôte dès qu’elle ne l’est plus', () => {
  const veil = createVeil(document.body);
  const sign = document.body.querySelector<HTMLElement>('.lpl-voile');
  if (sign === null) throw new Error('voile');
  veil.frame(true, 0.5, undefined, { kept: true });
  const [first, second] = sign.textContent.split('\n');
  expect(first).toBe('On prépare le décor...');
  expect(second).toMatch(/^C’est noté/);
  expect(document.body.querySelector('.voile-dit')?.textContent).toBe(sign.textContent);
  veil.frame(true, 0.1, undefined, { kept: false });
  expect(sign.textContent).toBe(first);
  const css = readFileSync(new URL('../src/interface/interface.css', import.meta.url), 'utf8');
  expect(css, 'le retour à la ligne se voit').toMatch(/\.lpl-voile \{[^}]*white-space: pre;/);
});
