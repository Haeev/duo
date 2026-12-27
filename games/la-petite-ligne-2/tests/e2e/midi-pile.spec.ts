// Midi pile (hautefonte/02, section 3): le service du midi à la Brasserie du Terminus, à deux
// navigateurs. Les tabliers se prennent, une commande se note, un plat se cuit et l'échange de
// postes se fait par de vrais appuis; chaque écran ne montre que son poste. Les moments longs à
// atteindre en rendu logiciel partent d'une sauvegarde faite par les deux robots
// (`tests/aides-e2e/fabrique-sauvegardes-midi.prep.ts`).
//
// Hautefonte n'est pas livrée: le parcours ne tourne que si le lieu est monté et ouvert dans
// `donnees/lieux/hautefonte/` (README de `donnees-src/lieux/hautefonte/`). Le jeu y est servi par le
// serveur de développement de Vite: le paquet livré, lui, ne contient pas le lieu et garde son budget.
// `dist/` reste nécessaire au faux hôte (coque et manifeste): `pnpm build` avant de monter le lieu.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Browser } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { startDuo, type Duo, type ProbeWorld, type Side } from '../aides-e2e/duo';
import { settle, uiText } from '../aides-e2e/contenu';

const ROOT = join(import.meta.dirname, '../..');
const SMALL = { width: 320, height: 180 } as const;
/** Écran de la machine de référence (points CSS). */
const REFERENCE = { width: 1536, height: 864 } as const;

test.use({ viewport: SMALL });
test.skip(
  !existsSync(join(ROOT, 'donnees/lieux/hautefonte/lieu.json')),
  'Hautefonte n’est pas montée dans donnees/ (lieu pas encore livré)',
);

let vite: ViteDevServer | undefined;
let viteUrl = '';

test.beforeAll(async () => {
  test.setTimeout(120_000);
  const made = spawnSync(
    'pnpm',
    [
      'exec',
      'vitest',
      'run',
      '--config',
      'tests/aides-e2e/vitest.prep.config.ts',
      'tests/aides-e2e/fabrique-sauvegardes-midi.prep.ts',
    ],
    { cwd: ROOT, encoding: 'utf8' },
  );
  if (made.status !== 0) throw new Error(`sauvegardes en échec:\n${made.stdout}\n${made.stderr}`);
  vite = await createServer({
    root: ROOT,
    base: '/jeu/',
    logLevel: 'error',
    // Le cadre du jeu est isolé (origine nulle): ses modules passent par CORS.
    server: { cors: true, port: 0, hmr: false, watch: null },
  });
  await vite.listen();
  const address = vite.httpServer?.address();
  if (typeof address !== 'object' || address === null) throw new Error('Vite ne répond pas');
  viteUrl = `http://localhost:${String(address.port)}`;
});

test.afterAll(async () => {
  await vite?.close();
});

/** Le navigateur, dont le cadre du jeu vient du serveur de développement. */
function onDevServer(browser: Browser): Browser {
  return new Proxy(browser, {
    get(target, key) {
      if (key !== 'newContext') {
        const value: unknown = Reflect.get(target, key, target);
        return typeof value === 'function' ? (value.bind(target) as unknown) : value;
      }
      return async (...args: Parameters<Browser['newContext']>) => {
        const context = await target.newContext(...args);
        const route = context.route.bind(context);
        // Le cadre du jeu part chez Vite, sonde comprise; `startDuo` pose sa propre redirection vers
        // `dist/` après celle-ci: elle est ignorée.
        await route(
          (url) => url.pathname === '/jeu/' && url.search === '',
          (r) => r.fulfill({ status: 302, headers: { location: `${viteUrl}/jeu/?sonde=1` } }),
        );
        context.route = () => Promise.resolve(undefined as never);
        return context;
      };
    },
  });
}

interface ServiceProbe {
  readonly phase: string;
  readonly posts: readonly (string | null)[];
  readonly tickets: readonly { readonly state: string }[];
  readonly swap: unknown;
  readonly tally: { readonly swaps: number };
}
const serviceOf = (w: ProbeWorld): ServiceProbe | undefined =>
  (w.places.hautefonte as { readonly service?: ServiceProbe } | undefined)?.service;

async function open(browser: Browser, save: string): Promise<Duo> {
  const duo = await startDuo(onDevServer(browser), save, { save });
  await settle(duo, 'hautefonte', 18);
  return duo;
}

/** Capture à la taille de la machine de référence, le temps de l'image. */
async function shot(side: Side, name: string): Promise<void> {
  await side.page.setViewportSize(REFERENCE);
  await side.page.waitForTimeout(2500);
  await side.shot(name);
  await side.page.setViewportSize(SMALL);
}

const text = (side: Side, name: string): Promise<string> => uiText(side, `.lpl-service__${name}`);

test('les deux tabliers pris, le service s’ouvre: chacun son poste, chacun ses papiers', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const duo = await open(browser, 'midi-tabliers');
  const { host, guest } = duo;
  try {
    await host.press('Space');
    await expect
      .poll(() => text(guest, 'bandeau'), { timeout: 20_000 })
      .toContain('a pris la salle');
    await guest.press('Space');
    const opened = await duo.until(guest, 'service ouvert', (w) => serviceOf(w)?.phase === 'open');
    expect(serviceOf(opened)?.posts).toEqual(['salle', 'cuisine']);
    await expect.poll(() => text(host, 'tete'), { timeout: 20_000 }).toContain('Salle');
    await expect.poll(() => text(guest, 'tete'), { timeout: 20_000 }).toContain('Cuisine');
    await shot(host, 'ouverture-salle');
    await shot(guest, 'ouverture-cuisine');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('en plein coup de feu: vignettes en salle, tickets en cuisine, numéro au passe', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const duo = await open(browser, 'midi-coup-de-feu');
  const { host, guest } = duo;
  try {
    await expect.poll(() => text(host, 'cote'), { timeout: 20_000 }).toContain('pour l');
    await expect.poll(() => text(guest, 'cote'), { timeout: 20_000 }).toMatch(/\d/);
    // La salle n'a jamais le nom d'un plat, la cuisine jamais un client ni une table.
    expect(await text(host, 'cote')).not.toMatch(/meunière|Soupe de|grillée|Tomates farcies/);
    expect(await text(guest, 'cote')).not.toMatch(/Table|pour l/);
    await shot(host, 'salle');
    await shot(guest, 'cuisine');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('au passe-plat: la salle prend l’assiette numérotée, la cuisine lance le plat suivant', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const duo = await open(browser, 'midi-passe');
  const { host, guest } = duo;
  try {
    await expect.poll(() => text(host, 'pied'), { timeout: 20_000 }).toMatch(/passe-plat\s*\d/);
    await shot(host, 'passe-plat');
    await host.press('Space');
    await expect.poll(() => text(host, 'main'), { timeout: 20_000 }).toMatch(/\d/);
    await guest.press('Space');
    await expect.poll(() => text(guest, 'geste'), { timeout: 20_000 }).toMatch(/^\d+\. /);
    await shot(guest, 'geste');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('mi-service: les deux casquettes se lèvent, les postes changent ensemble', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const duo = await open(browser, 'midi-mi-temps');
  const { host, guest } = duo;
  try {
    const raised = 'lève sa casquette';
    // Seule, la demande s'éteint au bout de cinq secondes, et rien ne change.
    await guest.page.setViewportSize(REFERENCE);
    await guest.page.waitForTimeout(1500);
    await host.press('Space');
    await expect.poll(() => text(guest, 'bandeau'), { timeout: 10_000 }).toContain(raised);
    await guest.shot('echange');
    await guest.page.setViewportSize(SMALL);
    const alone = await duo.until(guest, 'demande éteinte', (w) => serviceOf(w)?.swap === null);
    expect(serviceOf(alone)?.posts).toEqual(['salle', 'cuisine']);
    await host.press('Space');
    await expect.poll(() => text(guest, 'bandeau'), { timeout: 10_000 }).toContain(raised);
    await guest.press('Space');
    const done = await duo.until(guest, 'échange fait', (w) => serviceOf(w)?.tally.swaps === 1);
    expect(serviceOf(done)?.posts).toEqual(['cuisine', 'salle']);
    await expect.poll(() => text(host, 'tete'), { timeout: 20_000 }).toContain('Cuisine');
    await shot(host, 'apres-echange');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('14 h: les pourboires sont comptés chez les deux', async ({ browser }) => {
  test.setTimeout(240_000);
  const duo = await open(browser, 'midi-fin');
  try {
    // Léonce tend le visa d'abord (scène à deux); le compte des pourboires vient après elle.
    const { host, guest } = duo;
    await expect
      .poll(
        async () => {
          for (const side of [host, guest])
            if ((await text(side, 'fin')) === '') await side.press('Space');
          return (await text(host, 'fin')) !== '' && (await text(guest, 'fin')) !== '';
        },
        { timeout: 90_000, intervals: [1200] },
      )
      .toBe(true);
    expect(await text(guest, 'fin')).toMatch(/Fin du service.*Pourboires/s);
    await shot(guest, 'fin');
    await host.press('Space');
    await expect.poll(() => text(host, 'fin'), { timeout: 20_000 }).toBe('');
    // Le carnet montre les quatre lignes de visa, celle de Léonce cochée.
    await host.press('KeyC');
    await host.press('KeyE');
    await expect.poll(() => uiText(host, '.carnet'), { timeout: 20_000 }).toMatch(/visa/i);
    await shot(host, 'carnet');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});
