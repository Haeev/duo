// Jeu sain dont la mise à jour échoue: Internet n'est accusé que s'il manque. Et la version fournie avec
// Duo, jouée parce que la plus récente est abîmée, le dit (FP04).
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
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
        const type = TYPES[path.extname(file)] ?? 'application/octet-stream';
        response.writeHead(200, { 'content-type': type });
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

async function library(scenario: string): Promise<Page> {
  const page = await browser.newPage({
    viewport: { width: 1536, height: 864 },
    deviceScaleFactor: 2,
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${origin}/?scenario=${scenario}`);
  await page.evaluate(() => document.fonts.ready);
  await page.getByTestId('onglet-bibliotheque').click();
  return page;
}
const shoot = (page: Page, name: string): Promise<Buffer> =>
  page.screenshot({ path: path.join(SCREENSHOTS, `${name}.png`) });

for (const [scenario, text] of [
  ['maj-hors-ligne', /Vérifie la connexion à Internet/],
  ['maj-coupee', /n.a pas abouti\. Réessaie dans un moment/],
  ['maj-disque-plein', /plus de place sur le disque/],
  ['maj-tenue', /un autre programme retient ses fichiers/],
  ['maj-refusee', /le fichier reçu n.est pas bon/],
  ['maj-echec', /si cela recommence, redémarre l.ordinateur/],
] as const)
  test(`${scenario}: la vraie cause`, async () => {
    const page = await library(scenario);
    const banner = page.getByTestId('maj-jeu-temoin');
    await expect(banner).toContainText(text);
    await expect(banner.getByText(/Internet/)).toHaveCount(scenario === 'maj-hors-ligne' ? 1 : 0);
    await expect(page.getByTestId('maj-jeu-temoin-jouer')).toBeVisible();
    await shoot(page, scenario);
    await page.close();
  });

for (const [scenario, text] of [
  ['recente-abimee', /est abîmée sur cet ordinateur\s: Duo la répare/],
  ['recente-abimee-attente', /Duo n.a pas encore pu la réparer/],
] as const)
  test(`${scenario}: l’ancienne se joue, et le dit`, async () => {
    const page = await library(scenario);
    const line = page.getByTestId('recente-abimee-jeu-temoin');
    await expect(line).toContainText(text);
    await expect(line).toContainText(/tu joues à la version 1\.0\.0\. Tes sauvegardes ne sont pas/);
    await expect(page.getByTestId('jeu-jeu-temoin')).toBeEnabled();
    await shoot(page, scenario);
    await page.close();
  });

test('le serveur répond mal: Internet n’est pas accusé', async () => {
  const page = await library('maj-serveur');
  const banner = page.getByTestId('maj-jeu-temoin');
  await expect(banner).toContainText(/n.a pas abouti\. Réessaie dans un moment/);
  await expect(banner.getByText(/Internet/)).toHaveCount(0);
  await page.close();
});

test('la récente se remet, et le jeu attend: rien ne promet d’y jouer', async () => {
  const page = await library('recente-abimee-en-route');
  await expect(page.getByTestId('jeu-jeu-temoin')).toBeDisabled();
  const line = page.getByTestId('recente-abimee-jeu-temoin');
  await expect(line).toContainText(/Duo la remet en place\. Tes sauvegardes/);
  await expect(line).not.toContainText(/tu joues/);
  await shoot(page, 'recente-abimee-en-route');
  await page.close();
});

test('la récente ne se répare pas: la cause, et « Réessayer »', async () => {
  const page = await library('recente-abimee-attente');
  await expect(page.getByTestId('recente-abimee-jeu-temoin')).toContainText(/plus de place/);
  const retry = page.getByTestId('recente-abimee-jeu-temoin-reessayer');
  await expect(retry).toHaveAccessibleDescription(/plus de place/);
  await retry.click();
  expect(
    await page.evaluate(
      () => (globalThis as { __fauxPontIntentions?: string[] }).__fauxPontIntentions ?? [],
    ),
  ).toContain('update:retry');
  await shoot(page, 'recente-abimee-attente');
  await page.close();
});

test('disque qui ne répond pas: l’antivirus n’est pas accusé', async () => {
  const page = await library('jeu-abime-muet');
  const text = page.getByTestId('abime-jeu-temoin-texte');
  await expect(text).toContainText(/Le disque ne répond pas\s: Duo n.a pas pu réparer/);
  await expect(text).not.toContainText(/antivirus/);
  await page.close();
});

for (const [scenario, text] of [
  ['jeux-illisibles', /Duo n.arrive pas à lire le dossier de tes jeux\. Tes sauvegardes/],
  ['jeux-en-lecture', /Duo relit tes jeux\. Attends un instant\./],
] as const)
  test(`${scenario}: jamais « aucun jeu »`, async () => {
    const page = await library(scenario);
    await expect(page.getByTestId('bibliotheque-vide')).toContainText(text);
    await expect(page.getByText(/Aucun jeu/)).toHaveCount(0);
    await shoot(page, scenario);
    await page.close();
  });

async function open(scenario: string): Promise<Page> {
  const page = await browser.newPage({
    viewport: { width: 1536, height: 864 },
    deviceScaleFactor: 2,
  });
  await page.goto(`${origin}/?scenario=${scenario}`);
  return page;
}

test('jeu trouvé abîmé au salon: la fenêtre dit que le salon s’est fermé', async () => {
  const page = await open('jeu-trouve-abime');
  await expect(page.getByTestId('jeu-trouve-abime')).toContainText(
    /est abîmé sur cet ordinateur, et le salon s.est fermé\. .* Tes sauvegardes/,
  );
  await expect(page.getByText(/Retour au salon/)).toHaveCount(0);
  await shoot(page, 'jeu-trouve-abime');
  await page.close();
});

test('« Rejoindre » reste actif pendant une recherche', async () => {
  const page = await open('invitation-recherche');
  await expect(page.getByTestId('invitation-rejoindre')).toBeEnabled();
  await page.close();
});

test('version d’en face trop récente pour ce Duo: c’est Duo qu’il faut mettre à jour', async () => {
  const page = await open('salon-versions-duo');
  await expect(page.getByTestId('salon-versions')).toContainText(
    /demande une version plus récente de Duo\. Mets Duo à jour/,
  );
  await expect(page.getByTestId('salon-maj')).toHaveCount(0);
  await expect(page.getByTestId('salon-pret')).toHaveAccessibleDescription(/Mets Duo à jour/);
  await shoot(page, 'salon-versions-duo');
  await page.close();
});

test('« Jouer quand même » accepté: la cause et « Réessayer » restent, sans alerte', async () => {
  const page = await library('maj-acceptee');
  await expect(page.getByTestId('jeu-jeu-temoin')).toBeEnabled();
  await expect(page.getByTestId('maj-jeu-temoin-acceptee')).toBeVisible();
  const retry = page.getByTestId('maj-jeu-temoin-reessayer');
  await expect(retry).toHaveAccessibleDescription(/n.a pas abouti/);
  await expect(page.getByTestId('maj-jeu-temoin-jouer')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await shoot(page, 'maj-acceptee');
  await page.close();
});

test('il se retélécharge après cet accord: la progression se voit, le jeu se lance', async () => {
  const page = await library('maj-acceptee-en-route');
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
  await expect(page.getByTestId('jeu-jeu-temoin')).toBeEnabled();
  await page.close();
});

test('connexion trop lente: dite, et un nouvel essai annoncé', async () => {
  const page = await library('maj-lente');
  await expect(page.getByTestId('maj-jeu-temoin')).toContainText(
    /connexion à Internet est trop lente.*Duo réessaiera/,
  );
  await page.close();
});

test('la récente n’a pas pu revenir: la carte ne dit pas qu’elle revient', async () => {
  const page = await library('recente-abimee-manquee');
  const line = page.getByTestId('recente-abimee-jeu-temoin');
  await expect(line).toContainText(/Duo n.a pas pu la remettre en place/);
  await expect(line).toContainText(
    /Choisis «\sJouer quand même\s» pour jouer à la version 1\.0\.0/,
  );
  await expect(page.getByTestId('maj-jeu-temoin-jouer')).toBeVisible();
  await expect(line).not.toContainText(/la remet en place/);
  await shoot(page, 'recente-abimee-manquee');
  await page.close();
});

test('dossier des jeux illisible, un jeu fourni avec Duo se montre: l’explication reste', async () => {
  const page = await library('jeux-illisibles-fourni');
  await expect(page.getByTestId('jeu-jeu-temoin')).toBeVisible();
  await expect(page.getByTestId('dossier-des-jeux')).toContainText(
    /Duo n.arrive pas à lire le dossier de tes jeux/,
  );
  await page.close();
});

test('salon qui attend un Duo plus récent: le bouton, ou ce que Duo cherche', async () => {
  const found = await open('salon-versions-duo-trouve');
  const button = found.getByTestId('salon-duo-mettre-a-jour');
  await expect(button).toHaveAccessibleDescription(/s.ouvre dans ton navigateur/);
  await button.click();
  expect(
    await found.evaluate(
      () => (globalThis as { __fauxPontIntentions?: string[] }).__fauxPontIntentions ?? [],
    ),
  ).toContain('app-update:download');
  await shoot(found, 'salon-versions-duo-trouve');
  await found.close();
  const missing = await open('salon-versions-duo');
  await expect(missing.getByTestId('salon-duo-raison')).toContainText(/Duo cherche sa mise à jour/);
  await missing.close();
});

test('aucun Duo plus récent publié: dit, sans accuser Internet (GY07)', async () => {
  const page = await open('salon-versions-duo-dernier');
  const reason = page.getByTestId('salon-duo-raison');
  await expect(reason).toContainText(/Aucune version plus récente de Duo n.est publiée/);
  await expect(reason).not.toContainText(/Internet/);
  await shoot(page, 'salon-versions-duo-dernier');
  await page.close();
});

test('invitation remise à plus tard, mise à jour ratée: l’accueil dit pourquoi, et les gestes y sont (GY08)', async () => {
  const page = await open('invitation-maj-ratee');
  await expect(page.getByTestId('invitation-raison')).toBeVisible();
  await expect(page.getByTestId('accueil-rejoindre-raison')).toHaveCount(0);
  await page.waitForTimeout(350);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('invitation')).toHaveCount(0);
  const join = page.getByTestId('accueil-rejoindre');
  await expect(join).toBeDisabled();
  await expect(join).toHaveAccessibleDescription(/Réessaie la mise à jour/);
  await expect(page.getByTestId('maj-jeu-temoin')).toContainText(/plus de place sur le disque/);
  await expect(page.getByTestId('maj-jeu-temoin-jouer')).toBeVisible();
  await shoot(page, 'accueil-rejoindre-raison');
  await page.close();
});

test('la récente s’abîme à chaque retour: la carte le dit, et « Réessayer » la redemande (GX04)', async () => {
  const page = await library('recente-en-attente');
  await expect(page.getByTestId('jeu-jeu-temoin')).toBeEnabled();
  const retry = page.getByTestId('recente-en-attente-jeu-temoin-reessayer');
  await expect(retry).toHaveAccessibleDescription(/1\.1\.0.*abîmée plusieurs fois.*antivirus/);
  await shoot(page, 'recente-en-attente');
  await retry.click();
  expect(
    await page.evaluate(
      () => (globalThis as { __fauxPontIntentions?: string[] }).__fauxPontIntentions ?? [],
    ),
  ).toContain('update:retry');
  await page.close();
});

test('Réglages: le numéro de version de Duo se lit sur chaque ordinateur', async () => {
  const page = await open('accueil');
  await page.getByTestId('onglet-reglages').click();
  await expect(page.getByTestId('version-duo')).toHaveText(
    /^Tu as Duo 0\.1\.0 sur cet ordinateur\.$/,
  );
  await shoot(page, 'reglages-version');
  await page.close();
});

test('version en attente, redemandée sans Internet: la carte dit ce qui manque, et le geste reste (LC06)', async () => {
  const page = await library('recente-en-attente-redemandee');
  const retry = page.getByTestId('recente-en-attente-jeu-temoin-reessayer');
  await expect(retry).toHaveAccessibleDescription(/1\.1\.0.*dès qu.il aura Internet.*fichier/);
  await shoot(page, 'recente-en-attente-redemandee');
  await page.close();
});

test('« Réessayer » d’une version en attente, au clavier: le focus reste, puis va au jeu (LC11)', async () => {
  const page = await library('recente-en-attente');
  const retry = page.getByTestId('recente-en-attente-jeu-temoin-reessayer');
  await retry.focus();
  await page.waitForTimeout(350);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('progressbar')).toBeVisible();
  await expect(retry).toBeFocused();
  await expect(retry).toHaveCount(0);
  await expect(page.getByTestId('jeu-jeu-temoin')).toBeFocused();
  await page.close();
});

for (const [where, join, dismiss] of [
  ['accueil', 'accueil-rejoindre', true],
  ['bandeau d’invitation', 'invitation-rejoindre', false],
] as const)
  for (const gesture of ['jouer', 'reessayer'])
    test(`${where}, au clavier: « ${gesture} » rend le focus à « Rejoindre » (LC12)`, async () => {
      const page = await open('invitation-maj-ratee');
      await page.waitForTimeout(350);
      if (dismiss) await page.keyboard.press('Escape');
      await page.getByTestId(`maj-jeu-temoin-${gesture}`).focus();
      await page.waitForTimeout(350);
      await page.keyboard.press('Enter');
      await expect(page.getByTestId(join)).toBeFocused();
      await expect(page.getByTestId(join)).toBeEnabled();
      await expect(page.getByTestId(join)).toBeFocused();
      await page.close();
    });

/** Compte les images de suite où plus rien n'a le focus: rendu juste après, il ne s'est pas perdu. */
const watchFocus = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const seen = globalThis as { __sansFocus?: number };
    seen.__sansFocus = 0;
    let row = 0;
    const look = (): void => {
      row = document.activeElement === document.body ? row + 1 : 0;
      seen.__sansFocus = Math.max(seen.__sansFocus ?? 0, row);
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
const framesLost = (page: Page): Promise<number> =>
  page.evaluate(() => (globalThis as { __sansFocus?: number }).__sansFocus ?? -1);

interface Hand {
  __fauxPontAPas?: boolean;
  __fauxPontSuite?: () => boolean;
  __fauxPontInvoquer?: (channel: string, arg: null) => unknown;
}
/** Le faux pont n'avance plus qu'à la demande de l'essai. */
const byHand = (page: Page): Promise<void> =>
  page.evaluate(() => {
    (globalThis as Hand).__fauxPontAPas = true;
  });
/** « Réessayer » sans toucher au focus: la recherche peut partir d'elle-même. */
const search = (page: Page): Promise<void> =>
  page.evaluate(() => {
    void (globalThis as Hand).__fauxPontInvoquer?.('update:retry', null);
  });
const step = (page: Page): Promise<boolean> =>
  page.evaluate(() => (globalThis as Hand).__fauxPontSuite?.() ?? false);
const finish = async (page: Page): Promise<void> => {
  while (await step(page));
};
/** Vérification, annonce, puis la barre de progression. */
const untilProgress = async (page: Page): Promise<void> => {
  await step(page);
  await step(page);
};

const RETRY = 'recente-en-attente-jeu-temoin-reessayer';
const LINE = 'recente-en-attente-jeu-temoin';

test('version en attente, « Réessayer » sans Internet: le parcours entier (LD11)', async () => {
  const page = await library('recente-en-attente-sans-internet');
  await expect(page.getByTestId(LINE)).toContainText(/Duo ne la remet plus tout seul/);
  await page.getByTestId(RETRY).click();
  await expect(page.getByTestId('maj-injoignable')).toBeVisible();
  await expect(page.getByTestId(LINE)).toContainText(/dès qu.il aura Internet/);
  await expect(page.getByTestId(RETRY)).toBeEnabled();
  await page.close();
});

test('version en attente: pendant son retour, la carte dit qu’elle revient; ratée, un seul « Réessayer » (LD09)', async () => {
  const page = await library('recente-en-attente-echec');
  await byHand(page);
  await page.getByTestId(RETRY).click();
  await untilProgress(page);
  await expect(page.getByRole('progressbar')).toBeVisible();
  await expect(page.getByTestId(LINE)).toContainText(/Duo remet la version 1\.1\.0 de Jeu témoin/);
  await expect(page.getByTestId(LINE)).not.toContainText(/tout seul/);
  await expect(page.getByTestId(RETRY)).toHaveAttribute('aria-disabled', 'true');
  await shoot(page, 'recente-en-attente-revient');
  await finish(page);
  await expect(page.getByTestId('maj-jeu-temoin')).toContainText(/n.a pas abouti/);
  await expect(page.getByRole('button', { name: 'Réessayer' })).toHaveCount(1);
  await expect(page.getByTestId(LINE)).toHaveCount(0);
  await page.close();
});

test('la bibliothèque ne reprend pas un focus que le joueur a quitté (LD12)', async () => {
  const page = await library('recente-en-attente');
  await byHand(page);
  await page.getByTestId(RETRY).click();
  await untilProgress(page);
  await expect(page.getByRole('progressbar')).toBeVisible();
  await page.mouse.click(1200, 700);
  await finish(page);
  await expect(page.getByTestId(LINE)).toHaveCount(0);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BODY');
  await page.close();
});

test('invitation, « Jouer quand même » puis « Réessayer » au clavier: le focus ne se perd pas (LD07)', async () => {
  const page = await open('invitation-maj-ratee');
  const join = page.getByTestId('invitation-rejoindre');
  await page.getByTestId('maj-jeu-temoin-jouer').focus();
  await page.waitForTimeout(350);
  await page.keyboard.press('Enter');
  await expect(join).toBeFocused();
  await page.getByTestId('maj-jeu-temoin-reessayer').focus();
  await watchFocus(page);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('maj-jeu-temoin').first()).toHaveAttribute('data-etat', 'done');
  await expect(join).toBeFocused();
  await expect(join).toBeEnabled();
  expect(await framesLost(page)).toBeLessThanOrEqual(3);
  await page.close();
});

test('salon à versions égales, « Réessayer » au clavier: le focus va à « C’est parti » (LD08)', async () => {
  const page = await open('salon-maj-acceptee');
  await page.getByTestId('maj-jeu-temoin-reessayer').focus();
  await page.waitForTimeout(350);
  await watchFocus(page);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('maj-jeu-temoin')).toHaveAttribute('data-etat', 'done');
  await expect(page.getByTestId('salon-pret')).toBeFocused();
  expect(await framesLost(page)).toBeLessThanOrEqual(3);
  await page.close();
});

test('« Rejoindre » inactif dit pourquoi, dans le bandeau et à l’accueil (LD13)', async () => {
  const page = await open('invitation-maj-ratee');
  for (const id of ['invitation-rejoindre', 'accueil-rejoindre'])
    await expect(page.getByTestId(id)).toHaveAccessibleDescription(/Réessaie la mise à jour/);
  await page.close();
});

const GAME_CARD = 'jeu-jeu-temoin';

test('bibliothèque ouverte pendant une vérification: le jeu reprend le focus reçu à l’ouverture (LE06)', async () => {
  const page = await library('bibliotheque-verifiee');
  const game = page.getByTestId(GAME_CARD);
  await expect(game).toBeFocused();
  await byHand(page);
  await search(page);
  await expect(game).toBeDisabled();
  // Le temps que l'écran voie le focus perdu.
  await page.waitForTimeout(100);
  await finish(page);
  await expect(game).toBeEnabled();
  await expect(game).toBeFocused();
  await page.close();
});

test('bibliothèque: grisé pendant qu’on est ailleurs, le jeu ne reprend pas le focus (LE06)', async () => {
  const page = await library('bibliotheque-verifiee');
  await page.mouse.click(1200, 700);
  await byHand(page);
  await search(page);
  await expect(page.getByTestId(GAME_CARD)).toBeDisabled();
  await finish(page);
  await expect(page.getByTestId(GAME_CARD)).toBeEnabled();
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BODY');
  await page.close();
});

test('bibliothèque: grisé à l’instant du clic ailleurs, le jeu ne reprend pas le focus (LE06)', async () => {
  const page = await library('bibliotheque-verifiee');
  await expect(page.getByTestId(GAME_CARD)).toBeFocused();
  await byHand(page);
  // La vérification part dans le même instant que la perte du focus.
  await page.evaluate(() => {
    document.addEventListener(
      'focusout',
      () => void (globalThis as Hand).__fauxPontInvoquer?.('update:retry', null),
      { once: true },
    );
  });
  await page.mouse.click(1200, 700);
  await expect(page.getByTestId(GAME_CARD)).toBeDisabled();
  await finish(page);
  await expect(page.getByTestId(GAME_CARD)).toBeEnabled();
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BODY');
  await page.close();
});

test('décompte annulé, puis « Réessayer » au clavier: le focus va à « C’est parti » (LE07)', async () => {
  const page = await open('salon-maj-acceptee-decompte');
  await expect(page.getByTestId('decompte-pas-encore')).toBeFocused();
  await page.waitForTimeout(350);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('decompte')).toHaveCount(0);
  await expect(page.getByTestId('salon-pret')).toBeFocused();
  await page.getByTestId('maj-jeu-temoin-reessayer').focus();
  await page.waitForTimeout(350);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('maj-jeu-temoin')).toHaveAttribute('data-etat', 'done');
  await expect(page.getByTestId('salon-pret')).toBeFocused();
  await page.close();
});

for (const [scenario, says, busy, why] of [
  [
    'recente-en-attente-autre',
    /ne la remet plus tout seul/,
    false,
    'une autre version arrive (LE08)',
  ],
  [
    'recente-en-attente-injoignable',
    /dès qu.il aura Internet/,
    false,
    'accordée, puis coupée (LE09)',
  ],
  [
    'recente-en-attente-ici',
    /Duo remet la version 1\.1\.0/,
    true,
    'son archive se contrôle (LE10)',
  ],
] as const)
  test(`version en attente: ${why}`, async () => {
    const page = await library(scenario);
    await expect(page.getByTestId(LINE)).toContainText(says);
    await expect(page.getByTestId(RETRY)).toHaveAttribute('aria-disabled', String(busy));
    await page.close();
  });

test('version en attente, redemandée: la carte le dit dès la vérification (LE12)', async () => {
  const page = await library('recente-en-attente');
  await byHand(page);
  await page.getByTestId(RETRY).click();
  await expect(page.getByTestId(GAME_CARD)).toBeDisabled();
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await expect(page.getByTestId(LINE)).toContainText(/Duo remet la version 1\.1\.0/);
  await expect(page.getByTestId(RETRY)).toHaveAttribute('aria-disabled', 'true');
  await finish(page);
  await expect(page.getByTestId(LINE)).toHaveCount(0);
  await page.close();
});

for (const [scenario, banner, target] of [
  ['invitation', 'invitation', 'accueil-rejoindre'],
  ['invitation-jeu-abime', 'invitation-bloquee', 'accueil-heberger'],
] as const)
  for (const gesture of ['Échap', '« Plus tard »'])
    test(`${banner} fermé par ${gesture}: le focus va à l’écran dessous (LE11)`, async () => {
      const page = await open(scenario);
      await expect(page.getByTestId(banner)).toBeVisible();
      await page.waitForTimeout(350);
      if (gesture === 'Échap') await page.keyboard.press('Escape');
      else {
        await page.getByTestId('invitation-plus-tard').focus();
        await page.keyboard.press('Enter');
      }
      await expect(page.getByTestId(banner)).toHaveCount(0);
      await expect(page.getByTestId(target)).toBeFocused();
      await page.close();
    });
