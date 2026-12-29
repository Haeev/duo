// Au noir (ouverture, départ, arrivée), l'interface attend, et le dit si le noir dure (JT03, JV03).
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createVeil } from '../src/interface/voile';
import { installDom } from './aides-dom';

beforeEach(() => {
  installDom();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it('retient l’interface tant que l’image est au noir, et n’en dit mot qu’au bout d’une seconde', () => {
  const veil = createVeil(document.body);
  const sign = document.body.lastElementChild as HTMLElement;
  expect(veil.frame(true, 0.4)).toBe(true);
  expect(sign.hidden).toBe(true);
  veil.frame(true, 0.7);
  expect(sign.hidden).toBe(false);
  expect(sign.textContent).toContain('décor');
  expect(veil.frame(false, 0.1)).toBe(false);
  expect(sign.hidden).toBe(true);
  veil.frame(true, 0.4);
  expect(sign.hidden).toBe(true);
});
