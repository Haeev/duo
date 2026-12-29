// Les écrans de l'histoire, chargés à la première scène (revue du lot A: AR12, AS01, AS07, AT01,
// AT02, AT06): un lot en retard ou perdu ne coûte ni la partie, ni un geste fait dans le monde.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createScreensLot, type ScreensLot } from '../src/interface/histoire/charge';
import * as screens from '../src/interface/histoire/ecrans';
import { HISTOIRE_SETTINGS } from '../src/interface/histoire/reglages';
import { createSceneLine } from '../src/interface/histoire/replique';
import { createSceneOverlay } from '../src/interface/histoire/scene';
import { focusFor, suggestFocus } from '../src/rendu/regard';
import type { Intent } from '../src/simulation/noyau/entrees';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { installDom } from './aides-dom';
import { contextOf, wait } from './aides-l3';
import {
  AUBRUNE,
  aubruneContent,
  both,
  playThrough,
  pointOf,
  quietAubrune,
  sceneNow,
  stationOnly,
} from './aides-scenes';

const content = aubruneContent();
let page: ReturnType<typeof installDom>;
/** L'heure de la page, posée par l'essai: une machine chargée n'y change rien. */
let clock = 0;
beforeEach(() => {
  page = installDom();
  clock = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
});
afterEach(() => {
  vi.restoreAllMocks();
});

const here: ScreensLot = { get: () => screens, load: () => undefined, lost: () => false };
const never: ScreensLot = { get: () => null, load: () => undefined, lost: () => false };

function talking(town = content): Sim {
  const sim = quietAubrune(town, 700);
  both(sim, 'pg0');
  queueScene(contextOf(sim), 'le-semaphore-manchot', 0, HOOKS);
  wait(sim, 0.1);
  expect(sceneNow(sim)?.id).toBe('le-semaphore-manchot');
  return sim;
}

function line(lot: ScreensLot, sent: Intent[] = []): ReturnType<typeof createSceneLine> {
  return createSceneLine(
    {
      root: page.body as unknown as HTMLElement,
      content,
      send: (intent) => sent.push(intent),
      keyLabel: () => 'Espace',
      reduced: () => true,
      onBabble: () => undefined,
      openGuardMs: 0,
      busy: () => false,
    },
    lot,
  );
}

function overlay(
  lot: ScreensLot,
  busy: () => boolean = () => false,
): ReturnType<typeof createSceneOverlay> {
  return createSceneOverlay(
    {
      root: page.body as unknown as HTMLElement,
      content,
      keyLabel: () => 'Espace',
      keyTarget: window,
      busy,
    },
    lot,
  );
}

function shownText(selector: string): string | null {
  const node = page.body.querySelector(selector);
  return node === null || node.hidden ? null : node.textContent;
}

describe('lot des écrans de l’histoire', () => {
  it('un chargement raté se retente, sans rejet perdu, puis réussit (AT01)', async () => {
    let now = 0;
    let calls = 0;
    const lot = createScreensLot(
      () => (++calls === 1 ? Promise.reject(new Error('illisible')) : Promise.resolve(screens)),
      () => now,
    );
    lot.load();
    lot.load();
    await Promise.resolve();
    await Promise.resolve();
    expect(calls).toBe(1);
    lot.load();
    expect(calls, 'pas avant le délai').toBe(1);
    now = HISTOIRE_SETTINGS.retryMs;
    lot.load();
    await Promise.resolve();
    expect(lot.get()).toBe(screens);
    expect(lot.lost()).toBe(false);
  });

  it('au bout des essais, on arrête et le joueur le lit; la partie continue (AT01)', async () => {
    let now = 0;
    let calls = 0;
    const lot = createScreensLot(
      () => {
        calls += 1;
        return Promise.reject(new Error('illisible'));
      },
      () => now,
    );
    // Seul le narrateur parle: les meubles loin de la gare ne comptent pas, et un pas coûte moins.
    const sim = talking(stationOnly(content));
    const band = line(lot);
    for (let i = 0; i < 20; i++) {
      band.frame(sim.world, 0, now, 16);
      await Promise.resolve();
      await Promise.resolve();
      now += HISTOIRE_SETTINGS.retryMs;
    }
    expect(calls).toBe(HISTOIRE_SETTINGS.loadTries);
    band.frame(sim.world, 0, now, 16);
    expect(shownText('.scene-lost')).toMatch(/chargé/);
    expect(band.capturing()).toBe(false);
    wait(sim, 200);
    expect(sceneNow(sim)).toBeNull();
    band.frame(sim.world, 0, now, 16);
    expect(shownText('.scene-lost')).toBeNull();
  });

  it('tant que le lot manque, Espace et la marche ne partent pas dans le monde (AT06)', () => {
    const sim = talking();
    const band = line(never);
    band.frame(sim.world, 0, 1000, 16);
    expect(band.capturing()).toBe(true);
    expect(band.key('Space', 1000)).toBe(true);
    expect(band.key('KeyG', 1000)).toBe(false);
    // Un lot perdu ne fige personne.
    band.frame(sim.world, 0, 1000 + HISTOIRE_SETTINGS.loadHoldMs, 16);
    expect(band.capturing()).toBe(false);
    expect(band.key('Space', 5000)).toBe(false);
  });

  it('« lue » dit quelle réplique (AT04)', () => {
    const sim = talking();
    const sent: Intent[] = [];
    const band = line(here, sent);
    band.frame(sim.world, 0, 0, 16);
    band.key('Space', 1000);
    expect(sent).toEqual([
      { type: 'scene_next', at: { scene: 'le-semaphore-manchot', beat: sceneNow(sim)?.beat } },
    ]);
  });
});

describe('consignes des scènes', () => {
  it('le regard de la scène arrive à la caméra, lot chargé ou non (AR12)', () => {
    const sim = talking();
    const beat = content.places[AUBRUNE]?.scenes['le-semaphore-manchot']?.beats[0];
    if (beat?.do !== 'camera' || !('point' in beat.focus)) throw new Error('pas de regard');
    const at = pointOf(sim, beat.focus.point);
    for (const lot of [never, here]) {
      suggestFocus(null);
      const player = { x: at.x + 1, y: at.y + 1, speed: 0 };
      expect(focusFor(player, 11.2)).toBeNull();
      const cards = overlay(lot);
      cards.frame(sim.world, 0, 0);
      expect(focusFor(player, 11.2)).not.toBeNull();
      cards.dispose();
      expect(focusFor(player, 11.2)).toBeNull();
    }
  });

  it('Espace tenu depuis la réplique: la jauge part de zéro au début du geste (AT02)', () => {
    const sim = quietAubrune(content, 700);
    both(sim, 'n2');
    queueScene(contextOf(sim), 'la-draisine', 0, HOOKS);
    playThrough(sim, 'la-draisine', { until: 1 });
    const cards = overlay(here);
    cards.frame(sim.world, 0, 0);
    page.key('keydown', 'Space');
    clock += 600;
    playThrough(sim, 'la-draisine', { until: 4 });
    cards.frame(sim.world, 0, 700);
    const gauge = page.body.querySelector('.scene-row--me .gauge');
    expect(Number(gauge?.getAttribute('aria-valuenow'))).toBe(0);
    cards.dispose();
  });

  it('une tape juste après l’ouverture d’un appui ne s’affiche pas « Appuyé » (BD04)', () => {
    const id = 'la-repetition-de-la-fanfare';
    const beats = content.places[AUBRUNE]?.scenes[id]?.beats ?? [];
    const sim = quietAubrune(content, 700, 3);
    both(sim, 'gr5');
    queueScene(contextOf(sim), id, 0, HOOKS);
    playThrough(sim, id, { until: beats.findIndex((b) => b.do === 'await') });
    const cards = overlay(here);
    const state = (): string | undefined =>
      page.body.querySelector('.scene-row--me')?.dataset.state;
    cards.frame(sim.world, 0, 0);
    clock += 15;
    page.key('keydown', 'Space');
    cards.frame(sim.world, 0, 16);
    expect(state()).toBe('idle');
    page.key('keyup', 'Space');
    clock += 100;
    page.key('keydown', 'Space');
    cards.frame(sim.world, 0, 120);
    expect(state(), 'un vrai appui répond tout de suite').not.toBe('idle');
    cards.dispose();
  });

  it('une scène abandonnée se lit chez le joueur, même si le lot arrive après (AS01)', () => {
    const sim = quietAubrune(content, 700);
    let lot: ScreensLot = never;
    const cards = overlay({ get: () => lot.get(), load: () => undefined, lost: () => false });
    cards.onEvent(
      { type: 'scene_ended', scene: 'l-autorail-creme', completed: false, missed: 'away' },
      0,
      0,
    );
    cards.frame(sim.world, 0, 0);
    lot = here;
    cards.frame(sim.world, 0, 100);
    expect(shownText('.scene-missed')).toMatch(/5\sh\s12/);
    cards.frame(sim.world, 0, 101 + HISTOIRE_SETTINGS.missedMs);
    expect(shownText('.scene-missed')).toBeNull();
    // Une scène quittée parce qu'on change de lieu ne dit rien.
    cards.onEvent({ type: 'scene_ended', scene: 'l-autorail-creme', completed: false }, 0, 200);
    cards.frame(sim.world, 0, 200);
    expect(shownText('.scene-missed')).toBeNull();
  });

  it('la même mauvaise réponse deux fois se voit deux fois, chez les deux (AS07)', () => {
    const sim = quietAubrune(content, 700, 3);
    both(sim, 'po');
    queueScene(contextOf(sim), 'les-leviers', 0, HOOKS);
    playThrough(sim, 'les-leviers', { until: 4 });
    const wrong = { type: 'scene_gesture', scene: 'les-leviers', part: 0, player: 0 } as const;
    for (const me of [0, 1] as const) {
      const cards = overlay(here);
      cards.frame(sim.world, me, 0);
      const flashes = [0, 1].map((i) => {
        cards.onEvent({ ...wrong, state: 'wrong' }, me, i * 100);
        cards.frame(sim.world, me, i * 100 + 10);
        expect(shownText('.scene-card__msg')).not.toBeNull();
        return page.body.querySelector('.scene-card__note')?.dataset.flash;
      });
      expect(flashes[0]).toBeDefined();
      expect(flashes[1]).not.toBe(flashes[0]);
      cards.dispose();
    }
  });

  it('arriver au rendez-vous Espace déjà tenu: la jauge part de zéro (AU04)', () => {
    const sim = quietAubrune(content, 700);
    both(sim, 'n2');
    queueScene(contextOf(sim), 'la-draisine', 0, HOOKS);
    playThrough(sim, 'la-draisine', { until: 4 });
    both(sim, 'portail');
    const cards = overlay(here);
    const shown = (): number => {
      cards.frame(sim.world, 0, 0);
      const gauge = page.body.querySelector('.scene-row--me .gauge');
      return Number(gauge?.getAttribute('aria-valuenow'));
    };
    shown();
    page.key('keydown', 'Space');
    expect(shown()).toBe(0);
    clock += 600;
    both(sim, 'n2');
    expect(shown()).toBe(0);
    clock += 400;
    expect(shown(), 'puis elle avance: 0,4 s sur 2').toBe(20);
    cards.dispose();
  });

  it('un congé ne s’affiche pas par-dessus un écran ouvert, sauf sa propre conversation (BC03)', () => {
    const sim = quietAubrune(content, 700);
    const bye = { type: 'talk_ended', player: 0, villager: 'anatole', farewell: 'train' } as const;
    // Carnet ouvert, aucune conversation: rien.
    const reading = overlay(here, () => true);
    reading.frame(sim.world, 0, 0);
    reading.onEvent(bye, 0, 10);
    reading.frame(sim.world, 0, 20);
    expect(shownText('.scene-missed')).toBeNull();
    reading.dispose();
    // L'écran ouvert est leur conversation, qu'il vient de fermer: il se lit.
    const talking = overlay(here, () => true);
    sim.world.players[0].talk = { villager: 'anatole', dialogue: 'x', node: 'y' };
    talking.frame(sim.world, 0, 0);
    sim.world.players[0].talk = null;
    talking.onEvent(bye, 0, 10);
    talking.frame(sim.world, 0, 20);
    expect(shownText('.scene-missed')).toMatch(/En voiture/);
    talking.dispose();
  });

  it('le congé caché par un écran se lit quand on le ferme, une fois (BA04)', () => {
    const sim = quietAubrune(content, 700);
    const bye = { type: 'talk_ended', player: 0, villager: 'rosalie', farewell: 'train' } as const;
    let open = true;
    const cards = overlay(here, () => open);
    cards.frame(sim.world, 0, 0);
    cards.onEvent(bye, 0, 10);
    cards.frame(sim.world, 0, 5000);
    expect(shownText('.scene-missed')).toBeNull();
    open = false;
    cards.frame(sim.world, 0, 6000);
    expect(shownText('.scene-missed')).toMatch(/Rosalie/);
    cards.frame(sim.world, 0, 6001 + HISTOIRE_SETTINGS.farewellMs);
    expect(shownText('.scene-missed')).toBeNull();
    cards.dispose();
  });

  it('les deux près de lui, un écran ouvert chez l’un: chacun lit le sien, sur chaque machine (BK01)', () => {
    const sim = quietAubrune(content, 700);
    const bye = (player: 0 | 1) =>
      ({ type: 'talk_ended', player, villager: 'rosalie', farewell: 'train' }) as const;
    for (const me of [0, 1] as const)
      for (const busy of [true, false]) {
        let open = busy;
        const cards = overlay(here, () => open);
        cards.frame(sim.world, me, 0);
        // L'hôte les envoie dans cet ordre, aux deux machines.
        cards.onEvent(bye(0), me, 10);
        cards.onEvent(bye(1), me, 10);
        open = false;
        cards.frame(sim.world, me, 20);
        const where = `joueur ${String(me)}, écran ${busy ? 'ouvert' : 'fermé'}`;
        expect(shownText('.scene-missed'), where).toMatch(/Rosalie/);
        cards.dispose();
      }
  });

  it('relu trop tard, il ne dit plus que le train part, ni par-dessus une scène (BK02, BK06)', () => {
    const sim = quietAubrune(content, 860, 6);
    wait(sim, 2);
    const bye = { type: 'talk_ended', player: 0, villager: 'rosalie', farewell: 'train' } as const;
    const read = (minutes: number, scene = false): string | null => {
      let open = true;
      const cards = overlay(here, () => open);
      cards.frame(sim.world, 0, 0);
      cards.onEvent(bye, 0, 10);
      if (scene) queueScene(contextOf(sim), 'le-semaphore-manchot', 0, HOOKS);
      expect(sceneNow(sim) !== null).toBe(scene);
      sim.world.minutes = minutes;
      open = false;
      cards.frame(sim.world, 0, 20);
      const text = shownText('.scene-missed');
      cards.dispose();
      return text;
    };
    // Borne: la rame est à quai jusqu'à 14 h 40.
    expect(read(879)).toMatch(/le train part/);
    expect(read(880)).toMatch(/n’est plus là.*reparti/);
    expect(read(920)).not.toMatch(/le train part/);
    expect(read(879, true)).toBeNull();
  });

  it('le congé d’un habitant se lit chez celui qui lui parlait, pas chez l’autre (EQ03)', () => {
    const sim = quietAubrune(content, 700);
    for (const me of [0, 1] as const) {
      const cards = overlay(here);
      cards.onEvent(
        { type: 'talk_ended', player: 0, villager: 'anatole', farewell: 'train' },
        me,
        0,
      );
      cards.frame(sim.world, me, 0);
      if (me === 0) expect(shownText('.scene-missed')).toMatch(/En voiture/);
      else expect(shownText('.scene-missed')).toBeNull();
      cards.dispose();
    }
  });
});
