// Une scène n'abandonne jamais des joueurs présents (revue du lot A, AR01, AR02, AR06): le délai
// d'une attente délaissée court depuis leur dernière présence, pas depuis le début du temps.
import { describe, expect, it } from 'vitest';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { gestureTakesKey } from '../src/simulation/scenes/attente';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { SCENE_WAITING } from '../src/simulation/scenes/reglages';
import { contextOf, wait } from './aides-l3';
import {
  AUBRUNE,
  aubruneContent,
  both,
  gapTo,
  moveTo,
  open,
  playThrough,
  pointOf,
  quietAubrune,
  sceneNow,
  speakersOf,
  stepHeld,
} from './aides-scenes';

const content = aubruneContent();
const LONG = SCENE_WAITING.idleSeconds + 30;

function vigil(): Sim {
  const sim = quietAubrune(content, 311.8, 3);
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
    // Ils ratent la simultanéité encore et encore.
    for (let i = 0; i < LONG * 30; i++) stepHeld(sim, i % 60 < 20 ? [0] : []);
    expect(sim.world.minutes).toBeGreaterThan(340);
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
});
