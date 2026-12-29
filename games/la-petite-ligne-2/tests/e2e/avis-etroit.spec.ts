// L'avis d'étape tient en trois lignes à toute largeur de fenêtre (CY04), dès 960 points, la plus
// petite que Duo accepte; il ne croise jamais le rappel de décision du centre, qui passe dessous.
import { expect, test } from '@playwright/test';
import { settle } from '../aides-e2e/contenu';
import { readToEnd, talkScreen } from '../aides-e2e/conversation';
import { startDuo, type Side } from '../aides-e2e/duo';

test.use({ viewport: { width: 320, height: 180 } });

/** Des avis de cent signes, les plus hauts relevés sur les textes livrés. */
const LONGEST = [
  '2 étapes franchies à deux. La Compagnie a volé la minute, dit Honorine. Odette a donné des graines.',
  '2 étapes franchies par Alix. Basile a le bois du plancher. Firmin a compté\u00a0: il manque cinq âmes.',
  '2 étapes, dont celle-ci. Mado a reforgé une hache. L’autre attend ses pierres. À\u00a0lire\u00a0au\u00a0carnet\u00a0(C).',
];

interface AxNode {
  readonly nodeId: string;
  readonly parentId?: string;
  readonly ignored: boolean;
  readonly role?: { readonly value?: string };
  readonly name?: { readonly value?: string };
  readonly backendDOMNodeId?: number;
}

/**
 * Le texte des zones d'annonce d'avis, lu dans l'arbre d'accessibilité de Chromium: une entrée par
 * zone présente, et une de plus par endroit où le même avis se lirait encore.
 */
async function spoken(side: Side): Promise<string[]> {
  const cdp = await side.page.context().newCDPSession(side.page);
  try {
    await cdp.send('DOM.enable');
    const { frameTree } = await cdp.send('Page.getFrameTree');
    const out: string[] = [];
    for (const frameId of [
      frameTree.frame.id,
      ...(frameTree.childFrames ?? []).map((c) => c.frame.id),
    ]) {
      const { nodes } = (await cdp.send('Accessibility.getFullAXTree', { frameId })) as unknown as {
        readonly nodes: readonly AxNode[];
      };
      const textUnder = (id: string): string =>
        nodes
          .filter((n) => n.parentId === id)
          .map((n) =>
            n.role?.value === 'StaticText' ? (n.name?.value ?? '') : textUnder(n.nodeId),
          )
          .join('');
      const zones = new Set<string>();
      for (const n of nodes) {
        if (n.ignored || n.role?.value !== 'status' || n.backendDOMNodeId === undefined) continue;
        const { node } = await cdp.send('DOM.describeNode', { backendNodeId: n.backendDOMNodeId });
        const at = (node.attributes ?? []).indexOf('class');
        if (!(node.attributes?.[at + 1] ?? '').split(' ').includes('avis-dit')) continue;
        zones.add(n.nodeId);
        out.push(textUnder(n.nodeId));
      }
      const inZone = (n: AxNode | undefined): boolean =>
        n !== undefined &&
        (zones.has(n.nodeId) || inZone(nodes.find((p) => p.nodeId === n.parentId)));
      for (const n of nodes)
        if (n.role?.value === 'StaticText' && n.name?.value?.startsWith('Étape franchie') === true)
          if (!n.ignored && !inZone(n)) out.push(`ailleurs: ${n.name.value}`);
    }
    return out.map((text) => text.replaceAll('\u00a0', ' '));
  } finally {
    await cdp.detach();
  }
}

test('en fenêtre étroite, l’avis tient en trois lignes et le rappel passe dessous', async ({
  browser,
}) => {
  test.setTimeout(600_000);
  const duo = await startDuo(browser, 'avis-etroit', { save: 'aubrune-acte2' });
  const { host, guest } = duo;
  await settle(duo, 'aubrune');
  const hi = await host.local();
  await duo.setMinutes(600);

  for (const width of [960, 1280, 1536]) {
    await guest.page.setViewportSize({ width, height: Math.round((width * 9) / 16) });
    await guest.page.waitForTimeout(1000);
    const lines = await guest.game().evaluate((texts) => {
      const layer = document.querySelector<HTMLElement>('.lpl-ui') ?? undefined;
      const notice = layer?.querySelector<HTMLElement>('.notice');
      if (layer === undefined || notice === null || notice === undefined) return [];
      const before = layer.style.zoom;
      // Aux trois tailles d'interface (`UI_SCALE_FACTOR`), avec la place de l'icône.
      const counts = [1, 1.08, 1.15].flatMap((zoom) => {
        layer.style.zoom = String(zoom);
        return texts.map((said) => {
          const copy = notice.cloneNode(true) as HTMLElement;
          const [ic, text] = copy.children as unknown as [HTMLElement, HTMLElement];
          copy.hidden = false;
          ic.style.minWidth = '1.5rem';
          text.textContent = said;
          layer.append(copy);
          const count = Math.round(
            text.offsetHeight / parseFloat(getComputedStyle(text).lineHeight),
          );
          copy.remove();
          return count;
        });
      });
      layer.style.zoom = before;
      return counts;
    }, LONGEST);
    expect(lines, `${String(width)} points`).toHaveLength(9);
    expect(Math.max(...lines), `${String(width)} points`).toBeLessThanOrEqual(3);
  }

  await guest.page.setViewportSize({ width: 960, height: 540 });
  const around = [
    [0, 1],
    [1, 0],
    [-1, 0],
    [0, -1],
  ] as const;
  let talking = false;
  for (let i = 0; i < 60 && !talking; i++) {
    const firmin = (await host.world())?.places.aubrune?.villagers?.firmin?.body;
    const [dx, dy] = around[i % around.length] ?? around[0];
    if (firmin === undefined || firmin.x < 0) {
      await host.page.waitForTimeout(500);
      continue;
    }
    await duo.teleport(hi, firmin.x + dx, firmin.y + dy, Math.atan2(-dy, -dx));
    await host.page.waitForTimeout(400);
    if ((await host.aim(hi))?.id !== 'firmin') continue;
    await host.press('Space');
    await host.page.waitForTimeout(1000);
    talking = (await talkScreen(host)).state !== 'closed';
  }
  expect(talking, 'conversation avec Firmin').toBe(true);
  // Un rappel de décision au centre, à sa largeur maximale.
  await guest.game().evaluate(() => {
    const banner = document.querySelector<HTMLElement>('.lpl-ui > .decision-rappel');
    const text = banner?.querySelector('.decision-rappel__texte');
    if (banner === null || text === null || text === undefined) return;
    text.textContent = 'Alix a choisi, à toi de dire ton choix à Achille. '.repeat(3);
    banner.hidden = false;
  });
  // Ce que voit un lecteur d'écran (CZ08): la zone d'annonce est dans l'arbre avant l'avis, vide.
  expect(await spoken(guest)).toEqual(['']);
  await readToEnd(host);
  const notice = guest.game().locator('.lpl-ui .notice');
  await expect(notice).toContainText('Firmin veut faire revenir le train.', { timeout: 30_000 });
  // Dite en arrière-plan le temps des mesures: l'avis attend (CM06).
  await guest.game().evaluate(() => {
    document.hasFocus = () => false;
  });
  // L'avis paru, la même zone porte son texte, et lui seul le porte: il ne se dit pas deux fois.
  expect(await spoken(guest)).toEqual([
    'Étape franchie par Alix. Firmin veut faire revenir le train. À lire au carnet (C).',
  ]);
  // Seul avec l'avis, puis avec l'annonce d'une fête, posée sous l'avis; interface agrandie ou non.
  for (const feast of [false, true])
    for (const zoom of [1, 1.15]) {
      const seen = await guest.game().evaluate(
        async ([shown, scale]) => {
          const layer = document.querySelector<HTMLElement>('.lpl-ui');
          const annonce = layer?.querySelector<HTMLElement>('.annonce');
          if (layer === null || annonce === null || annonce === undefined) return null;
          annonce.hidden = !shown;
          if (shown && annonce.textContent === '')
            annonce.textContent = 'La fête est demain. '.repeat(6);
          // Le jeu remet sa taille à chaque image: on la tient le temps de deux images du HUD.
          let boxes: DOMRect[] = [];
          for (let i = 0; i < 4; i++) {
            await new Promise((done) => requestAnimationFrame(done));
            layer.style.zoom = String(scale);
            boxes = ['.notice', '.decision-rappel', '.annonce', '.clock', '.needs'].flatMap((s) => {
              const node = layer.querySelector<HTMLElement>(`:scope > ${s}`);
              return node === null || node.hidden ? [] : [node.getBoundingClientRect()];
            });
          }
          const [, banner] = boxes;
          if (banner === undefined) return null;
          return {
            count: boxes.length,
            inside: banner.left >= 0 && banner.right <= innerWidth && banner.bottom <= innerHeight,
            crossed: boxes.filter(
              (b) =>
                b !== banner &&
                b.left < banner.right &&
                banner.left < b.right &&
                b.top < banner.bottom &&
                banner.top < b.bottom,
            ).length,
          };
        },
        [feast, zoom] as const,
      );
      const name = `fête ${String(feast)}, taille ${String(zoom)}`;
      expect(seen?.count, name).toBeGreaterThanOrEqual(feast ? 3 : 2);
      expect(seen, name).toMatchObject({ inside: true, crossed: 0 });
    }
  await guest.game().evaluate(() => {
    const annonce = document.querySelector<HTMLElement>('.lpl-ui > .annonce');
    if (annonce !== null) annonce.hidden = true;
  });
  await expect(notice).toBeVisible();
  await guest.game().evaluate(() => {
    document.hasFocus = () => true;
  });
  // L'avis parti, le rappel remonte à sa place.
  await expect(notice).toBeHidden({ timeout: 20_000 });
  expect(await spoken(guest)).toEqual(['']);
  await expect
    .poll(async () => (await guest.game().locator('.lpl-ui > .decision-rappel').boundingBox())?.y)
    .toBeLessThan(20);
  expect(duo.errors).toEqual([]);
  await duo.close();
});
