// Jeu abîmé: sa carte dans la bibliothèque, ses textes, et l'invité qui ne peut pas rejoindre (IT02).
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

async function open(scenario: string): Promise<Page> {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 2,
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${origin}/?scenario=${scenario}`);
  await page.evaluate(() => document.fonts.ready);
  return page;
}

async function library(scenario: string): Promise<Page> {
  const page = await open(scenario);
  await page.getByTestId('onglet-bibliotheque').click();
  await expect(page.getByTestId('ecran-bibliotheque')).toBeVisible();
  return page;
}

async function fits(page: Page, name: string): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(
    false,
  );
  await page.screenshot({ path: path.join(SCREENSHOTS, `${name}.png`) });
}

const intentions = (page: Page): Promise<string[]> =>
  page.evaluate(
    () => (globalThis as { __fauxPontIntentions?: string[] }).__fauxPontIntentions ?? [],
  );

for (const [scenario, state, text] of [
  ['jeu-abime-disque-plein', 'disk-full', /il n.y a plus de place sur le disque\. Libère/],
  ['jeu-abime-hors-ligne', 'offline', /Duo le réinstallera dès qu.il aura Internet\./],
  ['jeu-abime-retenu', 'failed', /Ton antivirus les retient peut-être\s: autorise Duo/],
] as const)
  test(`${scenario}: la carte reste, dit pourquoi, et propose les deux gestes`, async () => {
    const page = await library(scenario);
    const card = page.locator('.vignette-abimee');
    await expect(card).toHaveAttribute('data-etat', state);
    await expect(card).toContainText('Abîmé sur cet ordinateur');
    const id = (await card.getAttribute('data-testid')) ?? '';
    await expect(page.getByTestId(`${id}-texte`)).toContainText(text);
    await expect(page.getByTestId('bibliotheque-vide')).toHaveCount(0);
    await expect(page.getByText('Jouer quand même')).toHaveCount(0);
    // La promesse d'Internet ne se fait que quand elle est vraie.
    await expect(page.getByText('aura Internet')).toHaveCount(state === 'offline' ? 1 : 0);
    await fits(page, scenario);
    await page.getByTestId(`${id}-reessayer`).click();
    await page.getByTestId(`${id}-fichier`).click();
    expect(await intentions(page)).toEqual(
      expect.arrayContaining(['update:retry', 'library:install-file']),
    );
    await page.close();
  });

test('pendant la réparation: aucun bouton, et la progression en ligne', async () => {
  const page = await library('jeu-abime-repare');
  await expect(page.locator('.vignette-abimee')).toHaveAttribute('data-etat', 'mending');
  await expect(page.getByText(/Tes sauvegardes ne sont pas touchées/)).toBeVisible();
  await expect(page.locator('.vignette-cadre button')).toHaveCount(0);
  await fits(page, 'jeu-abime-repare');
  await page.close();
  const online = await library('jeu-abime-telecharge');
  await expect(online.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
  await fits(online, 'jeu-abime-telecharge');
  await online.close();
});

test('au clavier: la carte prend le focus, ne lance rien, et mène à ses boutons', async () => {
  const page = await library('jeu-abime-retenu');
  const card = page.locator('.vignette-abimee');
  await expect(card).toBeFocused();
  await page.waitForTimeout(350);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  expect(await intentions(page)).not.toContain('salon:open');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Réessayer' })).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await intentions(page)).toContain('update:retry');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Installer depuis un fichier' })).toBeFocused();
  await page.close();
});

for (const [scenario, text] of [
  ['invitation-jeu-abime', /est abîmé sur cet ordinateur\s: répare-le .* pour rejoindre Sacha/],
  ['invitation-jeu-absent', /Tu n.as pas ce jeu sur cet ordinateur/],
] as const)
  test(`${scenario}: « Rejoindre » ne se clique pas, et la bibliothèque s’ouvre`, async () => {
    const page = await open(scenario);
    await expect(page.getByTestId('invitation-bloquee-raison')).toContainText(text);
    await expect(page.getByTestId('invitation-rejoindre')).toBeDisabled();
    await expect(page.getByTestId('invitation-bibliotheque')).toBeFocused();
    await fits(page, scenario);
    await page.waitForTimeout(350);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('ecran-bibliotheque')).toBeVisible();
    await expect(page.getByTestId('invitation-bloquee')).toHaveCount(0);
    expect(await intentions(page)).not.toContain('salon:join');
    await page.close();
  });
