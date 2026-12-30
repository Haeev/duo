// Le tramway d'Hautefonte (hautefonte/02, section 4) à deux navigateurs, aux vraies touches: lire le
// panneau, ouvrir l'Indicateur, monter, voyager, laisser filer l'heure, descendre; l'un à bord et
// l'autre à quai. Mêmes conditions que `midi-pile.spec.ts`: le parcours ne tourne que si le lieu est
// monté dans `donnees/lieux/hautefonte/`, servi par le serveur de développement de Vite.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Browser } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { startDuo, type Duo, type ProbeWorld, type Side } from '../aides-e2e/duo';
import { settle, uiText } from '../aides-e2e/contenu';
import { scaleTo } from '../aides-e2e/haut-de-lecran';

const ROOT = join(import.meta.dirname, '../..');
const SMALL = { width: 320, height: 180 } as const;
/** Écran de la machine de référence (points CSS). */
const REFERENCE = { width: 1536, height: 864 } as const;

test.use({ viewport: SMALL });
const mounted = existsSync(join(ROOT, 'donnees/lieux/hautefonte/lieu.json'));
// Les rapports ne disent que « skipped »: la raison s'écrit une fois, avant les parcours.
if (!mounted && process.env.TEST_WORKER_INDEX === undefined)
  process.stdout.write(
    'Parcours du tramway ignoré : lieu non monté (donnees/lieux/hautefonte/ absent). Aucun des cinq parcours n’est vérifié.\n',
  );
test.skip(!mounted, 'ignoré : lieu non monté (Hautefonte n’est pas dans donnees/)');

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
      'tests/aides-e2e/fabrique-sauvegardes-tram.prep.ts',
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

interface RideProbe {
  readonly line: string;
  readonly departure: number;
  readonly hurry: boolean;
}
const ridesOf = (w: ProbeWorld): readonly (RideProbe | null)[] =>
  (
    w.places.hautefonte as unknown as
      { tramway?: { rides: readonly (RideProbe | null)[] } } | undefined
  )?.tramway?.rides ?? [null, null];
const strip = (side: Side): Promise<string> => uiText(side, '.lpl-tram-strip');

/** En route entre deux arrêts (lequel dépend du temps de chargement). */
async function rolling(side: Side): Promise<void> {
  await expect.poll(() => strip(side), { timeout: 30_000 }).toContain('Prochain arrêt');
}

/** Un appui de `code`, répété jusqu'à ce que l'écran réponde (un appui entre deux images se perd). */
async function pressUntil(side: Side, code: string, done: () => Promise<boolean>): Promise<void> {
  await expect
    .poll(
      async () => {
        if (await done()) return true;
        await side.press(code);
        // Le rendu logiciel répond tard: un second appui trop tôt déferait le premier (redescendre).
        for (let i = 0; i < 12; i += 1) {
          await side.page.waitForTimeout(400);
          if (await done()) return true;
        }
        return false;
      },
      { timeout: 40_000, intervals: [300] },
    )
    .toBe(true);
}

test('monter à deux, le ticket poinçonné, la rame part', async ({ browser }) => {
  test.setTimeout(240_000);
  const duo = await open(browser, 'tram-quai');
  const { host, guest } = duo;
  try {
    // L'invité monte le premier, seul: l'hôte le voit dans la rame.
    await pressUntil(guest, 'Space', async () => (await strip(guest)).includes('Départ'));
    const world = await host.world();
    expect(world === null ? null : ridesOf(world).filter((r) => r !== null)).toHaveLength(1);
    await shot(guest, 'tram-montee');
    await shot(host, 'tram-montee-vue-du-quai');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('le voyage à deux: la ville défile, l’heure file, on descend à la Gare', async ({
  browser,
}) => {
  test.setTimeout(400_000);
  const duo = await open(browser, 'tram-voyage');
  const { host, guest } = duo;
  try {
    await rolling(host);
    await shot(host, 'tram-voyage');
    for (const side of [host, guest])
      await pressUntil(side, 'Space', async () => {
        const text = await strip(side);
        return text === '' || text.includes('ne plus faire filer l’heure');
      });
    // Au terminus, chacun est reposé sur le quai.
    await duo.until(host, 'descendus', (w) => ridesOf(w).every((r) => r === null), 200_000);
    await shot(guest, 'tram-retour');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('l’un en tram, l’autre à quai: chacun sa vue, une seule heure', async ({ browser }) => {
  test.setTimeout(240_000);
  const duo = await open(browser, 'tram-seul');
  const { host, guest } = duo;
  try {
    await rolling(guest);
    expect(await host.page.frames().at(-1)?.locator('.lpl-tram-strip').isVisible()).toBe(false);
    await shot(guest, 'tram-seul-a-bord');
    await shot(host, 'tram-seul-a-quai');
    const [a, b] = [await host.world(), await guest.world()];
    expect(Math.abs((a?.minutes ?? 0) - (b?.minutes ?? 99))).toBeLessThan(2);
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('la nuit, à bord', async ({ browser }) => {
  test.setTimeout(200_000);
  const duo = await open(browser, 'tram-nuit');
  try {
    await rolling(duo.host);
    await shot(duo.host, 'tram-voyage-nuit');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('le panneau de l’arrêt et l’Indicateur: chacun sa moitié de billet', async ({ browser }) => {
  test.setTimeout(300_000);
  const duo = await open(browser, 'tram-horaires');
  const { host, guest } = duo;
  try {
    await pressUntil(host, 'Space', async () =>
      (await uiText(host, '.lpl-tram-card')).includes('Prochains départs'),
    );
    expect((await uiText(host, '.lpl-tram-card')).replace(/\s+/g, ' ')).toContain(
      'on ne descend encore qu’à l’arrêt « Gare »',
    );
    await shot(host, 'tram-panneau');
    await pressUntil(host, 'Backspace', async () => (await uiText(host, '.lpl-tram-card')) === '');
    const halves: string[] = [];
    for (const side of [host, guest]) {
      await pressUntil(side, 'KeyC', async () => (await uiText(side, '.carnet-layer')) !== '');
      await pressUntil(side, 'KeyE', async () => (await uiText(side, '.carte__horaires')) !== '');
      await pressUntil(side, 'KeyH', async () => (await uiText(side, '.lpl-tram-half')) !== '');
      halves.push(await uiText(side, '.lpl-tram-half'));
      await shot(side, `tram-indicateur-${side === host ? 'hote' : 'invite'}`);
    }
    expect(halves.filter((t) => t.includes('tour de l'))).toHaveLength(1);
    expect(halves.filter((t) => t.includes('dix-sept heures'))).toHaveLength(1);
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

/** Ce qui sort d'une fenêtre de 960 x 540, la plus petite, interface en grande taille (1,15). */
async function overflow(side: Side, selector: string): Promise<string[]> {
  await side.page.setViewportSize({ width: 960, height: 540 });
  await scaleTo(side, 1.15);
  await side.page.waitForTimeout(1500);
  await side.shot(`etroit-${selector.replace(/\W+/g, '')}`);
  return side.game().evaluate((wanted) => {
    const node = document.querySelector<HTMLElement>(wanted);
    if (node === null || node.hidden) return ['absent'];
    const box = node.getBoundingClientRect();
    const out = { gauche: -box.left, droite: box.right - innerWidth };
    const tall = { haut: -box.top, bas: box.bottom - innerHeight };
    return Object.entries({ ...out, ...tall }).flatMap(([edge, by]) =>
      by > 0 ? [`${wanted}, ${edge}: ${by.toFixed(0)} points`] : [],
    );
  }, selector);
}

test('à 960 points, en grande taille, rien ne sort de l’écran', async ({ browser }) => {
  test.setTimeout(400_000);
  const out: string[] = [];
  const stop = await open(browser, 'tram-horaires');
  try {
    await pressUntil(stop.host, 'Space', async () =>
      (await uiText(stop.host, '.lpl-tram-card')).includes('Prochains départs'),
    );
    out.push(...(await overflow(stop.host, '.lpl-tram-card')));
  } finally {
    await stop.close();
  }
  const ride = await open(browser, 'tram-seul');
  try {
    await rolling(ride.guest);
    out.push(...(await overflow(ride.guest, '.lpl-tram-strip')));
    // Le mot du noir quand la rame ne s'affiche pas, au plus long.
    await ride.guest.game().evaluate((said) => {
      const sign = document.querySelector<HTMLElement>('.lpl-voile');
      const layer = sign?.parentElement;
      if (sign === null || layer === null || layer === undefined) throw new Error('voile');
      const held = layer.cloneNode(true) as HTMLElement;
      held.id = 'mot-du-noir';
      held.hidden = false;
      held.style.zoom = '1.15';
      const copy = held.querySelector('.lpl-voile');
      if (copy !== null) copy.textContent = said;
      document.body.append(held);
    }, 'Le tram ne s’affiche pas. Le voyage continue\u00a0: tu descends aux Hauteurs à 10\u00a0h\u00a052.');
    out.push(...(await overflow(ride.guest, '#mot-du-noir .lpl-voile')));
  } finally {
    await ride.close();
  }
  expect(out).toEqual([]);
});

test('« Onze portes » à deux: l’un compte le couloir, l’autre lit le plan, chacun répond', async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const duo = await open(browser, 'cinquieme');
  const { host, guest } = duo;
  try {
    const start = (await host.world())?.players[0]?.body;
    if (start === undefined) throw new Error('joueur');
    const landing = { x: start.x - 8, y: start.y };
    await duo.teleport(0, landing.x, landing.y);
    await duo.teleport(1, landing.x + 0.9, landing.y);
    const card = (side: Side): Promise<string> => uiText(side, '.scene-card');
    const asked = async (side: Side): Promise<boolean> => /Combien|numéro/.test(await card(side));
    for (const side of [host, guest]) await pressUntil(side, 'Space', () => asked(side));
    // Les rôles se tirent: on lit sur l'écran qui compte.
    const counts = (await card(host)).includes('Combien') ? 0 : 1;
    const [walker, reader] = counts === 0 ? [host, guest] : [guest, host];
    expect(await card(reader)).toContain('Quel est son dernier numéro');
    await shot(reader, 'cinquieme-plan');
    await duo.teleport(counts, landing.x + 28, landing.y);
    const says = (side: Side, wanted: string) => async (): Promise<boolean> =>
      (await card(side)).includes(wanted);
    // Celui du plan se trompe le premier, puis celui des portes: chacun garde l'indice de son erreur.
    await pressUntil(reader, 'Digit1', says(reader, 'Il reste un carré'));
    await pressUntil(walker, 'Digit1', says(walker, 'Il en manque une'));
    await shot(walker, 'cinquieme-compte');
    expect(await card(reader)).toContain('Il reste un carré');
    // Trouvé: ses options s'en vont, ses touches 1 à 4 lui sont rendues.
    await pressUntil(walker, 'Digit2', async () => !(await card(walker)).includes('Onze portes'));
    const bubble = async (side: Side): Promise<string> => uiText(side, '.lpl-ui');
    await pressUntil(reader, 'Digit2', async () => (await bubble(reader)).includes('Onze portes'));
    await shot(reader, 'cinquieme-conclusion');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('« En attendant la demie »: deux mots à la fois, chacun garde sa grille et sa définition', async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const duo = await open(browser, 'cafe');
  const { host, guest } = duo;
  try {
    const card = (side: Side): Promise<string> => uiText(side, '.scene-card');
    for (const side of [host, guest]) await side.press('Space');
    for (const side of [host, guest])
      await pressUntil(side, 'Space', async () => (await card(side)).includes('Ta grille'));
    const five = (await card(host)).includes('cinq cases') ? host : guest;
    const seven = five === host ? guest : host;
    // Une erreur: rien ne disparaît de l'écran, un mot s'ajoute.
    await pressUntil(five, 'Digit1', async () => (await card(five)).includes("pas d'accord"));
    for (const [side, kept] of [
      [five, 'On y attend son tour'],
      [seven, 'entre deux heures'],
    ] as const)
      expect(await card(side)).toContain(kept);
    await shot(five, 'cafe-cinq-cases');
    await shot(seven, 'cafe-sept-cases');
    await five.press('Digit2');
    const done = async (): Promise<boolean> =>
      (await uiText(seven, '.lpl-ui')).includes('Le thé est pour moi');
    await pressUntil(seven, 'Digit3', done);
    await shot(seven, 'cafe-suzon');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});
