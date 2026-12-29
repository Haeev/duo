// Deux ordinateurs qui ne sont pas à la même heure, et fichier du réseau refait: ce que l'écran dit.
import { existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, expect, test, type Browser, type Page } from '@playwright/test';
import { APP_DIR, SCREENSHOTS } from './duo';

const RENDERER = path.join(APP_DIR, 'out', 'renderer');
const CLOUD_CHROMIUM = '/opt/pw-browsers/chromium';
const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
};

let server: Server;
let browser: Browser;
let origin = '';

test.beforeAll(async () => {
  await mkdir(SCREENSHOTS, { recursive: true });
  server = createServer((request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    const file = path.join(RENDERER, pathname === '/' ? 'index.html' : pathname);
    readFile(file).then(
      (body) => {
        response.writeHead(200, {
          'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
        });
        response.end(body);
      },
      () => response.writeHead(404).end(),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (typeof address === 'object' && address !== null)
    origin = `http://127.0.0.1:${String(address.port)}`;
  browser = await chromium.launch(
    existsSync(chromium.executablePath()) ? {} : { executablePath: CLOUD_CHROMIUM },
  );
});

test.afterAll(async () => {
  await browser.close();
  server.close();
});

async function open(scenario: string, manualClock = false): Promise<Page> {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 2,
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (manualClock) await page.clock.install();
  await page.goto(`${origin}/?scenario=${scenario}`);
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(
    false,
  );
  return page;
}

test('heures différentes: lequel corriger, et où', async () => {
  for (const [scenario, name, texts] of [
    ['horloge-ici', '63-heure-fausse-ici', ['cet ordinateur paraît fausse', '2020', 'Réglages']],
    ['horloge-labas', '64-heure-fausse-en-face', ['de Sacha paraît fausse', 'Sacha peut']],
    ['horloge-salon', '65-heures-differentes-au-salon', ['pas à la même heure', 'Vérifiez']],
  ] as const) {
    const page = await open(scenario);
    const card = page.getByTestId('ecart-horloge');
    for (const text of texts) await expect(card).toContainText(text);
    await expect(card).toContainText('Elles sont bien enregistrées');
    await page.screenshot({ path: path.join(SCREENSHOTS, `${name}.png`) });
    await page.close();
  }
});

test('fichier du réseau refait: dit une fois, jusqu’à « J’ai compris »', async () => {
  const page = await open('memoire-refaite');
  await expect(page.getByRole('alert')).toContainText('en a refait un');
  await expect(page.getByRole('alert').getByRole('button')).toHaveText('J’ai compris');
  await page.close();
});

test('les deux heures avancent à l’écran', async () => {
  const page = await open('horloge-ici', true);
  const card = page.getByTestId('ecart-horloge');
  await expect(card).toContainText('11:04');
  await page.clock.fastForward('02:00');
  await expect(card).toContainText('11:06');
  await expect(card).toContainText('18:42');
  await page.close();
});

test('invité sorti du salon pendant une coupure: la fin ramène à l’accueil', async () => {
  const page = await open('fin-sans-salon');
  await expect(page.getByTestId('fin-retour-salon')).toHaveText('Retour à l’accueil');
  await page.close();
});
