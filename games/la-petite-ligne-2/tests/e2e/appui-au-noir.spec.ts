// Une touche donnée pendant le noir n'est pas perdue: elle joue quand l'image s'éclaire, si elle est
// récente, et jamais pour ce que le joueur n'a pas pu lire (le vote du trajet). Ces parcours tapent
// exprès au noir; les autres attendent l'image (`untilLit`). Les touches partent de la page même,
// tant que l'interface y est cachée: jamais une touche neuve du fondu (JG02).
import { expect, test } from '@playwright/test';
import { INPUT_TUNING } from '../../src/entrees/reglages';
import { BOARDING, startDuo, type Side } from '../aides-e2e/duo';

/** Temps réel au plus entre l'appui et la lumière (ms). */
const REAL_MS = INPUT_TUNING.veiledRealMs ?? Infinity;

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
      };
      let due = 0;
      const frame = (): Promise<number> => new Promise((done) => requestAnimationFrame(done));
      for (;;) {
        await frame();
        const now = performance.now();
        const dark = document.querySelector('.lpl-ui--noir') !== null;
        if (dark && now >= due) {
          due = now + 100;
          out.inTheDark += 1;
          out.tappedAt = now;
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
  for (const player of [hi, gi]) await duo.setNeed(player, 'hunger', 12);
  const before = await duo.until(duo.host, 'monde lu', () => true);
  const taps = await Promise.all(
    sides.map(async (side) => await tapInTheDark(side, ['Digit1', 'Space'])),
  );
  /** Un appui trop vieux à la pleine lumière est oublié: c'est la règle, sur une machine chargée aussi. */
  const played: boolean[] = [];
  for (const [i, tap] of taps.entries()) {
    const who = sides[i]?.who ?? '';
    expect(tap.inTheDark, `${who}: au moins un appui donné au noir`).toBeGreaterThan(0);
    const age = (tap.litAt ?? Infinity) - tap.tappedAt;
    // Autour de la borne, une image d'écart entre ce guetteur et le jeu décide: ni l'un ni l'autre.
    const near = Math.abs(age - REAL_MS) < 1000;
    if (!near && age > REAL_MS) expect(tap.inHandAt, `${who}: appui trop vieux, oublié`).toBeNull();
    if (!near && age < REAL_MS)
      expect(tap.inHandAt, `${who}: le pain vient en main`).not.toBeNull();
    if (tap.inHandAt !== null)
      expect(tap.inHandAt, `${who}: pas avant l’image éclairée`).toBeGreaterThanOrEqual(
        tap.litAt ?? Infinity,
      );
    else
      test.info().annotations.push({
        type: 'machine chargée',
        description: `${who}: image éclairée ${(age / 1000).toFixed(1)} s après l'appui, oublié`,
      });
    played.push(tap.inHandAt !== null);
  }
  for (const [i, player] of [hi, gi].entries()) {
    const eaten = played[i] === true;
    const after = await duo.until(
      duo.host,
      eaten ? 'pain mangé' : 'pain gardé',
      (w) => (w.players[player]?.needs.hunger ?? 0) > 30 === eaten,
      15_000,
    );
    const had = before.players[player]?.toolbar[0]?.count ?? 0;
    expect(after.players[player]?.toolbar[0]?.count ?? 0, 'un seul pain').toBe(
      had - (eaten ? 1 : 0),
    );
  }
  expect(duo.errors).toEqual([]);
  await duo.close();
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
