// L'écran du tramway: chacun apprend où est l'autre, la bulle dit la ligne et le prix, le panneau dit
// pourquoi une ligne est fermée, un refus reste le temps de se lire.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { createAgendaHud } from '../src/interface/annonce';
import { refusalTime, UI_TUNING } from '../src/interface/reglages';
import { createTramScreen, type TramScreen } from '../src/interface/tramway/index';
import { createTramScreenOnDemand } from '../src/interface/tramway/a-la-demande';
import { bound } from '../src/interface/tramway/textes';
import type { Sim } from '../src/simulation/noyau/pas';
import { aimOf } from '../src/simulation/briques/visee';
import { remember } from '../src/simulation/regles/memoire';
import { hurryNeed, rideNow, sceneKept } from '../src/simulation/tramway/lecture';
import { rideOf } from '../src/simulation/tramway/places';
import { installDom, type FakeElement } from './aides-dom';
import { HAUTEFONTE, QUEST, resumed } from './aides-hautefonte';
import { act, contextOf, wait } from './aides-l3';
import { put } from './aides-noyau';
import { atDoor, atStep, inTown, landingForOne, putByStop, tramContent, until } from './aides-tram';

/** « Onze portes » y part pour un seul: la scène d'exemple des avis. */
let content: Content;
/** Le jeu tel qu'il est. */
let real: Content;
beforeAll(async () => {
  content = await tramContent(landingForOne);
  real = await tramContent();
}, 60_000);
const h = (hours: number, minutes = 0): number => hours * 60 + minutes;
const NAMES = ['Ada', 'Zoé'] as const;

let root: FakeElement;
beforeEach(() => {
  const page = installDom();
  root = document.createElement('div') as unknown as FakeElement;
  page.body.append(root);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

interface Seat {
  readonly screen: TramScreen;
  readonly notices: string[];
}
const plain = (text: string): string => text.replaceAll('\u00a0', ' ');

/** Un écran par joueur, sur la même partie. */
function screens(sim: Sim): readonly [Seat, Seat] {
  sim.world.players[0].gender = 'f';
  sim.world.players[1].gender = 'f';
  const seat = (): Seat => ({
    screen: createTramScreen({
      root: root as unknown as HTMLElement,
      content: sim.content,
      keyLabel: (code) => code,
      openGuardMs: 0,
      nameOf: (player) => NAMES[player],
      world: () => sim.world,
    }),
    notices: [],
  });
  return [seat(), seat()];
}
function play(seats: readonly [Seat, Seat], sim: Sim, events: ReturnType<typeof wait>): void {
  seats.forEach(({ screen, notices }, i) => {
    const me = i as PlayerIndex;
    screen.frame(sim.world, me, false);
    for (const event of events) {
      const notice = screen.onEvent(event, me, 0);
      if (notice !== null) notices.push(plain(notice.text));
    }
    screen.frame(sim.world, me, false);
  });
}
function run(seats: readonly [Seat, Seat], sim: Sim, minutes: number): void {
  while (sim.world.minutes < minutes) play(seats, sim, wait(sim, 0.1));
}
const strips = (): string[] =>
  root.querySelectorAll('.lpl-tram-strip').map((node) => plain(node.textContent));

describe('chacun sait où est l’autre', () => {
  it('au départ avec un seul à bord: dit à celui du quai et à celui du bord, avec l’heure du retour', () => {
    const sim = inTown(content, h(10, 5));
    const seats = screens(sim);
    atDoor(sim, 1, 1);
    wait(sim, 0.1);
    play(seats, sim, act(sim, 1, { type: 'act' }));
    expect(seats[0].notices).toEqual(['Zoé est dans la rame']);
    expect(seats[1].notices).toEqual(['Ticket payé à bord, poinçonné : 0,50 €']);
    expect(strips()[1]).toContain('Ada n’est pas à bord : la rame part à l’heure, sans attendre');
    run(seats, sim, h(10, 13));
    expect(seats[0].notices.at(-1)).toBe('Zoé est partie en tram, de retour à 10 h 52');
    expect(seats[1].notices.at(-1)).toBe('Ada est restée à quai');
    expect(strips()[1]).toContain('Ada n’est pas à bord. Tu descends à 10 h 52');
  });

  it('chez l’invité, le prix se dit même quand l’état du trajet arrive après l’événement', () => {
    const sim = inTown(content, h(10, 5));
    const [{ screen }] = screens(sim);
    screen.onEvent({ type: 'tram_boarded', player: 0, line: 'ceinture', stop: 'gare' }, 0, 0);
    const notice = screen.onEvent({ type: 'tram_punched', player: 0, paid: 'cash' }, 0, 0);
    expect(plain(notice?.text ?? '')).toBe('Ticket payé à bord, poinçonné : 0,50 €');
  });

  it('à deux dans la même rame: personne n’est « parti » ni « resté »', () => {
    const sim = inTown(content, h(10, 5));
    const seats = screens(sim);
    for (const p of [0, 1] as const) {
      atDoor(sim, p, p);
      wait(sim, 0.1);
      play(seats, sim, act(sim, p, { type: 'act' }));
    }
    expect(strips()[0]).toContain('Zoé est à bord');
    run(seats, sim, h(10, 14));
    for (const { notices } of seats)
      expect(notices.filter((n) => /est (parti|resté)/.test(n))).toEqual([]);
  });

  it('l’autre dans la rame suivante: « dans une autre rame », jamais « pas à bord »', () => {
    const sim = inTown(content, h(10, 5));
    const seats = screens(sim);
    atDoor(sim, 0);
    wait(sim, 0.1);
    play(seats, sim, act(sim, 0, { type: 'act' }));
    run(seats, sim, h(10, 14));
    expect(strips()[0]).toContain('Zoé n’est pas à bord. Tu descends à 10 h 52');
    // Celle de 10 h 24, dès qu'elle est à quai.
    atDoor(sim, 1);
    const rides = (): readonly unknown[] =>
      (sim.world.places[HAUTEFONTE]?.tramway?.rides ?? []).map((ride) => ride?.departure);
    while (rides()[1] === undefined && sim.world.minutes < h(10, 24))
      play(seats, sim, act(sim, 1, { type: 'act' }));
    expect(rides()).toEqual([h(10, 12), h(10, 24)]);
    run(seats, sim, h(10, 26));
    expect(strips()).toHaveLength(2);
    for (const [i, nom] of ['Zoé', 'Ada'].entries()) {
      expect(strips()[i]).toContain(`${nom} est dans une autre rame`);
      expect(strips()[i]).not.toContain('pas à bord');
    }
  });

  it('l’un arrive au terminus, l’autre y monte: la même rame, pas « une autre »', () => {
    const sim = inTown(content, h(9, 20));
    const seats = screens(sim);
    atDoor(sim, 0);
    wait(sim, 0.1);
    play(seats, sim, act(sim, 0, { type: 'act' }));
    run(seats, sim, h(10, 4.6));
    atDoor(sim, 1, 1);
    wait(sim, 0.1);
    play(seats, sim, act(sim, 1, { type: 'act' }));
    const rides = sim.world.places[HAUTEFONTE]?.tramway?.rides;
    expect(rides?.map((ride) => ride?.departure)).toEqual([h(9, 24), h(10, 12)]);
    expect(strips()).toHaveLength(2);
    for (const strip of strips()) {
      expect(strip).not.toBe('');
      expect(strip).not.toContain('une autre rame');
    }
  });

  /** Le joueur 1 au palier du cinquième, le joueur 0 en tram depuis un quart d'heure de jeu. */
  function alone(minutes: number, content: Content): { sim: Sim; seats: readonly [Seat, Seat] } {
    const sim = inTown(content, minutes);
    const at = content.places[HAUTEFONTE]?.map.points['palier-cinquieme'];
    if (at === undefined) throw new Error('palier');
    remember(contextOf(sim), 'hautefonte.acte1.escalier', 'ouvert', 'duo');
    atStep(sim, 'escalier', ['visas']);
    atDoor(sim, 0);
    wait(sim, 0.1);
    act(sim, 0, { type: 'act' });
    until(sim, minutes + 15);
    const seats = screens(sim);
    expect(seats[1].screen.frame(sim.world, 1, false)).toBeNull();
    put(sim, 1, at.x, at.y, 0);
    return { sim, seats };
  }

  it('seul au palier pendant que l’autre roule: on lui dit une fois ce que la scène attend (RA01)', () => {
    const { sim, seats } = alone(h(10, 5), content);
    const notice = seats[1].screen.frame(sim.world, 1, false);
    expect(plain(notice?.text() ?? '')).toBe(
      'L’histoire attend Ada pour continuer ici : son tram arrive à 10 h 52',
    );
    expect(seats[1].screen.frame(sim.world, 1, false)).toBeNull();
    // Et à celui qui roule, une fois aussi: on l'attend (T1).
    expect(plain(seats[0].screen.frame(sim.world, 0, false)?.text() ?? '')).toBe(
      'Zoé t’attend pour continuer l’histoire. Tu descends à 10 h 52',
    );
    expect(seats[0].screen.frame(sim.world, 0, false)).toBeNull();
    // Il attendait son tour, et la scène a été vue: il ne paraît plus (RD02).
    remember(contextOf(sim), 'scenes.hautefonte.onze-portes', sim.world.common.day, 'duo');
    expect(notice?.text()).toBe('');
  });

  it('une scène à deux sur place: on dit qu’il doit te rejoindre, l’heure du tram n’est qu’un repère (AF01)', () => {
    const { sim, seats } = alone(h(10, 5), content);
    const at = content.places[HAUTEFONTE]?.map.points['salle-brasserie'];
    if (at === undefined) throw new Error('salle');
    remember(contextOf(sim), 'hautefonte.acte1.visa-brasserie', 'ouvert', 'duo');
    remember(contextOf(sim), 'hautefonte.acte1.leonce-variante', 'demande', 'duo');
    atStep(sim, 'visa-brasserie', ['visas']);
    put(sim, 1, at.x, at.y, 0);
    expect(plain(seats[1].screen.frame(sim.world, 1, false)?.text() ?? '')).toBe(
      'L’histoire continue ici à deux : Ada doit te rejoindre, son tram arrive à 10 h 52',
    );
    // Et c'est vrai: descendu, l'autre est sur le quai, rien ne commence; arrivé dans la salle, si.
    until(sim, h(10, 54));
    expect(sim.world.places[HAUTEFONTE]?.tramway?.rides[0]).toBeNull();
    wait(sim, 2);
    expect(sim.world.common.story?.scene ?? null).toBeNull();
    put(sim, 0, at.x - 2, at.y, 0);
    wait(sim, 1.2);
    expect(sim.world.common.story?.scene?.id).toBe('leonce-sans-vous');
  });

  it('« Onze portes » dans le jeu: un moment à deux, sans lequel Zoé peut continuer (GC01)', () => {
    const { sim, seats } = alone(h(10, 5), real);
    expect(plain(seats[1].screen.frame(sim.world, 1, false)?.text() ?? '')).toBe(
      'Un moment à deux vous attend ici quand Ada sera là. Tu peux continuer sans elle',
    );
    expect(plain(seats[0].screen.frame(sim.world, 0, false)?.text() ?? '')).toBe(
      'Zoé t’attend pour un moment à deux. Tu descends à 10 h 52',
    );
    // Et c'est vrai: Corbière vu seule, l'étape passe; la scène n'est pas perdue.
    remember(contextOf(sim), 'hautefonte.acte1.corbiere-visite', 'fait', 'duo');
    wait(sim, 1);
    expect(sim.world.progress.quests[QUEST]?.passed).toContain('escalier');
    expect(sceneKept({ content: real, world: sim.world }, 1)).toMatchObject({
      scene: 'onze-portes-apres',
      needed: false,
    });
    until(sim, h(10, 54));
    wait(sim, 2);
    expect(sim.world.common.story?.scene ?? null).toBeNull();
    const at = real.places[HAUTEFONTE]?.map.points['palier-cinquieme'];
    if (at === undefined) throw new Error('palier');
    put(sim, 0, at.x + 2, at.y, 0);
    wait(sim, 1.2);
    expect(sim.world.common.story?.scene?.id).toBe('onze-portes-apres');
  });

  it('un moment à deux, le siège fermé à l’heure du retour: chacun lit ce que dit la porte (GV05)', () => {
    const { sim, seats } = alone(h(17, 29), real);
    expect(plain(seats[1].screen.frame(sim.world, 1, false)?.text() ?? '')).toMatch(
      /^Un moment à deux vous attend ici quand Ada sera là\. Le siège ouvre de 8 h 30/,
    );
    expect(plain(seats[0].screen.frame(sim.world, 0, false)?.text() ?? '')).toMatch(
      /^Zoé t’attend pour un moment à deux\. Le siège ouvre de 8 h 30/,
    );
  });

  it('celui qui attend va et vient d’une scène à l’autre: le voyageur n’est prévenu qu’une fois (GV06)', () => {
    const { sim, seats } = alone(h(10, 5), real);
    remember(contextOf(sim), 'hautefonte.acte1.escalier', 'fait', 'duo');
    atStep(sim, 'visa-brasserie', ['visas', 'escalier']);
    const points = real.places[HAUTEFONTE]?.map.points ?? {};
    const told: string[][] = [[], []];
    const kept: (string | undefined)[] = [];
    for (const name of [
      'palier-cinquieme',
      'corbiere-511',
      'arret-gare',
      'palier-cinquieme',
      'corbiere-511',
    ]) {
      const at = points[name];
      if (at === undefined) throw new Error(name);
      put(sim, 1, at.x, at.y, 0);
      kept.push(sceneKept({ content: real, world: sim.world }, 1)?.scene);
      for (const p of [0, 1] as const) {
        const notice = seats[p].screen.frame(sim.world, p, false);
        if (notice !== null) told[p]?.push(plain(notice.text()));
      }
    }
    expect(kept).toEqual([
      'onze-portes-apres',
      'le-the-de-corbiere',
      undefined,
      'onze-portes-apres',
      'le-the-de-corbiere',
    ]);
    expect(told[0]).toEqual(['Zoé t’attend pour un moment à deux. Tu descends à 10 h 52']);
    // Lui, une fois par endroit: ce n'est pas la même scène.
    expect(told[1]).toHaveLength(2);
  });

  it('l’autre au noir: on dit qu’il attend son écran, on ne le presse pas (GC07)', () => {
    const sim = inTown(content, h(10, 5));
    const seats = screens(sim);
    for (const p of [0, 1] as const) {
      atDoor(sim, p, p);
      wait(sim, 0.1);
      play(seats, sim, act(sim, p, { type: 'act' }));
    }
    run(seats, sim, h(10, 14));
    act(sim, 1, { type: 'picture', ready: false });
    // Le noir d'un lot illisible dure plus que le plafond des scènes.
    run(seats, sim, h(10, 24));
    play(seats, sim, act(sim, 0, { type: 'act' }));
    expect(strips()[0]).toContain('Zoé attend que son écran revienne');
    expect(strips()[0]).not.toContain('appuyer aussi');
    act(sim, 1, { type: 'picture', ready: true });
    play(seats, sim, wait(sim, 0.1));
    expect(strips()[0]).toContain('Zoé n’a plus qu’à appuyer aussi');
  });

  it('la rame de l’autre roule, trop près de son arrêt: on ne dit pas qu’elle ne roule pas (T1)', () => {
    const sim = inTown(content, h(10, 5));
    const look = { content, world: sim.world };
    atDoor(sim, 1);
    wait(sim, 0.1);
    act(sim, 1, { type: 'act' });
    expect(hurryNeed(look, 1)).toBe('roll');
    // Le joueur 0 prend la suivante, et y veut faire filer l'heure pendant que la première arrive.
    until(sim, h(10, 20));
    const seats = screens(sim);
    atDoor(sim, 0);
    while (rideOf(sim.world.places[HAUTEFONTE], 0) === null && sim.world.minutes < h(10, 24)) {
      act(sim, 0, { type: 'act' });
      wait(sim, 0.6);
    }
    // Toutes deux entre deux arrêts.
    until(sim, h(10, 35));
    play(seats, sim, act(sim, 0, { type: 'act' }));
    expect(strips()[0]).toContain('Zoé n’a plus qu’à appuyer aussi');
    while (hurryNeed(look, 1) === 'press') play(seats, sim, wait(sim, 0.1));
    expect(rideNow(look, 1)?.view.phase).toBe('rolling');
    expect(hurryNeed(look, 1)).toBe('near');
    expect(strips()[0]).toContain('Zoé est trop près de son arrêt pour appuyer');
    expect(strips()[0]).not.toContain('quand sa rame roulera');
  });

  it('l’heure dite est celle où la scène commence: dès que l’autre descend (RC06)', () => {
    const { sim, seats } = alone(h(10, 5), content);
    const told = /à (\d+) h (\d+)$/.exec(
      plain(seats[1].screen.frame(sim.world, 1, false)?.text() ?? ''),
    );
    const at = h(Number(told?.[1]), Number(told?.[2]));
    let start = Number.NaN;
    while (Number.isNaN(start) && sim.world.minutes < at + 3) {
      expect(sim.world.common.story?.scene ?? null).toBeNull();
      // Il descend dès que les portes le laissent passer.
      if (sim.world.minutes > at) act(sim, 0, { type: 'act' });
      wait(sim, 0.3);
      if (sim.world.common.story?.scene?.id === 'onze-portes') start = sim.world.minutes;
    }
    expect(start).toBeGreaterThanOrEqual(at);
    expect(start - at).toBeLessThan(1.5);
  });

  it('la scène déjà commencée: aucun avis (RD02)', () => {
    const { sim, seats } = alone(h(10, 5), content);
    const { story } = sim.world.common;
    if (story === undefined) throw new Error('histoire');
    story.scene = {
      id: 'onze-portes',
      place: HAUTEFONTE,
      beat: 1,
      since: sim.world.tick,
      roleA: 1,
      read: [false, false],
      parts: [false, false],
      camera: null,
      fade: 'clear',
    };
    expect(seats[1].screen.frame(sim.world, 1, false)).toBeNull();
  });

  it('là où une scène l’attend, on ne l’envoie pas sous l’abri (RC05, RD04)', () => {
    const { sim, seats } = alone(h(10, 5), content);
    const said = (): string =>
      plain(seats[1].screen.onEvent({ type: 'tram_hurry', player: 0, on: true }, 1, 0)?.text ?? '');
    // Une seule consigne, et l'histoire n'est pas perdue pour autant.
    expect(said()).toBe(
      'Ada veut faire filer l’heure : il ne manque que toi, sous l’abri du tram. L’histoire d’ici t’attendra',
    );
    putByStop(sim, 1, 4, 4, 0);
    expect(said()).toBe('Ada veut faire filer l’heure : il ne manque que toi, sous l’abri du tram');
  });

  it('le siège fermé à l’heure du retour: pas d’heure, mais ce que dit sa porte (RD03)', () => {
    const { sim, seats } = alone(h(17, 29), content);
    const text = plain(seats[1].screen.frame(sim.world, 1, false)?.text() ?? '');
    expect(text).toMatch(/^L’histoire attend Ada pour continuer ici\. Le siège ouvre de 8 h 30/);
  });

  it('en vue de l’arrêt, « faire filer l’heure » ne se propose plus, et l’appui ne promet rien (RC07)', () => {
    const sim = inTown(content, h(10, 5));
    const seats = screens(sim);
    atDoor(sim, 0);
    wait(sim, 0.1);
    act(sim, 0, { type: 'act' });
    const bar = (): string => {
      seats[0].screen.frame(sim.world, 0, false);
      return strips()[0] ?? '';
    };
    until(sim, h(10, 45));
    expect(bar()).toContain('faire filer l’heure');
    until(sim, h(10, 50));
    expect(bar()).toContain('Prochain arrêt');
    expect(bar()).not.toContain('filer');
    expect(act(sim, 0, { type: 'act' }).map((e) => e.type)).not.toContain('tram_hurry');
    expect(bar()).not.toContain('filer');
  });

  it('après minuit, le coup d’œil dit que le service est fini et quand il reprend', () => {
    const sim = inTown(content, h(23, 58));
    const hud = createAgendaHud(root as unknown as HTMLElement, content);
    sim.world.minutes = 30;
    atDoor(sim, 0);
    hud.frame(1000, sim.world, false, true, 0);
    expect(plain(root.textContent)).toContain('service fini, reprise à 6 h');
    hud.dispose();
  });

  it('un lot d’écran qui ne se lit pas se redemande, et finit par s’afficher', async () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    const sim = inTown(content, h(10, 5));
    let asked = 0;
    const made = vi.fn(() => ({ frame: vi.fn(), dispose: vi.fn() }) as never);
    const late = createTramScreenOnDemand({ content } as never, () => {
      asked += 1;
      return asked === 1
        ? Promise.reject(new Error('lot illisible'))
        : Promise.resolve({ createTramScreen: made });
    });
    const frame = async (at: number): Promise<void> => {
      clock.mockReturnValue(at);
      late.frame(sim.world, 0, false);
      await Promise.resolve();
      await new Promise((done) => setTimeout(done, 0));
    };
    await frame(0);
    await frame(1000);
    expect(asked).toBe(1);
    await frame(6000);
    expect(asked).toBe(2);
    expect(made).toHaveBeenCalledOnce();
    clock.mockRestore();
  });

  it('« faire filer l’heure »: celui du quai apprend quoi faire, et l’annulation a un nom', () => {
    const sim = inTown(content, h(10, 5));
    const seats = screens(sim);
    atDoor(sim, 0);
    wait(sim, 0.1);
    play(seats, sim, act(sim, 0, { type: 'act' }));
    run(seats, sim, h(10, 14));
    play(seats, sim, act(sim, 0, { type: 'act' }));
    expect(seats[1].notices.at(-1)).toBe(
      'Ada veut faire filer l’heure : il ne manque que toi, sous l’abri du tram',
    );
    const mine = strips()[0] ?? '';
    expect(mine).toContain('ne plus faire filer l’heure');
    expect(mine).toContain('Zoé n’a plus qu’à attendre sous l’abri du tram');
  });

  it('le même vœu lu sur les deux écrans au même instant: chacun dit ce qu’il manque (AF02, AF03)', () => {
    const sim = inTown(content, h(10, 5));
    const seats = screens(sim);
    for (const p of [0, 1] as const) {
      atDoor(sim, p, p);
      wait(sim, 0.1);
      play(seats, sim, act(sim, p, { type: 'act' }));
    }
    run(seats, sim, h(10, 14));
    play(seats, sim, act(sim, 0, { type: 'act' }));
    expect(strips()[0]).toContain('Zoé n’a plus qu’à appuyer aussi');
    expect(strips()[1]).toContain('Ada veut faire filer l’heure : il ne manque que ton appui');
    // L'autre appuie: les deux le savent.
    wait(sim, 0.6);
    play(seats, sim, act(sim, 1, { type: 'act' }));
    for (const strip of strips()) expect(strip).toContain('L’heure file');
    // L'un est descendu, devant une scène: ce que lit l'un répond encore à ce que lit l'autre.
    const { sim: apart, seats: both } = alone(h(10, 5), content);
    until(apart, h(10, 24));
    play(both, apart, act(apart, 0, { type: 'act' }));
    expect(plain(root.querySelectorAll('.lpl-tram-strip').at(-2)?.textContent ?? '')).toContain(
      'Zoé n’a plus qu’à attendre sous l’abri du tram',
    );
    expect(both[1].notices.at(-1)).toMatch(/il ne manque que toi, sous l’abri du tram/);
  });

  it('au coup d’œil, chacun lit le tram de SON arrêt', async () => {
    const two = await tramContent((files) => {
      const port = files[`lieux/${HAUTEFONTE}/tramway/port.json`];
      const gare = files[`lieux/${HAUTEFONTE}/tramway/gare.json`] as {
        platform: { quays: { line: string }[] };
      };
      const quays = gare.platform.quays.filter((q) => q.line === 'ceinture');
      Object.assign(port ?? {}, {
        closed: null,
        platform: { point: 'horloge-tour', boards: [], shelter: null, quays },
      });
    });
    const sim = inTown(two, h(10, 5));
    const tower = two.places[HAUTEFONTE]?.map.points['horloge-tour'];
    if (tower === undefined) throw new Error('tour');
    atDoor(sim, 0);
    put(sim, 1, tower.x, tower.y, 0);
    const read = (me: PlayerIndex): string => {
      const hud = createAgendaHud(root as unknown as HTMLElement, two);
      hud.frame(1000, sim.world, false, true, me);
      const text = plain(root.textContent);
      hud.dispose();
      return text;
    };
    expect(read(0)).toContain('10 h 12');
    expect(read(1)).not.toContain('10 h 12');
    expect(read(1)).toContain('10 h 10');
  });
});

describe('avant de monter', () => {
  const bubble = (sim: Sim, me: PlayerIndex): string => {
    const [{ screen }] = screens(sim);
    const aim = aimOf(sim, me);
    return plain(screen.verb(aim?.id ?? '', aim?.refusal ?? null, sim.world, me) ?? '');
  };

  it('la bulle dit la ligne, où elle va et le prix; un ticket en poche le remplace', () => {
    const sim = inTown(content, h(10, 5));
    atDoor(sim, 0);
    wait(sim, 0.1);
    expect(bubble(sim, 0)).toBe(
      'Monter, la Ceinture : tour de la ville, 40 min de jeu, retour ici à 10 h 52 (0,50 €)',
    );
    sim.world.players[0].toolbar[0] = { item: 'ticket-de-tramway', count: 1 };
    expect(bubble(sim, 0)).toContain('(1 ticket)');
    remember(contextOf(sim), 'hautefonte.acte1.visas-complets', 'fait', 'duo');
    expect(bubble(sim, 0)).toContain('(gratuit)');
  });

  it('un quartier ouvert: la bulle redit où elle va, le panneau n’annonce plus de promenade', async () => {
    const two = await tramContent((files) => {
      const gare = files[`lieux/${HAUTEFONTE}/tramway/gare.json`] as {
        platform: { quays: { line: string }[] };
      };
      const quays = gare.platform.quays.filter((q) => q.line === 'ceinture');
      Object.assign(files[`lieux/${HAUTEFONTE}/tramway/port.json`] ?? {}, {
        closed: null,
        platform: { point: 'horloge-tour', boards: [], shelter: null, quays },
      });
    });
    const sim = inTown(two, h(10, 5));
    atDoor(sim, 0);
    wait(sim, 0.1);
    const screen = createTramScreen({
      root: root as unknown as HTMLElement,
      content: two,
      keyLabel: (code) => code,
      openGuardMs: 0,
      nameOf: (player) => NAMES[player],
      world: () => sim.world,
    });
    const aim = aimOf(sim, 0);
    expect(plain(screen.verb(aim?.id ?? '', aim?.refusal ?? null, sim.world, 0) ?? '')).toBe(
      'Monter, la Ceinture vers Port, Arcades, Hauteurs (0,50 €)',
    );
    screen.onEvent({ type: 'tram_board_read', player: 0, stop: 'gare' }, 0, 0);
    screen.frame(sim.world, 0, false);
    const text = plain(root.querySelector('.lpl-tram-card')?.textContent ?? '');
    expect(text).not.toContain('Promenade');
    expect(text).toContain('On ne descend encore qu’à l’arrêt « Port », « Gare »');
    screen.dispose();
  });

  it('le panneau: le prix, où l’on descend; ligne fermée: la phrase de sa fiche, jamais « réservée »', () => {
    const read = (open: boolean): string => {
      const sim = inTown(content, h(10, 5), open);
      const [{ screen }] = screens(sim);
      screen.onEvent({ type: 'tram_board_read', player: 0, stop: 'gare' }, 0, 0);
      screen.frame(sim.world, 0, false);
      const text = plain(root.querySelector('.lpl-tram-card')?.textContent ?? '');
      screen.dispose();
      return text;
    };
    expect(read(true)).toContain('Ticket : 0,50 €, au kiosque ou à bord');
    expect(read(true)).toContain('on ne descend encore qu’à l’arrêt « Gare »');
    // Avant de payer, on sait que c'est une promenade, et combien elle dure.
    expect(read(true)).toContain(
      'Promenade de 40 minutes de jeu (départ 10 h 12, retour ici 10 h 52)',
    );
    const shut = read(false);
    expect(shut).toContain('Demande d’abord ton chemin au kiosque de la place.');
    expect(shut).not.toContain('(réservée)');
  });

  it('le panneau des tarifs de la maison des Tramways se lit, comme celui de l’arrêt', () => {
    const sim = inTown(content, h(10, 5));
    const board = content.places[HAUTEFONTE]?.map.objects.find(
      (o) => o.id === 'ville-tramways-tarifs',
    );
    if (board === undefined) throw new Error('panneau des tarifs');
    const seen = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].some(([dx = 0, dy = 0]) => {
      put(sim, 0, board.x + dx * 1.1, board.y + dy * 1.1, Math.atan2(-dy, -dx));
      wait(sim, 0.1);
      return aimOf(sim, 0)?.id === board.id && aimOf(sim, 0)?.verb === 'Lire l’horaire';
    });
    expect(seen).toBe(true);
    expect(act(sim, 0, { type: 'act' })).toContainEqual({
      type: 'tram_board_read',
      player: 0,
      stop: 'gare',
    });
  });

  it('un refus long reste le temps de se lire; un court passe vite', () => {
    const closed = content.time.trams[HAUTEFONTE]?.lines.ceinture?.closed ?? '';
    expect(refusalTime(closed.length)).toBeGreaterThan(6000);
    expect(refusalTime('Pile pleine'.length)).toBe(UI_TUNING.refusalMs);
  });

  it('la typographie: espace insécable aux deux-points, apostrophe courbe, heures entières', () => {
    expect(bound("Départ: l'heure est 10 h 12")).toBe(
      'Départ\u00a0: l’heure est 10\u00a0h\u00a012',
    );
    expect(bound('Ticket\u00a0: 1')).toBe('Ticket\u00a0: 1');
  });
});

describe('vu par la vitre', () => {
  /** Rien de ce que l'un voit par la vitre, à bord, ne s'annonce à l'autre, resté en ville. */
  const quiet = ([, ashore]: readonly [Seat, Seat]): void => {
    expect(ashore.notices.filter((n) => /vitre|Compagnie/.test(n))).toEqual([]);
  };
  /** Le tour jusqu'aux Hauteurs, avant le dernier détail: joué une fois, puis repris de sa sauvegarde. */
  let tour: Sim | null = null;
  const toHauteurs = (): Sim => {
    if (tour !== null) return tour;
    const sim = inTown(content, h(10, 5));
    const seats = screens(sim);
    for (const stop of ['port', 'arcades', 'hauteurs'])
      remember(contextOf(sim), `tram.vu.${stop}.j0`, 'fait', 0);
    atDoor(sim, 0);
    wait(sim, 0.1);
    play(seats, sim, act(sim, 0, { type: 'act' }));
    run(seats, sim, h(10, 40));
    quiet(seats);
    tour = sim;
    return sim;
  };
  /** Le cadeau du dernier détail, avec tant de places libres pour les tickets. */
  const gift = (room: number): { notices: readonly string[]; money: number; tickets: number } => {
    const sim = resumed(toHauteurs());
    const seats = screens(sim);
    const me = sim.world.players[0];
    const slots = [me.toolbar, me.bag?.slots ?? []];
    for (const list of slots) list.forEach((_, i) => (list[i] = { item: 'filet', count: 1 }));
    const pile = content.items['ticket-de-tramway']?.stack ?? 1;
    if (room > 0) me.toolbar[0] = { item: 'ticket-de-tramway', count: pile - room };
    const before = me.money;
    run(seats, sim, h(10, 53));
    quiet(seats);
    const tickets = me.toolbar[0]?.item === 'ticket-de-tramway' ? me.toolbar[0].count : 0;
    return {
      notices: seats[0].notices,
      money: me.money - before,
      tickets: room > 0 ? tickets - (pile - room) : 0,
    };
  };

  it('chaque détail noté se compte, chez celui qui l’a vu', () => {
    expect(gift(2).notices).toContain(
      'Vu par la vitre : 4 sur 4, noté au carnet (Carte, l’Indicateur)',
    );
  });

  it('le cadeau dit ce qui a été donné: des tickets, un ticket et des pièces, ou des pièces', () => {
    const said = (one: ReturnType<typeof gift>): string =>
      one.notices.find((n) => n.includes('Compagnie')) ?? '';
    const both = gift(2);
    expect([both.tickets, both.money]).toEqual([2, 0]);
    expect(said(both)).toMatch(/t’offre deux tickets\.$/);
    const half = gift(1);
    expect([half.tickets, half.money]).toEqual([1, 50]);
    expect(said(half)).toMatch(/t’offre un ticket, et 0,50 € en pièces : ton sac est plein\.$/);
    const none = gift(0);
    expect([none.tickets, none.money]).toEqual([0, 100]);
    expect(said(none)).toMatch(/t’offre 1,00 € en pièces : /);
    expect(said(none)).not.toContain('deux tickets');
  });
});

describe('les portes', () => {
  it('au terminus et avant le départ, on dit où elles en sont au lieu de proposer de descendre', () => {
    const sim = inTown(content, h(10, 5));
    const seats = screens(sim);
    atDoor(sim, 0);
    wait(sim, 0.1);
    act(sim, 0, { type: 'act' });
    seats[0].screen.frame(sim.world, 0, false);
    expect(strips()[0]).toContain('descendre');
    until(sim, h(10, 11.7));
    seats[0].screen.frame(sim.world, 0, false);
    expect(strips()[0]).toContain('Les portes se ferment');
    until(sim, h(10, 52.1));
    seats[0].screen.frame(sim.world, 0, false);
    expect(strips()[0]).toContain('Les portes s’ouvrent');
  });
});

describe('au lecteur d’écran', () => {
  it('l’arrêt quand il change, puis chaque réplique avec qui parle, une seule fois; jamais tout le bandeau', () => {
    const sim = inTown(content, h(10, 5));
    const { screen } = screens(sim)[0];
    const zone = (name: string): FakeElement => {
      // Deux écrans sur la même page: celui du joueur 0 est le premier.
      const found = root.querySelector(`.${name}`);
      if (found === null) throw new Error(name);
      return found;
    };
    const strip = zone('lpl-tram-strip');
    atDoor(sim, 0);
    wait(sim, 0.1);
    act(sim, 0, { type: 'act' });
    const stops: string[] = [];
    const lines: string[] = [];
    const hear = (heard: string[], name: string): void => {
      const text = plain(zone(name).textContent);
      if (text !== '' && text !== heard.at(-1)) heard.push(text);
    };
    while (sim.world.minutes < h(10, 53)) {
      wait(sim, 0.2);
      screen.frame(sim.world, 0, false);
      hear(stops, 'tram-arret-dit');
      hear(lines, 'tram-replique-dite');
    }
    expect(stops).toEqual([
      'Départ à 10 h 12 : Gare',
      'Prochain arrêt : Port, à 10 h 22',
      'Prochain arrêt : Arcades, à 10 h 32',
      'Prochain arrêt : Hauteurs, à 10 h 42',
      'Prochain arrêt : Gare, à 10 h 52',
    ]);
    expect(lines.length).toBeGreaterThan(6);
    for (const line of lines) expect(line).toMatch(/^[^:]+ : \S/);
    expect(strip.getAttribute('role')).toBeNull();
    expect(strip.getAttribute('aria-live')).toBeNull();
    expect(strip.querySelector('[aria-live]')).toBeNull();
    // Descendu: plus rien à redire.
    act(sim, 0, { type: 'act' });
    wait(sim, 0.2);
    screen.frame(sim.world, 0, false);
    expect(zone('tram-arret-dit').textContent).toBe('');
    expect(zone('tram-replique-dite').textContent).toBe('');
  });

  /** Monte à 10 h 05 et relève, à chaque image, chaque texte nouveau de la zone de la touche. */
  function listen(): {
    readonly sim: Sim;
    readonly heard: string[];
    readonly play: (minutes: number) => void;
    readonly press: () => void;
    readonly frame: () => void;
  } {
    const sim = inTown(content, h(10, 5));
    const { screen } = screens(sim)[0];
    const heard: string[] = [];
    let last = '';
    const frame = (): void => {
      screen.frame(sim.world, 0, false);
      const text = plain(root.querySelector('.tram-touche-dite')?.textContent ?? '');
      if (text !== last) heard.push(text);
      last = text;
    };
    const relay = (events: Sim['events']): void => {
      for (const event of events) screen.onEvent(event, 0, 0);
    };
    const play = (minutes: number): void => {
      while (sim.world.minutes < minutes) {
        relay(wait(sim, 0.1));
        frame();
      }
    };
    const press = (): void => {
      relay(act(sim, 0, { type: 'act' }));
      frame();
    };
    atDoor(sim, 0);
    wait(sim, 0.1);
    press();
    return { sim, heard, play, press, frame };
  }

  it('la touche et ce qu’elle fait, les portes, et l’autre resté à quai (RE02, RE03)', () => {
    const { heard, play } = listen();
    // Le vrai libellé de la touche (`keyLabel`), pas un mot écrit d'avance.
    expect(heard).toEqual([
      'Space : descendre. Zoé n’est pas à bord : la rame part à l’heure, sans attendre',
    ]);
    play(h(10, 11.8));
    expect(heard[1]).toBe('Les portes se ferment');
    play(h(10, 14));
    expect(heard[2]).toBe('Space : faire filer l’heure');
    expect(heard).toHaveLength(3);
  });

  it('faire filer l’heure: la réponse à l’appui, l’autre qu’on attend, et le vœu retombé (RE04)', () => {
    const { heard, play, press, sim } = listen();
    play(h(10, 14));
    heard.length = 0;
    press();
    expect(heard).toEqual([
      'Space : ne plus faire filer l’heure. Zoé n’a plus qu’à attendre sous l’abri du tram',
    ]);
    // Un second appui trop proche ne compterait pas.
    play(h(10, 14.5));
    press();
    expect(heard.at(-1)).toBe('Space : faire filer l’heure');
    // Vers la Gare, le vœu resté seul retombe en vue de l'arrêt: l'heure n'a jamais filé (AF04).
    play(h(10, 43));
    press();
    heard.length = 0;
    play(h(10, 50));
    expect(sim.world.places[HAUTEFONTE]?.tramway?.rides[0]?.hurry).toBe(false);
    expect(heard).toEqual(['Trop près de l’arrêt pour faire filer l’heure']);
  });

  it('l’heure a vraiment filé, puis reprend son allure en vue de l’arrêt', () => {
    const { heard, play, press, sim } = listen();
    play(h(10, 14));
    press();
    // L'autre va s'asseoir sous l'abri.
    const bench = content.places[HAUTEFONTE]?.map.objects.find((o) => o.id === 'ville-abri-arret');
    const objects = sim.world.places[HAUTEFONTE]?.objects;
    if (bench === undefined || objects === undefined) throw new Error('abri');
    put(sim, 1, bench.x, bench.y, 0);
    objects[bench.id] = { ...objects[bench.id], wait: [null, h(10, 52)] };
    heard.length = 0;
    play(h(10, 18.8));
    expect(heard).toEqual(['L’heure file', 'L’heure a repris son allure']);
  });

  it('où est l’autre se dit une fois, pas à chaque tronçon ni dans deux zones (AF06)', () => {
    const { heard, play } = listen();
    play(h(10, 51.9));
    expect(heard.filter((text) => text.includes('Zoé'))).toHaveLength(1);
    for (const name of ['tram-arret-dit', 'tram-replique-dite'])
      expect(root.querySelector(`.${name}`)?.textContent).not.toContain('Zoé');
  });

  it('au terminus: les portes, la touche, puis la descente d’office (RE06)', () => {
    const { heard, play, sim } = listen();
    play(h(10, 51.5));
    heard.length = 0;
    play(h(10, 54));
    expect(sim.world.places[HAUTEFONTE]?.tramway?.rides[0]).toBeNull();
    const said = heard.map((text) => text.replace(/\. Zoé.*$/, ''));
    expect(said).toEqual([
      'Les portes s’ouvrent',
      'Space : descendre',
      'Tu es sur le quai, arrêt « Gare »',
    ]);
    // Cinq minutes plus tard, la page ne le dit plus à qui la parcourt.
    play(h(11, 0));
    expect(heard.at(-1)).toBe('');
  });

  it('on roule sans rien toucher: aucun flot, trois annonces de touche au plus par tronçon', () => {
    const { heard, play } = listen();
    play(h(10, 14));
    for (const end of [h(10, 19), h(10, 29), h(10, 39), h(10, 51.9)]) {
      heard.length = 0;
      play(end);
      expect(heard.length, `jusqu’à ${String(end)}`).toBeLessThanOrEqual(3);
      expect(new Set(heard).size, 'rien ne se redit').toBe(heard.length);
    }
  });

  it('le panneau d’arrêt prend le focus et dit son nom; l’heure y avance sans le refaire (RE08)', () => {
    const sim = inTown(content, h(10, 5));
    const { screen } = screens(sim)[0];
    screen.onEvent({ type: 'tram_board_read', player: 0, stop: 'gare' }, 0, 0);
    screen.frame(sim.world, 0, false);
    const card = root.querySelector('.lpl-tram-card');
    if (card === null) throw new Error('panneau');
    expect(document.activeElement).toBe(card);
    expect(card.getAttribute('role')).toBe('dialog');
    expect(card.getAttribute('aria-label')).toContain('Gare');
    const table = card.querySelector('.lpl-tram-table');
    sim.world.minutes = h(10, 8);
    screen.frame(sim.world, 0, false);
    expect(root.querySelector('.lpl-tram-card')).toBe(card);
    expect(card.querySelector('.lpl-tram-table')).toBe(table);
    expect(plain(card.querySelector('time')?.textContent ?? '')).toBe('10 h 08');
    // Un départ passe: le tableau seul se refait, le focus ne bouge pas.
    sim.world.minutes = h(10, 13);
    screen.frame(sim.world, 0, false);
    expect(root.querySelector('.lpl-tram-card')).toBe(card);
    expect(card.querySelector('.lpl-tram-table')).not.toBe(table);
    expect(document.activeElement).toBe(card);
  });
});
