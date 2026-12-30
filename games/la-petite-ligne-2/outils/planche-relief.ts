/**
 * Planches du relief en étages (ADR 0028) avant que le lieu ne soit ouvert: Combe-Veilleuse est
 * fabriquée en mémoire depuis son plan et photographiée par le vrai moteur
 * (`src/rendu/demo-relief/`). Rien n'est écrit dans `donnees/`.
 *
 *   node outils/planche-relief.ts <dossier> [nom de vue]...   (sans nom: toutes)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import type { ReliefShot } from '../src/rendu/demo-relief/main';
import { fabriquer } from './lieu/chaine.ts';
import { chargerContexte, dossierPlan, lirePlan, PAQUET } from './lieu/source.ts';

const LIEU = 'combe-veilleuse';
/** Chromium de l'environnement cloud; ailleurs, celui de Playwright. */
const NAVIGATEUR = '/opt/pw-browsers/chromium';
const JOUR = 735;
const NUIT = 1380;
const TAILLE = { width: 1280, height: 720 };

const jeu = (x: number, y: number, plus: Partial<ReliefShot> = {}): ReliefShot => ({
  x,
  y,
  yawDeg: 45,
  pitchDeg: 50,
  width: 18,
  minute: JOUR,
  game: true,
  ...plus,
});
const libre = (x: number, y: number, plus: Partial<ReliefShot>): ReliefShot =>
  jeu(x, y, { game: false, pitchDeg: 35, ...plus });

const VUES: Readonly<Record<string, ReliefShot>> = {
  dessus: libre(74, 176, { yawDeg: 0, pitchDeg: 90, width: 150 }),
  'angle-45': libre(60, 172, { yawDeg: 45, pitchDeg: 50, width: 70 }),
  'angle-135': libre(60, 172, { yawDeg: 135, pitchDeg: 50, width: 70 }),
  'angle-225': libre(60, 172, { yawDeg: 225, pitchDeg: 50, width: 70 }),
  'angle-315': libre(60, 172, { yawDeg: 315, pitchDeg: 50, width: 70 }),
  'jeu-pied-escalier': jeu(42, 185),
  'jeu-escalier': jeu(42, 174),
  'jeu-placette': jeu(40, 156),
  'jeu-placette-aval': jeu(40, 160, { yawDeg: 225 }),
  'jeu-talus-aval-6': jeu(60, 170, { yawDeg: 225, width: 6 }),
  'jeu-talus-aval-18': jeu(60, 170, { yawDeg: 225 }),
  'jeu-talus-aval-28': jeu(60, 170, { yawDeg: 225, width: 28 }),
  'jeu-tilleul': jeu(34, 150),
  'jeu-grand-rue': jeu(100, 153),
  'jeu-rampe': jeu(96, 176),
  'jeu-quai': jeu(73, 209),
  // Critère 7 de l'ADR 0028: l'ombre à +14 m, à 8 h, 12 h 15 et 18 h.
  // Les murs et le talus, de près.
  'pres-escalier-pied': jeu(42, 182, { width: 7 }),
  'pres-escalier-palier': jeu(42, 176, { yawDeg: 315, width: 7 }),
  'pres-escalier-haut': jeu(42, 166.5, { yawDeg: 315, width: 7 }),
  'pres-mur-placette': libre(36, 170, { yawDeg: 0, width: 16 }),
  'pres-mur-grand-rue': libre(80, 170, { yawDeg: 0, width: 16 }),
  'pres-mur-grand-rue-est': libre(130, 168, { yawDeg: 0, width: 16 }),
  'pres-mur-rampe': libre(100, 183, { yawDeg: 0, width: 16 }),
  'pres-marche-auberge': jeu(92.5, 152, { yawDeg: 0, width: 9 }),
  'pres-marche-fournil': jeu(64.5, 155, { yawDeg: 180, width: 9 }),
  'pres-ruisseau': libre(72, 178, { yawDeg: 0, width: 16 }),
  'ombre-8h': jeu(135, 153, { minute: 480 }),
  'ombre-12h15': jeu(135, 153),
  'ombre-18h': jeu(135, 153, { minute: 1080 }),
  'nuit-placette': jeu(40, 156, { minute: NUIT }),
  'nuit-grand-rue': jeu(100, 153, { minute: NUIT }),
  'nuit-quai': jeu(73, 209, { minute: NUIT }),
};

const [dossier, ...noms] = process.argv.slice(2);
if (dossier === undefined) throw new Error('usage: node outils/planche-relief.ts <dossier> [vue]');
const inconnue = noms.find((nom) => VUES[nom] === undefined);
if (inconnue !== undefined)
  throw new Error(`vue inconnue « ${inconnue} » (${Object.keys(VUES).join(', ')})`);

const plan = dossierPlan(LIEU);
const { fichiers } = await fabriquer(lirePlan(plan), chargerContexte(LIEU));
const files: Record<string, unknown> = {
  [`lieux/${LIEU}/lieu.json`]: JSON.parse(
    readFileSync(path.join(plan, '..', 'lieu-du-jeu.json'), 'utf8'),
  ) as unknown,
};
const climat = path.join(plan, '..', 'climat.json');
if (existsSync(climat))
  files[`lieux/${LIEU}/climat.json`] = JSON.parse(readFileSync(climat, 'utf8')) as unknown;
for (const [nom, texte] of fichiers) files[`lieux/${LIEU}/${nom}`] = JSON.parse(texte) as unknown;

mkdirSync(dossier, { recursive: true });
const vite = await createServer({
  root: PAQUET,
  server: { port: 0, hmr: false },
  logLevel: 'error',
});
await vite.listen();
const adresse = vite.resolvedUrls?.local[0] ?? '';
const browser = await chromium.launch(existsSync(NAVIGATEUR) ? { executablePath: NAVIGATEUR } : {});
try {
  const page = await browser.newPage({ viewport: TAILLE });
  page.on('console', (message) => {
    if (message.type() === 'error') process.stderr.write(`page: ${message.text()}\n`);
  });
  page.on('pageerror', (error) => process.stderr.write(`page: ${error.message}\n`));
  await page.addInitScript(
    (given) => {
      window.reliefFiles = given;
    },
    { place: LIEU, files },
  );
  await page.goto(`${adresse}src/rendu/demo-relief/index.html`);
  await page.waitForFunction(() => 'demoRelief' in window, null, { timeout: 180_000 });
  // Les personnages se chargent après le lieu: sans cela, on photographie leurs mannequins.
  const premiere = Object.values(VUES)[0];
  if (premiere !== undefined)
    await page.evaluate((shot) => void window.demoRelief.shoot(shot), premiere);
  await page.waitForLoadState('networkidle', { timeout: 180_000 });
  for (const [nom, vue] of Object.entries(VUES)) {
    if (noms.length > 0 && !noms.includes(nom)) continue;
    const { png, stats } = await page.evaluate((shot) => window.demoRelief.shoot(shot), vue);
    writeFileSync(
      path.join(dossier, `${nom}.png`),
      Buffer.from(png.slice(png.indexOf(',') + 1), 'base64'),
    );
    process.stdout.write(
      `${nom}: ${String(stats.calls)} appels, ${String(stats.triangles)} triangles\n`,
    );
  }
} finally {
  await browser.close();
  await vite.close();
}
