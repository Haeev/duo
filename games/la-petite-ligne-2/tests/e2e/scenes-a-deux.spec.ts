// Les scènes à deux de l'histoire, jouées par deux machines avec le vrai rendu: chacun lit ses
// répliques et tient sa touche; les trains annoncés sont à l'écran, ceux qui parlent aussi, chez
// l'hôte comme chez l'invité. Dans « L'autorail crème », c'est l'invité qui tient la barrière.
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { BeatDef, SceneDef } from '../../src/donnees/schemas/scene';
import { startDuo, type Duo, type Side } from '../aides-e2e/duo';
import { hiddenBy } from '../aides-e2e/haut-de-lecran';

const ROOT = join(import.meta.dirname, '../..');
const PLACE = join(ROOT, 'donnees/lieux/aubrune');
type Points = Record<string, { readonly x: number; readonly y: number }>;

/** Les points du lieu, ceux des pièces ramenés à la carte comme le fait le chargement du jeu. */
function readPoints(): Points {
  const read = (file: string): unknown => JSON.parse(readFileSync(join(PLACE, file), 'utf8'));
  const all: Points = { ...(read('carte.json') as { points: Points }).points };
  for (const file of readdirSync(join(PLACE, 'interieurs'))) {
    const room = read(`interieurs/${file}`) as { at: { x: number; y: number }; points: Points };
    for (const [name, p] of Object.entries(room.points))
      all[name] = { x: room.at.x + p.x, y: room.at.y + p.y };
  }
  return all;
}
const points = readPoints();

function sceneOf(id: string): SceneDef {
  return JSON.parse(readFileSync(join(PLACE, 'scenes', `${id}.json`), 'utf8')) as SceneDef;
}

async function goTo(duo: Duo, player: number, name: string): Promise<void> {
  const at = points[name];
  if (at === undefined) throw new Error(`point ${name}`);
  await duo.teleport(player, at.x + (player === 0 ? -0.5 : 0.5), at.y, -Math.PI / 2);
}

/** Tient la touche d'action chez les deux: ceux qui tiennent d'abord, puis l'appui de l'autre. */
async function gesture(
  duo: Duo,
  beat: Extract<BeatDef, { do: 'await' }>,
  a: number,
): Promise<void> {
  const sides: readonly [Side, Side] = [duo.host, duo.guest];
  const hostIndex = await duo.host.local();
  const sideOf = (role: string): Side => {
    const player = role === 'b' ? 1 - a : a;
    return player === hostIndex ? sides[0] : sides[1];
  };
  const longest = Math.max(
    0,
    ...beat.parts.map((p) => (p.gesture?.type === 'hold' ? p.gesture.seconds : 0)),
  );
  const at = (await duo.host.world())?.common.story?.scene?.beat;
  const start = Date.now();
  // Le rendu logiciel fait avancer le jeu moins vite que la montre: on tient jusqu'à ce que ça passe.
  const going = async (): Promise<boolean> =>
    (await duo.host.world())?.common.story?.scene?.beat === at && Date.now() - start < 40_000;
  await Promise.all(
    beat.parts.map(async (part) => {
      const side = sideOf(part.role);
      const { page } = side;
      if (part.gesture?.type === 'hold') {
        await side.press('Space', 200);
        await page.keyboard.down(' ');
        while (await going()) await page.waitForTimeout(200);
        await page.keyboard.up(' ');
      }
      if (part.gesture?.type === 'choose') {
        await page.waitForTimeout(1500);
        while (await going()) await side.press(`Digit${String(part.gesture.answer + 1)}`, 250);
      }
      if (part.gesture?.type === 'press') {
        await page.waitForTimeout((longest + 0.5) * 1000);
        while (await going()) {
          await side.press('Space', 250);
          await page.waitForTimeout(500);
        }
      }
    }),
  );
}

interface Shot {
  /** Début de la réplique, ou nature du temps (qui dure: une caméra passe), où la photo se prend. */
  readonly when: string;
  readonly name: string;
  readonly side?: 'host' | 'guest' | 'both';
  readonly delayMs?: number;
  /** Rame que l'invité doit avoir reçue à ce moment. */
  readonly train?: string;
}

/** L'invité a bien la rame dans son état, au même endroit que l'hôte. */
async function expectTrain(duo: Duo, event: string): Promise<void> {
  const trainOf = (w: unknown): unknown =>
    (w as { common?: { story?: { train?: { event?: string } } } } | null)?.common?.story?.train
      ?.event;
  expect(trainOf(await duo.guest.world()), 'rame chez l’invité').toBe(event);
  expect(trainOf(await duo.host.world()), 'rame chez l’hôte').toBe(event);
}

/** Celui qui parle est dans le cadre chez l'invité: à moins de 12 m d'un des deux joueurs. */
async function expectSpeaker(duo: Duo, who: string): Promise<void> {
  if (who === 'narrator' || who === 'a' || who === 'b') return;
  const world = await duo.guest.world();
  const body = world?.places.aubrune?.villagers?.[who]?.body;
  const gaps = (world?.players ?? []).map((p) =>
    body === undefined ? Infinity : Math.hypot(p.body.x - body.x, p.body.y - body.y),
  );
  expect(Math.min(...gaps), `${who} est là`).toBeLessThan(12);
}

/** Chacun se voit: la carte des consignes, grandie depuis le début de la scène, ne couvre pas sa tête. */
async function expectSelfSeen(duo: Duo): Promise<void> {
  for (const side of [duo.host, duo.guest]) {
    const card = '.lpl-ui > .scene-layer > .scene-card';
    if (!(await side.game().locator(card).isVisible())) continue;
    const me = `tête de joueur ${String(await side.local())}`;
    expect(await hiddenBy(side, card, []), 'se voit derrière la carte').not.toContain(me);
  }
}

function matches(beat: BeatDef, when: string): boolean {
  if (beat.do === 'say') return beat.text.includes(when);
  if (beat.do === 'await') return beat.parts.some((p) => p.hint.includes(when));
  return beat.do === when;
}

async function play(duo: Duo, id: string, shots: readonly Shot[]): Promise<number> {
  const def = sceneOf(id);
  const started = await duo.until(
    duo.host,
    `scène ${id}`,
    (w) => w.common.story?.scene?.id === id,
    90_000,
  );
  const roleA = (started.common.story?.scene as { roleA?: number } | null)?.roleA ?? 0;
  const left = [...shots];
  const deadline = Date.now() + 260_000;
  let last = -1;
  while (Date.now() < deadline) {
    const scene = (await duo.host.world())?.common.story?.scene ?? null;
    const beat = scene?.id === id ? def.beats[scene.beat ?? -1] : undefined;
    if (scene?.id !== id || scene.beat === undefined || beat === undefined) {
      expect(
        left.map((s) => s.when),
        'chaque photo a trouvé son moment',
      ).toEqual([]);
      return roleA;
    }
    if (scene.beat !== last) {
      last = scene.beat;
      if (beat.do === 'await')
        for (const part of beat.parts)
          for (const c of part.done)
            if (c.type === 'reach') await goTo(duo, part.role === 'b' ? 1 - roleA : roleA, c.point);
      const i = left.findIndex((s) => matches(beat, s.when));
      const shot = left[i];
      if (shot !== undefined) {
        left.splice(i, 1);
        await duo.host.page.waitForTimeout(shot.delayMs ?? 1200);
        if (shot.train !== undefined) await expectTrain(duo, shot.train);
        if (beat.do === 'say') await expectSpeaker(duo, beat.who);
        if (beat.do === 'await') await expectSelfSeen(duo);
        if (shot.side !== 'guest') await duo.host.shot(`${shot.name}-hote`);
        if (shot.side === 'guest' || shot.side === 'both')
          await duo.guest.shot(`${shot.name}-invite`);
      }
    }
    if (beat.do === 'say')
      await Promise.all([duo.host.press('Space', 80), duo.guest.press('Space', 80)]);
    else if (beat.do === 'await') await gesture(duo, beat, roleA);
    await duo.host.page.waitForTimeout(150);
  }
  throw new Error(`la scène ${id} ne finit pas (temps ${String(last)})`);
}

// Le rendu logiciel joue ces scènes trois fois moins vite que chez les joueurs.
test.setTimeout(300_000);

test.beforeAll(() => {
  const made = spawnSync(
    'pnpm',
    [
      'exec',
      'vitest',
      'run',
      '--config',
      'tests/aides-e2e/vitest.prep.config.ts',
      'tests/aides-e2e/fabrique-sauvegardes-scenes.prep.ts',
    ],
    { cwd: ROOT, encoding: 'utf8' },
  );
  if (made.status !== 0) throw new Error(`${made.stdout}\n${made.stderr}`);
});

test('l’autorail crème: l’invité à la barrière, l’hôte à la lanterne', async ({ browser }) => {
  const duo = await startDuo(browser, 'autorail', { save: 'scene-autorail' });
  const guest = await duo.guest.local();
  expect(guest).toBe(1);
  const roleA = await play(duo, 'l-autorail-creme', [
    { when: 'tourne la manivelle', name: '1-gestes', side: 'both' },
    { when: 'train', name: '2-il-arrive', delayMs: 3000 },
    { when: 'De la brume', name: '3-a-quai', side: 'both', train: 'autorail-de-la-veillee' },
    { when: 'Vos lettres', name: '4-controleur', side: 'both' },
    { when: 'Il remonte', name: '5-il-repart', delayMs: 3000 },
  ]);
  expect(roleA).toBe(guest);
  await duo.until(
    duo.guest,
    'vue chez l’invité',
    (w) => w.progress?.memory?.['scenes.aubrune.l-autorail-creme'] !== undefined,
  );
  expect(duo.errors).toEqual([]);
  await duo.close();
});

const OTHERS: readonly { id: string; save: string; at: string; shots: readonly Shot[] }[] = [
  {
    id: 'la-pendule-repart',
    save: 'scene-pendule',
    at: 'quai-e',
    shots: [
      { when: 'Lacombe.', name: '0-debut' },
      { when: 'Tiens l', name: '1-gestes', side: 'both' },
      { when: 'Un sifflet', name: '2-sifflet', delayMs: 2500 },
      { when: "il s'arrête", name: '3-en-gare', side: 'both', train: 'train-du-samedi' },
      { when: 'Trois voyageurs', name: '4-voyageurs', side: 'both' },
    ],
  },
  {
    id: 'le-train-des-cinq',
    save: 'scene-cinq',
    at: 'quai',
    shots: [
      { when: 'Descendent', name: '1-descendent', side: 'both', train: 'train-du-samedi' },
      { when: 'Berthe Lavergne', name: '2-berthe' },
      { when: 'Mado ! J', name: '3-barnabe' },
    ],
  },
  {
    id: 'le-concert-du-quai',
    save: 'scene-concert',
    at: 'quai',
    shots: [
      { when: 'frappe le triangle', name: '1-gestes', side: 'both' },
      {
        when: 'La fanfare de la halte',
        name: '2-face-a-la-locomotive',
        side: 'both',
        train: 'train-du-samedi',
      },
      { when: 'Rosalie reprend', name: '3-depart', delayMs: 3000 },
    ],
  },
  {
    // Reprise en pleine scène: la sauvegarde s'ouvre sur l'attente, l'invité tient la cabine.
    id: 'les-leviers',
    save: 'scene-leviers',
    at: 'pg',
    shots: [
      { when: 'Par quel levier', name: '1-choix', side: 'both' },
      { when: 'Porte le nid', name: '2-le-nid', side: 'both' },
      { when: 'Clac. Le bras', name: '3-voie-libre', side: 'both' },
    ],
  },
  {
    id: 'la-trappe',
    save: 'scene-trappe',
    at: 'hd',
    shots: [
      { when: 'glisse le pied', name: '1-gestes', side: 'both' },
      { when: 'La troisième lame', name: '2-la-trappe' },
      { when: 'Cave.', name: '3-basile', side: 'both' },
    ],
  },
  {
    id: 'la-coulee',
    save: 'scene-coulee',
    at: 'mado-enclume',
    shots: [
      { when: 'Le bronze est', name: '1-mado', side: 'both' },
      { when: 'Pompe le soufflet', name: '2-gestes', side: 'both' },
      { when: 'Elles se disputent', name: '3-les-soeurs' },
    ],
  },
  {
    id: 'la-repetition-de-la-fanfare',
    save: 'scene-fanfare',
    at: 'gr5',
    shots: [
      { when: 'En place', name: '1-armand', side: 'both' },
      { when: 'Magnifique', name: '2-magnifique' },
    ],
  },
  {
    id: 'le-geant-pale',
    save: 'scene-geant',
    at: 'guet-moulin',
    shots: [
      { when: 'Vous voilà', name: '1-berthe', side: 'both' },
      { when: 'Ne bouge plus', name: '2-gestes' },
    ],
  },
];

for (const { id, save, at, shots } of OTHERS)
  test(`${id}: jouée à deux jusqu’au bout`, async ({ browser }) => {
    const duo = await startDuo(browser, save.replace('scene-', ''), { save });
    for (const p of [0, 1]) await goTo(duo, p, at);
    await play(duo, id, shots);
    await duo.until(
      duo.guest,
      'vue chez l’invité',
      (w) => w.progress?.memory?.[`scenes.aubrune.${id}`] !== undefined,
    );
    expect(duo.errors).toEqual([]);
    await duo.close();
  });

// Le sujet que montre un temps « camera » est dans l'image, chez l'hôte comme chez l'invité (AR08).
for (const name of ['wagon', 'semaphore', 'maison'])
  test(`cadre du regard: ${name}`, async ({ browser }) => {
    const duo = await startDuo(browser, `cadre-${name}`, { save: `cadre-${name}` });
    await duo.until(duo.host, 'scène ouverte', (w) => (w.common.story?.scene ?? null) !== null);
    // L'image reste noire jusqu'à la fin des compilations.
    await duo.host.page.waitForTimeout(9000);
    await Promise.all([duo.host.shot('regard-hote'), duo.guest.shot('regard-invite')]);
    expect(duo.errors).toEqual([]);
    await duo.close();
  });

// Le lot des écrans illisible chez l'invité, à la première lecture (AT01): la partie ne s'arrête
// pas, on réessaie, et la réplique s'affiche.
test('écrans illisibles une fois chez l’invité: la scène reprend', async ({ browser }) => {
  const duo = await startDuo(browser, 'illisible', { save: 'scene-coulee' });
  let refused = 0;
  await duo.guest.page.route(/\/ecrans-(?!lot)[^/]*\.js$/, async (route) => {
    refused += 1;
    if (refused === 1) await route.abort('failed');
    else await route.continue();
  });
  for (const p of [0, 1]) await goTo(duo, p, 'mado-enclume');
  await duo.until(duo.host, 'la coulée', (w) => w.common.story?.scene?.id === 'la-coulee', 60_000);
  await expect
    .poll(
      () =>
        Promise.all(
          duo.guest.page
            .frames()
            .map((f) => f.locator('.scene-line:not([hidden]), .scene-card').count()),
        ).then((n) => n.reduce((a, b) => a + b, 0)),
      { timeout: 60_000 },
    )
    .toBeGreaterThan(0);
  expect(refused, 'relu après l’échec').toBeGreaterThan(1);
  expect((await duo.guest.world())?.common.story?.scene?.id).toBe('la-coulee');
  await duo.close();
});
