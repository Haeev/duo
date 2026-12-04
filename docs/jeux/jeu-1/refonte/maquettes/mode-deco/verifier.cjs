// Vérifications de la maquette du mode déco: contrastes, ordre de Tab, focus visible, débordements.
// Usage (racine du dépôt): node docs/jeux/jeu-1/refonte/maquettes/mode-deco/verifier.cjs
const path = require('path');
const { chromium } = require('playwright');

const etats = ['entree', 'survol', 'saisi', 'refus-mur', 'refus-table', 'inventaire', 'autre-joueur'];

function lum([r, g, b]) {
  const f = (c) => {
    c /= 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function ratio(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const paires = [
  ['encre sur papier clair (texte courant)', '#2a2522', '#fbf6e9'],
  ['encre sur papier (panneau)', '#2a2522', '#f3ebd4'],
  ['encre atténuée sur papier (aide)', '#5b4d40', '#f3ebd4'],
  ['encre sur onglet creux', '#2a2522', '#e6dabd'],
  ['clair sur bois foncé (bandeau, barre des gestes)', '#fbf6e9', '#5c3d24'],
  ['clair sur vert (bouton principal)', '#fbf6e9', '#3f6453'],
  ['blanc sur rouge tampon (pastille de refus)', '#ffffff', '#a4463b'],
  ['blanc sur violet foncé (pastille de l’autre joueur)', '#ffffff', '#4a2fb8'],
  ['blanc sur vert (pastille valide)', '#ffffff', '#3f6453'],
  ['anneau de focus bleu sur papier (non textuel)', '#24408e', '#fbf6e9'],
  ['contour encre sur papier (non textuel)', '#2a2522', '#fbf6e9'],
  ['liseré clair sur plancher (non textuel)', '#fbf6e9', '#8a5a2e'],
];

(async () => {
  let echecs = 0;
  console.log('Contrastes (WCAG AA: 4,5 pour le texte, 3 pour le non textuel)');
  for (const [nom, a, b] of paires) {
    const r = ratio(hex(a), hex(b));
    const ok = r >= (nom.includes('non textuel') ? 3 : 4.5);
    if (!ok) echecs++;
    console.log(`${ok ? 'ok' : 'KO'} ${r.toFixed(2)}:1  ${nom}`);
  }
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1536, height: 864 } });
  for (const e of etats) {
    await page.goto('file://' + path.join(__dirname, 'mode-deco.html') + '#' + e);
    await page.waitForTimeout(500);
    const res = await page.evaluate(() => {
      const stage = document.getElementById('stage');
      const sr = stage.getBoundingClientRect();
      const visibles = (sel) => [...stage.querySelectorAll(sel)].filter((el) => !el.closest('[hidden]'));
      const boites = [];
      for (const sel of ['.banner', '.stock', '.top-right', '.hints', '.welcome', '.bubble', '.tag', '.provisoire']) {
        for (const el of visibles(sel)) {
          const r = el.getBoundingClientRect();
          boites.push({ sel, x0: r.left, y0: r.top, x1: r.right, y1: r.bottom });
        }
      }
      const hors = boites.filter((b) => b.x0 < sr.left - 0.5 || b.y0 < sr.top - 0.5 || b.x1 > sr.right + 0.5 || b.y1 > sr.bottom + 0.5).map((b) => b.sel);
      const chev = [];
      for (let i = 0; i < boites.length; i++)
        for (let j = i + 1; j < boites.length; j++) {
          const a = boites[i];
          const b = boites[j];
          if (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1) chev.push(a.sel + '/' + b.sel);
        }
      const coupes = visibles('.banner *, .stock *, .hints *, .bubble *, .tag, .welcome *, .presence, .btn')
        .filter((el) => !el.matches('.tiles, .tile') && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline')
        .map((el) => String(el.className || el.tagName));
      const mini = visibles('button').map((b) => ({ t: b.textContent.trim().slice(0, 20), h: b.getBoundingClientRect().height }));
      return { hors, chev, coupes, mini };
    });
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    const ordre = [];
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      const f = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const cs = getComputedStyle(el);
        return { t: el.textContent.trim().slice(0, 18).replace(/\s+/g, ' '), outline: parseFloat(cs.outlineWidth), style: cs.outlineStyle };
      });
      if (!f) break;
      ordre.push(f);
    }
    const sansFocus = ordre.filter((o) => !(o.outline >= 2 && o.style !== 'none'));
    if (res.hors.length || res.chev.length || res.coupes.length || sansFocus.length) echecs++;
    console.log(`\n[${e}] hors cadre: ${res.hors.join(',') || 'aucun'}; chevauchements: ${res.chev.join(',') || 'aucun'}; texte coupé: ${res.coupes.join(',') || 'aucun'}`);
    console.log(`  Tab (${ordre.length}): ${ordre.map((o) => o.t).join(' > ')}; sans focus visible: ${sansFocus.length}`);
    console.log(`  boutons sous 44 px de haut: ${res.mini.filter((m) => m.h < 43.5).map((m) => m.t + '=' + m.h).join(', ') || 'aucun'}`);
  }
  await browser.close();
  process.exit(echecs ? 1 : 0);
})();
