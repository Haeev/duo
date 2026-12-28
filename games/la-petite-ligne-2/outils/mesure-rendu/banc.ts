/**
 * Banc de mesure du rendu: images reproductibles au point près et compteurs, pour prouver qu'une
 * retouche de coût ne change pas l'image et dire ce qu'elle épargne.
 *
 *   node outils/mesure-rendu/banc.ts images <dossier>      huit vues d'Aubrune (PNG) et releves.json
 *   node outils/mesure-rendu/banc.ts images <dossier> controles   pluie, neige, soleil bas
 *   node outils/mesure-rendu/banc.ts arrivee [essais]      plus longue image à l'arrivée du train (ms)
 *   node outils/mesure-rendu/banc.ts sortie [essais]       la même à la première sortie d'une pièce
 *   node outils/mesure-rendu/banc.ts fuites [tours]        géométries et textures tour après tour
 *
 * L'écart entre deux dossiers d'images se lit avec `comparer.py`.
 *
 * Les images sont celles de l'Atelier (`window.atelier.voir`), avec deux différences posées par le
 * banc sans toucher aux sources: le temps du vent est figé (deux captures du même code sont alors
 * identiques), et les faces que la caméra du jeu ne voit pas sont retirées, comme en jeu.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { type Browser, chromium, type Page } from '@playwright/test';
import { createServer, type Plugin, type ViteDevServer } from 'vite';
import { CONTROLES, TAILLE, VILLE, VUES, type VueFixe } from './vues.ts';

const PAQUET = path.resolve(import.meta.dirname, '..', '..');
const CHROMIUM = '/opt/pw-browsers/chromium';
const PAGE = '/__mesure';
/** Pages qui rendent les images de front (chacune garde le même lieu chargé d'une vue à l'autre). */
const PAGES = 2;

function remplacer(code: string, avant: string, apres: string): string {
  if (code.split(avant).length !== 2) throw new Error(`banc: « ${avant} » introuvable ou répété`);
  return code.replace(avant, apres);
}

/** Pose la sonde et fige le vent dans les sources servies à la page, jamais sur le disque. */
const sonde: Plugin = {
  name: 'lpl-mesure-rendu',
  enforce: 'pre',
  transform(code, id) {
    const fichier = id.replace(/\?.*$/, '');
    if (fichier.endsWith('/src/rendu/encre/index.ts')) {
      const fige = remplacer(code, 'u.uTime.value += frame.dt;', 'u.uTime.value = 100;');
      return remplacer(
        fige,
        '    meter.end(2, innerWidth * innerHeight);',
        '    window.sondeScene?.(renderer, scene, camera, this.depth);\n    meter.end(2, innerWidth * innerHeight);',
      );
    }
    if (fichier.endsWith('/src/atelier/main.ts'))
      return remplacer(code, 'allFaces: true,', 'allFaces: false,');
    return null;
  },
  configureServer(server) {
    server.middlewares.use(PAGE, (_request, response) => {
      response.setHeader('content-type', 'text/html; charset=utf-8');
      response.end(
        '<!doctype html><body style="margin:0"><script type="module" src="/outils/mesure-rendu/scenario.ts"></script>',
      );
    });
  },
};

/** Ouvre `pages` pages sur la même adresse et y mène le travail de front (une tranche par page). */
async function avecPages<T>(
  adresse: string,
  pages: number,
  travail: (page: Page, tranche: number) => Promise<T>,
): Promise<T[]> {
  let serveur: ViteDevServer | null = null;
  let navigateur: Browser | null = null;
  try {
    serveur = await createServer({
      root: PAQUET,
      configFile: path.join(PAQUET, 'vite.config.ts'),
      logLevel: 'error',
      cacheDir: path.join(PAQUET, 'node_modules', '.vite-mesure'),
      server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
      plugins: [sonde],
    });
    await serveur.listen();
    const ouvert = serveur.httpServer?.address();
    if (ouvert === null || ouvert === undefined || typeof ouvert === 'string')
      throw new Error('serveur sans adresse');
    navigateur = await chromium.launch(existsSync(CHROMIUM) ? { executablePath: CHROMIUM } : {});
    const lance = navigateur;
    const url = `http://127.0.0.1:${String(ouvert.port)}${adresse}`;
    return await Promise.all(
      Array.from({ length: pages }, async (_, tranche) => {
        const page = await lance.newPage({
          viewport: { width: 1600, height: 1000 },
          deviceScaleFactor: 1,
        });
        // Une erreur de la page arrête le banc tout de suite, au lieu d'attendre en vain.
        const panne = new Promise<never>((_resolve, reject) => {
          page.on('pageerror', reject);
        });
        const fait = page.goto(url, { timeout: 60_000 }).then(() => travail(page, tranche));
        return Promise.race([fait, panne]);
      }),
    );
  } finally {
    await navigateur?.close();
    await serveur?.close();
  }
}

async function images(dossier: string, vues: readonly VueFixe[]): Promise<void> {
  mkdirSync(dossier, { recursive: true });
  const parts = await avecPages('/atelier.html?pilote=1', PAGES, async (page, tranche) => {
    await page.waitForFunction(() => window.atelier !== undefined, null, { timeout: 120_000 });
    await page.addScriptTag({ type: 'module', url: '/outils/mesure-rendu/sonde.ts' });
    await page.waitForFunction(() => window.sondeScene !== undefined);
    const out: Record<string, unknown> = {};
    for (const { nom, lieu, heure, cible, largeur, lacet, meteo } of vues.filter(
      (_, rang) => rang % PAGES === tranche,
    )) {
      const vue = await page.evaluate(
        async (options) => {
          const atelier = window.atelier;
          if (atelier === undefined) throw new Error('atelier absent');
          // Mise en route (tuiles, programmes) en petit, puis l'image et son relevé en grand.
          await atelier.voir({ ...options, taille: { largeur: 384, hauteur: 216 } });
          window.sondeVoulue = true;
          const { image, diagnostic } = await atelier.voir(options);
          window.sondeVoulue = false;
          return { image, alertes: diagnostic.alertes, releve: window.sondeReleve };
        },
        {
          lieu,
          moment: { heure, meteo: meteo ?? ('clair' as const) },
          camera: {
            vue: 'jeu' as const,
            ...(cible === undefined ? {} : { cible }),
            ...(largeur === undefined ? {} : { largeur }),
            ...(lacet === undefined ? {} : { lacet }),
          },
          calques: [],
          taille: TAILLE,
        },
      );
      writeFileSync(
        path.join(dossier, `${nom}.png`),
        Buffer.from(vue.image.slice(vue.image.indexOf(',') + 1), 'base64'),
      );
      out[nom] = { ...vue.releve, alertes: vue.alertes };
    }
    return out;
  });
  const releves = Object.fromEntries(
    parts.flatMap((part) => Object.entries(part)).sort(([a], [b]) => a.localeCompare(b)),
  );
  writeFileSync(
    path.join(dossier, `releves${filtre === undefined ? '' : `-${filtre}`}.json`),
    `${JSON.stringify(releves, null, 2)}\n`,
  );
  process.stdout.write(`${JSON.stringify(releves, null, 2)}\n`);
}

async function scenario(nom: 'arrivee' | 'sortie' | 'fuites', tours: number): Promise<void> {
  const [resultat] = await avecPages(PAGE, 1, async (page) => {
    page.setDefaultTimeout(0);
    await page.waitForFunction(() => window.scenarios !== undefined, null, { timeout: 120_000 });
    return page.evaluate(
      async ({ quoi, combien }) => {
        const s = window.scenarios;
        if (s === undefined) throw new Error('scénarios absents');
        if (quoi === 'fuites') return s.fuites(combien);
        const essais = [];
        for (let i = 0; i < combien; i++) essais.push(await s[quoi]());
        return essais;
      },
      { quoi: nom, combien: tours },
    );
  });
  process.stdout.write(`${JSON.stringify(resultat, null, 1)}\n`);
}

const LISTES: Readonly<Record<string, readonly VueFixe[]>> = {
  controles: CONTROLES,
  ville: VILLE,
};
const [commande, premier, second, filtre] = process.argv.slice(2);
if (commande === 'images' && premier !== undefined) {
  const vues = LISTES[second ?? ''] ?? VUES;
  // Un morceau de nom (« 22h30 ») n'en prend qu'une partie.
  await images(
    path.resolve(premier),
    vues.filter(({ nom }) => nom.includes(filtre ?? '')),
  );
} else if (commande === 'arrivee' || commande === 'sortie')
  await scenario(commande, Number(premier ?? 2));
else if (commande === 'fuites') await scenario('fuites', Number(premier ?? 20));
else {
  process.stderr.write(
    'usage: banc.ts images <dossier> [controles|ville [partie du nom]] | arrivee | sortie | fuites [tours]\n',
  );
  process.exitCode = 2;
}
