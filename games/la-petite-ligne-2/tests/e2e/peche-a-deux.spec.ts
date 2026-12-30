// Pêche à deux (cahier 4.6 et CA-23, `docs/jeux/jeu-1/refonte/`): la prise unique de la fosse
// (« la Baronne », goujon pour appât) se pêche à deux. L'hôte sort la canne d'un appui sur Espace
// et lance; il sent les élans du poisson sans le voir (la ligne tire, la jauge de forces baisse)
// et tient Espace pendant ces élans; l'invité, à l'épuisette, voit l'ombre et les bulles, glisse dans
// le bon couloir (Q, D) et plonge (Espace) à la remontée. La fête de la prise paraît chez les deux.
// Aucune décision ne vient de l'état caché: chaque joueur ne lit que ce que son écran montre.
// Mise en place permise (dite ici): la sauvegarde « aubrune-canne » (canne en main, deux goujons,
// `fabrique-sauvegardes.prep.ts`), l'heure de la prise (19 h, par la sonde) et l'affût ouvert (fait
// que la quête de la Baronne retient); les joueurs sont posés sur la berge de la fosse.
// L'aide `tests/aides-peche-a-deux.ts` joue le même duo sur la simulation seule (sans écran); ici ce
// sont les touches du clavier devant l'interface.
import { expect, test } from '@playwright/test';
import { startDuo, type Side } from '../aides-e2e/duo';
import { placeAt, probeCall, settle, shot, uiText } from '../aides-e2e/contenu';
import { Journal, seats } from '../aides-e2e/prologue';

test.use({ viewport: { width: 320, height: 180 } });

const NORTH = -Math.PI / 2;
/** Berge de la fosse (`carte.json`, point `peche-fosse` en (132; 131,4)): l'eau est au nord. */
const ANGLER = { x: 133, y: 131.4 };
const NETTER = { x: 135, y: 131.4 };
const ROOT = '.lpl-peche';
const SCENE = 'la-baronne-mord';

interface RodView {
  readonly phase: string;
  readonly pulling: boolean;
  /** Largeur de la jauge de forces (120: fraîche, 0: fatiguée). */
  readonly strength: number;
  readonly name: string;
}

interface NetView {
  readonly phase: string;
  /** Couloir de l'ombre (-1, 0, 1) et son opacité (elle monte à la remontée). */
  readonly lane: number;
  readonly opacity: number;
  readonly bubbles: boolean;
  readonly name: string;
  readonly hint: string;
}

async function rodView(side: Side): Promise<RodView> {
  return await side.game().evaluate((root) => {
    const el = document.querySelector<HTMLElement>(root);
    const bar = document.querySelector('.lpl-peche__forces');
    return {
      phase: el?.dataset.phase ?? '',
      pulling: el?.classList.contains('lpl-peche--tire') ?? false,
      strength: Number(bar?.getAttribute('width') ?? '120'),
      name: document.querySelector('.lpl-peche__nom')?.textContent ?? '',
    };
  }, ROOT);
}

async function netView(side: Side): Promise<NetView> {
  return await side.game().evaluate((root) => {
    const el = document.querySelector<HTMLElement>(root);
    const shadow = document.querySelector<SVGElement>('.lpl-peche__ombre');
    const bubbles = document.querySelector<SVGElement>('.lpl-peche__bulles');
    const x = /translate\((-?[\d.]+)/.exec(shadow?.getAttribute('transform') ?? '')?.[1] ?? '0';
    return {
      phase: el?.dataset.phase ?? '',
      lane: Math.round(Number(x) / 72),
      opacity: Number(shadow?.style.opacity ?? '0'),
      bubbles: bubbles?.style.opacity === '1',
      name: document.querySelector('.lpl-peche__nom')?.textContent ?? '',
      hint: document.querySelector('.lpl-peche__consigne')?.textContent ?? '',
    };
  }, ROOT);
}

/** Donne le focus du clavier au jeu de cette machine (comme `Side.press`). */
async function focus(side: Side): Promise<void> {
  await side.game().evaluate(() => {
    window.focus();
    document.body.focus();
  });
}

/**
 * Attend, dans la page et à chaque image, que l'ombre remonte (elle se fonce), puis plonge
 * aussitôt, comme un joueur qui la voit. L'hôte juge le plongeon sur le pas que l'écran de
 * l'invité montrait à l'appui (`fish_net.tick`, gestes datés de `a-deux.ts`): le retard de cet
 * écran sous charge (0,5 à 1,1 s mesurés) ne le fait plus juger « Trop tôt ». L'appui doit
 * encore tomber dans la remontée que l'écran montre à cet instant: une lecture de plus par
 * Playwright avant l'appui (plusieurs centaines de ms) mangerait la remontée, d'où l'attente
 * dans la page.
 */
async function plungeWhenRising(side: Side, timeoutMs: number): Promise<boolean> {
  await focus(side);
  const risen = await side
    .game()
    .waitForFunction(
      () =>
        Number(document.querySelector<SVGElement>('.lpl-peche__ombre')?.style.opacity ?? '0') > 0.5,
      undefined,
      { polling: 'raf', timeout: timeoutMs },
    )
    .then(() => true)
    .catch(() => false);
  if (risen) await side.page.keyboard.press(' ', { delay: 40 });
  return risen;
}

test('pêche à deux: canne tenue pendant les élans, épuisette dans le bon couloir', async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const journal = new Journal('peche-a-deux-releves.txt');
  const duo = await startDuo(browser, 'peche-a-deux', { save: 'aubrune-canne' });
  const { host, guest } = duo;
  try {
    const [h, g] = await seats(duo);
    await settle(duo, 'aubrune');
    // La prise n'est de sortie que le soir (19 h à 21 h) et une fois l'affût ouvert.
    await duo.setMinutes(1150);
    for (const [key, value] of [['aubrune.baronne.affut', 'ouvert']] as const)
      expect(await probeCall(host, 'remember', key, value), 'fait retenu').toBe(true);
    await placeAt(duo, journal, h.index, ANGLER, 'berge de la fosse', NORTH);
    await placeAt(duo, journal, g.index, NETTER, 'berge de la fosse', NORTH);
    await shot(host, '1-berge');

    // L'affût ouvert, la scène « la Baronne mord » se joue dès l'arrivée sur la berge: elle garde
    // les touches, et un lancer donné trop tôt ne ferait que tourner sa page. Les deux la lisent
    // jusqu'au bout, puis la canne sort.
    await duo.until(host, 'scène de la berge', (w) => w.common.story?.scene?.id === SCENE);
    await expect
      .poll(
        async () => {
          const scene = (await host.world())?.common.story?.scene?.id ?? null;
          if (scene !== null) for (const side of [host, guest]) await side.press('Space', 120);
          return scene;
        },
        { message: 'scène de la berge finie', timeout: 120_000, intervals: [500] },
      )
      .toBeNull();

    // Espace sort la canne (viseur), Espace lance. Un lancer hors du coin ou sans ombre est
    // rangé par le jeu: on recommence comme un joueur, jusqu'à ce que la canne sente le poisson.
    let rod = await rodView(host);
    for (let cast = 0; cast < 8 && rod.phase !== 'pair-canne'; cast++) {
      await host.press('Space', 120);
      await host.page.waitForTimeout(500 + cast * 130);
      await host.press('Space', 120);
      for (let wait = 0; wait < 25 && rod.phase !== 'pair-canne'; wait++) {
        await host.page.waitForTimeout(400);
        rod = await rodView(host);
      }
    }
    journal.log(`phase de la canne: ${rod.phase}`);
    expect(rod.phase, 'la canne a pris le poisson').toBe('pair-canne');
    await expect
      .poll(async () => (await netView(guest)).phase, { timeout: 20_000 })
      .toBe('pair-epuisette');
    await shot(host, '2-canne');
    await shot(guest, '2-epuisette');

    // Le combat: chacun joue sa partie avec ce que son écran montre, sans attendre l'autre (deux
    // boucles indépendantes), jusqu'à la fête de la prise.
    const deadline = Date.now() + 100_000;
    let over = false;
    await focus(host);
    await focus(guest);
    const rodLoop = async (): Promise<void> => {
      let down = false;
      while (!over && Date.now() < deadline) {
        const r = await rodView(host);
        if (r.phase === 'fete') break;
        // Tenue pendant les élans et, le poisson fatigué (jauge à zéro), jusqu'au bout.
        const want = r.phase === 'pair-canne' && (r.pulling || r.strength < 1);
        if (want !== down) {
          down = want;
          if (want) await host.page.keyboard.down(' ');
          else await host.page.keyboard.up(' ');
        }
        await host.page.waitForTimeout(20);
      }
      if (down) await host.page.keyboard.up(' ');
    };
    const netLoop = async (): Promise<void> => {
      let lane = 0;
      let dived = false;
      let notice = '';
      while (!over && Date.now() < deadline) {
        const n = await netView(guest);
        if (n.phase === 'fete') break;
        if (n.phase !== 'pair-epuisette') continue;
        if (n.hint !== notice) {
          notice = n.hint;
          journal.log(`épuisette: ${notice}`);
        }
        // L'ombre au fond reste floue (opacité 0,16), elle se fonce à la remontée.
        const rising = n.opacity > 0.5;
        if (!rising) dived = false;
        if (!n.bubbles && n.opacity <= 0.4) continue;
        if (lane !== n.lane) {
          const left = n.lane < lane;
          await guest.press(left ? 'KeyA' : 'KeyD', 40);
          lane = left ? (lane === 1 ? 0 : -1) : lane === -1 ? 0 : 1;
        } else if (!dived) {
          // Dans le bon couloir: les bulles annoncent la remontée, on plonge dès qu'elle paraît.
          dived = await plungeWhenRising(guest, 4000);
          if (dived) journal.log('épuisette: plongeon');
        }
      }
    };
    await Promise.all([rodLoop(), netLoop()]);
    over = true;
    const [seenHost, seenGuest] = [await rodView(host), await netView(guest)];
    journal.log(`fin du combat: hôte ${seenHost.phase}, invité ${seenGuest.phase}`);
    expect(
      [seenHost.phase, seenGuest.phase],
      'la prise est sortie avant le plafond du combat',
    ).toEqual(['fete', 'fete']);

    // La fête: la prise et le « à deux » sont lus chez les deux.
    for (const side of [host, guest])
      await expect
        .poll(async () => await uiText(side, '.lpl-peche__nom'), { timeout: 15_000 })
        .toMatch(/Baronne/i);
    const bonusHost = await uiText(host, '.lpl-peche__bonus');
    const bonusGuest = await uiText(guest, '.lpl-peche__bonus');
    journal.log(`bonus hôte: ${bonusHost}; invité: ${bonusGuest}`);
    expect(bonusHost, 'prise à deux notée chez l’hôte').not.toBe('');
    expect(bonusGuest, 'prise à deux notée chez l’invité').not.toBe('');
    await shot(host, '3-prise-hote');
    await shot(guest, '3-prise-invite');
    const done = await duo.until(host, 'fait de sortie', (w) => {
      const memory = w.progress?.memory ?? {};
      return memory['aubrune.baronne.sortie']?.v === true;
    });
    expect(done.progress?.memory?.['aubrune.baronne.sortie']?.v).toBe(true);
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});
