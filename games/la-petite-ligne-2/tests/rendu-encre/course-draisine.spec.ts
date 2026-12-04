// La course du portail dans le vrai jeu, à deux (banc de captures, hors de la suite rapide et de
// la recette): la draisine sortie, chacun monte de son côté, l'indicateur propose la course à la
// halte avec sa règle en une phrase; l'hôte la prépare (Entrée), l'invité voit « Prêts »; les deux
// pompent en alternance et le chrono tourne chez l'un comme chez l'autre. Les appuis partent du
// clavier de chaque machine. Images en 1536 x 864 (la fenêtre du PC de référence) dans
// `LPL2_CAPTURES`: `course-proposee-hote`, `course-prete-invite`, `course-en-route-hote`.
//   pnpm exec vite build && pnpm exec playwright test --config tests/rendu-encre/playwright.config.ts course-draisine --trace off
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { CAPTURES, type Duo, type ProbeWorld, type Side, startDuo } from '../aides-e2e/duo';

interface Probe {
  __lplSonde?: {
    stats(): { readonly place: string | null } | null;
    setCamera(yawDeg: number, width: number): boolean;
    remember(key: string, value?: string | boolean): boolean;
  };
}

interface Draisine {
  readonly out: boolean;
  readonly speed: number;
  readonly riders: readonly (number | null)[];
  readonly race?: { readonly phase: string; readonly start: number };
}

const SIZE = { width: 1536, height: 864 } as const;
const SMALL = { width: 240, height: 135 } as const;
const PLACE = 'aubrune';
/** Pas de jeu entre deux coups alternés (le battement de la fiche: 0,45 s). */
const BEAT_TICKS = 13;

function draisine(world: ProbeWorld): Draisine | null {
  const places = (
    world as unknown as { places: Record<string, { vehicles?: Record<string, Draisine> }> }
  ).places;
  return places[PLACE]?.vehicles?.draisine ?? null;
}

/** Une vue en 1536 x 864, posée `pose` ms, puis retour en petit (rendu logiciel). */
async function shot(side: Side, name: string, pose = 4000): Promise<void> {
  mkdirSync(CAPTURES, { recursive: true });
  await side.page.setViewportSize(SIZE);
  await side.page.waitForTimeout(pose);
  const frame = await side.game().frameElement();
  await frame.screenshot({ path: join(CAPTURES, `${name}.png`), timeout: 120_000 });
  await side.page.setViewportSize(SMALL);
}

/** Le chien de garde de la coque éteint (banc de captures seulement, comme `draisine.spec.ts`). */
async function patient(duo: Duo): Promise<void> {
  for (const side of [duo.host, duo.guest])
    await side.page.evaluate(() => {
      for (let id = 1; id < 20_000; id++) window.clearInterval(id);
    });
}

test('course de draisine: proposée, préparée, en route, à deux', async ({ browser }) => {
  const duo = await startDuo(browser, 'course-draisine', { save: 'aubrune-briques' });
  const { host, guest } = duo;
  for (const side of [host, guest])
    await expect
      .poll(
        async () =>
          await side
            .game()
            .evaluate(() => (window as unknown as Probe).__lplSonde?.stats()?.place ?? null),
        { timeout: 120_000, intervals: [1000] },
      )
      .toBe(PLACE);
  const [hi, gi] = [await host.local(), await guest.local()];
  await patient(duo);
  // L'histoire jusque-là: la clé de la draisine, la suite des lettres finie, la grille ouverte.
  for (const key of ['aubrune.draisine.sortie', 'aubrune.lettres.fini', 'aubrune.verrou.v8']) {
    const kept = await host
      .game()
      .evaluate((k) => (window as unknown as Probe).__lplSonde?.remember(k) ?? false, key);
    expect(kept, key).toBe(true);
  }

  await duo.teleport(hi, 219.3, 92.5, 0);
  await duo.teleport(gi, 214.6, 99.4, -Math.PI / 2);
  await duo.until(
    host,
    'porte de la remise visée',
    (w) => w.players[hi]?.aim === 'remise-draisine',
  );
  await host.press('Space');
  await duo.until(guest, 'draisine sortie chez l’invité', (w) => draisine(w)?.out === true);
  await duo.teleport(hi, 214.9, 98.6, -Math.PI / 2);
  await duo.teleport(gi, 213.1, 98.6, -Math.PI / 2);
  await duo.until(host, 'draisine visée (hôte)', (w) => w.players[hi]?.aim === 'vehicule-draisine');
  await host.press('Space');
  await duo.until(
    guest,
    'draisine visée (invité)',
    (w) => w.players[gi]?.aim === 'vehicule-draisine',
  );
  await guest.press('Space');
  await duo.until(guest, 'les deux à bord', (w) => {
    const riders = draisine(w)?.riders ?? [];
    return riders.includes(hi) && riders.includes(gi);
  });
  for (const side of [host, guest])
    await side.game().evaluate(() => (window as unknown as Probe).__lplSonde?.setCamera(150, 14));

  // À la halte, la course est proposée: sa règle en une phrase et le bouton « Entrée ».
  const rule = host.game().locator('.lpl-ui .rail__rule');
  await expect(rule).toContainText('Pompez chacun votre tour');
  await shot(host, 'course-proposee-hote');

  // L'hôte la prépare au clavier; l'invité voit « Prêts ».
  await host.press('Enter');
  await duo.until(
    guest,
    'course préparée chez l’invité',
    (w) => draisine(w)?.race?.phase === 'ready',
  );
  await expect(guest.game().locator('.lpl-ui .rail__race-now')).toHaveText('Prêts');
  await shot(guest, 'course-prete-invite');

  // En route: un coup chacun, au battement converti en temps mural d'après la cadence du jeu.
  const from = await host.world();
  await host.page.waitForTimeout(2000);
  const to = await host.world();
  const rate = Math.max(5, ((to?.tick ?? 0) - (from?.tick ?? 0)) / 2);
  const gap = Math.round((BEAT_TICKS / rate) * 1000);
  for (let i = 0; i < 24; i++) {
    const started = Date.now();
    await (i % 2 === 0 ? host : guest).press('Space', 40);
    await host.page.waitForTimeout(Math.max(20, gap - (Date.now() - started)));
  }
  const running = await duo.until(
    host,
    'chrono parti',
    (w) => draisine(w)?.race?.phase === 'running',
  );
  expect(draisine(running)?.speed ?? 0, 'elle roule').toBeGreaterThan(1);
  await duo.until(
    guest,
    'chrono parti chez l’invité',
    (w) => draisine(w)?.race?.phase === 'running',
  );
  await expect(guest.game().locator('.lpl-ui .rail--racing .rail__clock')).toHaveText(
    /^\d:\d\d,\d$/,
  );
  await shot(host, 'course-en-route-hote', 2500);
  expect(duo.errors).toEqual([]);
  await duo.close();
});
