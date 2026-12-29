/**
 * Planche du tramway par le moteur du jeu (Vite et Chromium sans fenêtre, une minute environ):
 *   node assets-src/decors/tramway-ville/planche/planche.mjs <dossier de sortie> [vue...]
 * depuis `games/la-petite-ligne-2`. `nu`: vue sans immeubles ni mobilier. Une image PNG par vue de `VUES`.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const PAQUET = fileURLToPath(new URL('../../../../', import.meta.url));
const NAVIGATEUR = '/opt/pw-browsers/chromium';
const RAME = [206, 84.7];
const VUES = {
  'ferme-avant-gauche': { nu: true, cible: RAME, lacet: 40, plongee: 30, largeur: 17 },
  'ferme-avant-droite': { nu: true, cible: RAME, lacet: -40, plongee: 30, largeur: 17 },
  'ferme-arriere-gauche': { nu: true, cible: RAME, lacet: 140, plongee: 30, largeur: 17 },
  'ferme-arriere-droite': { nu: true, cible: RAME, lacet: -140, plongee: 30, largeur: 17 },
  'ouvert-avant-gauche': { nu: true, cible: RAME, lacet: 40, plongee: 30, largeur: 17, ouvert: 1 },
  'ouvert-avant-droite': { nu: true, cible: RAME, lacet: -40, plongee: 30, largeur: 17, ouvert: 1 },
  'ouvert-arriere-gauche': {
    nu: true,
    cible: RAME,
    lacet: 140,
    plongee: 30,
    largeur: 17,
    ouvert: 1,
  },
  'ouvert-arriere-droite': {
    nu: true,
    cible: RAME,
    lacet: -140,
    plongee: 30,
    largeur: 17,
    ouvert: 1,
  },
  'pres-face': { nu: true, cible: [206, 90.6], lacet: 12, plongee: 18, largeur: 6 },
  'pres-face-b': { nu: true, cible: [206, 90.6], lacet: 12, plongee: 18, largeur: 6, ligne: 'b' },
  'pres-portes': {
    nu: true,
    cible: [207, 87.6],
    lacet: 62,
    plongee: 32,
    largeur: 8,
    ouvert: 1,
    hauteur: 0.9,
  },
  'pres-attelage': {
    nu: true,
    cible: [206, 84.7],
    lacet: -70,
    plongee: 20,
    largeur: 5,
    hauteur: 0.9,
  },
  'pres-queue': { nu: true, cible: [206, 78.4], lacet: 160, plongee: 22, largeur: 7, ouvert: 1 },
  'pres-quai': {
    nu: true,
    cible: [207.4, 81.2],
    lacet: -25,
    plongee: 24,
    largeur: 6,
    ouvert: 1,
    hauteur: 0.9,
  },
  'pres-toit': { nu: true, cible: [206, 88], lacet: 35, plongee: 45, largeur: 8, hauteur: 3 },
  profil: { nu: true, cible: [206, 91], lacet: 0, plongee: 2, largeur: 8, ouvert: 1, hauteur: 1.8 },
  jeu: { cible: [207, 87], lacet: 45, plongee: 42, largeur: 18 },
  nuit: { cible: RAME, lacet: 40, plongee: 32, largeur: 15, minutes: 1320, ouvert: 1 },
  'nuit-queue': { cible: RAME, lacet: 150, plongee: 32, largeur: 15, minutes: 1320 },
  rampe: { cible: [204, 77.5], lacet: 25, plongee: 28, largeur: 12, hauteur: 2.2 },
  'rampe-nuit': {
    cible: [204, 77.5],
    lacet: -20,
    plongee: 32,
    largeur: 12,
    hauteur: 2.2,
    minutes: 1320,
  },
  depot: { cible: [212, 106.75], lacet: 62, plongee: 28, largeur: 12, hauteur: 2.2 },
};

const [sortie, ...choix] = process.argv.slice(2);
if (sortie === undefined) throw new Error('usage: planche.mjs <dossier de sortie> [vue...]');
mkdirSync(sortie, { recursive: true });
const serveur = await createServer({
  root: PAQUET,
  configFile: false,
  logLevel: 'error',
  cacheDir: path.join(sortie, '.vite'),
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } },
});
await serveur.listen();

/** Hautefonte en mémoire: sa carte sort du plan (la chaîne de `pnpm lieu`), son histoire du dossier
 * source. Le lieu n'a donc pas besoin d'être fabriqué dans `donnees/`. */
async function fichiersDuLieu() {
  const { fabriquer } = await serveur.ssrLoadModule('/outils/lieu/chaine.ts');
  const { chargerContexte, dossierPlan, lirePlan } =
    await serveur.ssrLoadModule('/outils/lieu/source.ts');
  const fab = await fabriquer(lirePlan(dossierPlan('hautefonte')), chargerContexte('hautefonte'));
  if (fab.rapport.erreurs.length > 0) throw new Error(fab.rapport.erreurs.join('\n'));
  const source = path.join(PAQUET, 'donnees-src', 'lieux', 'hautefonte');
  const lire = (...morceaux) => JSON.parse(readFileSync(path.join(source, ...morceaux), 'utf8'));
  const fichiers = {};
  for (const [chemin, texte] of fab.fichiers)
    fichiers[`lieux/hautefonte/${chemin}`] = JSON.parse(texte);
  for (const dossier of readdirSync(source, { withFileTypes: true })) {
    if (!dossier.isDirectory() || dossier.name === 'plan') continue;
    for (const nom of readdirSync(path.join(source, dossier.name)))
      if (nom.endsWith('.json'))
        fichiers[`lieux/hautefonte/${dossier.name}/${nom}`] = lire(dossier.name, nom);
  }
  fichiers['lieux/hautefonte/lieu.json'] = { ...lire('lieu-du-jeu.json'), open: true };
  return fichiers;
}

const navigateur = await chromium.launch(
  existsSync(NAVIGATEUR) ? { executablePath: NAVIGATEUR } : {},
);
try {
  const page = await navigateur.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(300_000);
  await page.addInitScript(
    (f) => {
      window.hautefonte = f;
    },
    await fichiersDuLieu(),
  );
  page.on('pageerror', (e) => console.error('page:', e.message));
  for (const nu of [true, false]) {
    const vues = Object.entries(VUES).filter(
      ([nom, vue]) => (vue.nu ?? false) === nu && (choix.length === 0 || choix.includes(nom)),
    );
    if (vues.length === 0) continue;
    await page.goto(
      `${serveur.resolvedUrls.local[0]}assets-src/decors/tramway-ville/planche/index.html${nu ? '?nu' : ''}`,
    );
    await page.waitForFunction(() => window.planche !== undefined, null, { timeout: 180_000 });
    for (const [nom, vue] of vues) {
      const image = await page.evaluate((v) => window.planche.voir(v), vue);
      writeFileSync(path.join(sortie, `${nom}.png`), Buffer.from(image.split(',')[1], 'base64'));
      console.log(nom);
    }
  }
} finally {
  await navigateur.close();
  await serveur.close();
}
