// Basse-cour agrandie (audit C22): acheter et renommer une poule depuis l'écran livré. D'abord le
// code pur de l'écran sur une vraie paire hôte et invité (réseau simulé), puis l'écran lui-même
// dans Chromium (focus, saisie, touches), sauté si aucun Chromium n'est là.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadContent, type Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { WorldState } from '../src/etat/monde';
import { boardMarkup } from '../src/interface/basse-cour/gabarit';
import {
  coopModel,
  createPurchase,
  renameDraft,
  stopIndex,
  type CoopFocus,
  type CoopModel,
} from '../src/interface/basse-cour/modele';
import { COOP_TUNING } from '../src/interface/basse-cour/reglages';
import { createGuest } from '../src/reseau/invite';
import { createHost } from '../src/reseau/hote';
import { ANIMAL_NAME_MAX } from '../src/simulation/elevage/intentions';
import { idleInput, type Intent } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { remember } from '../src/simulation/regles/memoire';
import { dataFiles, MEMBERS, newSim } from './aides';
import { contextOf } from './aides-l3';
import { run, send } from './aides-noyau';
import { createVirtualLink, memoryLog } from './aides-reseau';

const COOP = 'poulailler';

/** Le poulailler livré (vide, 4 places, puis 6, puis 8), posé à la gare d'essai. */
function coopContent(): Content {
  const files = dataFiles();
  const map = files['lieux/essai-gare/carte.json'] as { objects: unknown[] };
  map.objects.push({ id: COOP, type: 'poulailler', x: 5.5, y: 24, rotation: 0 });
  return loadContent(files);
}
const content = coopContent();
const FREE: CoopFocus = { kind: 'free' };
const price = content.species.poule?.price ?? 0;

/** L'écran d'un joueur, sans DOM: ce qu'il montre et ce que ses appuis envoient. */
interface Desk {
  focus: CoopFocus;
  model(): CoopModel;
  /** Appui sur « + »; rend l'intention partie, ou `null`. */
  buy(): Intent | null;
}

function pair(latencyMs = 20) {
  const sim = newSim(content);
  run(sim, 1 / 30);
  for (const player of sim.world.players) player.money = 10_000;
  const clock = { now: 0 };
  const link = createVirtualLink({ latencyMs, jitterMs: 0, lossPercent: 0 }, 11, () => clock.now);
  const host = createHost(sim, link.host, memoryLog(), 0, {});
  const guest = createGuest(content, link.guest, MEMBERS[1].id, { now: () => clock.now });
  host.sendAll();

  function desk(
    me: PlayerIndex,
    world: () => WorldState | null,
    out: (intent: Intent) => void,
    listen: (listener: (event: GameEvent) => void) => unknown,
  ): Desk {
    const purchase = createPurchase(COOP_TUNING.buyWaitMs);
    const self: Desk = {
      focus: FREE,
      model() {
        const shown = world();
        if (shown === null) throw new Error('état absent');
        const look = { content, world: shown };
        const first = coopModel(look, me, COOP, 0);
        if (first === null) throw new Error('poulailler absent');
        const arrived = purchase.arrival(first.view);
        if (arrived !== null) self.focus = arrived;
        return coopModel(look, me, COOP, stopIndex(first.view, self.focus)) ?? first;
      },
      buy() {
        const intent = purchase.press(self.model(), COOP, clock.now);
        if (intent !== null) out(intent);
        return intent;
      },
    };
    listen((event) => {
      purchase.onEvent(event, me, COOP);
    });
    return self;
  }
  const hostListeners: ((event: GameEvent) => void)[] = [];
  const duo = {
    sim,
    run(steps = 30): void {
      for (let i = 0; i < steps; i++) {
        clock.now += 1000 / 30;
        link.deliver(clock.now);
        host.step(idleInput(0));
        for (const event of [...sim.events]) for (const l of hostListeners) l(event);
        guest.step(idleInput(i));
        link.deliver(clock.now);
      }
      // Une image de chaque écran: l'arrivée d'une poule y est vue, comme en jeu.
      if (guest.world() !== null) for (const desk of duo.desks) desk.model();
    },
    enlarge(fact: string): void {
      remember(contextOf(sim), `logement.poulailler.${fact}`, true, 'duo');
      duo.run();
    },
    desks: [
      desk(
        0,
        () => sim.world,
        (intent) => {
          host.queueLocal(intent);
        },
        (l) => hostListeners.push(l),
      ),
      desk(
        1,
        () => guest.world(),
        (intent) => {
          guest.queueIntent(intent);
        },
        (l) => guest.onEvent(l),
      ),
    ] as const,
    guest,
  };
  duo.run();
  return duo;
}

describe('acheter une poule depuis l’écran', () => {
  it('6 puis 8 places se remplissent; chacun paie de sa bourse; plus de place se dit avant l’appui', () => {
    const duo = pair();
    const buyAs = (player: PlayerIndex): void => {
      duo.desks[player].focus = FREE;
      expect(duo.desks[player].model()).toMatchObject({ gesture: 'buy', refusal: null, price });
      expect(duo.desks[player].buy()).toEqual({ type: 'animal_buy', target: COOP });
      duo.run();
    };
    for (const player of [0, 1, 0, 1] as const) buyAs(player);
    expect(duo.desks[1].model().view.animals).toHaveLength(4);
    duo.desks[0].focus = FREE;
    expect(duo.desks[0].model().refusal).toBe('shelter-full');
    expect(duo.desks[0].buy()).toBeNull();
    duo.enlarge('agrandi');
    buyAs(1);
    buyAs(1);
    duo.enlarge('grand');
    buyAs(0);
    buyAs(1);
    for (const desk of duo.desks) {
      desk.focus = FREE;
      expect(desk.model().view).toMatchObject({ places: 8 });
      expect(desk.model().view.animals).toHaveLength(8);
      expect(desk.model().refusal).toBe('shelter-full');
    }
    expect(duo.sim.world.players[0].money).toBe(10_000 - 3 * price);
    expect(duo.sim.world.players[1].money).toBe(10_000 - 5 * price);
  });

  it('sans assez d’argent: refus dit avant l’appui, rien ne part', () => {
    const duo = pair();
    duo.sim.world.players[0].money = price - 1;
    expect(duo.desks[0].model().refusal).toBe('not-enough-money');
    expect(duo.desks[0].buy()).toBeNull();
    expect(duo.desks[1].model().refusal).toBeNull();
  });

  it('double appui, écran de l’invité en retard: une seule poule, puis le focus va sur elle', () => {
    const duo = pair(400);
    duo.run(60);
    const desk = duo.desks[1];
    expect(desk.buy()).not.toBeNull();
    for (let i = 0; i < 6; i++) {
      duo.run(3);
      if (desk.model().focus.kind === 'free') expect(desk.buy()).toBeNull();
    }
    duo.run(60);
    expect(duo.sim.world.players[1].money).toBe(10_000 - price);
    expect(desk.model().view.animals).toHaveLength(1);
    expect(desk.model()).toMatchObject({ focus: { kind: 'animal', animal: 0 }, gesture: 'pet' });
    // L'attente est finie: un nouvel appui sur « + » rachète.
    desk.focus = FREE;
    expect(desk.buy()).not.toBeNull();
  });

  it('les deux prennent la dernière place au même pas: une poule, un seul payeur, le focus reste', () => {
    const duo = pair();
    for (let i = 0; i < 3; i++) {
      duo.desks[0].focus = FREE;
      duo.desks[0].buy();
      duo.run();
    }
    duo.desks[0].focus = FREE;
    duo.desks[0].buy();
    duo.desks[1].buy();
    duo.run(60);
    expect(duo.desks[1].model().view.animals).toHaveLength(4);
    expect(duo.sim.world.players.map((p) => p.money)).toEqual([10_000 - 4 * price, 10_000]);
    expect(duo.desks[1].model()).toMatchObject({ focus: FREE, refusal: 'shelter-full' });
  });

  it('une poule achetée par l’autre ne déplace pas le focus: le nid reste le nid', () => {
    const duo = pair();
    duo.desks[1].focus = { kind: 'nest' };
    duo.desks[0].buy();
    duo.run();
    expect(duo.desks[1].model()).toMatchObject({ focus: { kind: 'nest' }, gesture: 'collect' });
  });
});

describe('renommer une poule depuis l’écran', () => {
  it('le nom part nettoyé et se voit chez l’invité; vide ou inchangé, rien ne part', () => {
    const duo = pair();
    duo.desks[0].buy();
    duo.run();
    const look = { content, world: duo.sim.world };
    const draft = renameDraft(look, COOP, 0, '  La   Reine ');
    if (draft.kind !== 'send') throw new Error('rien à envoyer');
    send(duo.sim, 0, draft.intent);
    duo.run();
    expect(duo.desks[1].model().view.animals[0]?.name).toBe('La Reine');
    expect(renameDraft(look, COOP, 0, '   ')).toEqual({ kind: 'refused', reason: 'name-empty' });
    expect(renameDraft(look, COOP, 0, 'La Reine')).toEqual({ kind: 'same' });
  });

  it('un nom hostile ne devient jamais du HTML', () => {
    const sim = newSim(content);
    run(sim, 1 / 30);
    send(sim, 0, { type: 'animal_buy', target: COOP });
    const animal = sim.world.places[sim.world.common.place]?.objects[COOP]?.shelter?.animals[0];
    if (animal === undefined) throw new Error('poule absente');
    animal.name = `"><img src=x onerror='a()'>`;
    const model = coopModel({ content, world: sim.world }, 0, COOP, 1);
    if (model === null) throw new Error('poulailler absent');
    const html = boardMarkup(model, { key: (code) => code, back: 'Backspace' });
    expect(html).not.toContain('<img');
    expect(html.match(/&quot;&gt;&lt;img src=x onerror=&#39;a\(\)&#39;&gt;/g)).toHaveLength(2);
  });
});

// Même recherche de Chromium que `touches-manifeste.test.ts`.
const preinstalled = '/opt/pw-browsers/chromium';
const executablePath =
  process.env.DUO_CHROMIUM ?? (existsSync(preinstalled) ? preinstalled : undefined);
const ready = executablePath !== undefined || existsSync(chromium.executablePath());
if (!ready) process.stderr.write('basse-cour-agrandie: aucun Chromium, écran réel sauté.\n');

describe.skipIf(!ready)('écran réel (Chromium)', () => {
  let server: ViteDevServer;
  let browser: Browser | null = null;
  let base = '';

  beforeAll(async () => {
    server = await createServer({
      root: fileURLToPath(new URL('..', import.meta.url)),
      logLevel: 'silent',
      server: { port: 0, host: '127.0.0.1' },
    });
    await server.listen();
    const address = server.httpServer?.address();
    if (address === null || address === undefined || typeof address === 'string')
      throw new Error('serveur sans adresse');
    base = `http://127.0.0.1:${String(address.port)}`;
    browser = await chromium.launch(executablePath === undefined ? {} : { executablePath });
  }, 60_000);

  afterAll(async () => {
    await browser?.close();
    await server.close();
  });

  async function open(state: string): Promise<Page> {
    if (browser === null) throw new Error('navigateur absent');
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    await page.goto(`${base}/src/interface/basse-cour/demo/index.html#${state}`);
    await page.waitForSelector('body[data-ready="oui"]', { timeout: 30_000 });
    return page;
  }
  const field = (page: Page) => page.locator('.lpl-coop-rename:not([hidden]) input');
  const sent = (page: Page): Promise<string> =>
    page.evaluate(() => document.body.dataset.envois ?? '');

  it('« + »: au clavier, touche tenue comprise, un seul achat; le focus va sur l’arrivée', async () => {
    const page = await open('normal');
    for (let i = 0; i < 5; i++) await page.keyboard.press('KeyD');
    expect(await page.locator('.lpl-coop-prompt').textContent()).toContain('Acheter');
    await page.keyboard.down('Space');
    for (let i = 0; i < 5; i++) await page.keyboard.down('Space');
    await page.keyboard.up('Space');
    await page.waitForTimeout(100);
    expect(await sent(page)).toBe('animal_buy');
    expect(await page.locator('.lpl-coop-card.sel .lpl-coop-name').textContent()).toBe('Griotte');
    await page.close();
  }, 60_000);

  it('renommer: les touches du jeu écrivent, le texte et le curseur tiennent quand l’autre agit', async () => {
    const page = await open('normal');
    await page.keyboard.press('KeyD');
    await page.keyboard.press('KeyR');
    expect(await field(page).inputValue()).toBe('Bichette');
    expect(await field(page).getAttribute('maxlength')).toBe(String(ANIMAL_NAME_MAX));
    await page.keyboard.type('qd ds');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('ArrowLeft');
    // L'autre joueur caresse une poule: l'écran se redessine sous la saisie.
    await page.evaluate(() => {
      window.dispatchEvent(new Event('demo-autre-caresse'));
    });
    await page.waitForTimeout(100);
    await page.keyboard.type('X');
    expect(await field(page).inputValue()).toBe('qd Xd');
    expect(await sent(page)).toBe('');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(100);
    expect(await field(page).count()).toBe(0);
    expect(await sent(page)).toBe('animal_rename');
    expect(await page.locator('.lpl-coop-card.sel .lpl-coop-name').textContent()).toBe('qd Xd');
    await page.close();
  }, 60_000);

  it('Échap annule la saisie, Retour aussi sur un champ vide; l’écran reste ouvert', async () => {
    const page = await open('normal');
    await page.keyboard.press('KeyD');
    for (const keys of [['Escape'], ['Backspace', 'Backspace']]) {
      await page.keyboard.press('KeyR');
      expect(await field(page).count()).toBe(1);
      for (const key of keys) await page.keyboard.press(key);
      expect(await field(page).count()).toBe(0);
      expect(await page.locator('.lpl-coop:not([hidden])').count()).toBe(1);
      await page.waitForTimeout(700);
    }
    expect(await sent(page)).toBe('');
    await page.keyboard.press('Backspace');
    expect(await page.locator('.lpl-coop:not([hidden])').count()).toBe(0);
    await page.close();
  }, 60_000);
});
