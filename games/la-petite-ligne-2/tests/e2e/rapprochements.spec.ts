// Les Rapprochements (hautefonte/02, section 6) dans deux navigateurs, au clavier seul: le tutoriel
// à la table du 503, le premier dossier (une pièce lue à la loupe, un essai pour rien, un
// rapprochement, un indice), puis la conclusion. Les moments longs à atteindre partent d'une
// sauvegarde (`tests/aides-e2e/fabrique-sauvegardes-papiers.prep.ts`).
//
// Comme `midi-pile.spec.ts`: Hautefonte n'est pas livrée, le parcours ne tourne que si le lieu est
// monté et ouvert dans `donnees/lieux/hautefonte/`, puis le jeu fabriqué (`pnpm build`): c'est la vraie
// fabrication qui se joue, le lieu arrivant par ses lots (ADR 0029). À lancer avant d'ouvrir le lieu.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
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

test.beforeAll(() => {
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
});

/** Prénoms d'essai de ce parcours (ses images sont versionnées), à la place de ceux des aides. */
const NAMES = ['Alix', 'Noa'] as const;

/** L'objet tel quel, sauf ces méthodes. */
function withMethods<T extends object>(target: T, methods: Partial<T>): T {
  return new Proxy(target, {
    get(object, key) {
      const own: unknown = Reflect.get(methods, key);
      if (own !== undefined) return own;
      const value: unknown = Reflect.get(object, key, object);
      return typeof value === 'function' ? (value.bind(object) as unknown) : value;
    },
  });
}

/** Le navigateur, où le pseudo saisi par `startDuo` devient celui de ce parcours. */
function renamed(browser: Browser): Browser {
  let count = 0;
  return withMethods(browser, {
    newContext: async (options): Promise<BrowserContext> => {
      const name = NAMES[count++ % 2] ?? NAMES[0];
      const context = await browser.newContext(options);
      return withMethods(context, {
        newPage: async (): Promise<Page> => {
          const page = await context.newPage();
          return withMethods(page, {
            getByLabel: (label, how) => {
              const field = page.getByLabel(label, how);
              return label === 'Ton pseudo'
                ? withMethods(field, { fill: () => field.fill(name) })
                : field;
            },
          });
        },
      });
    },
  });
}

async function open(browser: Browser, save: string): Promise<Duo> {
  const duo = await startDuo(renamed(browser), save, { save });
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
    // L'heure du jeu se lit au pupitre.
    expect(await text(host, 'tete')).toMatch(/\d+ h/);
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
    // Échap quitte le pupitre sans rien perdre; l'autre le voit; Espace y ramène.
    await host.press('Escape');
    await expect.poll(() => uiText(host, '.lpl-archives'), { timeout: 20_000 }).toBe('');
    await expect
      .poll(() => text(guest, 'tete'), { timeout: 20_000 })
      .toContain('Alix n’est pas à son pupitre');
    await until(host, 'Space', 'place', /Inventaire avant vente|Lanterne allumée/);
    expect(await uiText(host, '.lpl-archives')).toContain('5 h 12');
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
      .toContain('attend ton détail');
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
