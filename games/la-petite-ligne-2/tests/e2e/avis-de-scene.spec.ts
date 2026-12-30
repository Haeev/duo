// L'avis d'une scène (`.scene-missed`) dans le vrai jeu: trois lignes au plus à toute largeur, et il ne
// croise ni l'horloge, ni les besoins, ni le souffle, ni le rappel, ni la fête, ni la carte des consignes,
// ni la barre, ni le personnage (QE07, VN03, VN04). Avec les plus longs textes que le jeu compose.
import { expect, test, type Page } from '@playwright/test';
import { settle } from '../aides-e2e/contenu';
import { startDuo, type Side } from '../aides-e2e/duo';
import { prepareNoticeSaves } from '../aides-e2e/preparer';
import {
  crossings,
  hiddenBy,
  longestDate,
  pin,
  scaleTo,
  type Part,
} from '../aides-e2e/haut-de-lecran';

const DATE = 'rendez-vous l’an prochain, le\u00a013 de l’automne, à\u00a010\u00a0h';
test.beforeAll(prepareNoticeSaves);

/** Les titres et consignes les plus longs des scènes à heure, et un prénom de douze lettres. */
const LONGEST = {
  bloque:
    '«\u00a0La main dans la pâte\u00a0»\u00a0: l’heure est passée. Quitte «\u00a0La répétition de la fanfare\u00a0» et appelle Maximilienne, la scène l’attend\u00a0: «\u00a0Va au portillon de la berge et barre le passage: appuie et tiens.\u00a0» Sinon, rendez-vous à\u00a023\u00a0h.',
  'après, fête': `«\u00a0Les marmites de la place\u00a0»\u00a0: l’heure est passée. Finissez «\u00a0La répétition de la fanfare\u00a0» avant 19\u00a0h. Sinon, fête manquée\u00a0: ${DATE}.`,
  arrêt: `«\u00a0Les marmites de la place\u00a0»\u00a0: l’heure est passée avant la fin. Ni vote, ni clôture, ni récompense cette fois\u00a0: ${DATE}.`,
} as const;

test('l’avis d’une scène tient en trois lignes et ne couvre rien', async ({ browser }) => {
  test.setTimeout(400_000);
  const duo = await startDuo(browser, 'avis-de-scene', { save: 'aubrune-recette' });
  const { guest } = duo;
  await settle(duo, 'aubrune');
  const gi = await guest.local();
  for (const need of ['hunger', 'sleep', 'hygiene'] as const) await duo.setNeed(gi, need, 0);
  await expect(guest.game().locator('.lpl-ui .need--zero')).toHaveCount(3, { timeout: 20_000 });
  await longestDate(guest);
  // La couche des scènes naît avec la première: posée ici, avec les mêmes classes.
  await guest.game().evaluate(() => {
    const layer = document.querySelector('.lpl-ui');
    if (layer?.querySelector(':scope > .scene-missed') === null)
      layer.insertAdjacentHTML('beforeend', '<p class="scene-missed" hidden></p>');
    layer?.insertAdjacentHTML(
      'beforeend',
      // Haute comme celle des leviers, deux rôles sur deux lignes, relevée en jeu.
      '<div class="scene-layer"><section class="scene-card" style="height: 11.125rem"></section></div>',
    );
    const parts = {
      lead: 'En ce moment :',
      nom: 'Fête des barrières fleuries',
      detail: 'Au passage à niveau, jusqu’à 22 h',
    };
    for (const [name, text] of Object.entries(parts)) {
      const node = document.querySelector(`.lpl-ui .annonce__${name}`);
      if (node !== null) node.textContent = text;
    }
  });
  const all: string[] = [];
  for (const scene of [false, true])
    for (const width of [960, 1280, 1536])
      for (const zoom of [1, 1.15]) {
        await guest.page.setViewportSize({ width, height: Math.round((width * 9) / 16) });
        await scaleTo(guest, zoom);
        // Pendant une scène, le rappel et la fête attendent (`screenTaken`).
        await pin(guest, { rappel: !scene, fête: !scene, endurance: true, barre: true });
        await pin(guest, { 'avis de scène': true });
        await pin(guest, { consignes: scene });
        for (const [name, text] of Object.entries(LONGEST)) {
          const lines = await guest.game().evaluate(
            ([said, on]) => {
              const layer = document.querySelector<HTMLElement>('.lpl-ui');
              const node = layer?.querySelector<HTMLElement>(':scope > .scene-missed');
              if (layer === null || node === null || node === undefined) return 99;
              // `index.ts` pose cette classe à chaque image: on la tient.
              Reflect.deleteProperty(layer.classList, 'toggle');
              const toggle = layer.classList.toggle.bind(layer.classList);
              toggle('lpl-ui--scene', on);
              Object.defineProperty(layer.classList, 'toggle', {
                configurable: true,
                value: (c: string, force?: boolean) =>
                  c === 'lpl-ui--scene' ? on : toggle(c, force),
              });
              node.dataset.place = on ? 'haut' : 'bas';
              node.textContent = said;
              const style = getComputedStyle(node);
              const inner =
                node.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
              const line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.4;
              return Math.round(inner / line);
            },
            [text, scene] as const,
          );
          const at = `${scene ? 'en scène' : 'hors scène'} ${String(width)} x${String(zoom)} ${name}`;
          if (lines > 3) all.push(`${at}: ${String(lines)} lignes`);
          const parts: Part[] = ['avis de scène', 'horloge', 'besoins', 'endurance', 'personnage'];
          parts.push(
            ...(scene ? (['consignes'] as const) : (['rappel', 'fête', 'barre'] as const)),
          );
          for (const pair of await crossings(guest, gi, parts))
            if (pair.includes('avis de scène')) all.push(`${at}: ${pair}`);
          if (name === 'bloque')
            await guest.shot(`${scene ? 'scene' : 'libre'}-${String(width)}-${String(zoom)}`);
        }
      }
  expect(all).toEqual([]);
  expect(duo.errors).toEqual([]);
  await duo.close();
});

// Les mêmes plus longs textes, à chaque place que l'avis peut prendre pendant une scène (`haut`, `sous`,
// `sous-gauche`), la carte des consignes au centre ou contre un bord: trois lignes au plus, dans la
// fenêtre, et jamais sur la carte ni sur l'horloge, les besoins ou le souffle.
test('les plus longs avis tiennent à toutes les places d’une scène', async ({ browser }) => {
  test.setTimeout(400_000);
  const duo = await startDuo(browser, 'avis-aux-places', { save: 'aubrune-recette' });
  const { guest } = duo;
  await settle(duo, 'aubrune');
  const gi = await guest.local();
  for (const need of ['hunger', 'sleep', 'hygiene'] as const) await duo.setNeed(gi, need, 0);
  await expect(guest.game().locator('.lpl-ui .need--zero')).toHaveCount(3, { timeout: 20_000 });
  await longestDate(guest);
  await guest.game().evaluate(() => {
    const layer = document.querySelector('.lpl-ui');
    if (layer?.querySelector(':scope > .scene-missed') === null)
      layer.insertAdjacentHTML('beforeend', '<p class="scene-missed" hidden></p>');
    layer?.insertAdjacentHTML(
      'beforeend',
      '<div class="scene-layer"><section class="scene-card" style="height: 11.125rem"></section></div>',
    );
    if (layer === null) return;
    const toggle = layer.classList.toggle.bind(layer.classList);
    toggle('lpl-ui--scene', true);
    Object.defineProperty(layer.classList, 'toggle', {
      configurable: true,
      value: (c: string, force?: boolean) => (c === 'lpl-ui--scene' ? true : toggle(c, force)),
    });
  });
  const all: string[] = [];
  const longest = Math.max(...Object.values(LONGEST).map((t) => t.length));
  for (const width of [960, 1280, 1536])
    for (const zoom of [1, 1.15]) {
      await guest.page.setViewportSize({ width, height: Math.round((width * 9) / 16) });
      await scaleTo(guest, zoom);
      await pin(guest, { rappel: false, fête: false, endurance: true, barre: true });
      await pin(guest, { 'avis de scène': true });
      await pin(guest, { consignes: true });
      for (const place of ['haut', 'sous', 'sous-gauche'])
        for (const side of ['centre', 'gauche', 'droite'])
          for (const [name, text] of Object.entries(LONGEST)) {
            const { lines, inside } = await guest.game().evaluate(
              ([said, where, edge]) => {
                const node = document.querySelector<HTMLElement>('.lpl-ui > .scene-missed');
                const card = document.querySelector<HTMLElement>('.scene-layer > .scene-card');
                if (node === null || card === null) return { lines: 99, inside: false };
                node.dataset.place = where;
                card.dataset.side = edge;
                node.textContent = said;
                const range = document.createRange();
                range.selectNodeContents(node);
                const box = node.getBoundingClientRect();
                return {
                  lines: new Set([...range.getClientRects()].map((r) => Math.round(r.bottom))).size,
                  inside:
                    box.left >= 0 &&
                    box.top >= 0 &&
                    box.right <= innerWidth &&
                    box.bottom <= innerHeight,
                };
              },
              [text, place, side] as const,
            );
            const at = `${place}, carte ${side}, ${String(width)} x${String(zoom)} ${name}`;
            if (lines > 3) all.push(`${at}: ${String(lines)} lignes`);
            if (!inside) all.push(`${at}: hors de la fenêtre`);
            // Le croisement se mesure lentement: au texte le plus long, qui prend le plus de place.
            if (text.length < longest) continue;
            const parts: Part[] = ['avis de scène', 'horloge', 'besoins', 'endurance', 'consignes'];
            for (const pair of await crossings(guest, gi, parts))
              if (pair.includes('avis de scène')) all.push(`${at}: ${pair}`);
            // La barre reste à l'écran pendant une scène, au-dessus de l'avis: rangé sur elle, il l'efface.
            const bar = await guest.game().evaluate(() => {
              const node = document.querySelector('.lpl-ui > .toolbar');
              return node === null ? 'absente' : getComputedStyle(node).opacity;
            });
            if ((bar === '0') !== (place !== 'haut')) all.push(`${at}: barre à ${bar}`);
          }
      await guest.shot(`places-${String(width)}-${String(zoom)}`);
    }
  expect(all).toEqual([]);
  expect(duo.errors).toEqual([]);
  await duo.close();
});

// Le vrai avis, posé par le jeu, au milieu du bourg réuni sur le quai: aucune tête cachée, ni joueur ni
// habitant, et rien d'affiché dessous (A3, EL04).
for (const { save, at, says } of [
  // Tout près du quai, le dernier appel ne court qu'une demi-heure de jeu après la fermeture.
  { save: 'avis-rangee', at: 1236, says: /L'appel du registre.*Finissez/ },
  { save: 'avis-manquee', at: 1141, says: /Ni vote, ni clôture, ni récompense/ },
])
  for (const zoom of [1, 1.15])
    test(`${save} x${String(zoom)}: l’avis ne cache aucune tête`, async ({ browser }) => {
      test.setTimeout(240_000);
      const size = (page: Page): Promise<void> => page.setViewportSize({ width: 960, height: 540 });
      const duo = await startDuo(browser, `${save}-${String(zoom)}`, {
        save,
        onHostPage: size,
        onGuestPage: size,
      });
      await Promise.all([duo.host.untilLit(), duo.guest.untilLit()]);
      for (const side of [duo.host, duo.guest]) await scaleTo(side, zoom);
      await duo.setMinutes(at);
      for (const [side, who] of [
        [duo.host, 'hote'],
        [duo.guest, 'invite'],
      ] as const) {
        const notice = side.game().locator('.lpl-ui > .scene-missed:not([hidden])');
        await expect(notice).toHaveText(says, { timeout: 40_000 });
        const over = await hiddenBy(side, '.lpl-ui > .scene-missed', [
          '.lpl-ui > .hud-clock',
          '.lpl-ui > .needs',
          '.lpl-ui > .stamina',
          '.lpl-ui > .decision-rappel',
          '.lpl-ui > .annonce',
          '.scene-layer > .scene-card',
        ]);
        const lines = await side.game().evaluate(() => {
          const node = document.querySelector<HTMLElement>('.lpl-ui > .scene-missed');
          if (node === null) return 99;
          const range = document.createRange();
          range.selectNodeContents(node);
          return new Set([...range.getClientRects()].map((r) => Math.round(r.bottom))).size;
        });
        expect(lines, `${who}: lignes`).toBeLessThanOrEqual(3);
        // La bulle d'action peut paraître pendant la lecture: elle passe devant.
        const [below, above] = await side.game().evaluate(() =>
          ['.scene-missed', '.prompt'].map((css) => {
            const node = document.querySelector(`.lpl-ui > ${css}`);
            return node === null ? NaN : Number(getComputedStyle(node).zIndex);
          }),
        );
        expect(below).toBeLessThan(above ?? NaN);
        await side.shot(`${save}-${String(zoom)}-${who}`);
        expect(over, who).toEqual([]);
      }
      expect(duo.errors).toEqual([]);
      await duo.close();
    });

/** Comment la bulle d'action se lit, la carte des consignes affichée. */
async function bubbleOver(side: Side): Promise<string> {
  return await side.game().evaluate(() => {
    const prompt = document.querySelector('.lpl-ui > .prompt:not([hidden])');
    const layer = document.querySelector('.lpl-ui > .scene-layer');
    if (prompt === null || layer === null) return 'aucune';
    const mine = prompt.getBoundingClientRect();
    const crossed = (css: string): boolean =>
      [...layer.querySelectorAll(css)].some((node) => {
        const box = node.getBoundingClientRect();
        return (
          mine.left < box.right &&
          box.left < mine.right &&
          mine.top < box.bottom &&
          box.top < mine.bottom
        );
      });
    if (crossed('.scene-card > *')) return 'couvre un mot';
    const title = document.querySelector('.lpl-ui .scene-title')?.getBoundingClientRect();
    if (
      title !== undefined &&
      title.width > 0 &&
      mine.top < title.bottom &&
      mine.left < title.right &&
      title.left < mine.right
    )
      return 'sous le titre';
    const [front, back] = [prompt, layer].map((n) => Number(getComputedStyle(n).zIndex));
    return crossed('.scene-card') && (front ?? 0) <= (back ?? 0) ? 'derrière' : 'lisible';
  });
}

// La carte des consignes, sur le quai plein: au centre elle cacherait des têtes, elle se range au bord et
// n'en cache plus aucune; l'avis l'évite là où elle est (constat du tramway).
test('la carte des consignes ne cache aucune tête', async ({ browser }) => {
  test.setTimeout(240_000);
  const size = (page: Page): Promise<void> => page.setViewportSize({ width: 960, height: 540 });
  const duo = await startDuo(browser, 'carte', {
    save: 'avis-rangee',
    onHostPage: size,
    onGuestPage: size,
  });
  await Promise.all([duo.host.untilLit(), duo.guest.untilLit()]);
  const card = '.lpl-ui > .scene-layer > .scene-card';
  for (const [side, who] of [
    [duo.host, 'hote'],
    [duo.guest, 'invite'],
  ] as const) {
    await expect(side.game().locator(card)).toBeVisible({ timeout: 40_000 });
    const at = await side.game().locator(card).getAttribute('data-side');
    const over = await hiddenBy(side, card, ['.lpl-ui > .hud-clock', '.lpl-ui > .stamina']);
    // La bulle d'action, quand il y en a une, se lit devant la carte, sans couvrir un de ses mots.
    const bubble = await bubbleOver(side);
    await side.shot(`carte-${who}`);
    if (who === 'hote') expect(bubble, 'la bulle de l’hôte').toBe('lisible');
    else expect(['aucune', 'lisible']).toContain(bubble);
    expect(over, `${who}, ${at ?? 'sans place'}`).toEqual([]);
  }
  expect(duo.errors).toEqual([]);
  await duo.close();
});

// Les deux loin du geste, affamés, du pain en main: leur touche mange, et la bulle qui le dit, sans
// objet où s'accrocher, ne reste pas derrière la carte (LB01). Au PC de référence, et en petite fenêtre.
for (const width of [1536, 960])
  test(`loin du geste, « Manger » se lit devant la carte, ${String(width)} points`, async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const size = (page: Page): Promise<void> =>
      page.setViewportSize({ width, height: Math.round((width * 9) / 16) });
    const duo = await startDuo(browser, `loin-${String(width)}`, {
      save: 'geste-au-loin',
      onHostPage: size,
      onGuestPage: size,
    });
    await Promise.all([duo.host.untilLit(), duo.guest.untilLit()]);
    for (const [side, who] of [
      [duo.host, 'hote'],
      [duo.guest, 'invite'],
    ] as const) {
      await expect(side.game().locator('.lpl-ui > .scene-layer')).toBeVisible({ timeout: 40_000 });
      await expect(side.game().locator('.lpl-ui > .prompt')).toContainText('Manger');
      await side.shot(`loin-${String(width)}-${who}`);
      expect(await bubbleOver(side), who).toBe('lisible');
    }
    expect(duo.errors).toEqual([]);
    await duo.close();
  });
