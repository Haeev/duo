/**
 * Deux captures en série par scène (avant le coup, pendant), dans la page d'essai du retour des
 * gestes (`index.html`). Le serveur de développement doit tourner:
 *   pnpm exec vite --port 5181 &
 *   node src/rendu/gestes/demo/capture.ts <dossier> [adresse]
 * Lancé par Node tel quel (types effacés).
 */
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from '@playwright/test';

interface Probe {
  gestes?: {
    ready: boolean;
    error: string | null;
    step(frames: number, dt: number): void;
    strike(): void;
    stats(): unknown;
  };
}

const out = process.argv[2] ?? 'captures';
const base = process.argv[3] ?? 'http://localhost:5181';
/** Après le coup: la secousse est à son plus fort, les particules en l'air. */
const DURING: Readonly<Record<string, number>> = { arbre: 0.2, terre: 0.12 };

async function shoot(page: Page, scene: string): Promise<void> {
  await page.goto(`${base}/src/rendu/gestes/demo/index.html?scene=${scene}`);
  await page.waitForFunction(
    () => {
      const g = (window as unknown as Probe).gestes;
      return g !== undefined && (g.ready || g.error !== null);
    },
    undefined,
    { timeout: 180_000 },
  );
  const error = await page.evaluate(() => (window as unknown as Probe).gestes?.error ?? null);
  if (error !== null) throw new Error(error);
  await page.evaluate(() => (window as unknown as Probe).gestes?.step(1, 1 / 30));
  await page.screenshot({ path: join(out, `${scene}-1-avant.png`), timeout: 120_000 });
  const frames = Math.round((DURING[scene] ?? 0.15) * 30);
  const stats = await page.evaluate((n) => {
    const g = (window as unknown as Probe).gestes;
    g?.strike();
    g?.step(n, 1 / 30);
    return g?.stats();
  }, frames);
  await page.screenshot({ path: join(out, `${scene}-2-pendant.png`), timeout: 120_000 });
  process.stdout.write(`${scene}: ${JSON.stringify(stats)}\n`);
}

mkdirSync(out, { recursive: true });
// Le Chromium préinstallé de l'environnement, comme `tests/rendu-encre/playwright.config.ts`.
const preinstalled = '/opt/pw-browsers/chromium';
const executablePath =
  process.env.DUO_CHROMIUM ?? (existsSync(preinstalled) ? preinstalled : undefined);
const browser = await chromium.launch({
  ...(executablePath === undefined ? {} : { executablePath }),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const scene of ['arbre', 'terre']) {
    const page = await browser.newPage({ viewport: { width: 1536, height: 864 } });
    const logs: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') logs.push(m.text());
    });
    page.on('pageerror', (e) => logs.push(e.message));
    await shoot(page, scene);
    if (logs.length > 0) process.stdout.write(`${scene}, console: ${logs.join(' | ')}\n`);
    await page.close();
  }
} finally {
  await browser.close();
}
