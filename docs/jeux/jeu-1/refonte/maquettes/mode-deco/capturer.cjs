// Captures du mode déco. Usage (racine du dépôt):
//   node docs/jeux/jeu-1/refonte/maquettes/mode-deco/capturer.cjs [facteur] [LxH]
// Par défaut 1536x864 facteur 1 (captures/<état>.png); sinon captures/<état>-LxH@facteur.png.
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const dir = __dirname;
const etats = ['entree', 'survol', 'saisi', 'refus-mur', 'refus-table', 'inventaire', 'autre-joueur'];

(async () => {
  const facteur = Number(process.argv[2] || 1);
  const taille = process.argv[3] || '1536x864';
  const [w, h] = taille.split('x').map(Number);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: facteur });
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(String(e)));
  page.on('requestfailed', (r) => erreurs.push('requête échouée: ' + r.url()));
  page.on('request', (r) => { if (!r.url().startsWith('file:')) erreurs.push('requête réseau: ' + r.url()); });
  const sortie = path.join(dir, 'captures');
  fs.mkdirSync(sortie, { recursive: true });
  const suffixe = taille === '1536x864' && facteur === 1 ? '' : `-${taille}@${facteur}`;
  for (const e of etats) {
    await page.goto('file://' + path.join(dir, 'mode-deco.html') + '#' + e);
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(sortie, e + suffixe + '.png') });
  }
  await browser.close();
  if (erreurs.length) {
    console.error(erreurs.join('\n'));
    process.exit(1);
  }
  console.log('ok', etats.length, 'captures', taille, '@' + facteur);
})();
