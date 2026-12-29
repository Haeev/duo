// Un noir qui dure n'est jamais muet: passé une seconde, un mot dit ce qui se passe.
import { afterEach, expect, it, vi } from 'vitest';
import { createVeil } from '../src/interface/voile';
import { installDom } from './aides-dom';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('le voile parle après une seconde de noir, et se tait dès que l’image revient', () => {
  installDom();
  const root = document.createElement('div');
  const veil = createVeil(root);
  // Le voile est la couche qui se voit; la zone lue par le lecteur d'écran est posée à côté.
  const layer = [...root.children].find((node) => node.className === 'lpl-ui') as HTMLElement;
  const shown = (): boolean => layer.hidden === false;
  const run = (seconds: number, dark: boolean): void => {
    for (let t = 0; t < seconds; t += 0.05) veil.frame(dark, 0.05);
  };
  run(0.9, true);
  expect(shown(), 'une coupure ordinaire reste nue').toBe(false);
  run(0.3, true);
  expect(shown()).toBe(true);
  expect(root.textContent).toContain('On prépare le décor');
  run(8, true);
  expect(shown(), 'tant que le noir dure').toBe(true);
  run(0.05, false);
  expect(shown()).toBe(false);
});
