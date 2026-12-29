// Écrans des sauvegardes, du score et des échecs d'écriture (ADR 0030), dans Chromium seul avec le
// faux pont: rien ne dépasse à 1280x720, la partie neuve se confirme, le bandeau tient dans sa bande.
import { existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, expect, test, type Browser, type Page } from '@playwright/test';
import { APP_DIR, SCREENSHOTS } from './duo';

const RENDERER = path.join(APP_DIR, 'out', 'renderer');
const OUT = process.env.DUO_CAPTURES_DIR ?? SCREENSHOTS;
const CLOUD_CHROMIUM = '/opt/pw-browsers/chromium';
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};
let server: Server;
let origin = '';
let browser: Browser;

test.beforeAll(async () => {
  await mkdir(OUT, { recursive: true });
  server = createServer((request, response) => {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
    const file = path.join(RENDERER, pathname === '/' ? 'index.html' : pathname);
    readFile(file).then(
      (body) => {
        response.writeHead(200, {
          'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
        });
        response.end(body);
      },
      () => {
        response.writeHead(404).end();
      },
    );
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve();
    });
  });
  const address = server.address();
  if (typeof address === 'object' && address !== null)
    origin = `http://127.0.0.1:${String(address.port)}`;
  // Navigateur de Playwright s'il est installé, sinon celui de l'environnement cloud.
  browser = await chromium.launch(
    existsSync(chromium.executablePath()) ? {} : { executablePath: CLOUD_CHROMIUM },
  );
});

test.afterAll(async () => {
  await browser.close();
  server.close();
});

async function open(scenario: string, size = { width: 1280, height: 720 }): Promise<Page> {
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: 2 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${origin}/?scenario=${scenario}`);
  await page.evaluate(() => document.fonts.ready);
  return page;
}

/** Aucun texte coupé ni défilement horizontal. */
async function fits(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(
    false,
  );
}

const shot = (page: Page, name: string, fullPage = false): Promise<Buffer> =>
  page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage });

test('C17: une partie neuve demande confirmation; « Garder » ne change rien', async () => {
  const page = await open('salon-hote');
  await expect(page.getByTestId('sauvegarde-continue')).toBeChecked();
  await page.getByTestId('sauvegarde-new').click();
  await expect(page.getByTestId('nouvelle-partie-confirmer')).toBeVisible();
  await expect(page.getByTestId('nouvelle-partie-retour')).toBeFocused();
  await fits(page);
  await shot(page, '02-partie-neuve-confirmation');
  await page.getByTestId('nouvelle-partie-retour').click();
  await expect(page.getByTestId('sauvegarde-continue')).toBeChecked();
  const sent = (): Promise<string[]> =>
    page.evaluate(
      () => (globalThis as { __fauxPontIntentions?: string[] }).__fauxPontIntentions ?? [],
    );
  expect(await sent()).not.toContain('salon:save-choice');
  await page.getByTestId('sauvegarde-new').click();
  await page.getByTestId('nouvelle-partie-confirmer').click();
  await expect(page.getByTestId('sauvegarde-new')).toBeChecked();
  await expect(page.getByTestId('sauvegarde-mise-de-cote')).toContainText('pas effacée');
  expect(await sent()).toContain('salon:save-choice');
  await page.close();
});

test('C16 et C19: copie chez l’autre, score cumulé et historique complet', async () => {
  const page = await open('salon-hote', { width: 1536, height: 1300 });
  await expect(page.getByTestId('sauvegarde-copie')).toContainText('aussi chez Sacha');
  await expect(page.getByTestId('salon-score')).toContainText('Toutes vos séances réunies');
  await expect(page.getByTestId('salon-score')).toContainText('12 séances');
  await expect(page.getByTestId('salon-score')).toContainText(
    '1 séance de moins de 5 min, non comptée',
  );
  await expect(page.getByTestId('salon-score')).not.toContainText('Avancement');
  await expect(page.getByTestId('sauvegarde-avancement')).toContainText('35');
  await fits(page);
  await shot(page, '01-salon-copie-et-score');
  await page.close();

  const full = await open('salon-historique');
  await expect(full.getByTestId('historique-complet')).toBeVisible();
  await fits(full);
  await shot(full, '03-historique-complet');
  await full.getByTestId('historique-fermer').click();
  await expect(full.getByTestId('historique-complet')).toHaveCount(0);
  await full.close();
});

test('divergence: dite, et l’autre sauvegarde se reprend', async () => {
  const page = await open('salon-divergence', { width: 1536, height: 864 });
  await expect(page.getByTestId('sauvegarde-note')).toContainText('deux parties différentes');
  await shot(page, '04-divergence', true);
  await page.getByTestId('sauvegarde-copies').click();
  await expect(page.getByTestId('copie-ligne')).toHaveCount(4);
  await fits(page);
  await shot(page, '05-reprendre-une-autre-sauvegarde');
  await page.getByTestId('copie-reprendre').first().click();
  await expect(page.getByTestId('copies-liste')).toHaveCount(0);
  await page.close();
});

const intentions = (page: Page): Promise<string[]> =>
  page.evaluate(
    () => (globalThis as { __fauxPontIntentions?: string[] }).__fauxPontIntentions ?? [],
  );

/** Entrée est ignorée 300 ms après un changement d'écran (`keyboard.ts`): un joueur lit d'abord. */
const enter = async (page: Page): Promise<void> => {
  await page.waitForTimeout(350);
  await page.keyboard.press('Enter');
};

/** Arguments envoyés avec cette intention, dans l'ordre. */
const sentWith = async (page: Page, channel: string): Promise<unknown[]> => {
  const channels = await intentions(page);
  const args = await page.evaluate(
    () => (globalThis as { __fauxPontArguments?: unknown[] }).__fauxPontArguments ?? [],
  );
  return args.filter((_, index) => channels[index] === channel);
};

test('HX03: deux parties sans lien: montrées aux deux, l’hôte choisit au clavier', async () => {
  const page = await open('salon-choix', { width: 1536, height: 1000 });
  await expect(page.getByTestId('sauvegarde-note')).toContainText('deux parties différentes');
  await expect(page.getByTestId('salon-pret')).toBeDisabled();
  await expect(page.getByTestId('salon-aide')).toContainText('Choisis d’abord');
  const first = page.getByTestId('choix-partie').first();
  await expect(first).toContainText('Aubrune, jour 12');
  await expect(first).toContainText('dernière sauvegarde hier');
  await expect(first).toContainText('dernière séance de 1');
  await fits(page);
  await shot(page, '22-choisir-entre-deux-parties');
  // Au clavier seul, depuis l'ouverture du salon: Entrée ne choisit rien par accident.
  await expect(page.getByTestId('salon-pret')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('choix-partie')).toHaveCount(2);
  let label: string | null | undefined = null;
  for (let step = 0; step < 12 && label?.includes('jour 40') !== true; step += 1) {
    await page.keyboard.press('Tab');
    label = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  }
  expect(label).toContain('jour 40');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('choix-parties')).toHaveCount(0);
  await expect(page.getByTestId('salon-pret')).toBeFocused();
  await expect(page.getByTestId('salon-pret')).toBeEnabled();
  // Le jour 40 est la partie de l'autre ordinateur.
  expect(await sentWith(page, 'salon:choose-save')).toEqual([{ keep: 'there' }]);
  await page.close();
  const guest = await open('salon-choix-invite', { width: 1280, height: 900 });
  await expect(guest.getByTestId('sauvegarde-note')).toContainText('C’est à Sacha de choisir');
  await expect(guest.getByTestId('choix-partie')).toHaveCount(2);
  // Celle de l'hôte d'abord, sur les deux écrans.
  await expect(guest.getByTestId('choix-partie').first()).toContainText(
    'sur l’ordinateur de Sacha',
  );
  await expect(guest.getByTestId('choix-continuer')).toHaveCount(0);
  await fits(guest);
  await shot(guest, '23-choix-vu-de-l-invite');
  await guest.close();
});

test('HV03, HY04, HY05: partie ailleurs, écartée mais absente, laissée par l’hôte', async () => {
  const host = await open('salon-partie-ailleurs', { width: 1280, height: 900 });
  await expect(host.getByTestId('sauvegarde-note')).toContainText('c’est à Sacha d’héberger');
  await fits(host);
  await shot(host, '24-partie-ailleurs-en-face');
  await host.close();
  const guest = await open('salon-partie-ailleurs-invite', { width: 1280, height: 900 });
  await expect(guest.getByTestId('sauvegarde-note')).toContainText('c’est à toi d’héberger');
  await fits(guest);
  await guest.close();
  const absent = await open('salon-divergence-absente', { width: 1280, height: 900 });
  await expect(absent.getByTestId('sauvegarde-note')).toContainText(
    'restée sur l’ordinateur de Sacha',
  );
  await absent.getByTestId('sauvegarde-reessayer').click();
  expect(await intentions(absent)).toContain('salon:retry-saves');
  await fits(absent);
  await shot(absent, '25-partie-ecartee-restee-en-face');
  await absent.close();
  const left = await open('salon-partie-laissee', { width: 1280, height: 900 });
  await expect(left.getByTestId('sauvegarde-note')).toContainText('a choisi de jouer sans');
  await fits(left);
  await shot(left, '26-l-hote-joue-sans-vue-de-l-invite');
  await left.close();
  const refused = await open('partie-refusee-chez-hote');
  await expect(refused.getByText('Sacha choisit la suite')).toBeVisible();
  await shot(refused, '27-reprise-impossible-chez-l-hote');
  await refused.close();
});

test('HY03, HY05, HY07: jamais « Réessaie » sans bouton, et l’accord se retire', async () => {
  const big = await open('salon-partie-trop-grosse', { width: 1280, height: 900 });
  await expect(big.getByTestId('sauvegarde-reessayer')).toHaveCount(0);
  await expect(big.getByTestId('salon-aide')).not.toContainText('Réessaie');
  await expect(big.getByTestId('salon-aide')).toContainText('Fais héberger');
  await big.close();
  const failed = await open('salon-copie-echouee', { width: 1280, height: 900 });
  await failed.getByTestId('copie-reessayer').click();
  expect(await intentions(failed)).toContain('salon:retry-saves');
  await failed.close();
  const page = await open('salon-partie-pas-recue', { width: 1280, height: 900 });
  await page.getByTestId('sauvegarde-sans-elle').click();
  await page.getByTestId('sans-elle-confirmer').click();
  await expect(page.getByTestId('salon-pret')).toBeEnabled();
  await page.getByTestId('sauvegarde-attendre').click();
  await expect(page.getByTestId('salon-pret')).toBeDisabled();
  await page.close();
});

test('HE01, HE02, HE05, HZ05: ce que chacun lit d’une partie en danger ou ailleurs', async () => {
  const guest = await open('salon-duo-ancien-invite-avec-partie', { width: 1280, height: 900 });
  await expect(guest.getByTestId('sauvegarde-copie')).toContainText('Aubrune, jour 40');
  await expect(guest.getByTestId('sauvegarde-copie')).toContainText('c’est à toi d’héberger');
  await fits(guest);
  await shot(guest, '28-hote-ancien-partie-chez-l-invite');
  await guest.close();
  const pause = await open('pause-hote-n-enregistre-plus');
  await expect(pause.getByTestId('pause-sauvegarde')).toContainText('sur l’ordinateur de Sacha');
  await shot(pause, '29-l-hote-n-enregistre-plus-vu-de-l-invite');
  await pause.close();
  const copies = await open('salon-parties-anciennes');
  await copies.getByTestId('sauvegarde-copies').click();
  await expect(copies.getByTestId('copie-ligne').first()).toContainText('réessaie plus tard');
  await expect(copies.getByTestId('copie-ligne').last()).toContainText('partie plus ancienne');
  await fits(copies);
  await shot(copies, '30-parties-plus-anciennes');
  await copies.close();
  const older = await open('salon-partie-pas-recue', { width: 1280, height: 900 });
  await expect(older.getByTestId('sauvegarde-note')).toContainText('dernière sauvegarde');
  await older.getByTestId('sauvegarde-sans-elle').click();
  await expect(older.getByTestId('sans-elle-laissee')).toContainText('dernière sauvegarde');
  await expect(older.getByTestId('sans-elle-jouee')).toContainText('dernière sauvegarde');
  await older.close();
});

test('HY01: Échap répond toujours, même si une fenêtre disparaît d’elle-même', async () => {
  const page = await open('salon-partie-arrivee-entre-temps', { width: 1280, height: 900 });
  await page.getByTestId('sauvegarde-sans-elle').click();
  await expect(page.getByTestId('sans-elle-confirmer')).toBeVisible();
  await expect(page.getByTestId('sans-elle-confirmer')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('fenetre-action')).toBeVisible();
  await page.close();
  const countdown = await open('salon-decompte-historique');
  await expect(countdown.getByTestId('decompte')).toBeVisible();
  await countdown.keyboard.press('Escape');
  await expect.poll(() => intentions(countdown)).toContain('salon:ready');
  await countdown.close();
});

test('HY02: tout l’historique se lit au clavier', async () => {
  const page = await open('salon-historique');
  await page.getByTestId('historique-fermer').focus();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByTestId('historique-complet')).toBeFocused();
  const last = page.getByTestId('historique-complet').getByTestId('historique-entree').last();
  await expect(last).not.toBeInViewport();
  await page.keyboard.press('End');
  await expect(last).toBeInViewport();
  await page.close();
});

test('comparaison en cours: le départ attend', async () => {
  const page = await open('salon-comparaison');
  await expect(page.getByTestId('salon-pret')).toBeDisabled();
  await expect(page.getByTestId('salon-aide')).toContainText('compare les sauvegardes');
  await page.close();
  const old = await open('salon-duo-ancien');
  await expect(old.getByTestId('sauvegarde-copie')).toContainText('plus ancien');
  await expect(old.getByTestId('salon-pret')).toBeEnabled();
  const alone = await open('salon-duo-ancien-avec-partie');
  await expect(alone.getByTestId('sauvegarde-copie')).toContainText('c’est à Sacha d’héberger');
  await alone.close();
  await shot(old, '06-autre-duo-plus-ancien');
  await old.close();
  const guest = await open('salon-duo-ancien-invite');
  await expect(guest.getByTestId('sauvegarde-copie')).toContainText('que sur son ordinateur');
  await shot(guest, '14-hote-duo-plus-ancien-vu-de-l-invite');
  await guest.close();
});

test('HR01: partie plus avancée pas reçue: dite aux deux, réessayer, ou confirmer', async () => {
  const page = await open('salon-partie-pas-recue', { width: 1280, height: 900 });
  await expect(page.getByTestId('sauvegarde-note')).toContainText('sur l’ordinateur de Sacha');
  await expect(page.getByTestId('sauvegarde-copie')).toHaveCount(0);
  await expect(page.getByTestId('salon-pret')).toBeDisabled();
  await fits(page);
  await shot(page, '15-partie-pas-recue');
  await page.getByTestId('sauvegarde-reessayer').click();
  await page.getByTestId('sauvegarde-sans-elle').click();
  await expect(page.getByTestId('sans-elle-retour')).toBeFocused();
  await shot(page, '16-jouer-sans-elle');
  await page.getByTestId('sans-elle-confirmer').click();
  expect(
    await page.evaluate(
      () => (globalThis as { __fauxPontIntentions?: string[] }).__fauxPontIntentions ?? [],
    ),
  ).toEqual(expect.arrayContaining(['salon:retry-saves', 'salon:accept-older']));
  await page.close();
  const guest = await open('salon-partie-pas-livree', { width: 1280, height: 900 });
  await expect(guest.getByTestId('sauvegarde-note')).toContainText('est sur cet ordinateur');
  await expect(guest.getByTestId('sauvegarde-reessayer')).toBeEnabled();
  await expect(guest.getByTestId('sauvegarde-sans-elle')).toHaveCount(0);
  await fits(guest);
  await shot(guest, '17-partie-pas-livree-vue-de-l-invite');
  await guest.close();
});

test('HR12: fermeture en cours, dite', async () => {
  const page = await open('fermeture');
  await expect(page.getByTestId('ecran-fermeture')).toContainText('enregistre et se ferme');
  await expect(page.getByTestId('ecran-fermeture')).toContainText('20 secondes au plus');
  await shot(page, '18-fermeture');
  await page.close();
});

test('C18: l’échec se voit en jeu, en pause et à la fin, sans « Progression enregistrée »', async () => {
  // Bande de la vue plateforme par-dessus le jeu (`BAND_WIDTH` et `BAND_HEIGHT` de window.ts).
  const band = await open('sauvegarde-echec', { width: 720, height: 120 });
  await expect(band.getByTestId('bandeau-sauvegarde')).toContainText('disque');
  const box = await band.locator('.bandeau-sauvegarde').boundingBox();
  expect(box?.y ?? -1).toBeGreaterThanOrEqual(0);
  expect((box?.y ?? 0) + (box?.height ?? 999)).toBeLessThanOrEqual(120);
  await shot(band, '07-bandeau-echec-en-jeu');
  await band.close();
  const pause = await open('pause-sauvegarde-echec');
  await expect(pause.getByTestId('pause-sauvegarde')).toContainText('Sauvegarde impossible');
  await expect(pause.getByTestId('pause-reprendre')).toBeVisible();
  await shot(pause, '08-pause-echec');
  await pause.close();
  const end = await open('fin-non-enregistree');
  await expect(end.getByTestId('fin-non-enregistree')).toContainText('Dernière sauvegarde');
  await expect(end.getByText('Progression enregistrée')).toHaveCount(0);
  await fits(end);
  await shot(end, '09-fin-non-enregistree');
  await end.close();
});

test('message d’une sauvegarde refusée par le jeu', async () => {
  const page = await open('sauvegarde-refusee');
  await expect(page.getByTestId('sauvegarde-refusee-compris')).toBeFocused();
  await expect(page.getByText('Rien n’a été effacé')).toBeVisible();
  await shot(page, '10-sauvegarde-refusee');
  await page.close();
});

test('ordinateur d’en face remplacé, ou sauvegarde illisible chez lui', async () => {
  const page = await open('salon-autre-ordinateur', { width: 1536, height: 1300 });
  await expect(page.getByTestId('score-ailleurs')).toContainText(
    'dont 9 séances avec un autre ordinateur',
  );
  await expect(page.getByTestId('historique-entree').nth(1)).toContainText(
    'Avec un autre ordinateur',
  );
  await fits(page);
  await shot(page, '20-seances-avec-un-autre-ordinateur');
  await page.close();
  const unread = await open('salon-partie-illisible-en-face', { width: 1280, height: 900 });
  await expect(unread.getByTestId('sauvegarde-note')).toContainText('n’arrive pas à lire');
  await unread.getByTestId('sauvegarde-sans-elle').click();
  await expect(unread.getByText('Duo ne sait pas ce que contient')).toBeVisible();
  await fits(unread);
  await shot(unread, '21-sauvegarde-illisible-en-face');
  await unread.close();
});

test('HA01, HC04: sauvegarde retrouvée nommée avant « Continuer », reprise confirmée', async () => {
  const page = await open('salon-sauvegarde-retrouvee', { width: 1280, height: 900 });
  await expect(page.getByTestId('sauvegarde-note')).toContainText('Aubrune, jour 41');
  await expect(page.getByTestId('sauvegarde-note')).toContainText('Aubrune, jour 39');
  await fits(page);
  await shot(page, '31-sauvegarde-retrouvee');
  await page.getByTestId('sauvegarde-retrouvee').click();
  expect(await sentWith(page, 'salon:restore-save')).toEqual([{ id: 'b'.repeat(64) }]);
  await page.getByTestId('sauvegarde-copies').click();
  await expect(page.getByTestId('copies-davantage')).toBeVisible();
  await page.getByTestId('copie-reprendre').first().click();
  await expect(page.getByTestId('copie-choisie')).toContainText('Avancement');
  await expect(page.getByTestId('copie-retour')).toBeFocused();
  // Entrée ne reprend rien par accident.
  await enter(page);
  await expect(page.getByTestId('copies-liste')).toBeVisible();
  expect(await sentWith(page, 'salon:restore-save')).toHaveLength(1);
  await page.getByTestId('copie-reprendre').first().click();
  await fits(page);
  await shot(page, '32-reprendre-confirme-par-son-nom');
  await page.getByTestId('copie-confirmer').click();
  expect(await sentWith(page, 'salon:restore-save')).toHaveLength(2);
  await expect(page.getByTestId('copie-confirmer')).toHaveCount(0);
  await page.close();
  const old = await open('salon-parties-anciennes');
  await old.getByTestId('sauvegarde-copies').click();
  await expect(old.getByTestId('copies-anciennes')).toBeVisible();
  await old.close();
});

test('HA02, HA03, HA05: une fin non enregistrée se dit partout pareil', async () => {
  for (const [scenario, id, text, name] of [
    ['fin-perdue', 'fin-perdue', 'ne répond plus', '33-fin-perdue'],
    ['fin-perdue-en-face', 'fin-perdue', 'sur l’ordinateur de Sacha', '34-fin-perdue-en-face'],
    ['fin-en-cours', 'fin-en-cours', 'enregistre votre partie', '35-fin-en-cours'],
    ['fin-sans-sauvegarde', 'fin-derniere', 'Rien n’a été enregistré', '36-rien-enregistre'],
    ['arret', 'arret-jeu-derniere', 'Dernière sauvegarde', '37-plantage'],
    ['arret-non-enregistre', 'arret-jeu-non-enregistree', 'plein', '38-plantage-non-enregistre'],
  ] as const) {
    const page = await open(scenario);
    await expect(page.getByTestId(id)).toContainText(text);
    await expect(page.getByText('Progression enregistrée')).toHaveCount(0);
    await fits(page);
    await shot(page, name);
    await page.close();
  }
});

test('HA04, HC02: disque muet: départ gardé, et la perte dite avant de quitter', async () => {
  const salon = await open('salon-disque-muet', { width: 1280, height: 900 });
  await expect(salon.getByTestId('salon-pret')).toBeDisabled();
  await expect(salon.getByTestId('salon-aide')).toContainText('attendez avant de jouer');
  await shot(salon, '39-salon-disque-muet');
  await salon.close();
  const pause = await open('pause-disque-muet');
  await expect(pause.getByTestId('pause-sauvegarde')).toContainText('vous repartirez de cette');
  await pause.getByTestId('pause-retour-salon').click();
  await expect(pause.getByTestId('arret-texte')).toContainText('sera perdu');
  await expect(pause.getByText('enregistre à l’aube')).toHaveCount(0);
  await fits(pause);
  await shot(pause, '40-arreter-disque-muet');
  await pause.close();
  const quit = await open('quitter-disque-muet');
  await expect(quit.getByTestId('quitter-perte')).toContainText('sera perdu');
  await shot(quit, '41-quitter-disque-muet');
  await quit.close();
  const closing = await open('fermeture-disque-muet');
  await expect(closing.getByTestId('ecran-fermeture')).toContainText('essaie encore');
  await closing.close();
});

test('HC07: le focus ne se perd ni en acceptant de jouer sans elle, ni en y renonçant', async () => {
  const page = await open('salon-partie-pas-recue', { width: 1280, height: 900 });
  await page.getByTestId('sauvegarde-sans-elle').focus();
  await enter(page);
  await expect(page.getByTestId('sans-elle-retour')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByTestId('sans-elle-confirmer')).toBeFocused();
  await enter(page);
  await expect(page.getByTestId('sauvegarde-attendre')).toBeVisible();
  await expect(page.getByTestId('salon-pret')).toBeFocused();
  await page.getByTestId('sauvegarde-attendre').focus();
  await enter(page);
  await expect(page.getByTestId('sauvegarde-sans-elle')).toBeVisible();
  await expect(page.getByTestId('salon-pret')).toBeFocused();
  await page.close();
});

test('HF01, HD02: la sauvegarde retrouvée se choisit avant de partir, et l’invité la lit', async () => {
  const page = await open('salon-sauvegarde-retrouvee', { width: 1280, height: 900 });
  await expect(page.getByTestId('salon-pret')).toBeDisabled();
  await expect(page.getByTestId('salon-aide')).toContainText('Choisis d’abord');
  await expect(page.getByTestId('sauvegarde-note')).toContainText('mise de côté, pas effacée');
  await expect(page.getByTestId('choix-partie')).toHaveCount(2);
  await page.getByTestId('sauvegarde-garder').click();
  expect(await intentions(page)).toContain('salon:keep-save');
  await expect(page.getByTestId('salon-pret')).toBeEnabled();
  await expect(page.getByTestId('salon-pret')).toBeFocused();
  await page.close();
  const there = await open('salon-sauvegarde-retrouvee-en-face', { width: 1280, height: 900 });
  await expect(there.getByTestId('sauvegarde-note')).toContainText('c’est à Sacha d’héberger');
  await expect(there.getByTestId('sauvegarde-retrouvee')).toHaveCount(0);
  await expect(there.getByTestId('sauvegarde-garder')).toBeVisible();
  await fits(there);
  await shot(there, '42-retrouvee-en-face');
  await there.close();
  const guest = await open('salon-sauvegarde-retrouvee-invite', { width: 1280, height: 900 });
  await expect(guest.getByTestId('sauvegarde-note')).toContainText('c’est à toi d’héberger');
  await expect(guest.getByTestId('sauvegarde-garder')).toHaveCount(0);
  await fits(guest);
  await shot(guest, '43-retrouvee-chez-l-invite');
  await guest.close();
});

test('HF04, HD05: disque muet vu de l’invité, arrêt brutal et hôte disparu', async () => {
  const guest = await open('salon-disque-muet-invite', { width: 1280, height: 900 });
  await expect(guest.getByTestId('sauvegarde-note')).toContainText('l’ordinateur de Sacha');
  await shot(guest, '44-disque-muet-vu-de-l-invite');
  await guest.close();
  const host = await open('salon-disque-muet', { width: 1280, height: 900 });
  await expect(host.getByTestId('sauvegarde-note')).toContainText('relance Duo');
  await host.getByTestId('sauvegarde-copies').click({ force: true });
  await expect(host.getByTestId('copies-liste')).toHaveCount(0);
  await host.close();
  for (const [scenario, text, name] of [
    ['arret-brutal', 'arrêté d’un coup', '45-arret-brutal'],
    ['hote-disparu', 'ne répond plus', '46-hote-disparu'],
  ] as const) {
    const page = await open(scenario);
    await expect(page.getByRole('alertdialog')).toContainText(text);
    await fits(page);
    await shot(page, name);
    await page.close();
  }
});

test('bouton inerte: la raison se lit à côté, et s’en va avec l’empêchement', async () => {
  const page = await open('salon-retrouvee-comparaison', { width: 1280, height: 900 });
  await expect(page.getByTestId('sauvegarde-garder')).toBeDisabled();
  await expect(page.getByTestId('sauvegarde-geste')).toContainText('compare les sauvegardes');
  await page.getByTestId('sauvegarde-garder').click({ force: true });
  expect(await intentions(page)).not.toContain('salon:keep-save');
  await page.getByTestId('sauvegarde-copies').click();
  await page.getByTestId('copie-reprendre').first().click();
  await expect(page.getByTestId('copie-confirmer')).toBeDisabled();
  await expect(page.getByRole('alertdialog').getByTestId('sauvegarde-geste')).toContainText(
    'compare les sauvegardes',
  );
  await page.close();
  const free = await open('salon-sauvegarde-retrouvee', { width: 1280, height: 900 });
  await expect(free.getByTestId('sauvegarde-garder')).toBeEnabled();
  await expect(free.getByTestId('sauvegarde-geste')).toHaveCount(0);
  await free.close();
});

test('réglages du jeu non lus: dits au joueur, en jeu et en pause', async () => {
  const band = await open('reglages-non-lus', { width: 720, height: 120 });
  await expect(band.getByTestId('bandeau-sauvegarde')).toContainText('Ils sont gardés');
  const box = await band.locator('.bandeau-sauvegarde').boundingBox();
  expect(box?.y ?? -1).toBeGreaterThanOrEqual(0);
  expect((box?.y ?? 0) + (box?.height ?? 999)).toBeLessThanOrEqual(120);
  await shot(band, '47-reglages-non-lus');
  await band.close();
  const pause = await open('pause-reglages-non-lus');
  await expect(pause.getByTestId('pause-reglages')).toContainText('prochaine partie');
  await fits(pause);
  await shot(pause, '48-pause-reglages-non-lus');
  await pause.close();
});

test('« C’est parti » pendant la comparaison: la raison est dite, puis le bouton revit', async () => {
  const page = await open('salon-comparaison-finie');
  await expect(page.getByTestId('salon-pret')).toBeDisabled();
  await expect(page.getByTestId('salon-aide')).toContainText('compare les sauvegardes');
  await page.getByTestId('salon-pret').click({ force: true });
  expect(await intentions(page)).not.toContain('salon:ready');
  await expect(page.getByTestId('salon-pret')).toBeEnabled();
  await expect(page.getByTestId('salon-pret')).toBeFocused();
  await expect(page.getByTestId('salon-aide')).toContainText('dès que vous avez dit');
  await enter(page);
  await expect.poll(() => intentions(page)).toContain('salon:ready');
  await page.close();
});

test('HH03: sauvegarde d’avant, aux dates douteuses: les deux se montrent, le départ reste libre', async () => {
  const page = await open('salon-sauvegarde-doute', { width: 1536, height: 864 });
  const note = page.getByTestId('sauvegarde-note');
  await expect(note).toContainText('Les dates ne suffisent pas');
  await expect(note).toContainText('Sans choix, vous continuez la partie proposée');
  await expect(page.getByTestId('choix-partie')).toHaveCount(2);
  await expect(page.getByTestId('choix-parties')).toContainText('Sauvegarde sans nom');
  await expect(page.getByTestId('choix-parties')).toContainText('enregistrée hier');
  await expect(page.getByTestId('choix-parties')).toContainText('enregistrée le ');
  await expect(page.getByTestId('choix-parties')).not.toContainText('dernière');
  await expect(page.getByTestId('choix-parties')).not.toContainText('la plus récente');
  await expect(page.getByTestId('salon-pret')).toBeEnabled();
  await fits(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await fits(page);
  await page.setViewportSize({ width: 1536, height: 864 });
  await shot(page, '49-sauvegarde-aux-dates-douteuses');
  await page.close();
  const guest = await open('salon-sauvegarde-doute-invite', { width: 1280, height: 900 });
  await expect(guest.getByTestId('sauvegarde-note')).toContainText('C’est à Sacha de choisir');
  await expect(guest.getByTestId('sauvegarde-note')).toContainText(
    'Sans choix, vous continuez la partie proposée',
  );
  await fits(guest);
  await guest.close();
  const fresh = await open('salon-sauvegarde-doute-neuve', { width: 1280, height: 900 });
  await expect(fresh.getByTestId('sauvegarde-note')).toContainText('vous commencez une nouvelle');
  await fresh.close();
});

test('« Jouer sans elle » puis une retrouvée: « Réessayer » et « l’attendre » restent là', async () => {
  const page = await open('salon-retrouvee-sans-elle', { width: 1536, height: 864 });
  await expect(page.getByTestId('sauvegarde-retrouvee')).toBeVisible();
  await expect(page.getByTestId('sauvegarde-reessayer')).toBeVisible();
  await expect(page.getByTestId('sauvegarde-aussi-sans')).toContainText('l’ordinateur de Sacha');
  await expect(page.getByTestId('sauvegarde-aussi-sans')).toContainText('Aubrune, jour 45');
  await expect(page.getByTestId('choix-parties')).not.toContainText('la plus récente');
  await fits(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await fits(page);
  await page.setViewportSize({ width: 1536, height: 864 });
  await shot(page, '50-retrouvee-sans-la-partie-d-en-face');
  await page.getByTestId('sauvegarde-attendre').click();
  expect(await intentions(page)).toContain('salon:await-older');
  await page.close();
});

test('dates douteuses, au clavier: Entrée par habitude ne lance rien, puis chacun des choix', async () => {
  const page = await open('salon-sauvegarde-doute', { width: 1536, height: 864 });
  await expect(page.getByTestId('sauvegarde-choix')).toBeFocused();
  await enter(page);
  expect(await intentions(page)).not.toContain('salon:ready');
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('sauvegarde-retrouvee')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('sauvegarde-garder')).toBeFocused();
  await enter(page);
  expect(await intentions(page)).toContain('salon:keep-save');
  await expect(page.getByTestId('salon-pret')).toBeFocused();
  await enter(page);
  expect(await intentions(page)).toContain('salon:ready');
  await page.close();
  const free = await open('salon-sauvegarde-doute', { width: 1536, height: 864 });
  await expect(free.getByTestId('sauvegarde-choix')).toBeFocused();
  await free.keyboard.press('Shift+Tab');
  await expect(free.getByTestId('salon-pret')).toBeFocused();
  await enter(free);
  expect(await intentions(free)).toContain('salon:ready');
  await free.close();
});

test('« Jouer sans elle » et une retrouvée, au clavier et chez l’invité', async () => {
  const page = await open('salon-retrouvee-sans-elle', { width: 1536, height: 864 });
  await expect(page.getByTestId('salon-pret')).toBeFocused();
  await enter(page);
  expect(await intentions(page)).not.toContain('salon:ready');
  for (const id of ['retrouvee', 'garder', 'reessayer', 'attendre']) {
    await page.keyboard.press('Tab');
    await expect(page.getByTestId(`sauvegarde-${id}`)).toBeFocused();
  }
  await enter(page);
  expect(await intentions(page)).toContain('salon:await-older');
  await page.close();
  const guest = await open('salon-retrouvee-sans-elle-invite', { width: 1536, height: 864 });
  await expect(guest.getByTestId('sauvegarde-note')).toContainText('C’est à Sacha de choisir');
  await expect(guest.getByTestId('sauvegarde-aussi-sans')).toContainText('Aubrune, jour 45');
  await expect(guest.getByTestId('sauvegarde-attendre')).toHaveCount(0);
  await fits(guest);
  await shot(guest, '51-retrouvee-sans-elle-vue-de-l-invite');
  await guest.close();
});

test('horloge changée: écrite après, sans aucune date, chez l’hôte et chez l’invité', async () => {
  const page = await open('salon-sauvegarde-horloge', { width: 1536, height: 864 });
  await expect(page.getByTestId('salon-pret')).toBeDisabled();
  for (const id of ['sauvegarde-note', 'choix-parties'])
    for (const word of ['hier', 'décembre', 'aujourd’hui', 'enregistrée'])
      await expect(page.getByTestId(id)).not.toContainText(word);
  await expect(page.getByTestId('sauvegarde-note')).toContainText('leurs dates ne valent rien');
  await expect(page.getByTestId('choix-parties')).toContainText('écrite après la partie proposée');
  await fits(page);
  await shot(page, '52-sauvegarde-horloge-changee');
  await page.setViewportSize({ width: 1280, height: 900 });
  await fits(page);
  await page.close();
  const guest = await open('salon-sauvegarde-horloge-invite', { width: 1536, height: 864 });
  await expect(guest.getByTestId('salon-sauvegarde-invite')).toContainText('Partie proposée');
  await expect(guest.getByTestId('salon-sauvegarde-invite')).not.toContainText('hier');
  await expect(guest.getByTestId('sauvegarde-note')).toContainText('C’est à Sacha de choisir');
  await fits(guest);
  await guest.close();
  const neuve = await open('salon-sauvegarde-horloge-neuve-invite', { width: 1280, height: 900 });
  await expect(neuve.getByTestId('salon-sauvegarde-invite')).toContainText('Nouvelle partie');
  await expect(neuve.getByTestId('sauvegarde-note')).toContainText(
    'Partie déjà enregistrée : « Aubrune, jour 39',
  );
  await neuve.close();
});

test('HM05, HM08: le bloc du choix se dit et se voit; l’invité ne lit pas « choisie »', async () => {
  const page = await open('salon-sauvegarde-doute', { width: 1536, height: 864 });
  const block = page.getByTestId('sauvegarde-choix');
  await expect(block).toBeFocused();
  await expect(block).toHaveAccessibleName(/Entrée ne lance rien ici/);
  await expect(block).toHaveAccessibleDescription(/Les dates ne suffisent pas/);
  const outline = (): Promise<string> =>
    block.evaluate((node) => getComputedStyle(node).outlineStyle);
  expect(await outline()).toBe('solid');
  // Un clic du joueur dans le texte n'y dessine pas de cadre.
  await page.getByTestId('salon-pret').focus();
  await page.getByTestId('sauvegarde-note').click();
  expect(await outline()).toBe('none');
  await page.close();
  const guest = await open('salon-retrouvee-sans-elle-invite', { width: 1280, height: 900 });
  await expect(guest.getByTestId('salon-sauvegarde-invite')).not.toContainText('choisie par');
  await expect(guest.getByTestId('sauvegarde-aussi-sans')).toContainText('plus avancée');
  await fits(guest);
  await guest.close();
});

test('HO02, HO06: trente sauvegardes sans nom: distinguées, repliées, et la liste garde sa place', async () => {
  const page = await open('salon-sans-nom', { width: 1536, height: 864 });
  await page.getByTestId('sauvegarde-copies').click();
  const rows = page.getByTestId('copie-ligne');
  await expect(rows).toHaveCount(7);
  await expect(page.getByTestId('copies-liste')).toContainText('peut-être faussée');
  await fits(page);
  await shot(page, '53-sauvegardes-sans-nom');
  await page.getByTestId('copies-sans-nom').click();
  await expect(rows).toHaveCount(32);
  const names = await rows.locator('.libelle').allTextContents();
  expect(new Set(names).size).toBe(32);
  // La date fausse n'est pas lue pour vraie, et une date inconnue ne se devine pas.
  const wrong = rows.filter({ hasText: 'jour 12' }).getByTestId('copie-reprendre');
  await expect(wrong).toHaveAccessibleName(/peut-être faussée/);
  const last = rows.last().getByTestId('copie-reprendre');
  await expect(last).toHaveAccessibleName(/date inconnue/);
  await last.click();
  await page.getByTestId('copie-retour').click();
  await expect(rows.last().getByTestId('copie-reprendre')).toBeFocused();
  await expect(rows.last()).toBeInViewport();
  await page.close();
});

test('HO04, HO05, HO08, HL05: ce qui se lancera, l’invité prévenu, et ce que l’écran envoie', async () => {
  const free = await open('salon-sauvegarde-doute', { width: 1280, height: 900 });
  await expect(free.getByTestId('salon-partie')).toContainText('Aubrune, jour 39');
  await free.getByTestId('sauvegarde-garder').click();
  expect(await sentWith(free, 'salon:keep-save')).toEqual([{ id: 'b'.repeat(64) }]);
  await free.close();
  const guest = await open('salon-sauvegarde-horloge-invite', { width: 1280, height: 900 });
  await expect(guest.getByTestId('salon-pret')).toBeDisabled();
  await expect(guest.getByTestId('salon-aide')).toContainText('Sacha choisit d’abord');
  await expect(guest.getByTestId('salon-partie')).toHaveCount(0);
  await guest.close();
  const copies = await open('salon-parties-anciennes');
  await copies.getByTestId('sauvegarde-copies').click();
  const held = copies.getByTestId('copie-ligne').filter({ hasText: 'occupée' });
  await expect(held.getByTestId('copie-reprendre')).toBeDisabled();
  await copies.close();
});

test('HN01: ordinateur non reconnu: le code se compare, « Plus tard » par défaut, au clavier', async () => {
  const page = await open('rattachement', { width: 1536, height: 864 });
  const window = page.getByRole('alertdialog');
  await expect(window).toContainText('Duo ne le reconnaît pas');
  await expect(window).toContainText('Compare avec l’écran de Sacha');
  const code = page.getByTestId('rattachement-code');
  await expect(code).toHaveText('482 913');
  // Chiffre par chiffre, et non « quatre cent quatre-vingt-deux mille ».
  await expect(code).toHaveAccessibleName('Code à comparer : 4, 8, 2, 9, 1, 3');
  await expect(page.getByTestId('rattachement-plus-tard')).toBeFocused();
  await fits(page);
  await shot(page, '54-ordinateur-non-reconnu');
  await enter(page);
  expect(await intentions(page)).toEqual(['pairing:later']);
  await expect(page.getByTestId('rattachement-rappel')).toContainText('attend d’être relié');
  await fits(page);
  await shot(page, '55-rappel-a-l-accueil');
  await page.getByTestId('rattachement-rouvrir').click();
  await expect(window).toBeVisible();
  await page.waitForTimeout(350);
  await page.keyboard.press('Escape');
  await expect(window).toHaveCount(0);
  await page.close();
  const here = await open('rattachement-ici', { width: 1536, height: 864 });
  await expect(here.getByRole('alertdialog')).toContainText('ne reconnaît pas celui-ci');
  await fits(here);
  await shot(here, '56-ordinateur-non-reconnu-chez-l-autre');
  await here.getByTestId('rattachement-meme').click();
  expect(await intentions(here)).toEqual(['pairing:accept']);
  await expect(here.getByTestId('rattachement-accord')).toContainText('En attente de Sacha');
  await expect(here.getByTestId('rattachement-meme')).toBeDisabled();
  await here.close();
  for (const [scenario, text] of [
    ['rattachement-inconnu', 'Un ordinateur inconnu se présente sous le nom de Sacha'],
    ['rattachement-muet', 'Mets Duo à jour sur l’ordinateur de Sacha'],
  ] as const) {
    const other = await open(scenario, { width: 1280, height: 720 });
    await expect(other.getByRole('alertdialog')).toContainText(text);
    await fits(other);
    await other.close();
  }
});

test('HI01, HO07: chaque bouton de relance dit ce qu’il refait', async () => {
  const failed = await open('salon-copie-echouee', { width: 1280, height: 900 });
  await expect(failed.getByTestId('copie-reessayer')).toHaveText(
    'Renvoyer la copie de la partie à Sacha',
  );
  await expect(
    failed.getByRole('button', { name: 'Renvoyer la copie de la partie à Sacha' }),
  ).toBeVisible();
  await shot(failed, '57-copie-echouee');
  await failed.close();
  const missing = await open('salon-partie-pas-recue', { width: 1280, height: 900 });
  await expect(missing.getByTestId('sauvegarde-reessayer')).toHaveText(
    'Réessayer avec l’ordinateur de Sacha',
  );
  await missing.close();
});

test('HI02, HI04: « Ce n’est pas le même code » est une réponse, et l’avis reste jusqu’à « J’ai compris »', async () => {
  const page = await open('rattachement', { width: 1536, height: 864 });
  const different = page.getByRole('button', { name: 'Ce n’est pas le même code' });
  await expect(different).toHaveClass(/bouton/);
  await different.click();
  expect(await intentions(page)).toEqual(['pairing:refuse']);
  const notice = page.getByRole('alert');
  await expect(notice).toContainText('Rien n’a été envoyé ni effacé');
  await page.waitForTimeout(7000);
  await expect(notice).toBeVisible();
  await shot(page, '58-codes-differents');
  // Au clavier: Échap le ferme, et le focus revient où il était.
  await page.getByTestId('onglet-bibliotheque').focus();
  await page.getByRole('button', { name: 'J’ai compris' }).focus();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('onglet-bibliotheque')).toBeFocused();
  await expect(notice).toHaveCount(0);
  await page.close();
});

test('HI03, HI05, HI08, HQ04: « Plus tard », l’attente, un Duo ancien et les parties d’avant se disent', async () => {
  const first = await open('rattachement-premier-lancement', { width: 1280, height: 800 });
  await expect(first.getByTestId('ecran-recherche')).toContainText('à confirmer');
  await expect(first.getByTestId('ecran-recherche')).not.toContainText('Recherche en cours');
  await expect(first.getByTestId('rattachement-rouvrir')).toBeVisible();
  await fits(first);
  await shot(first, '59-a-confirmer-au-premier-lancement');
  await first.close();
  const waiting = await open('rattachement-attente', { width: 1280, height: 720 });
  await expect(waiting.getByTestId('rattachement-accord')).toContainText(
    'Tu peux fermer cette fenêtre',
  );
  await expect(waiting.getByTestId('rattachement-accord')).toContainText(
    'vous comparerez un nouveau code',
  );
  await expect(waiting.getByTestId('rattachement-plus-tard')).toHaveText('Fermer');
  await shot(waiting, '60-accord-donne');
  await waiting.close();
  const old = await open('rattachement-muet', { width: 1280, height: 720 });
  await expect(old.getByRole('alertdialog')).not.toContainText('Compare');
  await expect(old.getByRole('alertdialog').getByRole('button')).toHaveCount(1);
  await shot(old, '61-duo-trop-ancien');
  await old.close();
  for (const [scenario, text] of [
    ['rattachement-parti', 'n’est plus visible'],
    ['rattachement-relie-a-part', 'c’est à toi d’héberger'],
  ] as const) {
    const page = await open(scenario, { width: 1280, height: 720 });
    await expect(page.getByRole('alert')).toContainText(text);
    await page.close();
  }
});

test('HI06: une sauvegarde sans nom ni date garde son repère', async () => {
  const page = await open('salon-sans-nom', { width: 1536, height: 864 });
  await page.getByTestId('sauvegarde-copies').click();
  await page.getByTestId('copies-sans-nom').click();
  const last = page.getByTestId('copie-ligne').last();
  await expect(last).toContainText('repère 0029');
  await page.close();
});
