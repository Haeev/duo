// Mode déco refait (chantier 4.1), à deux joueurs dans la maison du garde d'Aubrune (salle
// restaurée de la sauvegarde « aubrune-recette »): l'hôte sort une chaise de l'inventaire d'un clic,
// la mène à la souris au milieu de la salle, la tourne à la molette et la pose d'un clic; l'invité
// la voit. L'invité la saisit au clavier: elle est verrouillée chez l'hôte (« Noa tient déjà ce
// meuble »), puis l'invité la lâche (Retour arrière) et elle revient à sa place. L'hôte la range
// d'un clic droit: elle retourne dans l'inventaire de la maison, chez les deux.
import { expect, test } from '@playwright/test';
import { startDuo, type Duo, type Side } from '../aides-e2e/duo';
import { probeCall } from '../aides-e2e/contenu';

const HOUSE = 'maison-du-garde';
/** Milieu de la salle (`logements/maison-du-garde.json`, salle en (20; 210), 4 x 5): libre de tout meuble et hors des seuils. */
const SPOT = { x: 21.5, y: 213.5 };

interface DecoState {
  readonly held: readonly ({
    prop: string | null;
    type: string;
    x: number;
    y: number;
    rotation: number;
  } | null)[];
  readonly stock: Readonly<Record<string, number>>;
  readonly placed: readonly { id: string; type: string; x: number; y: number; rotation: number }[];
}

async function decoState(side: Side): Promise<DecoState | null> {
  const w = (await probeCall(side, 'world')) as {
    places: Record<
      string,
      {
        housing?: Record<string, { held: DecoState['held']; stock: DecoState['stock'] }>;
        placed: DecoState['placed'];
      }
    >;
  } | null;
  const place = w?.places.aubrune;
  const housing = place?.housing?.[HOUSE];
  if (place === undefined || housing === undefined) return null;
  return { held: housing.held, stock: housing.stock, placed: place.placed };
}

async function until(
  side: Side,
  label: string,
  predicate: (s: DecoState) => boolean,
): Promise<DecoState> {
  const start = Date.now();
  for (;;) {
    const s = await decoState(side);
    if (s !== null && predicate(s)) return s;
    if (Date.now() - start > 20_000)
      throw new Error(`${side.who}: ${label}; état ${JSON.stringify(s)}`);
    await side.page.waitForTimeout(250);
  }
}

/** Pointe la souris de la page sur un point de la carte (projection du rendu, cadre du jeu compris). */
async function pointAt(side: Side, x: number, y: number, height = 0): Promise<void> {
  const box = await side.page.locator('iframe').first().boundingBox();
  const at = (await probeCall(side, 'project', x, y, height)) as { x: number; y: number } | null;
  if (box === null || at === null)
    throw new Error(`${side.who}: point (${String(x)}; ${String(y)}) hors du champ`);
  await side.page.mouse.move(box.x + at.x, box.y + at.y, { steps: 4 });
}

async function bubble(side: Side): Promise<string> {
  return await side.game().evaluate(() => {
    const el = document.querySelector('.lpl-deco__bubble');
    return el instanceof HTMLElement && !el.hidden ? el.textContent : '';
  });
}

async function open(duo: Duo): Promise<void> {
  for (const side of [duo.host, duo.guest]) {
    await side.untilLit();
    await side.press('KeyB');
    await expect(side.game().locator('.lpl-deco')).toBeVisible();
    // La carte d'accueil, la première fois: Entrée la ferme.
    await side.press('Enter');
    await expect(side.game().locator('.lpl-deco__welcome')).toBeHidden();
  }
}

test('mode déco à deux: poser, tourner, verrou, ranger', async ({ browser }) => {
  const duo = await startDuo(browser, 'deco', { save: 'aubrune-recette' });
  const { host, guest } = duo;
  try {
    // Le lieu construit chez les deux suffit: on entre ensuite dans la maison (une pièce, sans tuiles).
    for (const side of [host, guest]) {
      await probeCall(side, 'setCamera', 0, 14);
      await expect.poll(() => probeCall(side, 'placeId'), { timeout: 120_000 }).toBe('aubrune');
    }
    await duo.teleport(0, 23.2, 211.6, 0);
    await duo.teleport(1, 22.8, 214.4, 0);
    await host.page.setViewportSize({ width: 960, height: 540 });
    await host.page.waitForTimeout(3000);
    await open(duo);
    const before = (await until(host, 'inventaire', () => true)).stock.chaise ?? 0;

    // Sortir la chaise d'un clic sur sa vignette, la mener au milieu de la salle, la tourner, la poser.
    await host.game().locator('.lpl-deco__tile[data-prop="chaise"]').click();
    await until(host, 'chaise en main', (s) => s.held[0]?.type === 'chaise');
    await pointAt(host, SPOT.x, SPOT.y);
    await until(
      host,
      'chaise sous la souris',
      (s) => s.held[0]?.x === SPOT.x && s.held[0].y === SPOT.y,
    );
    await host.page.mouse.wheel(0, 120);
    await until(host, 'chaise tournée', (s) => s.held[0]?.rotation === 1);
    await expect.poll(() => bubble(host)).toContain('Ça va ici');
    await host.page.mouse.down();
    await host.page.mouse.up();
    const posed = await until(guest, 'chaise posée chez l’invité', (s) =>
      s.placed.some(
        (p) => p.type === 'chaise' && p.x === SPOT.x && p.y === SPOT.y && p.rotation === 1,
      ),
    );
    expect(posed.stock.chaise ?? 0).toBe(before - 1);
    const id = posed.placed.find((p) => p.type === 'chaise')?.id ?? '';

    // L'invité la saisit au clavier (Tab jusqu'à elle, Espace) et la pousse d'une case.
    for (let i = 0; i < 6; i++) {
      await guest.press('Tab');
      const tag = await guest.game().locator('.lpl-deco__tag').textContent();
      if (tag?.includes('Chaise') === true) break;
    }
    await guest.press('Space');
    await guest.press('ArrowLeft');
    await until(
      host,
      'chaise tenue par l’invité',
      (s) => s.held[1]?.prop === id && s.held[1].x === SPOT.x - 0.5,
    );
    // Chez l'hôte, elle est verrouillée: un clic droit dessus le dit, avec le prénom.
    await pointAt(host, SPOT.x - 0.5, SPOT.y, 0.4);
    await host.page.mouse.down({ button: 'right' });
    await host.page.mouse.up({ button: 'right' });
    await expect.poll(() => bubble(host)).toContain('Noa tient déjà ce meuble');
    // L'invité la lâche: elle revient à sa place.
    await guest.press('Backspace');
    await until(
      host,
      'chaise revenue',
      (s) =>
        s.held[1] === null && s.placed.some((p) => p.id === id && p.x === SPOT.x && p.y === SPOT.y),
    );

    // L'hôte la range d'un clic droit: retour à l'inventaire, chez les deux.
    await pointAt(host, SPOT.x, SPOT.y, 0.4);
    await host.page.mouse.down({ button: 'right' });
    await host.page.mouse.up({ button: 'right' });
    const stored = await until(
      guest,
      'chaise rangée chez l’invité',
      (s) => !s.placed.some((p) => p.id === id),
    );
    expect(stored.stock.chaise ?? 0).toBe(before);
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});
