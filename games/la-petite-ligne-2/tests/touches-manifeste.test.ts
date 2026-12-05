import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import manifest from '../duo-game.json';
import { createKeyReader, isBack, manifestKeys, remapKeys } from '../src/interface/touches';

// Touches des mini-jeux: lues par les actions du manifeste, pas en dur (ligne 3.11b).
const ACTIONS = new Set(manifest.actions.map((a) => a.id));

describe('lecture des touches par les actions', () => {
  it('chaque action des mini-jeux est déclarée, avec sa touche par défaut inchangée', () => {
    const expected: Record<string, string> = {
      down: 'KeyS',
      'music-note-1': 'KeyA',
      'music-note-2': 'KeyS',
      'music-note-3': 'KeyD',
      'music-note-4': 'KeyF',
      'music-tune': 'KeyQ',
    };
    for (const [action, code] of Object.entries(expected)) {
      expect(ACTIONS.has(action)).toBe(true);
      expect(manifestKeys(action as never)).toEqual([code]);
    }
  });

  it("une action réaffectée est reconnue, l'ancienne touche non, et le libellé suit", () => {
    const pad = createKeyReader(remapKeys('act:KeyJ,down:KeyK'), (code) => `[${code}]`);
    expect(pad.is('act', 'KeyJ')).toBe(true);
    expect(pad.is('act', 'Space')).toBe(false);
    expect(pad.is('down', 'KeyS')).toBe(false);
    expect(pad.label('down')).toBe('[KeyK]');
    expect(pad.is('back', 'Backspace')).toBe(true);
  });

  it('Retour et Échap ferment un menu par la même action; Échap reste hors du manifeste', () => {
    // Le contrat des jeux interdit Échap dans `keys` (pause de la plateforme): la touche par
    // défaut de `back` ne change pas, et Échap passe par le chemin commun `isBack`.
    expect(manifestKeys('back')).toEqual(['Backspace']);
    expect(isBack('Backspace')).toBe(true);
    expect(isBack('Escape')).toBe(true);
    expect(isBack('KeyC')).toBe(false);
    const pad = createKeyReader(remapKeys('back:KeyK'), (code) => `[${code}]`);
    expect(pad.is('back', 'KeyK')).toBe(true);
    expect(pad.is('back', 'Escape')).toBe(true);
    expect(pad.is('back', 'Backspace')).toBe(false);
  });

  it("les touches de menu du manifeste (carnet, coup d'oeil, déco, onglets) sont déclarées", () => {
    const expected: Record<string, string> = {
      notebook: 'KeyC',
      glance: 'KeyG',
      deco: 'KeyB',
      'camera-left': 'KeyQ',
      'camera-right': 'KeyE',
      confirm: 'Enter',
      act: 'Space',
    };
    for (const [action, code] of Object.entries(expected)) {
      expect(ACTIONS.has(action)).toBe(true);
      expect(manifestKeys(action as never)).toEqual([code]);
    }
  });
});

// Chromium préinstallé de l'environnement cloud (comme `playwright.config.ts`), ou DUO_CHROMIUM, ou
// celui que Playwright a téléchargé. Sans aucun Chromium (runner de publication des jeux), la partie
// navigateur se saute avec ce message; dès qu'un Chromium est là, elle tourne et ses échecs comptent.
const preinstalled = '/opt/pw-browsers/chromium';
const executablePath =
  process.env.DUO_CHROMIUM ?? (existsSync(preinstalled) ? preinstalled : undefined);
const chromiumDispo = executablePath !== undefined || existsSync(chromium.executablePath());
if (!chromiumDispo)
  process.stderr.write('touches-manifeste: aucun Chromium trouvé, les écrans réels sont sautés.\n');

describe.skipIf(!chromiumDispo)('écrans réels (Chromium)', () => {
  let server: ViteDevServer;
  let browser: Browser | null = null;
  let base = '';

  beforeAll(async () => {
    const root = fileURLToPath(new URL('..', import.meta.url));
    server = await createServer({
      root,
      logLevel: 'silent',
      server: { port: 0, host: '127.0.0.1' },
    });
    await server.listen();
    const address = server.httpServer?.address();
    if (address === null || address === undefined || typeof address === 'string')
      throw new Error('serveur sans adresse');
    base = `http://127.0.0.1:${String(address.port)}`;
    browser = await chromium.launch(executablePath === undefined ? {} : { executablePath });
  }, 60_000);

  afterAll(async () => {
    await browser?.close();
    await server.close();
  });

  async function open(path: string): Promise<Page> {
    if (browser === null) throw new Error('navigateur absent');
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    await page.goto(`${base}${path}`);
    return page;
  }

  it("musique: l'action d'accordage réaffectée ouvre l'accordage, Q plus", async () => {
    const page = await open(
      '/src/interface/musique/demo/index.html?ecran=cahier&vivant=1&faux=1&touches=music-tune:KeyJ',
    );
    await page.waitForSelector('body[data-ready="oui"]');
    await page.waitForSelector('.lpl-mus-book');
    await page.keyboard.press('KeyQ');
    await page.waitForTimeout(150);
    expect(await page.locator('.lpl-mus-tuning').count()).toBe(0);
    await page.keyboard.press('KeyJ');
    await page.waitForTimeout(150);
    expect(await page.locator('.lpl-mus-tuning').count()).toBe(1);
    await page.close();
  }, 90_000);

  it('musique: la partition affiche la touche réaffectée de chaque note', async () => {
    const page = await open('/src/interface/musique/demo/index.html?touches=music-note-1:KeyL');
    await page.waitForSelector('body[data-ready="oui"]');
    const first = await page.locator('.lpl-mus-keys kbd[data-lane="0"]').textContent();
    const second = await page.locator('.lpl-mus-keys kbd[data-lane="1"]').textContent();
    expect(first?.trim()).toBe('L');
    expect(second?.trim()).toBe('S');
    await page.close();
  }, 90_000);

  it("pêche: l'action réaffectée sort la ligne, Espace n'agit plus", async () => {
    const page = await open('/src/interface/peche/demo/index.html?touches=act:KeyJ');
    await page.waitForSelector('#ui .lpl-peche', { state: 'attached', timeout: 30_000 });
    const phase = (): Promise<string> =>
      page.locator('.lpl-peche').evaluate((el: HTMLElement) => el.dataset.phase ?? 'closed');
    // L'ancienne touche n'agit jamais; la nouvelle sort la ligne dès qu'une ombre passe.
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Space');
      await page.waitForTimeout(300);
      expect(await phase()).toBe('closed');
    }
    let reached = 'closed';
    for (let i = 0; i < 20 && reached === 'closed'; i++) {
      await page.keyboard.press('KeyJ');
      await page.waitForTimeout(300);
      reached = await phase();
    }
    expect(reached).toBe('aim');
    await page.close();
  }, 90_000);

  it("boutique: l'onglet suit l'action réaffectée, E n'agit plus; la fermeture suit back", async () => {
    const page = await open(
      '/src/interface/boutique/demo/index.html?touches=camera-right:KeyJ,back:KeyK#mercerie',
    );
    await page.waitForSelector('body[data-ready="oui"]', { timeout: 30_000 });
    const tab = (): Promise<string | null> =>
      page.locator('.shop-bigtab[aria-selected="true"]').first().textContent();
    const before = await tab();
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(150);
    expect(await tab()).toBe(before);
    await page.keyboard.press('KeyJ');
    await page.waitForTimeout(150);
    expect(await tab()).not.toBe(before);
    await page.keyboard.press('Backspace');
    await page.waitForTimeout(150);
    expect(await page.locator('.shop-layer:not([hidden]) .shop-bigtab').count()).toBeGreaterThan(0);
    await page.keyboard.press('KeyK');
    await page.waitForTimeout(150);
    expect(await page.locator('.shop-layer:not([hidden]) .shop-bigtab').count()).toBe(0);
    await page.close();
  }, 90_000);

  it("atelier: l'onglet suit l'action réaffectée, E n'agit plus", async () => {
    const page = await open(
      '/src/interface/atelier/demo/index.html?touches=camera-right:KeyJ#fabriquer',
    );
    await page.waitForSelector('body[data-ready="oui"]', { timeout: 30_000 });
    const tab = (): Promise<string | null> =>
      page.locator('.shop-bigtab[aria-selected="true"]').first().textContent();
    const before = await tab();
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(150);
    expect(await tab()).toBe(before);
    await page.keyboard.press('KeyJ');
    await page.waitForTimeout(150);
    expect(await tab()).not.toBe(before);
    await page.close();
  }, 90_000);

  it("dialogue: la décision à deux se valide par l'action confirm réaffectée, Entrée plus", async () => {
    const page = await open(
      '/src/interface/demo/index.html?touches=confirm:KeyJ#dialogue-decision',
    );
    await page.waitForSelector('.choices--decision .choice', { timeout: 30_000 });
    await page.waitForTimeout(1200);
    const sent = (): Promise<string> =>
      page.locator('#envoi').evaluate((el: HTMLElement) => el.textContent);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    expect(await sent()).toBe('');
    await page.keyboard.press('KeyJ');
    await page.waitForTimeout(200);
    expect(await sent()).toContain('talk_choose');
    await page.close();
  }, 90_000);

  const MENUS: readonly { name: string; path: string; ready: string; open: string }[] = [
    {
      name: 'boutique',
      path: '/src/interface/boutique/demo/index.html#mercerie',
      ready: 'body[data-ready="oui"]',
      open: '.shop-layer:not([hidden]) .shop-bigtab',
    },
    {
      name: 'atelier',
      path: '/src/interface/atelier/demo/index.html#fabriquer',
      ready: 'body[data-ready="oui"]',
      open: '.shop-layer:not([hidden]) .shop-bigtab',
    },
    {
      name: 'carnet',
      path: '/src/interface/demo/index.html#carnet-sac',
      ready: '.carnet-layer:not([hidden])',
      open: '.carnet-layer:not([hidden])',
    },
  ];

  for (const menu of MENUS) {
    for (const key of ['Escape', 'Backspace']) {
      it(`${menu.name}: ${key} ferme le menu`, async () => {
        const page = await open(menu.path);
        await page.waitForSelector(menu.ready, { timeout: 30_000 });
        await page.waitForTimeout(1200);
        expect(await page.locator(menu.open).count()).toBeGreaterThan(0);
        await page.keyboard.press(key);
        await page.waitForTimeout(250);
        expect(await page.locator(menu.open).count()).toBe(0);
        await page.close();
      }, 90_000);
    }
  }

  for (const key of ['Escape', 'Backspace']) {
    it(`dialogue: ${key} demande la fermeture de la conversation`, async () => {
      const page = await open('/src/interface/demo/index.html#dialogue-choix');
      await page.waitForSelector('.choices .choice', { timeout: 30_000 });
      await page.waitForTimeout(1200);
      await page.keyboard.press(key);
      await page.waitForTimeout(250);
      const sent = await page.locator('#envoi').evaluate((el: HTMLElement) => el.textContent);
      expect(sent).toContain('talk_close');
      await page.close();
    }, 90_000);
  }
  it("menu du jeu: Échap l'ouvre, le clavier le parcourt, Pause appelle la plateforme, Échap le ferme", async () => {
    const page = await open('/src/interface/demo/index.html#repos');
    await page.waitForSelector('.lpl-ui', { state: 'attached', timeout: 30_000 });
    await page.waitForTimeout(600);
    const menu = page.locator('.lpl-gmenu-layer:not([hidden])');
    const focused = (): Promise<string | null> =>
      page.evaluate(() => document.activeElement?.getAttribute('data-action') ?? null);
    expect(await menu.count()).toBe(0);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    expect(await menu.count()).toBe(1);
    expect(await focused()).toBe('resume');
    await page.keyboard.press('ArrowDown');
    expect(await focused()).toBe('pause');
    await page.keyboard.press('KeyS');
    expect(await focused()).toBe('settings');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    expect(await focused()).toBe('leave');
    if (process.env.DUO_CAPTURES !== undefined)
      await page.screenshot({ path: `${process.env.DUO_CAPTURES}/menu-jeu.png` });
    // Pause: appelle la plateforme et referme le menu; un seul appel.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    expect(await focused()).toBe('pause');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    expect(await page.locator('#envoi').textContent()).toBe('requestPause');
    expect(await menu.count()).toBe(0);
    // Échap rouvre, un second Échap referme sans autre appel.
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    expect(await menu.count()).toBe(1);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    expect(await menu.count()).toBe(0);
    await page.close();
  }, 90_000);

  it("menu du jeu: un écran ouvert se ferme avant, le menu ne s'ouvre qu'à l'Échap suivante", async () => {
    const page = await open('/src/interface/demo/index.html#carnet-sac');
    await page.waitForSelector('.lpl-ui', { state: 'attached', timeout: 30_000 });
    await page.waitForTimeout(900);
    const menu = page.locator('.lpl-gmenu-layer:not([hidden])');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    expect(await menu.count()).toBe(0);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    expect(await menu.count()).toBe(1);
    await page.close();
  }, 90_000);
  it("menu du jeu: Échap l'ouvre, le clavier le parcourt, Pause appelle la plateforme, Échap le ferme", async () => {
    const page = await open('/src/interface/demo/index.html#repos');
    await page.waitForSelector('.lpl-ui', { state: 'attached', timeout: 30_000 });
    await page.waitForTimeout(600);
    const menu = page.locator('.lpl-gmenu-layer:not([hidden])');
    const focused = (): Promise<string | null> =>
      page.evaluate(() => document.activeElement?.getAttribute('data-action') ?? null);
    expect(await menu.count()).toBe(0);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    expect(await menu.count()).toBe(1);
    expect(await focused()).toBe('resume');
    await page.keyboard.press('ArrowDown');
    expect(await focused()).toBe('pause');
    await page.keyboard.press('KeyS');
    expect(await focused()).toBe('settings');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    expect(await focused()).toBe('leave');
    if (process.env.DUO_CAPTURES !== undefined)
      await page.screenshot({ path: `${process.env.DUO_CAPTURES}/menu-jeu.png` });
    // Pause: appelle la plateforme et referme le menu, après l'anti-double-appui d'ouverture.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    expect(await focused()).toBe('pause');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    expect(await page.locator('#envoi').textContent()).toBe('requestPause');
    expect(await menu.count()).toBe(0);
    // Échap rouvre, un second Échap referme.
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    expect(await menu.count()).toBe(1);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    expect(await menu.count()).toBe(0);
    await page.close();
  }, 90_000);

  it("menu du jeu: un écran ouvert se ferme d'abord, le menu ne vient qu'à l'Échap suivante", async () => {
    const page = await open('/src/interface/demo/index.html#carnet-sac');
    await page.waitForSelector('.lpl-ui', { state: 'attached', timeout: 30_000 });
    await page.waitForTimeout(900);
    const menu = page.locator('.lpl-gmenu-layer:not([hidden])');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    expect(await menu.count()).toBe(0);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    expect(await menu.count()).toBe(1);
    await page.close();
  }, 90_000);
});
