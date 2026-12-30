// Une scène n'abandonne jamais des joueurs présents (revue du lot A, AR01, AR02, AR06): le délai
// d'une attente délaissée court depuis leur dernière présence, pas depuis le début du temps.
import { describe, expect, it } from 'vitest';
import { missedText } from '../src/interface/histoire/manquee';
import { sceneCardModel } from '../src/interface/histoire/modele';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { canYield, gestureTakesKey } from '../src/simulation/scenes/attente';
import { sceneHold } from '../src/simulation/scenes/distribution';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { SCENE_WAITING } from '../src/simulation/scenes/reglages';
import { contextOf, wait } from './aides-l3';
import {
  AUBRUNE,
  aubruneContent,
  both,
  gapTo,
  moveTo,
  obstaclesOnly,
  open,
  playThrough,
  pointOf,
  quietAubrune,
  reopen,
  roleOf,
  sceneNow,
  speakersOf,
  stationOnly,
  stepHeld,
} from './aides-scenes';

const content = obstaclesOnly(aubruneContent());
/** Le final ne se joue qu'à la gare et au passage à niveau. */
const station = stationOnly(content);
const LONG = SCENE_WAITING.idleSeconds + 30;

function vigil(town = station): Sim {
  const sim = quietAubrune(town, 311.8, 3);
  open(sim, 'aubrune.acte3.veillee');
  both(sim, 'pn-s');
  wait(sim, 1);
  playThrough(sim, 'l-autorail-creme', { until: 2 });
  return sim;
}

describe('présence des joueurs pendant une attente', () => {
  it('le final attend un couple à son poste, même après 90 s (AR01)', () => {
    const sim = vigil();
    moveTo(sim, 0, 'pn-s');
    moveTo(sim, 1, 'quai');
    // Ils ratent la simultanéité encore et encore: l'heure les attend.
    const { minutes } = sim.world;
    for (let i = 0; i < LONG * 30; i++) stepHeld(sim, i % 60 < 20 ? [0] : []);
    expect(sim.world.minutes).toBe(minutes);
    expect(sceneNow(sim)).toMatchObject({ id: 'l-autorail-creme', beat: 2 });
    expect(playThrough(sim, 'l-autorail-creme')).toBe(true);
  });

  it('le final attend aussi celui qui est seul à son poste, ou qui revient (AR01)', () => {
    const sim = vigil();
    moveTo(sim, 0, 'pn-s');
    moveTo(sim, 1, 'pl');
    wait(sim, LONG);
    expect(sceneNow(sim)?.id).toBe('l-autorail-creme');
    // Le délai court depuis la dernière présence.
    both(sim, 'portail');
    wait(sim, SCENE_WAITING.idleSeconds - 10);
    expect(sceneNow(sim)?.id).toBe('l-autorail-creme');
    wait(sim, 20);
    expect(sceneNow(sim)).toBeNull();
  });

  it('la main dans le sel: le rôle b rejoint à pied, sans se presser, passé l’heure (AR01)', () => {
    const sim = quietAubrune(content, 1350, 3);
    open(sim, 'aubrune.soupe.guet');
    both(sim, 'gr3');
    wait(sim, 0.5);
    playThrough(sim, 'la-main-dans-le-sel', { until: 11 });
    moveTo(sim, 0, 'siege-tonnelle');
    moveTo(sim, 1, 'gr6');
    sim.world.minutes = 1415;
    // 58 m à la vitesse d'un promeneur, avec un détour: 80 s.
    const [from, to] = [pointOf(sim, 'gr6'), pointOf(sim, 'siege-tonnelle')];
    for (let i = 0; i < 80 * 30 && sceneNow(sim)?.beat === 11; i++) {
      const t = i / (80 * 30);
      const body = sim.world.players[1].body;
      body.x = from.x + (to.x - from.x) * t;
      body.y = from.y + (to.y - from.y) * t;
      stepHeld(sim, []);
    }
    expect(sceneNow(sim)).toMatchObject({ id: 'la-main-dans-le-sel', beat: 12 });
  });

  it('la coulée: les sœurs restent, geste réussi au bout de 90 s (AR02)', () => {
    const sim = quietAubrune(content, 900);
    open(sim, 'aubrune.robe.coulee');
    both(sim, 'mado-enclume');
    wait(sim, 0.5);
    const gesture = (content.places[AUBRUNE]?.scenes['la-coulee']?.beats ?? []).findIndex(
      (b) => b.do === 'await',
    );
    playThrough(sim, 'la-coulee', { until: gesture });
    for (let i = 0; i < LONG * 30; i++) stepHeld(sim, i % 90 < 30 ? [0] : []);
    expect(sceneNow(sim)?.beat).toBe(gesture);
    for (const who of ['mado', 'marthe', 'honorine']) expect(gapTo(sim, who)).toBeLessThan(3);
    expect(speakersOf(sim, 'la-coulee', 2, 3)).toEqual([]);
  });

  it('la touche reste au geste tant qu’on est là, et se libère en partant (AR06)', () => {
    const sim = quietAubrune(content, 700);
    both(sim, 'n2');
    queueScene(contextOf(sim), 'la-draisine', 0, HOOKS);
    playThrough(sim, 'la-draisine', { until: 4 });
    wait(sim, LONG);
    for (const p of [0, 1] as const) expect(gestureTakesKey(sim, p)).toBe(true);
    both(sim, 'pl');
    for (const p of [0, 1] as const) expect(gestureTakesKey(sim, p)).toBe(false);
  });

  it.each([
    ['devant leur maison', 'hd', 'hd'],
    ['à la barrière et chez eux', 'hd', 'quai'],
  ])('le final attend un couple resté là où la scène l’a pris: %s (AS01)', (_, a, b) => {
    const sim = vigil();
    moveTo(sim, 0, a);
    moveTo(sim, 1, b);
    wait(sim, 100);
    expect(sceneNow(sim)).toMatchObject({ id: 'l-autorail-creme', beat: 2 });
  });

  it('la main dans le sel attend un couple resté à 38 m de la tonnelle (AS01)', () => {
    const sim = quietAubrune(content, 1350, 3);
    open(sim, 'aubrune.soupe.guet');
    both(sim, 'gr3');
    wait(sim, 0.5);
    expect(sceneNow(sim)?.id).toBe('la-main-dans-le-sel');
    // La fenêtre se ferme à 1 410; ils ont encore `nearbyMinutes` pour aller à leur poste.
    sim.world.minutes = 1412;
    wait(sim, LONG);
    expect(sceneNow(sim)?.id).toBe('la-main-dans-le-sel');
  });

  it('une scène à heure qui s’abandonne le dit aux deux, avec l’heure du retour (AS01)', () => {
    const sim = vigil();
    both(sim, 'portail');
    // La fenêtre ferme à 5 h 55; l'absence se compte de là.
    sim.world.minutes = 345;
    const told: GameEvent[] = [];
    for (let i = 0; i < LONG * 30; i++) {
      stepHeld(sim, []);
      told.push(...sim.events.filter((e) => e.type === 'scene_ended'));
    }
    expect(sceneNow(sim)).toBeNull();
    expect(told).toEqual([
      { type: 'scene_ended', scene: 'l-autorail-creme', completed: false, missed: 'away' },
    ]);
    expect(missedText(content, AUBRUNE, 'l-autorail-creme')).toMatch(/L'autorail crème.*5\sh\s12/);
    const party = missedText(content, AUBRUNE, 'le-lumignon-de-la-barriere');
    expect(party).toMatch(/le\s13 de l’été \(jour\s27\), à\s10\sh/);
  });

  it('une scène rangée dont l’heure passe s’annonce aussi (AS01)', () => {
    const sim = vigil();
    both(sim, 'pl');
    sim.world.minutes = 345;
    const story = sim.world.common.story;
    if (story === undefined || story.scene === null) throw new Error('pas de scène');
    Object.assign(story, { paused: [story.scene], scene: null });
    const told: string[] = [];
    for (let i = 0; i < LONG * 30; i++) {
      stepHeld(sim, []);
      for (const e of sim.events) if (e.type === 'scene_ended' && e.missed) told.push(e.scene);
    }
    expect(told).toEqual(['l-autorail-creme']);
  });

  it('une seule partie acquise ne garde pas une scène de nuit jusqu’à midi (AS02)', () => {
    const sim = quietAubrune(content, 1350, 3);
    open(sim, 'aubrune.soupe.guet');
    both(sim, 'gr3');
    wait(sim, 0.5);
    const run = sceneNow(sim);
    if (run === null) throw new Error('pas de guet');
    moveTo(sim, roleOf(run, 'a'), 'siege-tonnelle');
    wait(sim, 1);
    expect(sceneNow(sim)).toMatchObject({ id: 'la-main-dans-le-sel', parts: [true, false] });
    both(sim, 'portail');
    sim.world.minutes = 840;
    wait(sim, LONG);
    expect(sceneNow(sim)).toBeNull();
    expect(sim.world.common.story?.paused).toBeUndefined();
  });

  it('un geste sans lieu ne se fait pas à l’autre bout du bourg (AS05)', () => {
    const sim = quietAubrune(content, 700);
    both(sim, 'n2');
    queueScene(contextOf(sim), 'la-draisine', 0, HOOKS);
    playThrough(sim, 'la-draisine', { until: 4 });
    const beat = content.places[AUBRUNE]?.scenes['la-draisine']?.beats[4];
    if (beat?.do !== 'await') throw new Error('la-draisine');
    expect(beat.parts.some((p) => p.gesture !== undefined && p.done.length === 0)).toBe(true);
    both(sim, 'portail');
    for (let i = 0; i < 300; i++) stepHeld(sim, [0, 1]);
    expect(sceneNow(sim)?.beat).toBe(4);
    // Et la consigne montre où revenir.
    const mine = sceneCardModel(sim.world, content, 0)?.rows.find((r) => r.who === 'me');
    expect(mine?.gesture?.target?.distance).toBeGreaterThan(SCENE_WAITING.stageRadius);
  });

  it('une partie rouverte ne prend pas la place à des joueurs à leur poste (AS06)', () => {
    let sim = quietAubrune(content, 900);
    open(sim, 'aubrune.robe.coulee');
    both(sim, 'mado-enclume');
    wait(sim, 0.5);
    playThrough(sim, 'la-coulee', { until: 8 });
    for (let i = 0; i < LONG * 30; i++) stepHeld(sim, []);
    sim.world.common.story?.queue.push('le-semaphore-manchot');
    sim = reopen(sim);
    wait(sim, 1);
    expect(sceneNow(sim)).toMatchObject({ id: 'la-coulee', beat: 8 });
  });

  it('une partie rouverte en plein geste garde les acteurs où la scène les a menés (AS04)', () => {
    let sim = quietAubrune(content, 700);
    open(sim, 'aubrune.robe.coulee');
    both(sim, 'mado-enclume');
    wait(sim, 0.5);
    playThrough(sim, 'la-coulee', { until: 8 });
    // Fermée après une longue attente: l'état garde le début du geste, pas la dernière présence.
    for (let i = 0; i < LONG * 30; i++) stepHeld(sim, []);
    sim = reopen(sim);
    wait(sim, 2);
    for (const who of ['mado', 'marthe', 'honorine']) expect(gapTo(sim, who), who).toBeLessThan(3);
    expect(speakersOf(sim, 'la-coulee', 2, 5)).toEqual([]);
  });

  /** Joue jusqu'à ce que la scène s'efface, et rend ce que les joueurs en ont lu. */
  function untilMissed(sim: Sim, seconds: number): string[] {
    const told: string[] = [];
    for (let i = 0; i < seconds * 30; i++) {
      stepHeld(sim, []);
      for (const e of sim.events) if (e.type === 'scene_ended' && e.missed) told.push(e.scene);
    }
    return told;
  }

  it('rester devant chez soi ne garde pas le final jusqu’à midi (AU01)', () => {
    const sim = vigil();
    moveTo(sim, 0, 'hd');
    moveTo(sim, 1, 'portail');
    sim.world.minutes = 355 + SCENE_WAITING.nearbyMinutes - 5;
    wait(sim, LONG / 9);
    expect(sceneNow(sim)?.id, 'encore dans le délai').toBe('l-autorail-creme');
    sim.world.minutes = 700;
    expect(untilMissed(sim, LONG)).toEqual(['l-autorail-creme']);
  });

  it('un guet délaissé dans le secteur laisse passer les autres scènes (AU02)', () => {
    const sim = quietAubrune(content, 1350, 3);
    open(sim, 'aubrune.soupe.guet');
    both(sim, 'gr3');
    wait(sim, 0.5);
    playThrough(sim, 'la-main-dans-le-sel', { until: 8 });
    expect(sceneNow(sim)?.beat).toBe(8);
    open(sim, 'aubrune.fanfare.repetition');
    both(sim, 'gr5');
    // À l'heure du guet: c'est la place cédée qu'on juge, pas l'abandon.
    for (let i = 0; i < LONG * 30; i++) {
      sim.world.minutes = 1355;
      stepHeld(sim, []);
    }
    const [def, run] = [content.places[AUBRUNE]?.scenes['la-main-dans-le-sel'], sceneNow(sim)];
    if (def === undefined || run?.id !== def.id) throw new Error('le guet s’est effacé');
    expect(canYield(contextOf(sim), def, run)).toBe(true);
    expect(sceneHold(contextOf(sim), 'honorine')).toBe('free');
    sim.world.minutes = 500;
    wait(sim, 2);
    expect(sceneNow(sim)?.id).toBe('la-repetition-de-la-fanfare');
  });

  it('le géant pâle quitté au geste ne se joue pas à 14 h (AU03)', () => {
    // Seuls l'heure et l'abandon se vérifient ici, pas le décor autour du moulin.
    const sim = quietAubrune(stationOnly(content), 1400, 3);
    open(sim, 'aubrune.fantome.premier-guet');
    both(sim, 'guet-moulin');
    wait(sim, 0.5);
    playThrough(sim, 'le-geant-pale', { until: 5 });
    both(sim, 'portail');
    sim.world.minutes = 1410;
    expect(untilMissed(sim, 30)).toEqual([]);
    sim.world.minutes = 840;
    expect(untilMissed(sim, LONG)).toEqual(['le-geant-pale']);
    expect(sceneNow(sim)).toBeNull();
  });

  it('les lisses laissées ne se baissent pas hors fête, et la prochaine s’annonce (AU03)', () => {
    // Tout se passe à la gare et au passage à niveau.
    const town = stationOnly(content);
    for (const later of ['le soir même', 'le lendemain']) {
      const sim = quietAubrune(town, 640, 13, ['acte3.fini', 'soupe.fini']);
      both(sim, 'pn-s');
      for (let i = 0; i < 100 && sceneNow(sim)?.id !== 'les-lisses-en-fleurs'; i++) wait(sim, 0.5);
      const beat = (content.places[AUBRUNE]?.scenes['les-lisses-en-fleurs']?.beats ?? []).findIndex(
        (b) => b.do === 'await',
      );
      playThrough(sim, 'les-lisses-en-fleurs', { until: beat });
      expect(sceneNow(sim)).toMatchObject({ id: 'les-lisses-en-fleurs', beat });
      both(sim, 'portail');
      if (later === 'le lendemain') sim.world.common.day += 1;
      sim.world.minutes = later === 'le lendemain' ? 700 : 1080;
      expect(untilMissed(sim, LONG), later).toEqual(['les-lisses-en-fleurs']);
      expect(missedText(content, AUBRUNE, 'les-lisses-en-fleurs')).toMatch(
        /rendez-vous le\s13 du printemps \(jour\s13\), à\s10\sh/,
      );
    }
  });

  function lissesAtGesture(): Sim {
    const sim = quietAubrune(stationOnly(content), 640, 13, ['acte3.fini', 'soupe.fini']);
    both(sim, 'pn-s');
    for (let i = 0; i < 100 && sceneNow(sim)?.id !== 'les-lisses-en-fleurs'; i++) wait(sim, 0.5);
    playThrough(sim, 'les-lisses-en-fleurs', { until: 5 });
    expect(sceneNow(sim)).toMatchObject({ id: 'les-lisses-en-fleurs', beat: 5 });
    return sim;
  }

  it('rentré chez soi pendant la fête, on a encore le temps de revenir à la fermeture (AW01)', () => {
    const sim = lissesAtGesture();
    both(sim, 'hd');
    sim.world.minutes = 975;
    expect(untilMissed(sim, 90)).toEqual([]);
    expect(sim.world.minutes).toBeGreaterThan(1017);
    sim.world.minutes = 1021;
    expect(untilMissed(sim, 10)).toEqual([]);
    both(sim, 'pn-s');
    expect(untilMissed(sim, 10)).toEqual([]);
    expect(sceneNow(sim)).toMatchObject({ id: 'les-lisses-en-fleurs', beat: 5 });
  });

  it('partis loin avant la fermeture, on a encore une minute, pas plus (AW01)', () => {
    const sim = lissesAtGesture();
    both(sim, 'portail');
    sim.world.minutes = 975;
    wait(sim, 90);
    sim.world.minutes = 1021;
    expect(untilMissed(sim, 40)).toEqual([]);
    expect(untilMissed(sim, 30)).toEqual(['les-lisses-en-fleurs']);
  });

  it('clavier lâché à son poste: le guet de nuit ne reprend pas au matin (AW03)', () => {
    const sim = quietAubrune(content, 1400, 3);
    open(sim, 'aubrune.fantome.premier-guet');
    both(sim, 'guet-moulin');
    wait(sim, 0.5);
    playThrough(sim, 'le-geant-pale', { until: 5 });
    sim.world.minutes = 120 + SCENE_WAITING.onStageMinutes - 10;
    expect(untilMissed(sim, 10)).toEqual([]);
    // Un geste tenu à cet instant la garde.
    for (let i = 0; i < 10; i++) stepHeld(sim, [0]);
    sim.world.minutes = 120 + SCENE_WAITING.onStageMinutes + 5;
    for (let i = 0; i < 20; i++) stepHeld(sim, [0]);
    expect(sceneNow(sim)?.id).toBe('le-geant-pale');
    // Le dernier geste compte encore une minute (AZ05), pas plus.
    expect(untilMissed(sim, SCENE_WAITING.idleSeconds - 5)).toEqual([]);
    expect(untilMissed(sim, 10)).toEqual(['le-geant-pale']);
  });

  it('restés à deux et qui essaient encore: le final ne s’abandonne pas (AZ05)', () => {
    const sim = vigil();
    moveTo(sim, 0, 'pn-s');
    moveTo(sim, 1, 'quai');
    sim.world.minutes = 345 + SCENE_WAITING.onStageMinutes + 10;
    // Un essai d'une seconde toutes les vingt secondes, chacun son tour.
    for (let round = 0; round < 6; round++) {
      for (let i = 0; i < 30; i++) stepHeld(sim, [round % 2 === 0 ? 0 : 1]);
      expect(untilMissed(sim, 20), `essai ${String(round)}`).toEqual([]);
    }
    expect(sceneNow(sim)?.id).toBe('l-autorail-creme');
    const told: GameEvent[] = [];
    for (let i = 0; i < LONG * 30; i++) {
      stepHeld(sim, []);
      told.push(...sim.events.filter((e) => e.type === 'scene_ended'));
    }
    // Ils sont toujours là: on ne leur dit pas qu'ils étaient partis.
    expect(told).toMatchObject([{ scene: 'l-autorail-creme', missed: 'late' }]);
    const text = missedText(content, AUBRUNE, 'l-autorail-creme', 'late');
    expect(text).toMatch(/5\sh\s12/);
    expect(text).not.toMatch(/plus là/);
    expect(missedText(content, AUBRUNE, 'les-lisses-en-fleurs', 'late')).toMatch(
      /rendez-vous le\s13 du printemps \(jour\s13\), à\s10\sh/,
    );
  });

  it('rouverte bien après l’heure, on a une minute pour refaire le geste (AZ05)', () => {
    const sim = vigil();
    moveTo(sim, 0, 'pn-s');
    moveTo(sim, 1, 'quai');
    // À +10, l'heure figée resterait pile à la limite des 120 min: l'essai ne la passait que parce que
    // l'heure repartait au bout de 60 s sans geste (90 maintenant).
    sim.world.minutes = 345 + SCENE_WAITING.onStageMinutes + 11;
    // Ils essaient depuis plus d'une minute, un appui toutes les vingt secondes.
    for (let i = 0; i < 100 * 30; i++) stepHeld(sim, i % 600 < 30 ? [0] : []);
    const back = reopen(sim);
    expect(untilMissed(back, SCENE_WAITING.idleSeconds - 5)).toEqual([]);
    expect(untilMissed(back, 10)).toEqual(['l-autorail-creme']);
  });

  it('la carte prévient dans la dernière demi-heure, pas avant (AZ05)', () => {
    const sim = vigil();
    moveTo(sim, 0, 'pn-s');
    moveTo(sim, 1, 'quai');
    const last = 345 + SCENE_WAITING.onStageMinutes - SCENE_WAITING.warningMinutes;
    const note = (): string => sceneCardModel(sim.world, content, 0)?.note ?? '';
    sim.world.minutes = last - 40;
    expect(note()).not.toMatch(/heure est passée/);
    sim.world.minutes = last + 15;
    expect(note()).toMatch(/heure est passée/);
  });

  it('restés dans le secteur, ils sont prévenus avant l’abandon, et on leur dit de revenir (BD03)', () => {
    const sim = vigil();
    both(sim, 'hd');
    const note = (me: 0 | 1): string => sceneCardModel(sim.world, content, me)?.note ?? '';
    sim.world.minutes = 355 + SCENE_WAITING.nearbyMinutes - SCENE_WAITING.warningMinutes - 5;
    expect(note(0)).toBe('');
    sim.world.minutes += 10;
    for (const me of [0, 1] as const) expect(note(me)).toMatch(/revenez/);
    expect(untilMissed(sim, 10)).toEqual([]);
    sim.world.minutes = 355 + SCENE_WAITING.nearbyMinutes + 5;
    expect(untilMissed(sim, LONG)).toEqual(['l-autorail-creme']);
  });

  it('pas de « point marqué » quand aucun ne l’est: la main dans le sel (BE03)', () => {
    const sim = quietAubrune(content, 1350, 3);
    open(sim, 'aubrune.soupe.guet');
    both(sim, 'gr3');
    wait(sim, 0.5);
    playThrough(sim, 'la-main-dans-le-sel', { until: 11 });
    both(sim, 'portail');
    sim.world.minutes = 200;
    const note = sceneCardModel(sim.world, content, 1)?.note ?? '';
    expect(note).toMatch(/reviens/);
    expect(note).not.toMatch(/point marqué/);
  });

  it('une veillée de chaque soir ne renvoie pas à la prochaine fête (AW05)', () => {
    const text = missedText(content, AUBRUNE, 'la-veillee-du-quai');
    expect(text).toMatch(/18\sh\s30/);
    expect(text).not.toContain('fête');
  });
});
