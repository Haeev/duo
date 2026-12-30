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
  [
    'jeu-abime-retenu',
    'failed',
    /Duo n.a pas pu réparer Jeu témoin\. Réessaie\s; si cela recommence/,
  ],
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

test('pendant la réparation: les deux boutons sans effet, et la progression en ligne', async () => {
  const page = await library('jeu-abime-repare');
  await expect(page.locator('.vignette-abimee')).toHaveAttribute('data-etat', 'mending');
  await expect(page.getByText(/Tes sauvegardes ne sont pas touchées/)).toBeVisible();
  const actions = page.locator('.vignette-cadre button');
  await expect(actions).toHaveCount(2);
  for (const action of await actions.all()) {
    await expect(action).toHaveAttribute('aria-disabled', 'true');
    await expect(action).toHaveAccessibleDescription(/Duo répare Jeu témoin/);
    await action.focus();
    await page.keyboard.press('Enter');
    await expect(action).toBeFocused();
  }
  const sent = await intentions(page);
  expect(sent).not.toContain('update:retry');
  expect(sent).not.toContain('library:install-file');
  await fits(page, 'jeu-abime-repare');
  await page.close();
  const online = await library('jeu-abime-telecharge');
  await expect(online.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
  await expect(online.getByText(/Téléchargement du? ?.*Jeu témoin\s: 40\s%/)).toBeVisible();
  await expect(online.getByText(/Mise à jour/)).toHaveCount(0);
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

const SAFE = 'Tes sauvegardes ne sont pas touchées.';

for (const [scenario, text] of [
  ['jeu-abime-tenu', /Un autre programme retient les fichiers/],
  ['jeu-abime-repris', /les a retirés aussitôt, souvent l.antivirus/],
  ['jeu-abime-refuse', /Le fichier reçu pour Jeu témoin n.est pas bon/],
  ['jeu-abime-duo-ancien', /demande une version plus récente de Duo/],
  ['jeu-abime-introuvable', /Duo n.a rien trouvé pour le réparer/],
] as const)
  test(`${scenario}: sa propre raison`, async () => {
    const page = await library(scenario);
    await expect(page.getByTestId('abime-jeu-temoin-texte')).toContainText(text);
    await fits(page, scenario);
    await page.close();
  });

for (const scenario of [
  'jeu-abime-repare',
  'jeu-abime-disque-plein',
  'jeu-abime-hors-ligne',
  'jeu-abime-retenu',
])
  test(`${scenario}: les sauvegardes sont dites intactes, et rien n’invite à héberger`, async () => {
    const page = await library(scenario);
    await expect(page.getByText(SAFE)).toHaveCount(1);
    await expect(page.locator('.vignette-abimee')).toHaveAccessibleDescription(
      /Tes sauvegardes ne sont pas touchées/,
    );
    await expect(page.getByText(/Choisis un jeu/)).toHaveCount(0);
    await page.close();
  });

test('« Réessayer » au clavier: le focus reste, puis passe au jeu réparé', async () => {
  const page = await library('jeu-abime-retenu');
  const card = page.locator('.vignette-abimee');
  const retry = page.getByTestId('abime-jeu-temoin-reessayer');
  await page.waitForTimeout(350);
  await retry.focus();
  await page.keyboard.press('Enter');
  await expect(card).toHaveAttribute('data-etat', 'mending');
  await expect(retry).toBeFocused();
  await expect(card).toHaveAttribute('data-etat', 'failed');
  await expect(retry).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId('jeu-jeu-temoin')).toBeFocused();
  await page.close();
});

for (const [scenario, text] of [
  ['invitation-jeu-abime', /répare-le .* Tes sauvegardes ne sont pas touchées\./],
  ['invitation-jeu-repare', /Duo répare Jeu témoin\s: tu pourras rejoindre Sacha/],
  ['invitation-jeu-en-lecture', /Duo relit tes jeux\. Attends un instant pour rejoindre Sacha/],
  ['invitation-jeu-en-route', /Duo télécharge Jeu témoin\s: tu pourras rejoindre Sacha/],
  ['invitation-jeu-absent', /Duo le télécharge dès qu.il a Internet/],
  ['invitation-jeu-indisponible', /Duo ne peut pas le télécharger\. Installe-le depuis un fichier/],
] as const)
  test(`${scenario}: la raison se lit, et se dit avec le bandeau`, async () => {
    const page = await open(scenario);
    await expect(page.getByTestId('invitation-bloquee')).toHaveAccessibleDescription(text);
    await fits(page, `bandeau-${scenario}`);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('invitation-bloquee')).toHaveCount(0);
    await page.close();
  });

test('à la taille du PC, texte agrandi: la carte tient', async () => {
  const page = await library('jeu-abime-repris');
  await page.setViewportSize({ width: 1536, height: 864 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '150%';
  });
  await fits(page, 'jeu-abime-texte-agrandi');
  await page.close();
});

for (const [scenario, text] of [
  [
    'salon-versions-hote',
    /Tu as la version 1\.1\.0, Sacha a la version 1\.0\.0\. Sacha doit mettre/,
  ],
  ['salon-versions-invite', /Tu as la version 1\.0\.0, Sacha a la version 1\.1\.0\. Mets ton jeu/],
] as const)
  test(`${scenario}: l’écart se lit, et « C’est parti » ne part pas`, async () => {
    const page = await open(scenario);
    await expect(page.getByTestId('salon-versions')).toContainText(text);
    await expect(page.getByTestId('salon-pret')).toHaveAttribute('aria-disabled', 'true');
    await page.getByTestId('salon-pret').click({ force: true });
    expect(await intentions(page)).not.toContain('salon:ready');
    await fits(page, scenario);
    await page.close();
  });

test('partie refusée entre deux versions: la raison, sans parler d’un jeu en panne', async () => {
  const page = await open('versions-refusees');
  await expect(page.getByTestId('versions-differentes')).toContainText(
    /Vous n.avez pas la même version du jeu\s: la partie n.a pas commencé\./,
  );
  await expect(page.getByText(/s.est arrêté/)).toHaveCount(0);
  await fits(page, 'versions-refusees');
  await page.close();
});

for (const [scenario, reason] of [
  ['salon-versions-invite', null],
  ['salon-versions-hors-ligne', /il faut Internet\. Sinon, installe-le depuis un fichier/],
  ['salon-versions-echec', /plus de place sur le disque/],
] as const)
  test(`${scenario}: « Mettre à jour maintenant » est là, même après « Jouer quand même »`, async () => {
    const page = await open(scenario);
    const button = page.getByTestId('salon-maj-maintenant');
    await expect(button).toBeVisible();
    if (reason === null) await expect(page.getByTestId('salon-maj-raison')).toHaveCount(0);
    else await expect(button).toHaveAccessibleDescription(reason);
    await fits(page, `${scenario}-bouton`);
    await button.focus();
    await page.waitForTimeout(350);
    await page.keyboard.press('Enter');
    expect(await intentions(page)).toContain('update:retry');
    await page.close();
  });

test('salon-versions-hote: rien à mettre à jour ici', async () => {
  const page = await open('salon-versions-hote');
  await expect(page.getByTestId('salon-versions')).toBeVisible();
  await expect(page.getByTestId('salon-maj')).toHaveCount(0);
  await page.close();
});

for (const [scenario, reason] of [
  ['salon-versions-tenue', /un autre programme retient ses fichiers.* Duo réessaie tout seul/],
  ['salon-versions-introuvable', /Duo n.a pas trouvé la version 1\.1\.0\. Réessaie plus tard/],
  ['salon-versions-refus', /plus de place sur le disque/],
  ['salon-versions-refus-hors-ligne', /quitte le salon, puis ouvre la bibliothèque/],
] as const)
  test(`${scenario}: une raison, un seul bouton, et pas de « Jouer quand même »`, async () => {
    const page = await open(scenario);
    const button = page.getByTestId('salon-maj-maintenant');
    await expect(button).toHaveAccessibleDescription(reason);
    await expect(page.getByTestId('salon-maj-raison')).toHaveCount(1);
    await expect(page.getByRole('button', { name: /Réessayer|Jouer quand même/ })).toHaveCount(0);
    await expect(page.getByText(/jouer quand même/i)).toHaveCount(0);
    await expect(page.getByText(/connexion à Internet/)).toHaveCount(0);
    await fits(page, scenario);
    await page.close();
  });

for (const [scenario, leave] of [
  ['salon-versions-fichier-abime', /quitte le salon, puis ouvre la bibliothèque/],
  ['salon-versions-fichier-abime-hote', /ferme le salon, puis ouvre la bibliothèque/],
] as const)
  test(`${scenario}: dit ce qui s’est passé et quoi faire, sans promettre une partie (GF05)`, async () => {
    const page = await open(scenario);
    const button = page.getByTestId('salon-maj-maintenant');
    await expect(button).toHaveAccessibleDescription(
      /est arrivé abîmé.*ne l.a pas installé.*Réessaie/,
    );
    await expect(button).toHaveAccessibleDescription(leave);
    await expect(page.getByTestId('salon-maj-raison')).not.toContainText(/jouable/);
    await expect(page.getByTestId('salon-pret')).toHaveAttribute('aria-disabled', 'true');
    await fits(page, scenario);
    await page.close();
  });

test('salon hors ligne, mise à jour en attente déjà acceptée: le bouton répond, et dit pourquoi (LC05)', async () => {
  const page = await open('salon-versions-attente-hors-ligne');
  const button = page.getByTestId('salon-maj-maintenant');
  await expect(button).toHaveAttribute('aria-disabled', 'false');
  await expect(button).toHaveAccessibleDescription(/il faut Internet\. Sinon, installe-le/);
  await page.close();
});

test('au clavier, la mise à jour demandée au salon aboutit: le focus va à « C’est parti » (GF06)', async () => {
  const page = await open('salon-versions-aboutit');
  const button = page.getByTestId('salon-maj-maintenant');
  await button.focus();
  await page.waitForTimeout(350);
  await page.keyboard.press('Enter');
  // Pendant le travail, le bouton reste, et garde le focus.
  await expect(button).toHaveAttribute('aria-disabled', 'true');
  await expect(button).toBeFocused();
  await expect(button).toHaveCount(0);
  const ready = page.getByTestId('salon-pret');
  await expect(ready).toHaveAttribute('aria-disabled', 'false');
  await expect(ready).toBeFocused();
  await page.close();
});

test('hors ligne, du salon à la bibliothèque: le chemin annoncé existe', async () => {
  const page = await open('salon-versions-hors-ligne');
  await expect(page.getByTestId('salon-maj-raison')).toContainText(/quitte le salon, puis ouvre/);
  await page.keyboard.press('Escape');
  const leave = page.getByRole('button', { name: /Quitter le salon/ });
  if (await leave.first().isVisible()) await leave.last().click();
  await page.getByTestId('onglet-bibliotheque').click();
  await page.getByTestId('installer-fichier').click();
  expect(await intentions(page)).toEqual(
    expect.arrayContaining(['salon:leave', 'library:install-file']),
  );
  await page.close();
});

test('erreur nommée par le jeu: repliée, lisible au clavier', async () => {
  const page = await open('jeu-erreur-nommee');
  const detail = page.getByTestId('detail-studio');
  await expect(page.getByText(/a rencontré un problème et s.est fermé/)).toBeVisible();
  await expect(detail.getByText(/Fiche fausse/)).toBeHidden();
  const summary = detail.getByText('Détail pour le studio');
  await page.waitForTimeout(350);
  await page.keyboard.press('Tab');
  await expect(summary).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(detail.getByText(/Fiche fausse: donnees\/recettes\/tarte\.json/)).toBeVisible();
  await fits(page, 'jeu-erreur-nommee');
  await page.close();
});

for (const [scenario, text, retry] of [
  ['invitation-jeu-sans-place', /plus de place sur le disque pour l.installer/, true],
  ['invitation-jeu-tenu', /un autre programme empêche de l.installer/, true],
  ['invitation-jeu-muet', /le disque ne répond pas\. Redémarre/, false],
  ['invitation-jeu-duo', /Mets Duo à jour pour rejoindre Sacha/, false],
] as const)
  test(`${scenario}: la vraie raison, sans conseiller un fichier qui échouerait aussi`, async () => {
    const page = await open(scenario);
    const reason = page.getByTestId('invitation-bloquee-raison');
    await expect(reason).toContainText(text);
    await expect(reason).not.toContainText(/depuis un fichier/);
    await expect(page.getByTestId('invitation-reessayer')).toHaveCount(retry ? 1 : 0);
    if (retry) {
      await page.getByTestId('invitation-reessayer').click();
      expect(await intentions(page)).toContain('update:retry');
    }
    await fits(page, scenario);
    await page.close();
  });

test('serveur des jeux en panne: dit au salon, sans accuser Internet', async () => {
  const page = await open('salon-versions-serveur');
  const reason = page.getByTestId('salon-maj-raison');
  await expect(reason).toContainText(
    /Le serveur des jeux ne répond pas bien\. Réessaie dans quelques/,
  );
  await expect(reason).not.toContainText(/Internet/);
  await page.close();
});

test('import en cours: dit, et le bouton attend sans perdre le focus', async () => {
  const page = await library('import-en-cours');
  const button = page.getByTestId('installer-fichier');
  await expect(button).toHaveAttribute('aria-disabled', 'true');
  await expect(button).toHaveAccessibleDescription(/Duo contrôle le fichier/);
  await button.focus();
  await page.waitForTimeout(350);
  await page.keyboard.press('Enter');
  await expect(button).toBeFocused();
  expect(await intentions(page)).not.toContain('library:install-file');
  await page.close();
});

test('fichier plus ancien que le jeu abîmé: proposé, avec ce que cela change', async () => {
  const page = await open('fichier-plus-ancien');
  await expect(page.getByTestId('ancienne-texte')).toContainText(/1\.1\.0.*abîmée.*1\.0\.0, plus/);
  await expect(page.getByText(/Tes sauvegardes ne sont pas touchées/)).toBeVisible();
  await fits(page, 'fichier-plus-ancien');
  await page.waitForTimeout(350);
  await page.getByTestId('ancienne-remettre').click();
  expect(await intentions(page)).toContain('library:install-older');
  await page.close();
});

for (const [scenario, text] of [
  ['fichier-plus-ancien', /que si l.autre ordinateur a aussi la version 1\.0\.0/],
  ['fichier-plus-ancien-egal', /Sacha a aussi la version 1\.0\.0.*vous pourrez jouer ensemble/],
  ['fichier-plus-ancien-autre', /Sacha a la version 1\.1\.0.*vous ne pourrez pas jouer ensemble/],
] as const)
  test(`${scenario}: la condition pour jouer ensemble se lit (GX03)`, async () => {
    const page = await open(scenario);
    await expect(page.getByTestId('ancienne-ensemble')).toContainText(text);
    await fits(page, scenario);
    await page.close();
  });

test('fichier plus ancien, l’autre joueur a déjà la version d’ici: rien à chercher (LC10)', async () => {
  const page = await open('fichier-plus-ancien-deja');
  const text = page.getByTestId('ancienne-ensemble');
  await expect(text).toContainText(/Sacha a la version 1\.0\.0, comme toi en ce moment/);
  await expect(text).toContainText(/1\.0\.5, vous ne pourriez plus jouer ensemble/);
  await expect(text).not.toContainText(/Cherche/);
  await page.waitForTimeout(350);
  await expect(page.getByTestId('ancienne-laisser')).toBeFocused();
  await fits(page, 'fichier-plus-ancien-deja');
  await page.close();
});

test('versions différentes: « Laisser comme ça » a le focus et la mise en avant', async () => {
  const other = await open('fichier-plus-ancien-autre');
  await other.waitForTimeout(350);
  await expect(other.getByTestId('ancienne-laisser')).toBeFocused();
  await expect(other.getByTestId('ancienne-laisser')).toHaveClass(/bouton-principal/);
  await expect(other.getByTestId('ancienne-remettre')).toHaveClass(/bouton-secondaire/);
  await other.keyboard.press('Enter');
  expect(await intentions(other)).toContain('notice:dismiss');
  expect(await intentions(other)).not.toContain('library:install-older');
  await other.close();
  const same = await open('fichier-plus-ancien-egal');
  await expect(same.getByTestId('ancienne-remettre')).toBeFocused();
  await expect(same.getByTestId('ancienne-remettre')).toHaveClass(/bouton-principal/);
  await same.close();
});

test('jeu tombé en pleine partie, abîmé: la fenêtre le dit, avec la raison', async () => {
  const page = await open('jeu-tombe-abime');
  await expect(page.getByText(/a rencontré un problème et s.est fermé/)).toBeVisible();
  await expect(page.getByTestId('arret-jeu-abime')).toContainText(
    /le salon s.est fermé\. Duo a remis les fichiers/,
  );
  await fits(page, 'jeu-tombe-abime');
  await page.close();
});

test('jeu retenu par un autre programme: la fenêtre et la carte ne le disent pas abîmé (GF01)', async () => {
  const page = await open('jeu-retenu');
  await expect(page.getByTestId('jeu-trouve-abime')).toHaveText(
    /Un autre programme retient les fichiers de Jeu témoin, souvent l.antivirus\s: le salon s.est fermé\. Duo réessaie tout seul\. Tes sauvegardes ne sont pas touchées\./,
  );
  await expect(page.getByText(/abîmé/i)).toHaveCount(0);
  await fits(page, 'jeu-retenu');
  await page.waitForTimeout(350);
  await page.keyboard.press('Escape');
  await page.close();
  const shelf = await open('jeu-retenu-plante');
  await expect(shelf.getByTestId('arret-jeu-abime')).toContainText(
    /retient les fichiers.*tout seul/,
  );
  await expect(shelf.getByText(/abîmé/i)).toHaveCount(0);
  await shelf.close();
});

test('jeu retenu: la carte, la version récente et l’invitation (GF01)', async () => {
  const page = await open('invitation-jeu-retenu');
  await expect(page.getByTestId('invitation-bloquee-raison')).toContainText(
    /retient les fichiers.*Duo réessaie tout seul.*rejoindre Sacha dès que ce sera débloqué/,
  );
  await page.waitForTimeout(350);
  await page.keyboard.press('Escape');
  await page.getByTestId('onglet-bibliotheque').click();
  await expect(page.getByTestId('abime-jeu-temoin-texte')).toHaveText(
    /Duo réessaie d.ouvrir Jeu témoin…/,
  );
  await expect(page.getByTestId('abime-jeu-temoin')).toContainText('Retenu par un autre programme');
  await expect(page.getByText(/abîmé/i)).toHaveCount(0);
  await fits(page, 'carte-retenue');
  await page.close();
  const newer = await library('recente-retenue');
  await expect(newer.getByTestId('recente-abimee-jeu-temoin')).toContainText(
    /retient la version plus récente.*En attendant, tu joues à la version 1\.0\.0/,
  );
  await expect(newer.getByText(/abîmé/i)).toHaveCount(0);
  await newer.close();
});
