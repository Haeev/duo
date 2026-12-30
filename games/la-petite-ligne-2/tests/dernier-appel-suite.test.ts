// Le dernier appel, suite (revue du lot A, AM01 à AM06, AN01 à AN08): l'invité le reçoit, il demande
// à chacun ce qu'il peut faire, il ne s'efface pas sans avoir été lu, et les habitants l'attendent.
import * as v from 'valibot';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { WorldState } from '../src/etat/monde';
import * as screens from '../src/interface/histoire/ecrans';
import { missedText } from '../src/interface/histoire/manquee';
import { sceneCardModel } from '../src/interface/histoire/modele';
import { HISTOIRE_SETTINGS } from '../src/interface/histoire/reglages';
import { createSceneOverlay } from '../src/interface/histoire/scene';
import { CommonWireSchema } from '../src/reseau/canaux';
import { byteLength, packCommon, sliceMessage, unpackCommon } from '../src/reseau/tranches';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { SCENE_WAITING } from '../src/simulation/scenes/reglages';
import { clockStands, sceneHolds } from '../src/simulation/scenes/tenue';
import { installDom } from './aides-dom';
import { contextOf, wait } from './aides-l3';
import {
  alreadyPlayed,
  AUBRUNE,
  aubruneContent,
  both,
  gapTo,
  moveTo,
  open,
  PLAYERS,
  playThrough,
  pointOf,
  quietAubrune,
  sceneNow,
  speakersOf,
  stationOnly,
  stepHeld,
} from './aides-scenes';

// Rien ici ne quitte la voie: les meubles de la gare suffisent, un pas coûte quatre fois moins.
const content = stationOnly(aubruneContent());
const VEILLEE = 55;
/** Au pire, « commun » laisse 35 octets avant sa réserve de 15 % (`tailles.test.ts`). */
const CALLED_BYTES = 24;

const note = (sim: Sim, me: PlayerIndex): string =>
  sceneCardModel(sim.world, content, me)?.note ?? '';

/** Le final, au geste: `a` à la barrière, `b` au quai. */
function vigil(): Sim {
  const sim = quietAubrune(content, 311.8, 3);
  open(sim, 'aubrune.acte3.veillee');
  both(sim, 'pn-s');
  wait(sim, 1);
  playThrough(sim, 'l-autorail-creme', { until: 2 });
  return sim;
}

/** Le soir de la veillée, la lanterne à lever et la cloche à sonner: deux gestes sans rendez-vous. */
function lantern(): Sim {
  const sim = quietAubrune(content, 640, VEILLEE, ['acte3.fini', 'soupe.fini', 'veillee.premiere']);
  alreadyPlayed(sim, 'l-appel-du-registre');
  both(sim, 'portail');
  // Le temps qu'Honorine traverse le bourg jusqu'au quai (87 m).
  sim.world.minutes = 1200;
  wait(sim, 75);
  both(sim, 'quai');
  wait(sim, 1);
  playThrough(sim, 'la-lanterne-et-la-cloche', { until: 3 });
  expect(sceneNow(sim)).toMatchObject({ id: 'la-lanterne-et-la-cloche', beat: 3 });
  return sim;
}

/** Range la scène en cours, et met celle-ci à sa place. */
function shelve(sim: Sim, by: string): void {
  const story = sim.world.common.story;
  if (story === undefined || story.scene === null) throw new Error('pas de scène');
  Object.assign(story, { paused: [...(story.paused ?? []), story.scene], scene: null });
  queueScene(contextOf(sim), by, 0, HOOKS);
  expect(sceneNow(sim)?.id).toBe(by);
}

/** Le monde tel que l'invité le tient: « commun » a passé par le vrai découpage. */
function guestWorld(sim: Sim): WorldState {
  const wire = packCommon(sliceMessage(sim.world, 'common'), content);
  const received = v.parse(CommonWireSchema, JSON.parse(JSON.stringify(wire)));
  return { ...sim.world, common: unpackCommon(received.common, content) };
}

let page: ReturnType<typeof installDom>;
beforeEach(() => {
  page = installDom();
});
afterEach(() => {
  page.body.replaceChildren();
});

function cardsFor(world: () => WorldState, me: PlayerIndex, busy = () => false) {
  const cards = createSceneOverlay(
    {
      root: page.body as unknown as HTMLElement,
      content,
      keyLabel: () => 'Espace',
      keyTarget: window,
      busy,
    },
    { get: () => screens, load: () => undefined, lost: () => false },
  );
  return {
    read: (now: number): string | null => {
      cards.frame(world(), me, now);
      const node = page.body.querySelector('.scene-missed');
      return node === null || node.hidden ? null : node.textContent;
    },
    tell: (event: GameEvent, now: number): void => {
      cards.onEvent(event, me, now);
    },
  };
}

describe('l’invité est prévenu comme l’hôte (AM01)', () => {
  it('la scène rangée voyage dès qu’elle attend, et il lit son dernier appel quand il court', () => {
    const sim = vigil();
    both(sim, 'portail');
    shelve(sim, 'les-leviers');
    const guest = cardsFor(() => guestWorld(sim), 1);
    sim.world.minutes = 350;
    wait(sim, 0.5);
    expect(guestWorld(sim).common.story?.paused).toHaveLength(1);
    expect(guest.read(0)).toBeNull();
    const revision = sim.revisions.common;
    sim.world.minutes = 356;
    wait(sim, 0.5);
    expect(sim.revisions.common, 'la tranche part').toBeGreaterThan(revision);
    expect(guestWorld(sim).common.story?.paused).toHaveLength(1);
    expect(guest.read(1000)).toMatch(/L'autorail crème.*lanterne/);
    const wire = byteLength(packCommon(sliceMessage(sim.world, 'common'), content));
    // Le même instant sans la scène rangée: ce qu'elle coûte vraiment.
    const story = sim.world.common.story;
    if (story?.paused === undefined) throw new Error('rien de rangé');
    const { paused } = story;
    story.paused = [];
    const before = byteLength(packCommon(sliceMessage(sim.world, 'common'), content));
    story.paused = paused;
    process.stdout.write(`dernier appel chez l'invité: +${String(wire - before)} octets\n`);
    expect(wire - before).toBeLessThanOrEqual(CALLED_BYTES);
    // Aucune ne voyage pendant un trajet.
    sim.world.common.travel = {
      to: AUBRUNE,
      boarded: [false, false],
      loaded: [false, false],
      since: null,
    };
    expect(guestWorld(sim).common.story?.paused).toBeUndefined();
    // Elle repart à l'arrivée, telle que l'appel la lit: où, à quel temps, et ce qui est déjà fait.
    sim.world.common.travel = null;
    const run = sim.world.common.story?.paused?.[0];
    if (run === undefined) throw new Error('rien de rangé');
    for (const parts of [
      [false, true],
      [true, false],
    ] as [boolean, boolean][]) {
      run.parts = parts;
      const { id, place, beat, roleA } = run;
      expect(guestWorld(sim).common.story?.paused).toMatchObject([
        { id, place, beat, roleA, parts },
      ]);
    }
  });
});

describe('chacun lit ce qu’il peut faire (AM03, AN01, AN02, AN05, AN06)', () => {
  const late = 345 + SCENE_WAITING.onStageMinutes - SCENE_WAITING.warningMinutes + 15;

  it('les deux à la barrière: l’un appelle, l’autre va à son poste', () => {
    const sim = vigil();
    both(sim, 'pn-s');
    sim.world.minutes = late;
    expect(note(sim, 0)).toMatch(/appelle .*attend/);
    expect(note(sim, 1)).toMatch(/va au point marqué/);
    for (const me of PLAYERS) expect(note(sim, me)).toMatch(/rendez-vous à\s5\sh\s12/);
  });

  /** Le guet de la soupe à ce temps, bien après l'heure. */
  function soup(beat: number): Sim {
    const sim = quietAubrune(content, 1350, 3);
    open(sim, 'aubrune.soupe.guet');
    both(sim, 'gr3');
    wait(sim, 0.5);
    playThrough(sim, 'la-main-dans-le-sel', { until: beat });
    expect(sceneNow(sim)?.beat).toBe(beat);
    return sim;
  }

  it('un geste pour un seul: finis pour lui, l’autre sait que c’est à sa moitié', () => {
    const sim = soup(8);
    sim.world.minutes = 100;
    expect(note(sim, 0)).toMatch(/finis maintenant/);
    expect(note(sim, 1)).toMatch(/doit finir maintenant/);
  });

  it('parti sans point marqué: il revient à ce que dit la consigne, pas « à ta place »', () => {
    const sim = soup(11);
    moveTo(sim, 0, 'siege-tonnelle');
    moveTo(sim, 1, 'portail');
    sim.world.minutes = 100;
    expect(note(sim, 1)).toMatch(/reviens faire ce que dit la consigne/);
    expect(note(sim, 1)).not.toMatch(/place/);
    expect(note(sim, 0)).toMatch(/appelle .*attend/);
  });

  it('une fête: on dit quand elle revient, l’an prochain', () => {
    const sim = lantern();
    sim.world.minutes =
      1320 + SCENE_WAITING.onStageMinutes - SCENE_WAITING.warningMinutes - 1440 + 15;
    sim.world.minutes = (sim.world.minutes + 1440) % 1440;
    for (const me of PLAYERS)
      expect(note(sim, me)).toMatch(
        /finissez maintenant.*rendez-vous l’an prochain, le\s13 de l’hiver \(jour\s111\), à\s10\sh/,
      );
  });
});

describe('l’avis d’une scène rangée (AM02, AN03, AN04, BF04)', () => {
  it('un geste sans rendez-vous: revenir ne la rouvre pas, on ne le demande pas', () => {
    const sim = lantern();
    both(sim, 'portail');
    shelve(sim, 'les-leviers');
    sim.world.minutes = 1325;
    for (const me of PLAYERS) {
      const text = cardsFor(() => sim.world, me).read(0) ?? '';
      page.body.replaceChildren();
      expect(text).toMatch(
        /La lanterne et la cloche.*heure est passée.*Finissez.*Les leviers.*rendez-vous l’an prochain, le\s13 de l’hiver \(jour\s111\), à\s10\sh/,
      );
      expect(text).not.toMatch(/[Rr]ev(iens|enez)|encore un peu/);
    }
  });

  it('pas par-dessus une réplique: il attend la fin de ce qui se dit', () => {
    const sim = vigil();
    both(sim, 'portail');
    shelve(sim, 'le-semaphore-manchot');
    playThrough(sim, 'le-semaphore-manchot', { until: 1 });
    sim.world.minutes = 356;
    const { read } = cardsFor(() => sim.world, 0);
    expect(read(0)).toBeNull();
    const story = sim.world.common.story;
    Object.assign(story ?? {}, { scene: null });
    expect(read(100)).toMatch(/L'autorail crème/);
  });
});

describe('le même avis sur les deux machines, et une promesse tenue (AO01, AO02, AO04)', () => {
  /** L'avis de ce joueur, lu sur l'hôte et chez l'invité. */
  function readBoth(sim: Sim, me: PlayerIndex): readonly (string | null)[] {
    return [(): WorldState => sim.world, (): WorldState => guestWorld(sim)].map((world) => {
      const text = cardsFor(world, me).read(0);
      page.body.replaceChildren();
      return text;
    });
  }

  it('sa part est faite: tout dépend de l’autre, et on le nomme', () => {
    const sim = quietAubrune(content, 1400, 3);
    open(sim, 'aubrune.fantome.second-guet');
    both(sim, 'guet-moulin');
    wait(sim, 0.5);
    playThrough(sim, 'la-main-dans-la-pate', { until: 2 });
    const run = sceneNow(sim);
    if (run === null) throw new Error('pas de scène');
    // Le guet: `a` contre le mur du moulin, `b` à la cachette de Léon. `a` y est déjà passé.
    Object.assign(run, { beat: 2, parts: [true, false], roleA: 0 });
    both(sim, 'portail');
    shelve(sim, 'les-leviers');
    sim.world.minutes = 125;
    wait(sim, 0.5);
    const [a, b] = [readBoth(sim, 0), readBoth(sim, 1)];
    const other = sim.world.players[1].name;
    expect(a[0]).toContain(`Appelle ${other}, la scène l’attend`);
    expect(a[1]).toBe(a[0]);
    expect(b[0]).toMatch(/cachette de Léon/);
    expect(b[1]).toBe(b[0]);
  });

  it('la scène en cours ne peut pas céder: l’avis demande de la finir', () => {
    const sim = vigil();
    both(sim, 'portail');
    shelve(sim, 'la-repetition-de-la-fanfare');
    playThrough(sim, 'la-repetition-de-la-fanfare', { until: 6 });
    both(sim, 'portail');
    sim.world.minutes = 356;
    wait(sim, 0.5);
    for (const me of PLAYERS)
      for (const text of readBoth(sim, me)) {
        expect(text).toMatch(/L'autorail crème.*Finissez.*La répétition/);
        expect(text).not.toMatch(/manivelle|lanterne|Appelle/);
      }
  });

  it('plus rien à faire et parti: il appelle l’autre, il ne revient pas pour rien', () => {
    const sim = quietAubrune(content, 1350, 3);
    open(sim, 'aubrune.soupe.guet');
    both(sim, 'gr3');
    wait(sim, 0.5);
    playThrough(sim, 'la-main-dans-le-sel', { until: 11 });
    both(sim, 'portail');
    sim.world.minutes = 100;
    expect(note(sim, 0)).toMatch(/appelle .*attend/);
    expect(note(sim, 0)).not.toMatch(/consigne/);
    expect(note(sim, 1)).toMatch(/reviens/);
  });

  it('deux scènes rangées en retard: l’invité lit les deux appels, puis les deux annonces d’arrêt', () => {
    const sim = lantern();
    const story = sim.world.common.story;
    if (story === undefined || story.scene === null) throw new Error('pas de scène');
    Object.assign(story, { paused: [{ ...story.scene, id: 'la-veillee-du-quai', beat: 5 }] });
    both(sim, 'portail');
    shelve(sim, 'les-leviers');
    const guest = cardsFor(() => guestWorld(sim), 1);
    sim.world.minutes = 1321;
    const seen: string[] = [];
    let now = 0;
    for (let i = 0; i < 280 * 30; i++) {
      stepHeld(sim, []);
      now += 1000 / 30;
      for (const e of sim.events) if (e.type === 'scene_ended') guest.tell(e, now);
      const text = guest.read(now);
      if (text !== null && seen.at(-1) !== text) seen.push(text);
    }
    expect(seen).toHaveLength(4);
    expect(seen[0]).toMatch(/La veillée du quai.*Finissez.*Les leviers/);
    expect(seen[1]).toMatch(/La lanterne et la cloche.*Finissez.*Les leviers/);
    const ended = seen.slice(2).join(' ');
    expect(ended).toMatch(/La veillée du quai/);
    expect(ended).toMatch(/La lanterne et la cloche/);
    expect(ended).not.toMatch(/Finissez/);
  });
});

describe('l’annonce d’abandon dit vrai sans geste (AO06)', () => {
  it.each(['la-main-dans-le-sel', 'l-autorail-creme'])('%s: « avant la fin »', (id) => {
    const text = missedText(content, AUBRUNE, id, 'late');
    expect(text).toMatch(/l’heure est passée avant la fin/);
    expect(text).not.toMatch(/geste/);
  });
});

describe('une scène du soir rangée garde ses habitants pendant son appel (AO05)', () => {
  it('la lanterne rangée à 22 h: Firmin et Honorine sont encore au quai', () => {
    const sim = lantern();
    for (const p of PLAYERS)
      Object.assign(sim.world.players[p].body, { x: pointOf(sim, 'quai').x - 20 + p, y: 102 });
    shelve(sim, 'les-leviers');
    sim.world.minutes = 1319;
    wait(sim, 60);
    expect(sim.world.minutes).toBeGreaterThan(1340);
    expect(sim.world.common.story?.paused?.[0]?.id).toBe('la-lanterne-et-la-cloche');
    for (const id of ['firmin', 'honorine']) {
      const body = sim.world.places[AUBRUNE]?.villagers[id]?.body ?? { x: 0, y: 0 };
      const at = pointOf(sim, 'quai');
      expect(Math.hypot(body.x - at.x, body.y - at.y), id).toBeLessThan(12);
    }
  });
});

describe('une file: rien ne s’efface sans avoir été lisible (AM05, AM06, AN08)', () => {
  const bye = { type: 'talk_ended', player: 0, villager: 'rosalie', farewell: 'foot' } as const;
  const gone = {
    type: 'scene_ended',
    scene: 'l-autorail-creme',
    completed: false,
    missed: 'away',
  } as const;

  it('deux scènes rangées en retard: les deux se lisent, l’une après l’autre', () => {
    const sim = lantern();
    const story = sim.world.common.story;
    if (story === undefined || story.scene === null) throw new Error('pas de scène');
    both(sim, 'portail');
    const other = { ...story.scene, id: 'la-veillee-du-quai', beat: 5 };
    Object.assign(story, { paused: [other] });
    shelve(sim, 'les-leviers');
    sim.world.minutes = 1325;
    const { read } = cardsFor(() => sim.world, 0);
    const [first, second] = [read(0), read(100)];
    expect(second, 'elle reste').toBe(first);
    expect(read(HISTOIRE_SETTINGS.missedMs - 1)).toBe(first);
    const next = read(HISTOIRE_SETTINGS.missedMs + 1);
    expect(next).not.toBeNull();
    expect(next).not.toBe(first);
    expect(read(HISTOIRE_SETTINGS.missedMs * 2 + 200)).toBeNull();
  });

  it('un congé tombe sur l’avis: les deux se lisent', () => {
    const sim = vigil();
    both(sim, 'portail');
    shelve(sim, 'les-leviers');
    // Les leviers attendent quelqu'un: rien ne se dit.
    sim.world.minutes = 356;
    const { read, tell } = cardsFor(() => sim.world, 0);
    expect(read(0)).toMatch(/L'autorail crème/);
    tell(bye, 1000);
    expect(read(1000)).toMatch(/L'autorail crème/);
    const story = sim.world.common.story;
    Object.assign(story ?? {}, { scene: null, paused: undefined });
    expect(read(HISTOIRE_SETTINGS.missedMs + 1)).toMatch(/Rosalie/);
  });

  it('un écran ouvert les retient, même une seconde après leur arrivée', () => {
    const sim = quietAubrune(content, 700);
    let reading = true;
    const { read, tell } = cardsFor(
      () => sim.world,
      0,
      () => reading,
    );
    read(0);
    tell(gone, 10);
    expect(read(200_000)).toBeNull();
    reading = false;
    expect(read(200_100)).toMatch(/5\sh\s12/);
    expect(read(201_100)).toMatch(/5\sh\s12/);
    reading = true;
    expect(read(201_200), 'recouvert').toBeNull();
    reading = false;
    expect(read(300_000), 'il n’avait eu qu’une seconde').toMatch(/5\sh\s12/);
    expect(read(300_000 + HISTOIRE_SETTINGS.missedMs)).toBeNull();
  });

  it('un congé masqué se lit même après deux minutes, une fois la scène finie (BK06)', () => {
    const sim = quietAubrune(content, 1330, 6);
    let reading = true;
    const { read, tell } = cardsFor(
      () => sim.world,
      0,
      () => reading,
    );
    read(0);
    tell(bye, 10);
    queueScene(contextOf(sim), 'le-semaphore-manchot', 0, HOOKS);
    reading = false;
    expect(read(1000)).toBeNull();
    expect(read(120_000), 'la scène dure').toBeNull();
    Object.assign(sim.world.common.story ?? {}, { scene: null });
    // Elle ne marche plus vers chez elle: la forme à pied, au passé.
    expect(read(121_000)).toMatch(/Rosalie Vasseur n’est plus là.*l’heure de rentrer/);
  });
});

describe('qui répond au dernier appel retrouve les habitants (AM04)', () => {
  it('la lanterne: Firmin et Honorine restent au quai, puis rentrent quand elle s’arrête', () => {
    const sim = lantern();
    const cast = ['firmin', 'honorine'];
    const far = (id: string): number => {
      const body = sim.world.places[AUBRUNE]?.villagers[id]?.body;
      const at = pointOf(sim, 'quai');
      return body === undefined ? Infinity : Math.hypot(body.x - at.x, body.y - at.y);
    };
    for (const id of cast) expect(far(id), id).toBeLessThan(12);
    // Restés à la gare, hors du quai: la scène les attend une heure de plus.
    for (const p of PLAYERS)
      Object.assign(sim.world.players[p].body, { x: pointOf(sim, 'quai').x - 20 + p, y: 102 });
    sim.world.minutes = 1319;
    wait(sim, 60);
    expect(sim.world.minutes).toBeGreaterThan(1345);
    expect(sceneNow(sim)?.id).toBe('la-lanterne-et-la-cloche');
    for (const id of cast) expect(far(id), id).toBeLessThan(12);
    both(sim, 'quai');
    wait(sim, 1);
    for (const id of cast) expect(gapTo(sim, id), id).toBeLessThan(12);
    both(sim, 'portail');
    sim.world.minutes = 1400;
    wait(sim, 75);
    expect(sceneNow(sim)).toBeNull();
    for (const id of cast) expect(far(id), id).toBeGreaterThan(12);
  });
});

describe('Honorine et la lanterne: d’où elle parle', () => {
  it('soirée vécue: elle est assise au quai, à portée de voix, jusqu’à 21 h 58', () => {
    const sim = lantern();
    expect(gapTo(sim, 'honorine')).toBeLessThan(6);
    Object.assign(sim.world.common.story ?? {}, { scene: null });
    sim.world.minutes = 1318;
    queueScene(contextOf(sim), 'la-lanterne-et-la-cloche', 0, HOOKS);
    expect(speakersOf(sim, 'la-lanterne-et-la-cloche', 4)).toEqual([]);
  });

  it('l’heure sautée d’un coup: elle est encore en chemin, c’est l’essai qui la met si loin', () => {
    const sim = quietAubrune(content, 640, VEILLEE, ['acte3.fini', 'soupe.fini']);
    alreadyPlayed(sim, 'l-appel-du-registre');
    both(sim, 'quai');
    sim.world.minutes = 1304;
    wait(sim, 0.3);
    expect(gapTo(sim, 'honorine')).toBeGreaterThan(30);
    expect(sim.world.places[AUBRUNE]?.villagers.honorine?.life?.pose).toBe('walk');
  });
});

describe('les leviers: qui est à son poste (JF01)', () => {
  const still = (sim: Sim): boolean[] => [sceneHolds(contextOf(sim)), clockStands(contextOf(sim))];

  it.each(PLAYERS)('le joueur %d dans la cabine, l’autre à 9 m du signal, puis à 11', (inside) => {
    const sim = quietAubrune(content, 700, 3);
    both(sim, 'po');
    queueScene(contextOf(sim), 'les-leviers', inside, HOOKS);
    playThrough(sim, 'les-leviers', { until: 4 });
    const outside = inside === 0 ? 1 : 0;
    moveTo(sim, inside, 'poste-cabine-leviers');
    const signal = pointOf(sim, 'pg0');
    const stand = (m: number): void => {
      Object.assign(sim.world.players[outside].body, { x: signal.x, y: signal.y - m });
    };
    stand(SCENE_WAITING.stageRadius - 1);
    wait(sim, SCENE_WAITING.untriedSeconds + 5);
    expect(still(sim)).toEqual([true, true]);
    stand(SCENE_WAITING.stageRadius + 1);
    expect(still(sim)).toEqual([false, false]);
  });
});
