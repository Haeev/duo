// Une touche donnée pendant le noir n'est pas perdue: elle joue quand l'image s'éclaire, si elle est
// récente, et jamais pour ce que le joueur n'a pas pu lire (le vote du trajet). Ces parcours tapent
// exprès au noir; les autres attendent l'image (`untilLit`). Les touches partent de la page même,
// tant que l'interface y est cachée: jamais une touche neuve du fondu (JG02).
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { INPUT_TUNING } from '../../src/entrees/reglages';
import { BOARDING, CAPTURES, startDuo, type Side } from '../aides-e2e/duo';

/** Temps réel au plus entre l'appui et la lumière (ms). */
const REAL_MS = INPUT_TUNING.veiledRealMs ?? Infinity;
/** L'écart d'horloge entre ce guetteur et le jeu: une image, au plus lent. */
const MARGIN_MS = 1000;
/** Une image aussi longue prouve la lenteur de la machine, sans rien devoir à l'âge de l'appui. */
const SLOW_IMAGE_MS = 1000;

// Petite fenêtre: le rendu logiciel y tient une cadence plus proche de celle d'un vrai PC.
test.use({ viewport: { width: 240, height: 135 } });

interface Tapped {
  /** Appuis donnés pendant que l'interface était cachée. */
  readonly inTheDark: number;
  /** Dernier appui donné au noir (ms). */
  readonly tappedAt: number;
  /** Première image éclairée à plein, et première où la main tient la case 1 (ms); `null`: jamais. */
  readonly litAt: number | null;
  readonly inHandAt: number | null;
  /** Plus longue image depuis le dernier appui (ms). */
  readonly longest: number;
}

/** Tape ces touches à chaque dixième de seconde du noir en cours, ou du prochain (`next`), puis attend. */
async function tapInTheDark(side: Side, codes: readonly string[], next = false): Promise<Tapped> {
  const me = await side.local();
  return await side.game().evaluate(
    async ({ codes, next, me }) => {
      interface Probe {
        lit(): boolean;
        world(): { players: { selected: number | null }[] } | null;
      }
      const probe = (window as unknown as { __lplSonde: Probe }).__lplSonde;
      const out = {
        inTheDark: 0,
        tappedAt: 0,
        litAt: null as number | null,
        inHandAt: null as number | null,
        longest: 0,
      };
      let due = 0;
      let last = performance.now();
      const frame = (): Promise<number> => new Promise((done) => requestAnimationFrame(done));
      for (;;) {
        await frame();
        const now = performance.now();
        if (out.litAt === null) out.longest = Math.max(out.longest, now - last);
        last = now;
        const dark = document.querySelector('.lpl-ui--noir') !== null;
        if (dark && now >= due) {
          due = now + 100;
          out.inTheDark += 1;
          out.tappedAt = now;
          out.longest = 0;
          for (const code of codes)
            for (const type of ['keydown', 'keyup'])
              window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
        }
        if (probe.lit() && (!next || out.inTheDark > 0)) out.litAt ??= now;
        if (probe.world()?.players[me]?.selected === 0) out.inHandAt ??= now;
        if (out.litAt !== null && now > out.litAt + 2500) return out;
      }
    },
    { codes, next, me },
  );
}

test('au noir de l’ouverture, 1 puis Espace: le pain est pris puis mangé, une fois l’image éclairée', async ({
  browser,
}) => {
  const duo = await startDuo(browser, 'appui-au-noir', { save: 'aubrune-recette' });
  const sides = [duo.host, duo.guest] as const;
  const [hi, gi] = [await duo.host.local(), await duo.guest.local()];
  // Les touches d'abord: sur une machine rapide, l'image pourrait s'éclairer avant elles.
  const tapping = Promise.all(
    sides.map(async (side) => await tapInTheDark(side, ['Digit1', 'Space'])),
  );
  for (const player of [hi, gi]) await duo.setNeed(player, 'hunger', 12);
  const before = await duo.until(duo.host, 'monde lu', () => true);
  const taps = await tapping;
  // Sans appui donné au noir, ce parcours ne dit rien: c'est un échec, pas une machine lente.
  for (const [i, tap] of taps.entries())
    expect(tap.inTheDark, `${sides[i]?.who ?? ''}: au moins un appui au noir`).toBeGreaterThan(0);

  const unsure: string[] = [];
  for (const [i, tap] of taps.entries()) {
    const player = [hi, gi][i] ?? 0;
    const who = sides[i]?.who ?? '';
    const age = (tap.litAt ?? Infinity) - tap.tappedAt;
    const had = before.players[player]?.toolbar[0]?.count ?? 0;
    const left = async (): Promise<number> =>
      (await duo.until(duo.host, 'monde lu', () => true)).players[player]?.toolbar[0]?.count ?? 0;
    if (age > REAL_MS + MARGIN_MS) {
      // Trop vieux: la règle veut qu'il soit oublié, et cela se vérifie.
      await duo.host.page.waitForTimeout(2000);
      expect(await left(), `${who}: un appui de ${age.toFixed(0)} ms est oublié`).toBe(had);
      continue;
    }
    if (age > REAL_MS - MARGIN_MS) {
      // À la borne même, nul ne sait ce que le jeu devait faire; seule une image figée l'explique.
      expect(
        tap.longest,
        `${who}: l'appui date de ${age.toFixed(0)} ms sans image figée`,
      ).toBeGreaterThan(SLOW_IMAGE_MS);
      unsure.push(
        `${who}: image figée ${tap.longest.toFixed(0)} ms, appui de ${age.toFixed(0)} ms`,
      );
      continue;
    }
    expect(tap.inHandAt, `${who}: le pain vient en main`).not.toBeNull();
    expect(tap.inHandAt ?? 0, `${who}: pas avant l’image éclairée`).toBeGreaterThanOrEqual(
      tap.litAt ?? Infinity,
    );
    await duo.until(
      duo.host,
      'pain mangé',
      (w) => (w.players[player]?.needs.hunger ?? 0) > 30,
      15_000,
    );
    expect(await left(), 'un seul pain').toBe(had - 1);
  }
  expect(duo.errors).toEqual([]);
  await duo.close();
  if (unsure.length > 0)
    appendFileSync(
      join(CAPTURES, 'mesures.txt'),
      `appui-au-noir: SAUTÉ, machine trop lente (${unsure.join('; ')})\n`,
    );
  test.skip(unsure.length > 0, `machine trop lente: ${unsure.join('; ')}`);
});

test('au noir du départ, Espace ne vote pas pour passer le trajet', async ({ browser }) => {
  const duo = await startDuo(browser, 'appui-au-noir-du-train');
  const { host, guest } = duo;
  const [hi, gi] = [await host.local(), await guest.local()];
  const { stand, facing } = BOARDING['essai-gare'] ?? { stand: [], facing: 0 };
  await duo.teleport(hi, stand[0]?.x ?? 0, stand[0]?.y ?? 0, facing);
  await duo.teleport(gi, stand[1]?.x ?? 0, stand[1]?.y ?? 0, facing);
  for (const [side, index] of [
    [host, hi],
    [guest, gi],
  ] as const)
    await expect
      .poll(async () => (await side.aim(index))?.verb ?? null, { timeout: 20_000 })
      .not.toBeNull();
  await host.untilLit();
  await guest.untilLit();
  const tapping = Promise.all(
    [host, guest].map(async (side) => await tapInTheDark(side, ['Space'], true)),
  );
  await host.press('Space');
  await guest.press('Space');
  for (const [i, tap] of (await tapping).entries())
    expect(tap.inTheDark, `au moins un appui donné au noir (${String(i)})`).toBeGreaterThan(0);
  const riding = await duo.until(host, 'monde lu', () => true);
  expect(riding.common.phase).toBe('travel');
  expect(riding.common.travel?.skip ?? [false, false]).toEqual([false, false]);
  // En pleine lumière, la même touche vote.
  await host.press('Space');
  await duo.until(host, 'vote compté', (w) => w.common.travel?.skip?.[hi] === true, 10_000);
  expect(duo.errors).toEqual([]);
  await duo.close();
});
