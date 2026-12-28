// Les Rapprochements (hautefonte/02, section 6) dans deux navigateurs, au clavier seul: le tutoriel
// à la table du 503, le premier dossier (une pièce lue à la loupe, un essai pour rien, un
// rapprochement, un indice), puis la conclusion. Les moments longs à atteindre partent d'une
// sauvegarde (`tests/aides-e2e/fabrique-sauvegardes-papiers.prep.ts`).
//
// Comme `midi-pile.spec.ts`: Hautefonte n'est pas livrée, le parcours ne tourne que si le lieu est
// monté et ouvert dans `donnees/lieux/hautefonte/`, servi par Vite; `dist/` vient d'un `pnpm build`
// fait avant de monter le lieu.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Browser } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { startDuo, type Duo, type Side } from '../aides-e2e/duo';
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
      'tests/aides-e2e/fabrique-sauvegardes-papiers.prep.ts',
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

const text = (side: Side, name: string): Promise<string> => uiText(side, `.lpl-archives__${name}`);

/** Appuie jusqu'à ce que l'écran le montre: un appui entre deux images lentes peut se perdre. */
async function until(
  side: Side,
  code: string,
  part: string,
  pattern: RegExp,
  wait = 1200,
): Promise<void> {
  await expect
    .poll(
      async () => {
        if (pattern.test(await text(side, part))) return true;
        await side.press(code);
        await side.page.waitForTimeout(wait);
        return pattern.test(await text(side, part));
      },
      { timeout: 60_000, intervals: [200] },
    )
    .toBe(true);
}

/** Champ sous le curseur, lu à l'écran. */
const aimed = (side: Side): Promise<string> => uiText(side, '.lpl-archives__place .vise');

test('le tutoriel: deux signatures, une même main', async ({ browser }) => {
  test.setTimeout(300_000);
  const duo = await open(browser, 'papiers-lecon');
  const { host, guest } = duo;
  try {
    await until(host, 'Space', 'billet', /Sors ton papier/);
    await until(guest, 'Space', 'billet', /Sors ton papier/);
    await until(host, 'Space', 'place', /Net à payer/);
    await until(guest, 'Space', 'place', /Un train vous y mènera/);
    for (const side of [host, guest]) {
      await expect
        .poll(
          async () => {
            if ((await aimed(side)).includes('Lacombe')) return true;
            await side.press('KeyS');
            await side.page.waitForTimeout(500);
            return (await aimed(side)).includes('Lacombe');
          },
          { timeout: 60_000, intervals: [200] },
        )
        .toBe(true);
      await until(side, 'Space', 'pied', /valider/);
    }
    await shot(host, 'lecon-paie');
    await until(host, 'Enter', 'billet', /C’est posé/);
    await until(guest, 'Enter', 'mot', /concorde/);
    await shot(guest, 'lecon-mot');
    await until(guest, 'KeyA', 'carte', /Même main/);
    await expect.poll(() => text(host, 'carte'), { timeout: 20_000 }).toContain('Même main');
    await until(host, 'Space', 'carte', /Dossier conclu/);
    // Le Tableau a rejoint le carnet.
    await host.page.waitForTimeout(1000);
    await host.press('Space');
    await expect.poll(() => text(host, 'carte'), { timeout: 20_000 }).toBe('');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('le premier dossier: chacun ses papiers, la loupe, une marginale, une ficelle, un indice', async ({
  browser,
}) => {
  test.setTimeout(420_000);
  const duo = await open(browser, 'papiers-dossier');
  const { host, guest } = duo;
  try {
    await until(host, 'Space', 'tete', /cote 17/);
    await until(guest, 'Space', 'tete', /cote 17/);
    // Deux papiers chacun: Espace sort le premier, Q revient à la chemise, Espace sort l'autre.
    for (const side of [host, guest]) {
      await until(side, 'Space', 'place', /\S{3}.*(Inventaire avant vente|Premier départ)/s);
      await side.press('KeyA');
      await side.page.waitForTimeout(600);
      await until(side, 'Space', 'cote', /Vide: tout est sorti/);
    }
    // Rien des papiers de l'un ne se lit chez l'autre.
    const hostRoot = await uiText(host, '.lpl-archives');
    const guestRoot = await uiText(guest, '.lpl-archives');
    expect(hostRoot).toContain('Liste du directeur');
    expect(hostRoot).not.toMatch(/Tableau des départs|Horloge n° 12/);
    expect(guestRoot).not.toMatch(/Liste du directeur|mécanicien/);
    await shot(host, 'pupitre-hote');
    await shot(guest, 'pupitre-invite');

    // Hôte: carnet du lampiste, 5 h 12. Invité: horloge n° 12.
    const aim = async (side: Side, wanted: string): Promise<void> => {
      await expect
        .poll(
          async () => {
            if ((await aimed(side)).includes(wanted)) return true;
            await side.press('KeyS');
            await side.page.waitForTimeout(500);
            return (await aimed(side)).includes(wanted);
          },
          { timeout: 60_000, intervals: [200] },
        )
        .toBe(true);
    };
    await aim(host, '5 h 12');
    await until(host, 'KeyE', 'loupe', /Souligné à la règle/);
    await shot(host, 'loupe');
    await until(host, 'KeyE', 'loupe', /^\s*$/);
    await aim(guest, '6 h 31');
    // Un essai pour rien d'abord: une marginale, aucune perte.
    await until(host, 'Space', 'pied', /valider/);
    await until(guest, 'Space', 'pied', /valider/);
    await until(host, 'Enter', 'billet', /Ton choix est posé/);
    await until(guest, 'Enter', 'mot', /concorde/);
    await guest.press('KeyA');
    await expect.poll(() => text(guest, 'billet'), { timeout: 20_000 }).toContain('en marge');
    await shot(guest, 'marginale');
    // Puis le bon.
    await aim(guest, '5 h 12');
    await guest.press('Space');
    await guest.page.waitForTimeout(1500);
    await until(host, 'Enter', 'billet', /Ton choix est posé/);
    await until(guest, 'Enter', 'mot', /concorde/);
    await until(guest, 'KeyA', 'carte', /Rapprochement établi/);
    await expect.poll(() => text(host, 'carte'), { timeout: 20_000 }).toContain('5 h 12');
    await shot(guest, 'rapprochement');
    for (const side of [host, guest]) await until(side, 'Space', 'carte', /^\s*$/);
    // L'indice demandé par l'un se lit chez les deux.
    await until(host, 'KeyI', 'billet', /Le directeur donne un motif/);
    await expect
      .poll(() => text(guest, 'billet'), { timeout: 20_000 })
      .toContain('Le directeur donne un motif');
    await shot(host, 'indice');
    // Échap quitte le pupitre sans rien perdre; l'autre le voit.
    await until(host, 'Backspace', 'cote', /Liste|Carnet/);
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('la conclusion, et le Tableau au carnet', async ({ browser }) => {
  test.setTimeout(300_000);
  const duo = await open(browser, 'papiers-fin');
  const { host, guest } = duo;
  try {
    await expect
      .poll(() => text(guest, 'tete'), { timeout: 30_000 })
      .toContain('attend ta réponse');
    await until(guest, 'KeyC', 'tableau', /Un train sans titre|Quatorze voyageurs/);
    await shot(guest, 'tableau');
    await until(guest, 'KeyC', 'tableau', /^\s*$/);
    // La fiche est le papier de droite.
    await guest.press('KeyD');
    await guest.page.waitForTimeout(800);
    await expect
      .poll(
        async () => {
          if ((await aimed(guest)).includes('seule trace')) return true;
          await guest.press('KeyS');
          await guest.page.waitForTimeout(500);
          return (await aimed(guest)).includes('seule trace');
        },
        { timeout: 60_000, intervals: [200] },
      )
      .toBe(true);
    await guest.press('Space');
    await expect
      .poll(() => uiText(guest, '.lpl-archives__place .choisi'), { timeout: 20_000 })
      .toContain('seule trace');
    await until(guest, 'Enter', 'mot', /contredit/);
    await until(guest, 'KeyS', 'carte', /Sans objet/);
    for (const side of [host, guest]) await until(side, 'Space', 'carte', /Dossier conclu/);
    await shot(host, 'conclusion');
    for (const side of [host, guest]) await until(side, 'Space', 'carte', /^\s*$/);
    await host.press('KeyC');
    await expect
      .poll(
        async () => {
          if ((await uiText(host, '.carnet .enquete')).includes('La cote 17')) return true;
          await host.press('KeyE');
          await host.page.waitForTimeout(800);
          return (await uiText(host, '.carnet .enquete')).includes('La cote 17');
        },
        { timeout: 60_000, intervals: [200] },
      )
      .toBe(true);
    await shot(host, 'carnet');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});
