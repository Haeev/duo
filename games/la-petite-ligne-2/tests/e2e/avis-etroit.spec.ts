// L'avis d'étape tient en trois lignes à toute largeur de fenêtre (CY04), dès 960 points, la plus
// petite que Duo accepte. Le rappel de décision ne croise ni lui, ni l'horloge, ni les besoins, ni
// l'annonce d'une fête, ni le personnage (DA03 à DA06). Aux quilles, l'avis laisse voir le niveau à
// bulle du lanceur (DA01).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { aimAt, placeAt, settle } from '../aides-e2e/contenu';
import { readToEnd, talkScreen } from '../aides-e2e/conversation';
import { startDuo, type Side } from '../aides-e2e/duo';
import { crossings, longestDate, pin, scaleTo, type Part } from '../aides-e2e/haut-de-lecran';
import { Journal, seats } from '../aides-e2e/prologue';

test.use({ viewport: { width: 320, height: 180 } });

/** Les avis qui remplissent le plus leur troisième ligne, relevés sur les 4 335 des textes livrés. */
const LONGEST = [
  '2 étapes franchies, dont celle-ci. Ambroise a son contrepoids\u00a0: 42\u00a0grammes. À\u00a0lire\u00a0au\u00a0carnet\u00a0(C).',
  "2 étapes\u00a0: Colette a relevé le défi d'Odette. Firmin n'en veut plus à Ambroise, mais à la Compagnie.",
  '2 étapes franchies par Alix. Firmin a le bois de la commande. Lucie photographiera la voie à 5\u00a0h\u00a012.',
];

const PLACES = join(import.meta.dirname, '../../donnees/lieux');
/** Le plus long titre de scène des lieux livrés. */
const LONGEST_SCENE = readdirSync(PLACES)
  .flatMap((place) => {
    const dir = join(PLACES, place, 'scenes');
    return existsSync(dir) ? readdirSync(dir).map((file) => join(dir, file)) : [];
  })
  .filter((file) => file.endsWith('.json'))
  .map((file) => (JSON.parse(readFileSync(file, 'utf8')) as { title?: string }).title ?? '')
  .reduce((a, b) => (b.length > a.length ? b : a), '');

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

test('l’avis tient en trois lignes, et rien ne se croise en haut de l’écran', async ({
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
  // Un rappel de décision au centre: un désaccord, le plus long de ses textes.
  await guest.game().evaluate(() => {
    const banner = document.querySelector<HTMLElement>('.lpl-ui > .decision-rappel');
    const text = banner?.querySelector('.decision-rappel__texte');
    const title = banner?.querySelector('.decision-rappel__titre');
    if (title !== null && title !== undefined)
      title.textContent = 'Décision à deux : La fête des barrières fleuries';
    if (banner === null || text === null || text === undefined) return;
    text.textContent =
      'Toi : « On la relâche dans le bief ». Alix : « On la garde pour la fête ». Parlez-en. Si tu changes d’avis, dis-le à Achille Roux : un seul de vous deux suffit.';
    banner.hidden = false;
  });
  // Ce que voit un lecteur d'écran (CZ08): la zone d'annonce est dans l'arbre avant l'avis, vide.
  expect(await spoken(guest)).toEqual(['']);
  await readToEnd(host);
  // Dit, l'avis est figé dans la même image: une machine lente ne le voit pas s'effacer. La page se
  // croit en arrière-plan, et l'avis attend (CM06).
  await guest.game().evaluate(
    () =>
      new Promise<void>((done) => {
        const look = (): void => {
          if ((document.querySelector('.lpl-ui > .avis-dit')?.textContent ?? '') === '') {
            requestAnimationFrame(look);
            return;
          }
          document.hasFocus = () => false;
          done();
        };
        look();
      }),
  );
  const notice = guest.game().locator('.lpl-ui .notice');
  await expect(notice).toContainText('Firmin veut faire revenir le train.', { timeout: 30_000 });
  // L'avis paru, la même zone porte son texte, et lui seul le porte: il ne se dit pas deux fois.
  await expect
    .poll(() => spoken(guest))
    .toEqual([
      'Étape franchie par Alix. Firmin veut faire revenir le train. À lire au carnet (C).',
    ]);
  // Les trois besoins à zéro, médaillons grossis, l'endurance, l'annonce d'une fête: tout ce qui vit en haut.
  const gi = await guest.local();
  for (const need of ['hunger', 'sleep', 'hygiene'] as const) await duo.setNeed(gi, need, 0);
  await expect(guest.game().locator('.lpl-ui .need--zero')).toHaveCount(3, { timeout: 20_000 });
  await guest.game().evaluate(() => {
    const parts = {
      lead: 'Aujourd’hui :',
      nom: 'Fête des barrières fleuries',
      detail: 'Au passage à niveau, à partir de 10 h',
    };
    for (const [name, text] of Object.entries(parts)) {
      const node = document.querySelector(`.lpl-ui .annonce__${name}`);
      if (node !== null) node.textContent = text;
    }
  });
  await longestDate(guest);
  const all: string[] = [];
  // Au repos comme au plus fort du battement, les médaillons voisins ne se touchent pas.
  for (const width of [960, 1280, 1536])
    for (const zoom of [1, 1.15]) {
      const at = `${String(width)} x${String(zoom)}`;
      await guest.page.setViewportSize({ width, height: Math.round((width * 9) / 16) });
      await scaleTo(guest, zoom);
      const { beating, gaps } = await guest.game().evaluate(() => {
        const nodes = [...document.querySelectorAll<HTMLElement>('.lpl-ui > .needs > .need')];
        const beats = nodes.flatMap((node) =>
          node.getAnimations().filter((a) => {
            if (a instanceof CSSAnimation && a.animationName === 'besoin-bat') return true;
            a.finish();
            return false;
          }),
        );
        const gaps = [300, 300 + 800].flatMap((time) => {
          for (const beat of beats) {
            beat.pause();
            beat.currentTime = time;
          }
          const boxes = nodes.map((node) => node.getBoundingClientRect());
          return boxes.slice(1).map((b, i) => b.left - (boxes[i]?.right ?? 0));
        });
        for (const beat of beats) beat.play();
        return { beating: beats.length, gaps };
      });
      // Sans le battement attendu (renommé, retiré), l'écart serait celui d'un instant quelconque.
      expect(beating, `${at}: médaillons qui battent`).toBe(3);
      expect(gaps, at).toHaveLength(4);
      expect(Math.min(...gaps), `${at}: entre deux médaillons`).toBeGreaterThan(0);
    }
  const measure = async (shown: boolean): Promise<void> => {
    for (const width of [960, 1280, 1536])
      for (const zoom of [1, 1.15])
        for (const feast of [false, true]) {
          await guest.page.setViewportSize({ width, height: Math.round((width * 9) / 16) });
          await scaleTo(guest, zoom);
          await pin(guest, { rappel: true, endurance: true, fête: feast });
          const parts: Part[] = ['rappel', 'horloge', 'besoins', 'endurance', 'personnage'];
          if (shown) parts.push('avis');
          if (feast) parts.push('fête');
          for (const pair of await crossings(guest, gi, parts))
            all.push(`${String(width)} x${String(zoom)}${shown ? ' avec avis' : ''}: ${pair}`);
        }
  };
  await measure(true);
  await expect(notice).toBeVisible();
  await guest.game().evaluate(() => {
    Reflect.deleteProperty(document, 'hasFocus');
  });
  // L'avis parti, le rappel remonte à sa place.
  await expect(notice).toBeHidden({ timeout: 20_000 });
  expect(await spoken(guest)).toEqual(['']);
  await measure(false);
  // Le rappel replié, au plus long: deux ou trois lignes en fenêtre étroite, jamais coupé (DE07).
  await guest.game().evaluate(() => {
    const parts = {
      suite: 'La fête des barrières fleuries :',
      dit: 'Alexandrine dit « On la garde pour la fête ».',
      tour: 'À toi : vois Ambroise Pélissier.',
    };
    for (const [name, text] of Object.entries(parts)) {
      const node = document.querySelector<HTMLElement>(`.lpl-ui .decision-rappel__${name}`);
      if (node === null) continue;
      node.hidden = false;
      node.textContent = text;
    }
    const style = document.createElement('style');
    style.textContent =
      '.lpl-ui .decision-rappel > .decision-rappel__entier { display: none !important }' +
      '.lpl-ui .decision-rappel > .decision-rappel__court { display: block !important }';
    document.head.append(style);
  });
  for (const width of [960, 1280, 1536])
    for (const zoom of [1, 1.15]) {
      const at = `${String(width)} x${String(zoom)} replié`;
      await guest.page.setViewportSize({ width, height: Math.round((width * 9) / 16) });
      await scaleTo(guest, zoom);
      await pin(guest, { rappel: true, fête: true, endurance: true });
      const parts = ['rappel', 'horloge', 'besoins', 'endurance', 'fête', 'personnage'] as const;
      for (const pair of await crossings(guest, gi, parts)) all.push(`${at}: ${pair}`);
      const cut = await guest.game().evaluate(() => {
        const banner = document.querySelector<HTMLElement>('.lpl-ui > .decision-rappel');
        const box = banner?.getBoundingClientRect();
        return ['dit', 'tour'].filter((name) => {
          const node = banner?.querySelector(`.decision-rappel__${name}`);
          const rows = [...(node?.getClientRects() ?? [])];
          if (box === undefined || rows.length === 0) return true;
          return rows.some(
            (r) =>
              r.width < 8 ||
              r.height < 8 ||
              r.left < box.left ||
              r.right > box.right ||
              r.top < box.top ||
              r.bottom > box.bottom,
          );
        });
      });
      for (const name of cut) all.push(`${at}: ${name} coupé`);
      if (zoom === 1) await guest.shot(`replie-${String(width)}`);
    }
  // Le titre d'une scène, le plus long des textes livrés: l'avis, le rappel et la fête lui laissent la place.
  await guest.game().evaluate((said) => {
    // Son cadre naît avec la première scène: posé ici, avec les mêmes classes.
    const say = document.createElement('div');
    say.className = 'scene-say';
    say.innerHTML =
      '<div class="scene-title"><span class="scene-title__eyebrow">Scène</span><b></b></div>';
    const node = say.querySelector('b');
    if (node !== null) node.textContent = said;
    document.querySelector('.lpl-ui')?.append(say);
  }, LONGEST_SCENE);
  for (const width of [960, 1280, 1536])
    for (const zoom of [1, 1.15]) {
      await guest.page.setViewportSize({ width, height: Math.round((width * 9) / 16) });
      await scaleTo(guest, zoom);
      await pin(guest, { rappel: false, fête: false, endurance: true, 'titre de scène': true });
      for (const pair of await crossings(guest, gi, [
        'titre de scène',
        'horloge',
        'besoins',
        'endurance',
        'personnage',
      ]))
        all.push(`${String(width)} x${String(zoom)}: ${pair}`);
    }
  expect(all).toEqual([]);
  expect(duo.errors).toEqual([]);
  await duo.close();
});

test('quilles: l’avis laisse voir le niveau à bulle du lanceur', async ({ browser }) => {
  test.setTimeout(300_000);
  const journal = new Journal('avis-quilles-releves.txt');
  const duo = await startDuo(browser, 'avis-quilles', { save: 'aubrune-recette' });
  const { host, guest } = duo;
  try {
    const [h, g] = await seats(duo);
    await settle(duo, 'aubrune');
    const barrel = { id: 'tonneau-cafe', x: 256.5, y: 111.5 };
    await placeAt(duo, journal, h.index, { x: 258, y: 111.5 }, 'au tonneau', Math.PI);
    await placeAt(duo, journal, g.index, { x: 258, y: 112.6 }, 'au tonneau', Math.PI);
    for (const seat of [h, g])
      expect(await aimAt(duo, seat, barrel, barrel.id, journal), 'tonneau visé').toBe(true);
    // Un seul appui, une fois l'interface prête: image éclairée, bulle du tonneau posée en entier.
    for (const side of [host, guest]) {
      await side.untilLit();
      const bubble = side.game().locator('.lpl-ui .prompt');
      await expect(bubble).toBeVisible({ timeout: 20_000 });
      await expect
        .poll(() =>
          // Une pose finie reste listée (elle garde sa dernière image): seules comptent celles en cours.
          bubble.evaluate(
            (node) =>
              node.getAnimations({ subtree: true }).filter((a) => a.playState !== 'finished')
                .length,
          ),
        )
        .toBe(0);
    }
    await host.press('Space');
    await expect(guest.game().locator('.lpl-quilles-invitation')).toBeVisible({ timeout: 40_000 });
    await guest.press('Space');
    await expect(host.game().locator('.lpl-quilles-niveau')).toBeVisible({ timeout: 40_000 });
    await host.game().evaluate((said) => {
      const node = document.querySelector('.lpl-ui .notice > :last-child');
      if (node !== null) node.textContent = said;
    }, LONGEST[1] ?? '');
    // Le lanceur puis le guetteur, besoins à zéro, souffle et argent affichés (DE03, DE04).
    for (const seat of [h, g])
      for (const need of ['hunger', 'sleep', 'hygiene'] as const)
        await duo.setNeed(seat.index, need, 0);
    await guest.game().evaluate((said) => {
      const node = document.querySelector('.lpl-ui .notice > :last-child');
      if (node !== null) node.textContent = said;
    }, LONGEST[1] ?? '');
    const all: string[] = [];
    for (const [role, side, seat] of [
      ['lanceur', host, h],
      ['guetteur', guest, g],
    ] as const) {
      await expect(side.game().locator('.lpl-ui .need--zero')).toHaveCount(3, { timeout: 20_000 });
      await longestDate(side);
      await side.game().evaluate(() => {
        const gain = document.querySelector<HTMLElement>('.lpl-ui .purse__gain');
        if (gain === null) throw new Error('pastille');
        gain.textContent = '+100,00 €';
        gain.style.setProperty('opacity', '1', 'important');
      });
      const parts: Part[] = ['avis', 'score', 'tronc', 'horloge', 'gain', 'besoins', 'endurance'];
      if (role === 'lanceur') parts.push('niveau', 'réplique', 'consigne', 'jauge');
      for (const width of [960, 1280, 1536])
        for (const zoom of [1, 1.15]) {
          await side.page.setViewportSize({ width, height: Math.round((width * 9) / 16) });
          await scaleTo(side, zoom);
          await pin(side, { avis: true, gain: true, endurance: true });
          if (role === 'lanceur') await pin(side, { réplique: true, consigne: true, jauge: true });
          for (const pair of await crossings(side, seat.index, parts))
            all.push(`${role} ${String(width)} x${String(zoom)}: ${pair}`);
          await side.shot(`${role}-${String(width)}-${String(zoom)}`);
        }
    }
    expect(all).toEqual([]);
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});
