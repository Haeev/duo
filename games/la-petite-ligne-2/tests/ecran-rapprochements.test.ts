// Le vrai écran des papiers, dans Chromium: chez l'invité, l'état d'un dossier conclu part avant ses
// événements. La dernière carte et la conclusion doivent se lire quand même, sans rien d'autre dessous.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContent } from '../src/donnees/charger';
import { hautefonteFiles } from './aides-hautefonte';
import { wait } from './aides-l3';
import { bothSeated, CASE, caseDef, solve } from './aides-rapprochements';

// Même recherche de Chromium que `boutique-lot.test.ts`.
const preinstalled = '/opt/pw-browsers/chromium';
const executablePath =
  process.env.DUO_CHROMIUM ?? (existsSync(preinstalled) ? preinstalled : undefined);
const available = executablePath !== undefined || existsSync(chromium.executablePath());
if (!available) process.stderr.write('ecran-rapprochements: aucun Chromium, écran réel sauté.\n');

describe.skipIf(!available)('écran des Rapprochements', () => {
  let files: Awaited<ReturnType<typeof hautefonteFiles>>;
  // La fabrication du lieu (4 s) se prépare hors du cas.
  beforeAll(async () => {
    files = Object.fromEntries(
      Object.entries(await hautefonteFiles()).filter(([file]) => !file.endsWith('/foule.json')),
    );
  });

  it('la fin d’un dossier se lit quand l’état l’a déjà retiré, sans billet resté dessous', async () => {
    const content = loadContent(files);
    const sim = bothSeated(content);
    const { links, question } = caseDef(content, CASE);
    for (const link of links.slice(0, 5)) solve(sim, CASE, link.id);
    wait(sim, 3);
    // Midi pile approche: le billet du rendez-vous est à l'écran.
    sim.world.minutes = 660;
    const before = structuredClone(sim.world);
    const events = solve(sim, CASE, links.at(-1)?.id ?? '').filter(
      (e) => e.type === 'archive_linked' || e.type === 'archive_closed',
    );
    expect(events).toHaveLength(2);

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
      const seen = await page.evaluate(
        async ({ files, before, after, events }) => {
          // Écrit dans la page: Vitest réécrirait un import dynamique d'ici pour Node.
          const { charge: load } = globalThis as unknown as {
            charge: (file: string) => Promise<Record<string, CallableFunction>>;
          };
          await load('/src/simulation/noyau/systemes-de-lieu-tous.ts');
          const { loadContent: read } = await load('/src/donnees/charger.ts');
          const { createArchiveScreen } = await load('/src/interface/rapprochements/index.ts');
          let world = before;
          const screen = createArchiveScreen?.({
            layer: document.body,
            content: read?.(files) as unknown,
            world: () => world,
            local: () => 1,
            send: () => undefined,
            keyLabel: (code: string) => code,
            keyTarget: window,
          }) as { frame(ms: number): void; onEvent(event: object): void; isOpen(): boolean };
          const text = (part: string): string => {
            const node = document.querySelector<HTMLElement>(`.lpl-archives__${part}`);
            return node === null || node.hidden ? '' : node.innerText.replace(/\s+/g, ' ');
          };
          const press = (): void => {
            window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
          };
          const look = (): { open: boolean; card: string; meeting: string } => ({
            open: screen.isOpen(),
            card: text('carte'),
            meeting: text('rendez-vous'),
          });
          screen.frame(16);
          const out = [look()];
          world = after;
          screen.frame(300);
          for (const event of events) screen.onEvent(event);
          for (let i = 0; i < 3; i++) {
            screen.frame(16);
            out.push(look());
            screen.frame(700);
            press();
          }
          return out;
        },
        { files, before, after: sim.world, events },
      );
      expect(seen[0]).toMatchObject({ open: true, card: '' });
      expect(seen[0]?.meeting).toContain('Midi pile');
      expect(seen[1]).toMatchObject({ open: true, meeting: '' });
      expect(seen[1]?.card).toContain(links.at(-1)?.thread);
      expect(seen[2]).toMatchObject({ open: true, meeting: '' });
      expect(seen[2]?.card).toContain(question.slice(0, 12));
      expect(seen[3]).toMatchObject({ open: false });
    } finally {
      await browser.close();
      await server.close();
    }
  }, 60_000);
});
