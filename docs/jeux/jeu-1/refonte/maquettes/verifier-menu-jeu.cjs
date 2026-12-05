// Menu du jeu: captures (1366x768 facteurs 1 et 2, 1920x1080) et parcours au clavier.
// Usage (racine du dépôt): node docs/jeux/jeu-1/refonte/maquettes/verifier-menu-jeu.cjs
const path = require('path');
const { chromium } = require('playwright');

const dir = __dirname;
const url = 'file://' + path.join(dir, 'menu-jeu.html');
const out = (n) => path.join(dir, 'captures', n);

(async () => {
  const browser = await chromium.launch();
  const erreurs = [];
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on('pageerror', (e) => erreurs.push(String(e)));
  page.on('requestfailed', (r) => erreurs.push('échec: ' + r.url()));
  const actif = () => page.evaluate(() => document.activeElement.dataset.act);
  const suite = [];
  await page.goto(url + '#menu');
  await page.waitForTimeout(600);
  suite.push(['ouverture', await actif()]);
  await page.keyboard.press('ArrowDown'); suite.push(['bas', await actif()]);
  await page.keyboard.press('ArrowDown'); suite.push(['bas', await actif()]);
  await page.keyboard.press('ArrowDown'); suite.push(['bas', await actif()]);
  await page.keyboard.press('ArrowDown'); suite.push(['bas (boucle)', await actif()]);
  await page.keyboard.press('ArrowUp'); suite.push(['haut (boucle)', await actif()]);
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp');
  await page.screenshot({ path: out('menu-jeu.png') });
  suite.push(['focus pour la capture', await actif()]);
  await page.keyboard.press('Escape');
  suite.push(['Échap referme', String(await page.evaluate(() => document.querySelector('.menu').hidden))]);
  console.log(suite.map((s) => s.join(': ')).join('\n'));

  // Contraste du libellé d'aide sur le creux (#54483a sur #ead9b4) et de l'encre sur l'accent.
  const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return ((x + 0.05) / (y + 0.05)).toFixed(1); };
  console.log('aide sur creux', ratio('#54483a', '#ead9b4'), '; encre sur accent', ratio('#1d1a17', '#ffc83d'), '; encre sur papier', ratio('#1d1a17', '#fdf6e3'));

  await page.goto(url + '#autre-joueur');
  await page.waitForTimeout(600);
  await page.screenshot({ path: out('menu-jeu-autre-joueur.png') });

  for (const [nom, w, h, f] of [['menu-jeu-1366-x2.png', 1366, 768, 2], ['menu-jeu-1920.png', 1920, 1080, 1]]) {
    const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: f });
    await p.goto(url + '#menu');
    await p.waitForTimeout(600);
    const boite = await p.evaluate(() => { const r = document.querySelector('.menu').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); });
    console.log(nom, 'panneau', boite.join(','));
    await p.screenshot({ path: out(nom) });
  }
  console.log('erreurs', JSON.stringify(erreurs));
  await browser.close();
})();
