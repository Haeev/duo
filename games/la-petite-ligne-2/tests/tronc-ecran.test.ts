// L'écran d'un tronc et d'une boutique au sac plein, le vrai, dans Chromium: ce que l'appui envoie
// à la simulation et ce que l'écran répond.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Stack } from '../src/etat/joueur';
import { loadContent } from '../src/donnees/charger';
import { newSim } from './aides';
import { TRUNK, trunkFiles } from './aides-tronc';

const preinstalled = '/opt/pw-browsers/chromium';
const executablePath =
  process.env.DUO_CHROMIUM ?? (existsSync(preinstalled) ? preinstalled : undefined);
const available = executablePath !== undefined || existsSync(chromium.executablePath());
if (!available) process.stderr.write('tronc-ecran: aucun Chromium trouvé, écran réel sauté.\n');

describe.skipIf(!available)('écran de boutique: tronc et sac plein', () => {
  let server: ViteDevServer;
  let browser: Browser;
  let page: Page;

  beforeAll(async () => {
    server = await createServer({
      root: fileURLToPath(new URL('..', import.meta.url)),
      logLevel: 'silent',
      server: { port: 0, host: '127.0.0.1' },
    });
    await server.listen();
    browser = await chromium.launch(executablePath === undefined ? {} : { executablePath });
    page = await browser.newPage();
    const address = server.httpServer?.address();
    if (typeof address !== 'object' || address === null) throw new Error('serveur sans adresse');
    const url = `http://127.0.0.1:${String(address.port)}/vide.html`;
    await page.route(url, (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><body><script>charge = (file) => import(file)</script></body>',
      }),
    );
    await page.goto(url);
  }, 60_000);

  afterAll(async () => {
    await browser.close();
    await server.close();
  });

  /** Ouvre `shop`, appuie sur `keys`, rend les intentions envoyées et ce que dit l'écran. */
  async function press(
    shop: string,
    keys: string[],
    money: number,
    bag: 'vide' | 'plein',
  ): Promise<{ sent: unknown[]; said: string; why: string; read: string }> {
    const files = trunkFiles();
    const sim = newSim(loadContent(files));
    const me = sim.world.players[0];
    me.money = money;
    const full: Stack = { item: 'journal', count: 1 };
    if (bag === 'plein') {
      me.toolbar = me.toolbar.map(() => ({ ...full }));
      if (me.bag !== null) me.bag.slots = me.bag.slots.map(() => ({ ...full }));
    }
    return page.evaluate(
      async ({ files, world, shop, keys }) => {
        // Écrit dans la page: Vitest réécrirait un import dynamique d'ici pour Node.
        const { charge: load } = globalThis as unknown as {
          charge: (file: string) => Promise<Record<string, CallableFunction>>;
        };
        const { loadContent: read } = await load('/src/donnees/charger.ts');
        const { createShopScreen } = await load('/src/interface/boutique/ecran.ts');
        document.body.replaceChildren();
        const sent: unknown[] = [];
        const screen = createShopScreen?.(
          document.body,
          read?.(files),
          (intent: unknown) => sent.push(intent),
          (code: string) => code,
          0,
          () => true,
        ) as {
          open(shop: string, now: number): void;
          key(code: string, now: number): boolean;
          onEvent(event: object, me: number, now: number): void;
          frame(world: unknown, me: number, now: number): void;
        };
        screen.open(shop, 0);
        screen.frame(world, 0, 1);
        for (const code of keys) {
          if (code === 'achat')
            screen.onEvent(
              { type: 'shop_bought', player: 0, shop, item: 'pomme', count: 1 },
              0,
              10,
            );
          // Le merci laisse la place à la page: plus long que le temps de le lire.
          else if (code === 'attente') await new Promise((done) => setTimeout(done, 2500));
          else screen.key(code, 10);
          screen.frame(world, 0, 11);
        }
        const text = (query: string): string => document.querySelector(query)?.textContent ?? '';
        return { sent, said: text('.shop-say'), why: text('.shop-why'), read: text('.shop-page') };
      },
      { files, world: sim.world, shop, keys },
    );
  }

  it('devant un tronc, la touche de l’onglet Vendre ne fait rien: l’appui suivant achète', async () => {
    const { sent } = await press('tronc-factice', ['KeyE', 'Enter'], 100, 'vide');
    expect(sent).toEqual([
      { type: 'shop_buy', shop: 'tronc-factice', item: 'pomme', count: 1, chest: false },
    ]);
  });

  it('sac plein, l’écran dit que les poches sont pleines, et non que l’argent manque', async () => {
    for (const shop of ['tronc-factice', 'buvette-de-la-gare']) {
      const { sent, said, why } = await press(shop, ['Enter'], 5000, 'plein');
      expect(sent).toEqual([]);
      expect(said, shop).toMatch(/Poches pleines/);
      expect(why, shop).toMatch(/Poches pleines/);
    }
    const poor = await press('tronc-factice', ['Enter'], 10, 'vide');
    expect(poor.said).toBe('Il en manque.');
  });

  it('au repos, l’écriteau dit comment on paie; après l’achat, il remercie', async () => {
    const { said } = await press('tronc-factice', [], 100, 'vide');
    expect(said).toBe('Personne ne surveille: prends, et paie au tronc.');
    const after = await press('tronc-factice', ['achat'], 100, 'vide');
    expect(after.said).toBe('Merci pour la boîte.');
    // La une n'attend pas la fin du merci, et reste après lui (VC02).
    expect(after.read).toBe('La une du premier jour.');
    const read = await press('tronc-factice', ['achat', 'attente'], 100, 'vide');
    expect(read.said).toBe('Personne ne surveille: prends, et paie au tronc.');
    expect(read.read).toBe('La une du premier jour.');
  });

  it('fenêtre de 960, la une longue laisse la raison d’un refus dans le panneau', async () => {
    // Aussi longue que la plus longue des fiches livrées (166 signes).
    const pages = [
      'Le Petit Rail, à la une : « Un pigeon prend la banlieue de huit heures. » Il descend à l’arrêt suivant. Les contrôleurs hésitent encore sur le tarif, et le chef aussi.',
    ];
    const files = trunkFiles({
      unattended: { ...TRUNK.unattended, pages: [...pages, 'La suite.'] },
    });
    const { world } = newSim(loadContent(files));
    world.players[0].money = 10;
    await page.setViewportSize({ width: 960, height: 540 });
    for (const zoom of [1, 1.15]) {
      const cut = await page.evaluate(
        async ({ files, world, zoom }) => {
          const { charge: load } = globalThis as unknown as {
            charge: (file: string) => Promise<Record<string, CallableFunction>>;
          };
          const { loadContent: read } = await load('/src/donnees/charger.ts');
          const { createShopScreen } = await load('/src/interface/boutique/ecran.ts');
          // Toutes les feuilles de style du jeu, dans leur ordre.
          await load('/src/interface/index.ts');
          document.documentElement.dataset.lplStyle = 'encre';
          const layer = document.createElement('div');
          layer.className = 'lpl-ui';
          layer.style.zoom = String(zoom);
          document.body.replaceChildren(layer);
          const screen = createShopScreen?.(
            layer,
            read?.(files),
            () => undefined,
            (code: string) => code,
            0,
            () => true,
          ) as {
            open(shop: string, now: number): void;
            onEvent(event: object, me: number, now: number): void;
            frame(world: unknown, me: number, now: number): void;
          };
          screen.open('tronc-factice', 0);
          screen.frame(world, 0, 1);
          screen.onEvent(
            { type: 'shop_bought', player: 0, shop: 'tronc-factice', item: 'pomme', count: 1 },
            0,
            10,
          );
          screen.frame(world, 0, 11);
          await document.fonts.ready;
          for (const a of document.getAnimations()) if (a.playState !== 'finished') a.finish();
          const side = document.querySelector('.shop-side')?.getBoundingClientRect();
          if (side === undefined) return ['panneau absent'];
          return ['.shop-page', '.shop-btn', '.shop-why'].filter((query) => {
            const box = document.querySelector(query)?.getBoundingClientRect();
            return (
              box === undefined ||
              box.height === 0 ||
              box.top < side.top ||
              box.right > innerWidth ||
              box.bottom > Math.min(side.bottom, innerHeight)
            );
          });
        },
        { files, world, zoom },
      );
      expect(cut, `taille ${String(zoom)}`).toEqual([]);
    }
  });
});
