// Une scène à deux arrêtée sur une attente de lieu (« allez à la remise ») ne retient plus les
// autres: elle cède la place à une scène prête, garde son temps en cours, et reprend quand on
// arrive (audit du 28 décembre 2026, C02).
import { describe, expect, it } from 'vitest';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { SCENE_WAITING } from '../src/simulation/scenes/reglages';
import { contextOf, wait } from './aides-l3';
import {
  aubruneContent,
  both,
  moveTo,
  open,
  playThrough,
  quietAubrune,
  reopen,
  sceneNow,
  seen,
} from './aides-scenes';

const content = aubruneContent();

function play(sim: Sim, scene: string, by: 0 | 1 = 0): void {
  queueScene(contextOf(sim), scene, by, HOOKS);
}

function paused(sim: Sim): string[] {
  return (sim.world.common.story?.paused ?? []).map((run) => run.id);
}

/** Les deux au passage à niveau peu avant 5 h 12, la remise de la draisine encore à faire. */
function vigil(): Sim {
  const sim = quietAubrune(content, 300, 3);
  both(sim, 'pn-s');
  play(sim, 'la-draisine', 1);
  open(sim, 'aubrune.acte3.veillee');
  wait(sim, 0.5);
  expect(sceneNow(sim)).toMatchObject({ id: 'la-draisine', beat: 0 });
  return sim;
}

describe('scène en attente de lieu', () => {
  it("n'empêche pas l'autorail crème de partir à 5 h 12", () => {
    const sim = vigil();
    sim.world.minutes = 311.8;
    wait(sim, 1);
    expect(sceneNow(sim)?.id).toBe('l-autorail-creme');
    expect(paused(sim)).toEqual(['la-draisine']);
  });

  it('reprend à son temps, avec ses rôles, et va au bout', () => {
    const sim = vigil();
    sim.world.minutes = 311.8;
    wait(sim, 1);
    expect(playThrough(sim, 'l-autorail-creme')).toBe(true);
    wait(sim, 0.5);
    expect(sceneNow(sim)).toMatchObject({ id: 'la-draisine', beat: 0, roleA: 1 });
    expect(paused(sim)).toEqual([]);
    both(sim, 'n2');
    expect(playThrough(sim, 'la-draisine')).toBe(true);
  });

  it("n'empêche ni un guet de nuit ni une scène lancée par une étape", () => {
    const sim = quietAubrune(content, 1330);
    both(sim, 'pv');
    play(sim, 'la-draisine');
    open(sim, 'aubrune.robe.guet');
    wait(sim, 0.5);
    expect(sceneNow(sim)?.id).toBe('la-felee-sonne');
    const other = quietAubrune(content);
    both(other, 'pl');
    play(other, 'la-draisine');
    play(other, 'des-fenetres');
    wait(other, 0.2);
    expect(sceneNow(other)?.id).toBe('des-fenetres');
  });

  it('la scène du lieu où les joueurs arrivent passe devant celle qui attend ailleurs', () => {
    const sim = quietAubrune(content);
    both(sim, 'pl');
    play(sim, 'la-draisine');
    play(sim, 'la-robe-dans-le-clocher');
    wait(sim, 0.5);
    expect(sceneNow(sim)?.id).toBe('la-robe-dans-le-clocher');
    // Un seul arrive à la remise: la consigne de la remise revient à l'écran.
    moveTo(sim, 0, 'n2');
    wait(sim, 0.5);
    expect(sceneNow(sim)).toMatchObject({ id: 'la-draisine', beat: 0, parts: [true, false] });
    expect(paused(sim)).toEqual(['la-robe-dans-le-clocher']);
    // Il n'y a pas de va-et-vient tant que chacun est à un rendez-vous différent.
    moveTo(sim, 1, 'clocher-vue');
    let changes = 0;
    for (let i = 0; i < 20; i++) {
      const before = sceneNow(sim)?.id;
      wait(sim, 0.2);
      if (sceneNow(sim)?.id !== before) changes += 1;
    }
    expect(changes).toBe(0);
  });

  it('se garde dans la sauvegarde, et une partie de la 0.24.0 se charge sans ce champ', () => {
    const sim = vigil();
    sim.world.minutes = 311.8;
    wait(sim, 1);
    const resumed = reopen(sim);
    expect(paused(resumed)).toEqual(['la-draisine']);
    expect(playThrough(resumed, 'l-autorail-creme')).toBe(true);
    wait(resumed, 0.5);
    expect(sceneNow(resumed)?.id).toBe('la-draisine');

    // La 0.24.0: la draisine tient l'unique place, sans `paused`.
    const old = vigil();
    expect(old.world.common.story?.paused).toBeUndefined();
    const back = reopen(old);
    back.world.minutes = 311.8;
    both(back, 'pn-s');
    wait(back, 1);
    expect(sceneNow(back)?.id).toBe('l-autorail-creme');
  });

  it('une attente de geste ne cède que si personne ne la fait pendant un moment', () => {
    const sim = quietAubrune(content, 1310);
    both(sim, 'n2');
    play(sim, 'la-draisine');
    playThrough(sim, 'la-draisine', { until: 4 });
    both(sim, 'pv');
    open(sim, 'aubrune.robe.guet');
    sim.world.minutes = 1330;
    wait(sim, 2);
    expect(sceneNow(sim)).toMatchObject({ id: 'la-draisine', beat: 4 });
    wait(sim, SCENE_WAITING.idleSeconds);
    expect(sceneNow(sim)?.id).toBe('la-felee-sonne');
    expect(paused(sim)).toEqual(['la-draisine']);
  });

  it('une attente dont la fenêtre horaire est passée revient à son heure', () => {
    const sim = quietAubrune(content, 311.8, 3);
    open(sim, 'aubrune.acte3.veillee');
    both(sim, 'pn-s');
    wait(sim, 1);
    playThrough(sim, 'l-autorail-creme', { until: 2 });
    // Personne ne va lever la lanterne: au matin, la consigne ne traîne pas à l'écran.
    both(sim, 'pl');
    sim.world.minutes = 420;
    wait(sim, SCENE_WAITING.idleSeconds + 1);
    expect(sceneNow(sim)).toBeNull();
    expect(paused(sim)).toEqual([]);
    expect(seen(sim, 'l-autorail-creme')).toBe(false);
    sim.world.minutes = 311.8;
    both(sim, 'pn-s');
    wait(sim, 1);
    expect(sceneNow(sim)).toMatchObject({ id: 'l-autorail-creme' });
  });

  it('un départ demandé ne reste pas retenu par une scène en attente, qui attend le retour', () => {
    const sim = quietAubrune(content, 311.8);
    both(sim, 'quai');
    play(sim, 'la-draisine');
    open(sim, 'aubrune.acte3.depart');
    wait(sim, 1);
    expect(sceneNow(sim)?.id).toBe('en-voiture');
    expect(playThrough(sim, 'en-voiture')).toBe(true);
    wait(sim, 3);
    const story = sim.world.common.story;
    expect(story?.departure).toBeUndefined();
    expect(story?.ending !== undefined || sim.world.common.phase !== 'day').toBe(true);
  });
});
