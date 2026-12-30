// La boutique est créée une fois, au départ d'Aubrune; les commerces d'un lieu à lots (ADR 0029)
// arrivent après. Le vrai écran, dans Chromium: Nanou doit répondre avec ses mots à elle.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { beforeAll, describe, expect, it } from 'vitest';
import { PAQUET } from '../outils/lieu/source';
import { readLots } from '../outils/lots-lieux';
import { loadContent } from '../src/donnees/charger';
import { newSim } from './aides';
import { wait } from './aides-l3';
import { askToLeave, shareAll } from './aides-lots';
import { HAUTEFONTE, hautefonteFiles } from './aides-hautefonte';

const preinstalled = '/opt/pw-browsers/chromium';
const executablePath =
  process.env.DUO_CHROMIUM ?? (existsSync(preinstalled) ? preinstalled : undefined);
const available = executablePath !== undefined || existsSync(chromium.executablePath());
if (!available) process.stderr.write('boutique-lot: aucun Chromium trouvé, écran réel sauté.\n');

describe.skipIf(!available)('boutique d’un lieu arrivé après coup', () => {
  let files: Awaited<ReturnType<typeof hautefonteFiles>>;
  beforeAll(async () => {
    files = await hautefonteFiles();
  }, 30_000);

  it('l’achat et le refus au kiosque ont les répliques de Nanou', async () => {
    const { start, lotOf } = shareAll(files, readLots(PAQUET));
    const lot = Object.fromEntries(
      Object.entries(lotOf(HAUTEFONTE)).filter(([file]) => !file.endsWith('/foule.json')),
    );
    const sim = newSim(loadContent({ ...start, ...lot }));
    askToLeave(sim, HAUTEFONTE, null);
    wait(sim, 2);
    expect(sim.world.common.place).toBe(HAUTEFONTE);

    const server = await createServer({
      root: fileURLToPath(new URL('..', import.meta.url)),
      logLevel: 'silent',
      server: { port: 0, host: '127.0.0.1' },
    });
    const browser = await chromium.launch(executablePath === undefined ? {} : { executablePath });
    try {
      await server.listen();
      const address = server.httpServer?.address();
      if (typeof address !== 'object' || address === null) throw new Error('serveur sans adresse');
      const page = await browser.newPage();
      const url = `http://127.0.0.1:${String(address.port)}/vide.html`;
      await page.route(url, (route) =>
        route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><body><script>charge = (file) => import(file)</script></body>',
        }),
      );
      await page.goto(url);
      const said = await page.evaluate(
        async ({ start, lot, world, place }) => {
          // Écrit dans la page: Vitest réécrirait un import dynamique d'ici pour Node.
          const { charge: load } = globalThis as unknown as {
            charge: (file: string) => Promise<Record<string, CallableFunction>>;
          };
          const { loadContent: read } = await load('/src/donnees/charger.ts');
          const { createPlaceLoader } = await load('/src/donnees/lieux-a-la-demande.ts');
          const { createShopScreen } = await load('/src/interface/boutique/ecran.ts');
          const content: unknown = read?.(start, new Set([place]));
          const screen = createShopScreen?.(
            document.body,
            content,
            () => undefined,
            (code: string) => code,
            0,
            () => true,
          ) as {
            open(shop: string, now: number): void;
            onEvent(event: object, me: number, now: number): void;
            frame(world: unknown, me: number, now: number): void;
          };
          const loader = createPlaceLoader?.({ content, read: () => Promise.resolve(lot) }) as {
            load(places: string[]): Promise<void>;
          };
          await loader.load([place]);
          const shop = 'kiosque-de-la-gare';
          screen.open(shop, performance.now());
          const out: string[] = [];
          for (const event of [
            { type: 'shop_bought', player: 0, shop, item: 'plan-de-ville', count: 1 },
            { type: 'refused', player: 0, reason: 'not-enough-money', target: shop },
          ]) {
            screen.onEvent(event, 0, performance.now());
            screen.frame(world, 0, performance.now());
            out.push(document.querySelector('.shop-say')?.textContent ?? '');
          }
          return out;
        },
        { start, lot, world: sim.world, place: HAUTEFONTE },
      );
      expect(said[0]).toContain("je l'entends très bien, celle-là");
      expect(said[1]).toContain('Cette oreille-là compte juste');
    } finally {
      await browser.close();
      await server.close();
    }
  }, 60_000);
});
