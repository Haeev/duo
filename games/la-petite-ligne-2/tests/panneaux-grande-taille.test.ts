// En grande taille d'interface (x1,15), un panneau calé sur `vw`/`vh` sort de l'écran: ces unités
// ignorent le zoom de l'interface. Les vrais écrans, dans Chromium, à la plus petite fenêtre admise.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { UI_SCALE_FACTOR } from '../src/interface/carnet/reglages-ui';

const preinstalled = '/opt/pw-browsers/chromium';
const executablePath =
  process.env.DUO_CHROMIUM ?? (existsSync(preinstalled) ? preinstalled : undefined);
const available = executablePath !== undefined || existsSync(chromium.executablePath());
if (!available) process.stderr.write('panneaux-grande-taille: aucun Chromium, essai sauté.\n');

describe.skipIf(!available)('panneaux à 960 points, à toute taille d’interface', () => {
  let server: ViteDevServer;
  let browser: Browser;
  let base = '';

  beforeAll(async () => {
    server = await createServer({
      root: fileURLToPath(new URL('..', import.meta.url)),
      logLevel: 'silent',
      server: { port: 0, host: '127.0.0.1' },
    });
    await server.listen();
    browser = await chromium.launch(executablePath === undefined ? {} : { executablePath });
    const address = server.httpServer?.address();
    if (typeof address !== 'object' || address === null) throw new Error('serveur sans adresse');
    base = `http://127.0.0.1:${String(address.port)}/src/interface`;
  }, 60_000);

  afterAll(async () => {
    await browser.close();
    await server.close();
  });

  it.each([
    [
      'le chantier',
      'chantier/demo/index.html#devis',
      '.site-panel',
      '.site-row, .site-panel button',
    ],
    ['la commande', 'commande/demo/index.html', '.lpl-order', '.lpl-order button'],
    [
      'l’éditeur de personnage',
      'editeur/demo/index.html',
      '.lpl-ed__panel, .lpl-ed__stage',
      '.lpl-ed__button, .lpl-ed__tabs',
    ],
    // Sa scène remplit la fenêtre au même rapport: rognée, une poule ou un bouton se perd.
    ['la basse-cour', 'basse-cour/demo/index.html', '.lpl-coop-stage', '.lpl-coop button'],
  ])(
    '%s tient dans la fenêtre',
    async (_, url, panel, parts) => {
      const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
      try {
        await page.goto(`${base}/${url}`);
        await page.waitForSelector(panel, { timeout: 60_000 });
        for (const zoom of Object.values(UI_SCALE_FACTOR)) {
          const { boxes, out } = await page.evaluate(
            async ({ panel, parts, zoom }) => {
              const layer = document.querySelector<HTMLElement>('.lpl-ui');
              if (layer === null) throw new Error('interface');
              // L'interface réécrit sa taille à chaque image: tenue ici.
              Reflect.deleteProperty(layer.style, 'zoom');
              layer.style.setProperty('zoom', String(zoom));
              Object.defineProperty(layer.style, 'zoom', {
                get: () => String(zoom),
                set: () => undefined,
                configurable: true,
              });
              await document.fonts.ready;
              for (const a of document.getAnimations())
                if (a.effect?.getComputedTiming().endTime !== Infinity) a.finish();
              const boxes = [...document.querySelectorAll(panel)].map((node) => {
                const { left, top, right, bottom } = node.getBoundingClientRect();
                return { left, top, right: innerWidth - right, bottom: innerHeight - bottom };
              });
              // Rien de ce qu'il porte ne dépasse de son cadre.
              const out = [...document.querySelectorAll(parts)].flatMap((node) => {
                const frame = node.closest(panel)?.getBoundingClientRect();
                const box = node.getBoundingClientRect();
                const inside =
                  frame !== undefined && box.left >= frame.left - 1 && box.right <= frame.right + 1;
                return inside || box.width === 0 ? [] : [node.className];
              });
              return { boxes, out };
            },
            { panel, parts, zoom },
          );
          expect(boxes.length).toBeGreaterThan(0);
          expect(out, `taille ${String(zoom)}, hors du cadre`).toEqual([]);
          for (const box of boxes)
            for (const [side, room] of Object.entries(box))
              expect(room, `taille ${String(zoom)}, ${side}`).toBeGreaterThan(-1);
        }
      } finally {
        await page.close();
      }
    },
    90_000,
  );
});
